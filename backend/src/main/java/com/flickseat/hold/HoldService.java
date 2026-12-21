package com.flickseat.hold;

import com.flickseat.auth.UserEntity;
import com.flickseat.auth.UserRepository;
import com.flickseat.booking.BookingRepository;
import com.flickseat.catalog.MovieEntity;
import com.flickseat.catalog.ReleaseStatus;
import com.flickseat.cinema.AuditoriumEntity;
import com.flickseat.cinema.AuditoriumSeatEntity;
import com.flickseat.cinema.AuditoriumSeatRepository;
import com.flickseat.cinema.CinemaEntity;
import com.flickseat.common.error.ResourceNotFoundException;
import com.flickseat.common.time.CinemaTime;
import com.flickseat.config.AppProperties;
import com.flickseat.hold.HoldDtos.ConflictingSeatDetail;
import com.flickseat.hold.HoldDtos.CreateSeatHoldRequest;
import com.flickseat.hold.HoldDtos.ExistingActiveHoldSummary;
import com.flickseat.hold.HoldDtos.SeatHoldItemResponse;
import com.flickseat.hold.HoldDtos.SeatHoldResponse;
import com.flickseat.inventory.SeatInventoryStatus;
import com.flickseat.inventory.ShowtimeSeatInventoryEntity;
import com.flickseat.inventory.ShowtimeSeatInventoryRepository;
import com.flickseat.showtime.ShowtimeAvailability;
import com.flickseat.showtime.ShowtimeEntity;
import com.flickseat.showtime.ShowtimeRepository;
import jakarta.persistence.EntityManager;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.time.ZoneId;
import java.time.ZonedDateTime;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.HexFormat;
import java.util.LinkedHashMap;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.Set;
import java.util.UUID;
import java.util.stream.Collectors;
import org.springframework.dao.PessimisticLockingFailureException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.TransactionDefinition;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.transaction.support.TransactionTemplate;

/**
 * Transactional temporary seat reservation engine.
 *
 * <p>Global lock acquisition order across every transaction in FlickSeat:
 * <ol>
 *   <li>{@code users} row for the requesting customer (createHold only)</li>
 *   <li>{@code seat_holds} rows in ascending {@code id} order (or SKIP LOCKED in batch cleanup)</li>
 *   <li>{@code showtime_seat_inventory} rows in ascending {@code id} order via single query ({@code FOR UPDATE OF inv})</li>
 * </ol>
 */
@Service
public class HoldService {

    private static final int MAX_SEATS_PER_HOLD = 6;
    private static final int MAX_IDEMPOTENCY_KEY_LENGTH = 128;
    private static final int MAX_CONTENTION_ATTEMPTS = 3;
    private static final Duration IDEMPOTENCY_RECORD_TTL = Duration.ofHours(24);

    public record CreateHoldResult(SeatHoldResponse hold, boolean created) {
    }

    private static final class RetryableHoldRaceException extends RuntimeException {
        private RetryableHoldRaceException(String message) {
            super(message);
        }
    }

    private final UserRepository userRepository;
    private final ShowtimeRepository showtimeRepository;
    private final AuditoriumSeatRepository auditoriumSeatRepository;
    private final ShowtimeSeatInventoryRepository inventoryRepository;
    private final SeatHoldRepository seatHoldRepository;
    private final SeatHoldItemRepository seatHoldItemRepository;
    private final HoldIdempotencyRecordRepository idempotencyRepository;
    private final BookingRepository bookingRepository;
    private final AppProperties appProperties;
    private final EntityManager entityManager;
    private final TransactionTemplate writeTxTemplate;
    private final Clock clock;
    private final ZoneId businessZoneId;

