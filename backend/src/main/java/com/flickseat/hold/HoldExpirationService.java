package com.flickseat.hold;

import com.flickseat.config.AppProperties;
import com.flickseat.inventory.SeatInventoryStatus;
import com.flickseat.inventory.ShowtimeSeatInventoryEntity;
import com.flickseat.inventory.ShowtimeSeatInventoryRepository;
import jakarta.persistence.EntityManager;
import java.time.Clock;
import java.time.Instant;
import java.util.ArrayList;
import java.util.List;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.dao.PessimisticLockingFailureException;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Service;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.TransactionDefinition;
import org.springframework.transaction.support.TransactionTemplate;

/**
 * Periodically expires lapsed ACTIVE seat holds in bounded batches using
 * {@code FOR UPDATE SKIP LOCKED}, strictly preserving global Level 2 -> Level 3 locking order.
 */
@Service
public class HoldExpirationService {

    private static final Logger log = LoggerFactory.getLogger(HoldExpirationService.class);

    private final SeatHoldRepository seatHoldRepository;
    private final ShowtimeSeatInventoryRepository inventoryRepository;
    private final AppProperties appProperties;
    private final EntityManager entityManager;
    private final TransactionTemplate txTemplate;
    private final Clock clock;

    public HoldExpirationService(
        SeatHoldRepository seatHoldRepository,
        ShowtimeSeatInventoryRepository inventoryRepository,
        AppProperties appProperties,
        EntityManager entityManager,
        PlatformTransactionManager transactionManager,
        Clock clock
    ) {
        this.seatHoldRepository = seatHoldRepository;
        this.inventoryRepository = inventoryRepository;
        this.appProperties = appProperties;
        this.entityManager = entityManager;
        this.clock = clock;

        TransactionTemplate template = new TransactionTemplate(transactionManager);
        template.setPropagationBehavior(TransactionDefinition.PROPAGATION_REQUIRES_NEW);
        this.txTemplate = template;
    }

    @Scheduled(fixedDelayString = "${flickseat.holds.cleanup-interval-ms:30000}")
    public void scheduledCleanup() {
        if (!appProperties.getHolds().isCleanupEnabled()) {
            return;
        }
        int totalExpired = 0;
        int batchExpired;
        do {
            batchExpired = expireExpiredHoldsBatch();
            totalExpired += batchExpired;
        } while (batchExpired >= appProperties.getHolds().getCleanupBatchSize());

        if (totalExpired > 0) {
            log.debug("Expired {} seat hold(s) during scheduled cleanup.", totalExpired);
        }
    }

    public int expireExpiredHoldsBatch() {
        try {
            Integer result = txTemplate.execute(status -> executeBatchExpiration());
            return result != null ? result : 0;
        } catch (PessimisticLockingFailureException ex) {
            log.warn("Skipped hold expiration batch due to lock contention: {}", ex.getMessage());
            return 0;
        }
    }

    private int executeBatchExpiration() {
        entityManager.createNativeQuery("SELECT set_config('lock_timeout', :timeoutMs, true)")
            .setParameter("timeoutMs", appProperties.getHolds().getLockTimeoutMs() + "ms")
            .getSingleResult();

        Instant now = clock.instant();
        int batchSize = appProperties.getHolds().getCleanupBatchSize();

        // Level 2: lock expired ACTIVE holds without waiting for concurrent operations on other holds.
        List<Long> expiredHoldIds = seatHoldRepository.findExpiredActiveHoldIdsForUpdateSkipLocked(now, batchSize);
        if (expiredHoldIds.isEmpty()) {
            return 0;
        }

        List<Long> sortedHoldIds = expiredHoldIds.stream().sorted().toList();

        // Level 3: lock owned inventory rows strictly in ascending PK order.
        List<ShowtimeSeatInventoryEntity> ownedInventory =
            inventoryRepository.findAllByActiveHoldIdInOrderByIdAscForUpdate(sortedHoldIds);

        for (ShowtimeSeatInventoryEntity inv : ownedInventory) {
            if (inv.getStatus() == SeatInventoryStatus.HELD
                && inv.getActiveHold() != null
                && sortedHoldIds.contains(inv.getActiveHold().getId())) {
                inv.setStatus(SeatInventoryStatus.AVAILABLE);
                inv.setActiveHold(null);
            }
        }
        inventoryRepository.saveAll(ownedInventory);
        inventoryRepository.flush();

        List<SeatHoldEntity> holds = seatHoldRepository.findAllByIdInOrderByIdAscForUpdate(sortedHoldIds);
        List<SeatHoldEntity> updated = new ArrayList<>(holds.size());
        for (SeatHoldEntity hold : holds) {
            if (hold.getStatus() == HoldStatus.ACTIVE && !hold.getExpiresAt().isAfter(now)) {
                hold.markExpired(now);
                updated.add(hold);
            }
        }
        seatHoldRepository.saveAll(updated);
        seatHoldRepository.flush();
        return updated.size();
    }
}
