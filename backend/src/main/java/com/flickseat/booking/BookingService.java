package com.flickseat.booking;

import com.flickseat.auth.UserEntity;
import com.flickseat.auth.UserRepository;
import com.flickseat.booking.BookingDtos.BookingListResponse;
import com.flickseat.booking.BookingDtos.BookingResponse;
import com.flickseat.booking.BookingDtos.BookingSeatItemResponse;
import com.flickseat.booking.BookingDtos.ConfirmBookingRequest;
import com.flickseat.catalog.MovieEntity;
import com.flickseat.catalog.ReleaseStatus;
import com.flickseat.cinema.AuditoriumEntity;
import com.flickseat.cinema.CinemaEntity;
import com.flickseat.common.error.InvalidQueryParameterException;
import com.flickseat.common.error.ResourceNotFoundException;
import com.flickseat.common.time.CinemaTime;
import com.flickseat.config.AppProperties;
import com.flickseat.hold.HoldAlreadyConfirmedException;
import com.flickseat.hold.HoldExpiredException;
import com.flickseat.hold.HoldNotActiveException;
import com.flickseat.hold.HoldStateInconsistentException;
import com.flickseat.hold.HoldStatus;
import com.flickseat.hold.IdempotencyKeyReusedException;
import com.flickseat.hold.InvalidIdempotencyKeyException;
import com.flickseat.hold.ReservationContentionException;
import com.flickseat.hold.ScreeningNotBookableException;
import com.flickseat.hold.SeatHoldEntity;
import com.flickseat.hold.SeatHoldItemEntity;
import com.flickseat.hold.SeatHoldItemRepository;
import com.flickseat.hold.SeatHoldRepository;
import com.flickseat.inventory.SeatInventoryStatus;
import com.flickseat.inventory.ShowtimeSeatInventoryEntity;
import com.flickseat.inventory.ShowtimeSeatInventoryRepository;
import com.flickseat.showtime.ShowtimeAvailability;
import com.flickseat.showtime.ShowtimeEntity;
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
import java.util.HexFormat;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;
import java.util.stream.Collectors;
import org.springframework.dao.PessimisticLockingFailureException;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Pageable;
import org.springframework.data.domain.Sort;
import org.springframework.stereotype.Service;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.TransactionDefinition;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.transaction.support.TransactionTemplate;

/**
 * Transactional booking confirmation and owner-scoped booking history service.
 *
 * <p>Preserves FlickSeat's strict global lock hierarchy across every write path:
 * <ol>
 *   <li>{@code users} row for the requesting customer</li>
 *   <li>{@code seat_holds} row via {@code FOR UPDATE}</li>
 *   <li>{@code showtime_seat_inventory} rows in ascending {@code id} order ({@code FOR UPDATE OF inv})</li>
 * </ol>
 */
@Service
public class BookingService {

    public static final String DEMO_NOTICE =
        "Demo booking confirmation only — no real payment was captured.";

    private static final int MAX_IDEMPOTENCY_KEY_LENGTH = 128;
    private static final int MAX_SEATS_PER_BOOKING = 6;
    private static final int MAX_CONTENTION_ATTEMPTS = 3;
    private static final int MAX_PAGE_SIZE = 50;
    private static final Duration IDEMPOTENCY_RECORD_TTL = Duration.ofHours(24);

    public record ConfirmBookingResult(BookingResponse booking, boolean created) {
    }

    private final UserRepository userRepository;
    private final SeatHoldRepository seatHoldRepository;
    private final SeatHoldItemRepository seatHoldItemRepository;
    private final ShowtimeSeatInventoryRepository inventoryRepository;
    private final BookingRepository bookingRepository;
    private final BookingItemRepository bookingItemRepository;
    private final BookingIdempotencyRecordRepository idempotencyRepository;
    private final AppProperties appProperties;
    private final EntityManager entityManager;
    private final TransactionTemplate writeTxTemplate;
    private final Clock clock;
    private final ZoneId businessZoneId;