    public HoldService(
        UserRepository userRepository,
        ShowtimeRepository showtimeRepository,
        AuditoriumSeatRepository auditoriumSeatRepository,
        ShowtimeSeatInventoryRepository inventoryRepository,
        SeatHoldRepository seatHoldRepository,
        SeatHoldItemRepository seatHoldItemRepository,
        HoldIdempotencyRecordRepository idempotencyRepository,
        BookingRepository bookingRepository,
        AppProperties appProperties,
        EntityManager entityManager,
        PlatformTransactionManager transactionManager,
        Clock clock,
        ZoneId businessZoneId
    ) {
        this.userRepository = userRepository;
        this.showtimeRepository = showtimeRepository;
        this.auditoriumSeatRepository = auditoriumSeatRepository;
        this.inventoryRepository = inventoryRepository;
        this.seatHoldRepository = seatHoldRepository;
        this.seatHoldItemRepository = seatHoldItemRepository;
        this.idempotencyRepository = idempotencyRepository;
        this.bookingRepository = bookingRepository;
        this.appProperties = appProperties;
        this.entityManager = entityManager;
        this.clock = clock;
        this.businessZoneId = businessZoneId;

        TransactionTemplate template = new TransactionTemplate(transactionManager);
        template.setPropagationBehavior(TransactionDefinition.PROPAGATION_REQUIRES_NEW);
        this.writeTxTemplate = template;
    }

    public CreateHoldResult createHold(
        String customerPublicId,
        String rawShowtimePublicId,
        String rawIdempotencyKey,
        CreateSeatHoldRequest request
    ) {
        String showtimePublicId = normalizeShowtimeId(rawShowtimePublicId);
        String idempotencyKey = normalizeIdempotencyKey(rawIdempotencyKey);
        List<String> canonicalSeatIds = validateAndCanonicalizeSeatIds(request);
        String requestHash = computeRequestHash(showtimePublicId, canonicalSeatIds);

        RuntimeException lastContention = null;
        for (int attempt = 1; attempt <= MAX_CONTENTION_ATTEMPTS; attempt++) {
            try {
                return writeTxTemplate.execute(status ->
                    executeCreateHold(
                        customerPublicId,
                        showtimePublicId,
                        idempotencyKey,
                        canonicalSeatIds,
                        requestHash
                    )
                );
            } catch (RetryableHoldRaceException | PessimisticLockingFailureException ex) {
                lastContention = ex;
            }
        }

        throw new ReservationContentionException(
            "Seat reservation timed out waiting for concurrent updates. Please try again.",
            lastContention
        );
    }

    @Transactional(readOnly = true)
    public SeatHoldResponse getHold(String customerPublicId, String rawHoldPublicId) {
        String holdPublicId = trimToEmpty(rawHoldPublicId);
        if (holdPublicId.isEmpty()) {
            throw new ResourceNotFoundException("Seat hold was not found.");
        }

        SeatHoldEntity hold = seatHoldRepository.findDetailedByPublicId(holdPublicId)
            .filter(candidate -> candidate.getUser().getPublicId().equals(customerPublicId))
            .orElseThrow(() -> new ResourceNotFoundException("Seat hold '%s' was not found.".formatted(holdPublicId)));

        List<SeatHoldItemEntity> items = seatHoldItemRepository.findDetailedByHoldIdOrderByRowAndSeat(hold.getId());
        return toResponse(hold, items, clock.instant());
    }

    public SeatHoldResponse releaseHold(String customerPublicId, String rawHoldPublicId) {
        String holdPublicId = trimToEmpty(rawHoldPublicId);
        if (holdPublicId.isEmpty()) {
            throw new ResourceNotFoundException("Seat hold was not found.");
        }

        RuntimeException lastContention = null;
        for (int attempt = 1; attempt <= MAX_CONTENTION_ATTEMPTS; attempt++) {
            try {
                return writeTxTemplate.execute(status -> executeReleaseHold(customerPublicId, holdPublicId));
            } catch (PessimisticLockingFailureException ex) {
                lastContention = ex;
            }
        }

        throw new ReservationContentionException(
            "Unable to release seat hold due to temporary contention. Please try again.",
            lastContention
        );
    }

    private CreateHoldResult executeCreateHold(
        String customerPublicId,
        String showtimePublicId,
        String idempotencyKey,
        List<String> canonicalSeatIds,
        String requestHash
    ) {
        applyLocalLockTimeout();

        // Level 1: lock requesting customer row to serialize concurrent mutations by the same account.
        UserEntity customer = userRepository.findByPublicIdForUpdate(customerPublicId)
            .orElseThrow(() -> new ResourceNotFoundException("Authenticated customer account was not found."));

        // Check idempotency record after acquiring Level 1 lock so replays never conflict with themselves.
        Optional<HoldIdempotencyRecordEntity> existingRecord = idempotencyRepository.findDetailedByScope(
            customer.getId(),
            HoldIdempotencyRecordEntity.OPERATION_CREATE_HOLD,
            idempotencyKey
        );
        if (existingRecord.isPresent()) {
            HoldIdempotencyRecordEntity record = existingRecord.get();
            if (!record.getRequestHash().equals(requestHash)) {
                throw new IdempotencyKeyReusedException(
                    "Idempotency-Key was already used for a different hold request payload."
                );
            }
            SeatHoldEntity existingHold = seatHoldRepository.findDetailedByPublicId(record.getHold().getPublicId())
                .orElseThrow(() -> new ResourceNotFoundException("Seat hold referenced by idempotency key was not found."));
            List<SeatHoldItemEntity> items = seatHoldItemRepository.findDetailedByHoldIdOrderByRowAndSeat(existingHold.getId());
            return new CreateHoldResult(toResponse(existingHold, items, clock.instant()), false);
        }

        ShowtimeEntity showtime = showtimeRepository.findDetailedByPublicId(showtimePublicId)
            .orElseThrow(() -> new ResourceNotFoundException("Showtime '%s' was not found.".formatted(showtimePublicId)));

        Instant now = clock.instant();
        validateShowtimeBookable(showtime, now);

        AuditoriumEntity auditorium = showtime.getAuditorium();
        List<AuditoriumSeatEntity> matchedPhysicalSeats = auditoriumSeatRepository.findByAuditoriumIdAndPublicIdInAndActiveTrue(
            auditorium.getId(),
            canonicalSeatIds
        );
        if (matchedPhysicalSeats.size() != canonicalSeatIds.size()) {
            throw new InvalidSeatSelectionException(
                "One or more selected seat IDs do not belong to this screening's auditorium."
            );
        }
        Map<String, AuditoriumSeatEntity> physicalSeatByPublicId = matchedPhysicalSeats.stream()
            .collect(Collectors.toMap(AuditoriumSeatEntity::getPublicId, seat -> seat));

        // Level 2: find & lock candidate holds (this customer's ACTIVE hold or expired ACTIVE holds on requested seats).
        List<Long> candidateHoldIds = seatHoldRepository.findCandidateActiveHoldIdsForCreate(
            showtime.getId(),
            customer.getId(),
            canonicalSeatIds,
            now
        );

        List<SeatHoldEntity> expiredHoldsToReclaim = new ArrayList<>();
        Set<Long> expiredHoldIds = new LinkedHashSet<>();

        if (!candidateHoldIds.isEmpty()) {
            List<SeatHoldEntity> lockedHolds = seatHoldRepository.findAllByIdInOrderByIdAscForUpdate(candidateHoldIds);
            for (SeatHoldEntity candidate : lockedHolds) {
                if (candidate.getStatus() != HoldStatus.ACTIVE) {
                    continue;
                }
                boolean isCustomersOwnHold = candidate.getUser().getId().equals(customer.getId());
                if (candidate.getExpiresAt().isAfter(now)) {
                    if (isCustomersOwnHold) {
                        throw new ActiveHoldExistsException(
                            "You already have an active seat hold for this screening.",
                            new ExistingActiveHoldSummary(
                                candidate.getPublicId(),
                                showtime.getPublicId(),
                                candidate.getExpiresAt()
                            )
                        );
                    }
                    continue;
                }
                expiredHoldsToReclaim.add(candidate);
                expiredHoldIds.add(candidate.getId());
            }
        }

        // Level 3: acquire all needed inventory rows in ONE sorted id-ascending FOR UPDATE pass.
        List<ShowtimeSeatInventoryEntity> lockedInventory = expiredHoldIds.isEmpty()
            ? inventoryRepository.findAllByShowtimeIdAndSeatPublicIdsOrderByIdAscForUpdate(
                showtime.getId(),
                canonicalSeatIds
            )
            : inventoryRepository.findAllForCreateWithExpiredHoldIdsOrderByIdAscForUpdate(
                showtime.getId(),
                canonicalSeatIds,
                expiredHoldIds
            );

        // Release inventory ownership for locked expired holds first in memory.
        for (ShowtimeSeatInventoryEntity inv : lockedInventory) {
            SeatHoldEntity owner = inv.getActiveHold();
            if (inv.getStatus() == SeatInventoryStatus.HELD
                && owner != null
                && expiredHoldIds.contains(owner.getId())) {
                inv.setStatus(SeatInventoryStatus.AVAILABLE);
                inv.setActiveHold(null);
            }
        }

        // Filter the locked inventory rows corresponding to requested seats.
        Map<String, ShowtimeSeatInventoryEntity> requestedInventoryBySeatId = new LinkedHashMap<>();
        for (ShowtimeSeatInventoryEntity inv : lockedInventory) {
            if (inv.getShowtime().getId().equals(showtime.getId())) {
                String seatPublicId = inv.getAuditoriumSeat().getPublicId();
                if (physicalSeatByPublicId.containsKey(seatPublicId)) {
                    requestedInventoryBySeatId.put(seatPublicId, inv);
                }
            }
        }

        if (requestedInventoryBySeatId.size() != canonicalSeatIds.size()) {
            throw new ScreeningNotBookableException(
                "Seat inventory for screening '%s' is incomplete.".formatted(showtime.getPublicId())
            );
        }

        // Sort requested seats in auditorium physical order for deterministic conflict reporting & items.
        List<ShowtimeSeatInventoryEntity> orderedRequestedInventory = requestedInventoryBySeatId.values().stream()
            .sorted(Comparator
                .comparing((ShowtimeSeatInventoryEntity inv) -> inv.getAuditoriumSeat().getRowIndex())
                .thenComparing(inv -> inv.getAuditoriumSeat().getSeatNumber()))
            .toList();

        List<ConflictingSeatDetail> conflicts = new ArrayList<>();
        for (ShowtimeSeatInventoryEntity inv : orderedRequestedInventory) {
            AuditoriumSeatEntity seat = inv.getAuditoriumSeat();
            if (inv.getStatus() == SeatInventoryStatus.BLOCKED) {
                conflicts.add(new ConflictingSeatDetail(seat.getPublicId(), seat.getSeatCode(), "BLOCKED"));
            } else if (inv.getStatus() == SeatInventoryStatus.BOOKED) {
                conflicts.add(new ConflictingSeatDetail(seat.getPublicId(), seat.getSeatCode(), "BOOKED"));
            } else if (inv.getStatus() == SeatInventoryStatus.HELD) {
                SeatHoldEntity activeHold = inv.getActiveHold();
                if (activeHold != null
                    && activeHold.getStatus() == HoldStatus.ACTIVE
                    && activeHold.getExpiresAt().isAfter(now)) {
                    conflicts.add(new ConflictingSeatDetail(seat.getPublicId(), seat.getSeatCode(), "HELD"));
                } else {
                    // An expired hold became stale right around lock acquisition; restart cleanly under strict lock order.
                    throw new RetryableHoldRaceException("Detected newly expired hold during seat locking; retrying.");
                }
            }
        }

        if (!conflicts.isEmpty()) {
            throw new SeatConflictException(
                "One or more selected seats are no longer available.",
                conflicts
            );
        }

        // Flush expired hold releases and status transitions BEFORE inserting new ACTIVE hold so
        // partial unique index uq_seat_holds_active_user_showtime never collides on user's prior expired hold.
        if (!expiredHoldsToReclaim.isEmpty()) {
            inventoryRepository.saveAll(lockedInventory);
            inventoryRepository.flush();
            for (SeatHoldEntity expiredHold : expiredHoldsToReclaim) {
                expiredHold.markExpired(now);
            }
            seatHoldRepository.saveAll(expiredHoldsToReclaim);
            seatHoldRepository.flush();
        }

        int subtotalInr = 0;
        for (ShowtimeSeatInventoryEntity inv : orderedRequestedInventory) {
            subtotalInr = Math.addExact(subtotalInr, inv.getPriceInr());
        }

        Instant expiresAt = now.plus(appProperties.getHolds().getDuration());
        if (expiresAt.isAfter(showtime.getStartsAt())) {
            expiresAt = showtime.getStartsAt();
        }

        SeatHoldEntity createdHold = seatHoldRepository.saveAndFlush(new SeatHoldEntity(
            "hold-" + UUID.randomUUID(),
            customer,
            showtime,
            HoldStatus.ACTIVE,
            subtotalInr,
            now,
            expiresAt
        ));

        List<SeatHoldItemEntity> createdItems = new ArrayList<>(orderedRequestedInventory.size());
        for (ShowtimeSeatInventoryEntity inv : orderedRequestedInventory) {
            inv.setStatus(SeatInventoryStatus.HELD);
            inv.setActiveHold(createdHold);
            AuditoriumSeatEntity seat = inv.getAuditoriumSeat();
            createdItems.add(new SeatHoldItemEntity(
                createdHold,
                showtime,
                inv,
                seat.getPublicId(),
                seat.getSeatCode(),
                seat.getCategory(),
                inv.getPriceInr(),
                now
            ));
        }

        inventoryRepository.saveAll(orderedRequestedInventory);
        inventoryRepository.flush();
        seatHoldItemRepository.saveAll(createdItems);
        seatHoldItemRepository.flush();

        idempotencyRepository.saveAndFlush(new HoldIdempotencyRecordEntity(
            customer,
            HoldIdempotencyRecordEntity.OPERATION_CREATE_HOLD,
            idempotencyKey,
            showtime.getPublicId(),
            requestHash,
            createdHold,
            now,
            now.plus(IDEMPOTENCY_RECORD_TTL)
        ));

        return new CreateHoldResult(toResponse(createdHold, createdItems, now), true);
    }