    public BookingService(
        UserRepository userRepository,
        SeatHoldRepository seatHoldRepository,
        SeatHoldItemRepository seatHoldItemRepository,
        ShowtimeSeatInventoryRepository inventoryRepository,
        BookingRepository bookingRepository,
        BookingItemRepository bookingItemRepository,
        BookingIdempotencyRecordRepository idempotencyRepository,
        AppProperties appProperties,
        EntityManager entityManager,
        PlatformTransactionManager transactionManager,
        Clock clock,
        ZoneId businessZoneId
    ) {
        this.userRepository = userRepository;
        this.seatHoldRepository = seatHoldRepository;
        this.seatHoldItemRepository = seatHoldItemRepository;
        this.inventoryRepository = inventoryRepository;
        this.bookingRepository = bookingRepository;
        this.bookingItemRepository = bookingItemRepository;
        this.idempotencyRepository = idempotencyRepository;
        this.appProperties = appProperties;
        this.entityManager = entityManager;
        this.clock = clock;
        this.businessZoneId = businessZoneId;

        TransactionTemplate template = new TransactionTemplate(transactionManager);
        template.setPropagationBehavior(TransactionDefinition.PROPAGATION_REQUIRES_NEW);
        this.writeTxTemplate = template;
    }

    public ConfirmBookingResult confirmHold(
        String customerPublicId,
        String rawHoldPublicId,
        String rawIdempotencyKey,
        ConfirmBookingRequest request
    ) {
        String holdPublicId = trimToEmpty(rawHoldPublicId);
        if (holdPublicId.isEmpty()) {
            throw new ResourceNotFoundException("Seat hold was not found.");
        }
        String idempotencyKey = normalizeIdempotencyKey(rawIdempotencyKey);
        String requestHash = computeConfirmRequestHash(holdPublicId, request);

        RuntimeException lastContention = null;
        for (int attempt = 1; attempt <= MAX_CONTENTION_ATTEMPTS; attempt++) {
            try {
                return writeTxTemplate.execute(status ->
                    executeConfirmHold(customerPublicId, holdPublicId, idempotencyKey, requestHash)
                );
            } catch (PessimisticLockingFailureException ex) {
                lastContention = ex;
            }
        }

        throw new ReservationContentionException(
            "Booking confirmation timed out waiting for concurrent updates. Please try again.",
            lastContention
        );
    }

    @Transactional(readOnly = true)
    public BookingListResponse listBookings(
        String customerPublicId,
        int page,
        int size,
        String rawHoldPublicId
    ) {
        if (page < 0) {
            throw new InvalidQueryParameterException("page", "Page index must be 0 or greater.");
        }
        if (size < 1 || size > MAX_PAGE_SIZE) {
            throw new InvalidQueryParameterException(
                "size",
                "Page size must be between 1 and %d.".formatted(MAX_PAGE_SIZE)
            );
        }

        String holdFilter = trimToEmpty(rawHoldPublicId);
        Pageable pageable = PageRequest.of(
            page,
            size,
            Sort.by(Sort.Order.desc("confirmedAt"), Sort.Order.desc("id"))
        );

        Page<BookingEntity> bookingPage = holdFilter.isEmpty()
            ? bookingRepository.findPageByUserPublicId(customerPublicId, pageable)
            : bookingRepository.findPageByUserPublicIdAndHoldPublicId(customerPublicId, holdFilter, pageable);

        List<BookingEntity> entities = bookingPage.getContent();
        if (entities.isEmpty()) {
            return new BookingListResponse(
                List.of(),
                bookingPage.getNumber(),
                bookingPage.getSize(),
                bookingPage.getTotalElements(),
                bookingPage.getTotalPages(),
                bookingPage.hasNext(),
                bookingPage.hasPrevious()
            );
        }

        List<Long> bookingIds = entities.stream().map(BookingEntity::getId).toList();
        Map<Long, List<BookingItemEntity>> itemsByBookingId = bookingItemRepository
            .findDetailedByBookingIdsOrderByRowAndSeat(bookingIds)
            .stream()
            .collect(Collectors.groupingBy(item -> item.getBooking().getId(), LinkedHashMap::new, Collectors.toList()));

        List<BookingResponse> items = entities.stream()
            .map(b -> toResponse(b, itemsByBookingId.getOrDefault(b.getId(), List.of())))
            .toList();

        return new BookingListResponse(
            items,
            bookingPage.getNumber(),
            bookingPage.getSize(),
            bookingPage.getTotalElements(),
            bookingPage.getTotalPages(),
            bookingPage.hasNext(),
            bookingPage.hasPrevious()
        );
    }