    private SeatHoldResponse executeReleaseHold(String customerPublicId, String holdPublicId) {
        applyLocalLockTimeout();

        // Level 2: lock hold row first.
        SeatHoldEntity hold = seatHoldRepository.findByPublicIdForUpdate(holdPublicId)
            .orElseThrow(() -> new ResourceNotFoundException("Seat hold '%s' was not found.".formatted(holdPublicId)));

        if (!hold.getUser().getPublicId().equals(customerPublicId)) {
            throw new ResourceNotFoundException("Seat hold '%s' was not found.".formatted(holdPublicId));
        }

        Instant now = clock.instant();
        if (hold.getStatus() == HoldStatus.CONFIRMED) {
            String bookingId = bookingRepository.findPublicIdByHoldId(hold.getId()).orElse(null);
            throw new HoldAlreadyConfirmedException(
                "Seat hold '%s' has already been confirmed and cannot be released.".formatted(holdPublicId),
                bookingId
            );
        }
        if (hold.getStatus() == HoldStatus.RELEASED) {
            List<SeatHoldItemEntity> items = seatHoldItemRepository.findDetailedByHoldIdOrderByRowAndSeat(hold.getId());
            return toResponse(hold, items, now);
        }

        if (hold.getStatus() == HoldStatus.EXPIRED || !hold.getExpiresAt().isAfter(now)) {
            throw new HoldExpiredException("Seat hold '%s' has already expired.".formatted(holdPublicId));
        }

        // Level 3: lock inventory rows belonging to this hold in ascending PK order.
        List<ShowtimeSeatInventoryEntity> heldInventory =
            inventoryRepository.findAllByActiveHoldIdInOrderByIdAscForUpdate(List.of(hold.getId()));

        for (ShowtimeSeatInventoryEntity inv : heldInventory) {
            if (inv.getStatus() == SeatInventoryStatus.HELD
                && inv.getActiveHold() != null
                && inv.getActiveHold().getId().equals(hold.getId())) {
                inv.setStatus(SeatInventoryStatus.AVAILABLE);
                inv.setActiveHold(null);
            }
        }
        inventoryRepository.saveAll(heldInventory);
        inventoryRepository.flush();

        hold.markReleased(now);
        seatHoldRepository.saveAndFlush(hold);

        List<SeatHoldItemEntity> items = seatHoldItemRepository.findDetailedByHoldIdOrderByRowAndSeat(hold.getId());
        return toResponse(hold, items, now);
    }

    private void validateShowtimeBookable(ShowtimeEntity showtime, Instant now) {
        if (showtime.getMovie().getReleaseStatus() != ReleaseStatus.NOW_SHOWING) {
            throw new ScreeningNotBookableException(
                "Screening '%s' is not open for booking because the film is not currently showing."
                    .formatted(showtime.getPublicId())
            );
        }
        if (!showtime.getStartsAt().isAfter(now)) {
            throw new ScreeningNotBookableException(
                "Screening '%s' has already started or elapsed.".formatted(showtime.getPublicId())
            );
        }
        if (showtime.getAvailabilityStatus() == ShowtimeAvailability.SOLD_OUT) {
            throw new ScreeningNotBookableException(
                "Screening '%s' is currently sold out.".formatted(showtime.getPublicId())
            );
        }
        long expectedActiveSeats = auditoriumSeatRepository.countByAuditoriumIdAndActiveTrue(
            showtime.getAuditorium().getId()
        );
        long totalInventory = inventoryRepository.countByShowtimeId(showtime.getId());
        long activeInventory = inventoryRepository.countActiveSeatInventoryByShowtimeId(showtime.getId());
        if (expectedActiveSeats <= 0 || totalInventory != expectedActiveSeats || activeInventory != expectedActiveSeats) {
            throw new ScreeningNotBookableException(
                "Seat inventory has not been completely initialized for screening '%s'."
                    .formatted(showtime.getPublicId())
            );
        }
    }