    @Transactional(readOnly = true)
    public BookingResponse getBooking(String customerPublicId, String rawBookingPublicId) {
        String bookingPublicId = trimToEmpty(rawBookingPublicId);
        if (bookingPublicId.isEmpty()) {
            throw new ResourceNotFoundException("Booking was not found.");
        }

        BookingEntity booking = bookingRepository.findDetailedByPublicIdAndUserPublicId(bookingPublicId, customerPublicId)
            .orElseThrow(() -> new ResourceNotFoundException("Booking '%s' was not found.".formatted(bookingPublicId)));

        List<BookingItemEntity> items = bookingItemRepository.findDetailedByBookingIdOrderByRowAndSeat(booking.getId());
        return toResponse(booking, items);
    }

    private ConfirmBookingResult executeConfirmHold(
        String customerPublicId,
        String holdPublicId,
        String idempotencyKey,
        String requestHash
    ) {
        applyLocalLockTimeout();

        // Level 1: lock customer row to serialize concurrent mutations from the same account.
        UserEntity customer = userRepository.findByPublicIdForUpdate(customerPublicId)
            .orElseThrow(() -> new ResourceNotFoundException("Authenticated customer account was not found."));

        // Check confirmation idempotency before acquiring hold/inventory locks.
        Optional<BookingIdempotencyRecordEntity> existingRecord = idempotencyRepository.findDetailedByScope(
            customer.getId(),
            BookingIdempotencyRecordEntity.OPERATION_CONFIRM_HOLD,
            idempotencyKey
        );
        if (existingRecord.isPresent()) {
            BookingIdempotencyRecordEntity rec = existingRecord.get();
            if (!rec.getRequestHash().equals(requestHash)) {
                throw new IdempotencyKeyReusedException(
                    "Idempotency-Key was already used for a different booking confirmation request."
                );
            }
            BookingEntity booking = rec.getBooking();
            List<BookingItemEntity> items = bookingItemRepository.findDetailedByBookingIdOrderByRowAndSeat(booking.getId());
            return new ConfirmBookingResult(toResponse(booking, items), false);
        }

        // Level 2: lock source seat hold row.
        SeatHoldEntity hold = seatHoldRepository.findByPublicIdForUpdate(holdPublicId)
            .orElseThrow(() -> new ResourceNotFoundException("Seat hold '%s' was not found.".formatted(holdPublicId)));

        if (!hold.getUser().getPublicId().equals(customerPublicId)) {
            throw new ResourceNotFoundException("Seat hold '%s' was not found.".formatted(holdPublicId));
        }

        Instant now = clock.instant();
        if (hold.getStatus() == HoldStatus.CONFIRMED) {
            String existingBookingId = bookingRepository.findPublicIdByHoldId(hold.getId()).orElse(null);
            throw new HoldAlreadyConfirmedException(
                "Seat hold '%s' has already been confirmed.".formatted(holdPublicId),
                existingBookingId
            );
        }
        if (hold.getStatus() == HoldStatus.RELEASED) {
            throw new HoldNotActiveException(
                "Seat hold '%s' has already been released.".formatted(holdPublicId),
                HoldStatus.RELEASED
            );
        }
        if (hold.getStatus() == HoldStatus.EXPIRED || !hold.getExpiresAt().isAfter(now)) {
            throw new HoldExpiredException(
                "Seat hold '%s' has expired and can no longer be confirmed.".formatted(holdPublicId)
            );
        }

        ShowtimeEntity showtime = hold.getShowtime();
        MovieEntity movie = showtime.getMovie();
        CinemaEntity cinema = showtime.getCinema();
        AuditoriumEntity auditorium = showtime.getAuditorium();

        if (movie.getReleaseStatus() != ReleaseStatus.NOW_SHOWING
            || !showtime.getStartsAt().isAfter(now)
            || showtime.getAvailabilityStatus() == ShowtimeAvailability.SOLD_OUT) {
            throw new ScreeningNotBookableException(
                "Screening '%s' is no longer open for booking confirmation.".formatted(showtime.getPublicId())
            );
        }

        List<SeatHoldItemEntity> holdItems = seatHoldItemRepository.findDetailedByHoldIdOrderByRowAndSeat(hold.getId());
        if (holdItems.isEmpty() || holdItems.size() > MAX_SEATS_PER_BOOKING) {
            throw new HoldStateInconsistentException(
                "Seat hold '%s' has an invalid seat count (%d).".formatted(holdPublicId, holdItems.size())
            );
        }

        int computedSubtotal = 0;
        List<Long> inventoryIds = new ArrayList<>(holdItems.size());
        for (SeatHoldItemEntity item : holdItems) {
            if (!item.getHold().getId().equals(hold.getId())
                || !item.getShowtime().getId().equals(showtime.getId())) {
                throw new HoldStateInconsistentException(
                    "Seat hold item ownership does not match hold '%s'.".formatted(holdPublicId)
                );
            }
            computedSubtotal = Math.addExact(computedSubtotal, item.getPriceInr());
            inventoryIds.add(item.getInventory().getId());
        }

        if (computedSubtotal != hold.getTicketSubtotalInr()) {
            throw new HoldStateInconsistentException(
                "Seat hold '%s' subtotal does not match persisted seat price snapshots.".formatted(holdPublicId)
            );
        }

        // Level 3: lock inventory rows in ascending primary-key order.
        List<ShowtimeSeatInventoryEntity> lockedInventory =
            inventoryRepository.findAllByIdInOrderByIdAscForUpdate(inventoryIds);

        if (lockedInventory.size() != holdItems.size()) {
            throw new HoldStateInconsistentException(
                "Seat inventory rows missing for hold '%s'.".formatted(holdPublicId)
            );
        }

        Map<Long, ShowtimeSeatInventoryEntity> inventoryById = new LinkedHashMap<>(lockedInventory.size());
        for (ShowtimeSeatInventoryEntity inv : lockedInventory) {
            inventoryById.put(inv.getId(), inv);
        }

        for (SeatHoldItemEntity item : holdItems) {
            ShowtimeSeatInventoryEntity inv = inventoryById.get(item.getInventory().getId());
            if (inv == null
                || !inv.getShowtime().getId().equals(showtime.getId())
                || inv.getStatus() != SeatInventoryStatus.HELD
                || inv.getActiveHold() == null
                || !inv.getActiveHold().getId().equals(hold.getId())
                || !inv.getPriceInr().equals(item.getPriceInr())
                || !inv.getAuditoriumSeat().isActive()) {
                throw new HoldStateInconsistentException(
                    "One or more seats in hold '%s' are no longer validly held.".formatted(holdPublicId)
                );
            }
        }

        // Persist booking header and immutable booking items first so the PostgreSQL trigger on
        // showtime_seat_inventory verifies BOOKED ownership against an existing CONFIRMED booking item.
        BookingEntity booking = bookingRepository.saveAndFlush(new BookingEntity(
            "bkg-" + UUID.randomUUID(),
            customer,
            showtime,
            hold,
            BookingStatus.CONFIRMED,
            CheckoutMode.DEMO,
            holdItems.size(),
            computedSubtotal,
            movie.getPublicId(),
            movie.getSlug(),
            movie.getTitle(),
            cinema.getPublicId(),
            cinema.getSlug(),
            cinema.getName(),
            auditorium.getCode(),
            auditorium.getName(),
            showtime.getStartsAt(),
            showtime.getFormat(),
            showtime.getLanguage(),
            now
        ));

        List<BookingItemEntity> bookingItems = new ArrayList<>(holdItems.size());
        for (SeatHoldItemEntity item : holdItems) {
            ShowtimeSeatInventoryEntity inv = inventoryById.get(item.getInventory().getId());
            bookingItems.add(new BookingItemEntity(
                booking,
                showtime,
                inv,
                item.getSeatPublicId(),
                item.getSeatCode(),
                item.getCategory(),
                item.getPriceInr(),
                now
            ));
        }
        List<BookingItemEntity> savedItems = bookingItemRepository.saveAll(bookingItems);
        bookingItemRepository.flush();

        for (ShowtimeSeatInventoryEntity inv : lockedInventory) {
            inv.setStatus(SeatInventoryStatus.BOOKED);
            inv.setActiveHold(null);
        }
        inventoryRepository.saveAll(lockedInventory);
        inventoryRepository.flush();

        hold.markConfirmed(now);
        seatHoldRepository.saveAndFlush(hold);

        idempotencyRepository.saveAndFlush(new BookingIdempotencyRecordEntity(
            customer,
            BookingIdempotencyRecordEntity.OPERATION_CONFIRM_HOLD,
            idempotencyKey,
            hold.getPublicId(),
            requestHash,
            booking,
            now,
            now.plus(IDEMPOTENCY_RECORD_TTL)
        ));

        return new ConfirmBookingResult(toResponse(booking, savedItems), true);
    }