    private void applyLocalLockTimeout() {
        entityManager.createNativeQuery("SELECT set_config('lock_timeout', :timeoutMs, true)")
            .setParameter("timeoutMs", appProperties.getHolds().getLockTimeoutMs() + "ms")
            .getSingleResult();
    }

    private String normalizeShowtimeId(String rawShowtimePublicId) {
        String showtimePublicId = trimToEmpty(rawShowtimePublicId);
        if (showtimePublicId.isEmpty()) {
            throw new ResourceNotFoundException("Showtime was not found.");
        }
        return showtimePublicId;
    }

    private String normalizeIdempotencyKey(String rawKey) {
        String key = trimToEmpty(rawKey);
        if (key.isEmpty()) {
            throw new InvalidIdempotencyKeyException("A non-blank Idempotency-Key header is required.");
        }
        if (key.length() > MAX_IDEMPOTENCY_KEY_LENGTH) {
            throw new InvalidIdempotencyKeyException(
                "Idempotency-Key must not exceed %d characters.".formatted(MAX_IDEMPOTENCY_KEY_LENGTH)
            );
        }
        return key;
    }

    private List<String> validateAndCanonicalizeSeatIds(CreateSeatHoldRequest request) {
        if (request == null || request.seatIds() == null || request.seatIds().isEmpty()) {
            throw new InvalidSeatSelectionException("Select at least 1 seat to place a hold.");
        }
        if (request.seatIds().size() > MAX_SEATS_PER_HOLD) {
            throw new InvalidSeatSelectionException(
                "You can hold at most %d seats per request.".formatted(MAX_SEATS_PER_HOLD)
            );
        }

        Set<String> uniqueSeats = new LinkedHashSet<>();
        for (String rawSeatId : request.seatIds()) {
            String trimmed = trimToEmpty(rawSeatId);
            if (trimmed.isEmpty()) {
                throw new InvalidSeatSelectionException("Seat IDs must not be blank.");
            }
            if (!uniqueSeats.add(trimmed)) {
                throw new InvalidSeatSelectionException("Duplicate seat selection is not allowed: " + trimmed);
            }
        }

        return uniqueSeats.stream().sorted().toList();
    }

    private String computeRequestHash(String showtimePublicId, List<String> canonicalSeatIds) {
        try {
            MessageDigest digest = MessageDigest.getInstance("SHA-256");
            String canonical = showtimePublicId + "\n" + String.join(",", canonicalSeatIds);
            byte[] hash = digest.digest(canonical.getBytes(StandardCharsets.UTF_8));
            return HexFormat.of().formatHex(hash);
        } catch (NoSuchAlgorithmException ex) {
            throw new IllegalStateException("SHA-256 algorithm unavailable.", ex);
        }
    }

    private SeatHoldResponse toResponse(
        SeatHoldEntity hold,
        List<SeatHoldItemEntity> items,
        Instant now
    ) {
        HoldStatus effectiveStatus = resolveEffectiveHoldStatus(hold, now);
        long remainingSeconds = effectiveStatus == HoldStatus.ACTIVE
            ? Math.max(0L, Duration.between(now, hold.getExpiresAt()).getSeconds())
            : 0L;

        ShowtimeEntity showtime = hold.getShowtime();
        MovieEntity movie = showtime.getMovie();
        CinemaEntity cinema = showtime.getCinema();
        AuditoriumEntity auditorium = showtime.getAuditorium();
        ZonedDateTime istStart = CinemaTime.toBusinessDateTime(showtime.getStartsAt(), businessZoneId);

        List<SeatHoldItemResponse> seatResponses = items.stream()
            .map(item -> new SeatHoldItemResponse(
                item.getSeatPublicId(),
                item.getSeatCode(),
                item.getCategory(),
                item.getPriceInr()
            ))
            .toList();

        String bookingId = effectiveStatus == HoldStatus.CONFIRMED
            ? bookingRepository.findPublicIdByHoldId(hold.getId()).orElse(null)
            : null;

        return new SeatHoldResponse(
            hold.getPublicId(),
            showtime.getPublicId(),
            effectiveStatus,
            hold.getCreatedAt(),
            hold.getExpiresAt(),
            hold.getReleasedAt(),
            now,
            remainingSeconds,
            seatResponses.size(),
            hold.getTicketSubtotalInr(),
            seatResponses,
            movie.getSlug(),
            movie.getTitle(),
            cinema.getSlug(),
            cinema.getName(),
            auditorium.getName(),
            istStart.toLocalDate(),
            istStart.toLocalTime(),
            showtime.getStartsAt(),
            showtime.getFormat(),
            showtime.getLanguage(),
            bookingId
        );
    }

    private static HoldStatus resolveEffectiveHoldStatus(SeatHoldEntity hold, Instant now) {
        if (hold.getStatus() == HoldStatus.ACTIVE && !hold.getExpiresAt().isAfter(now)) {
            return HoldStatus.EXPIRED;
        }
        return hold.getStatus();
    }

    private static String trimToEmpty(String value) {
        return value == null ? "" : value.trim();
    }
}