    private void applyLocalLockTimeout() {
        entityManager.createNativeQuery("SELECT set_config('lock_timeout', :timeoutMs, true)")
            .setParameter("timeoutMs", appProperties.getHolds().getLockTimeoutMs() + "ms")
            .getSingleResult();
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

    private String computeConfirmRequestHash(String holdPublicId, ConfirmBookingRequest request) {
        try {
            MessageDigest digest = MessageDigest.getInstance("SHA-256");
            String ackState = request != null && request.acknowledgment() != null
                ? request.acknowledgment().toString()
                : "none";
            String canonical = BookingIdempotencyRecordEntity.OPERATION_CONFIRM_HOLD
                + "\n" + holdPublicId + "\n" + ackState;
            byte[] hash = digest.digest(canonical.getBytes(StandardCharsets.UTF_8));
            return HexFormat.of().formatHex(hash);
        } catch (NoSuchAlgorithmException ex) {
            throw new IllegalStateException("SHA-256 algorithm unavailable.", ex);
        }
    }

    private BookingResponse toResponse(BookingEntity booking, List<BookingItemEntity> items) {
        ZonedDateTime istStart = CinemaTime.toBusinessDateTime(booking.getShowtimeStartsAt(), businessZoneId);
        List<BookingSeatItemResponse> seatResponses = items.stream()
            .map(item -> new BookingSeatItemResponse(
                item.getSeatPublicId(),
                item.getSeatCode(),
                item.getCategory(),
                item.getPriceInr()
            ))
            .toList();

        return new BookingResponse(
            booking.getPublicId(),
            booking.getHold().getPublicId(),
            booking.getShowtime().getPublicId(),
            booking.getStatus(),
            booking.getCheckoutMode(),
            false,
            DEMO_NOTICE,
            booking.getConfirmedAt(),
            booking.getSeatCount(),
            booking.getTicketSubtotalInr(),
            seatResponses,
            booking.getMoviePublicId(),
            booking.getMovieSlug(),
            booking.getMovieTitle(),
            booking.getCinemaPublicId(),
            booking.getCinemaSlug(),
            booking.getCinemaName(),
            booking.getAuditoriumCode(),
            booking.getAuditoriumName(),
            istStart.toLocalDate(),
            istStart.toLocalTime(),
            booking.getShowtimeStartsAt(),
            booking.getScreeningFormat(),
            booking.getScreeningLanguage()
        );
    }

    private static String trimToEmpty(String value) {
        return value == null ? "" : value.trim();
    }
}
