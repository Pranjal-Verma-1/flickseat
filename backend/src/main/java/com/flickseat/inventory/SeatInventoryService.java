package com.flickseat.inventory;

import com.flickseat.catalog.MovieEntity;
import com.flickseat.catalog.ReleaseStatus;
import com.flickseat.cinema.AuditoriumEntity;
import com.flickseat.cinema.AuditoriumSeatEntity;
import com.flickseat.cinema.AuditoriumSeatRepository;
import com.flickseat.cinema.CinemaEntity;
import com.flickseat.cinema.SeatCategory;
import com.flickseat.common.error.ResourceNotFoundException;
import com.flickseat.common.time.CinemaTime;
import com.flickseat.hold.HoldStatus;
import com.flickseat.hold.SeatHoldEntity;
import com.flickseat.inventory.SeatInventoryDtos.SeatCategorySummary;
import com.flickseat.inventory.SeatInventoryDtos.SeatInventoryItemResponse;
import com.flickseat.inventory.SeatInventoryDtos.SeatMapAuditoriumRef;
import com.flickseat.inventory.SeatInventoryDtos.SeatMapResponse;
import com.flickseat.showtime.ShowtimeAvailability;
import com.flickseat.showtime.ShowtimeDtos.ShowtimeCinemaRef;
import com.flickseat.showtime.ShowtimeDtos.ShowtimeMovieRef;
import com.flickseat.showtime.ShowtimeEntity;
import com.flickseat.showtime.ShowtimeRepository;
import java.time.Clock;
import java.time.Instant;
import java.time.ZonedDateTime;
import java.time.ZoneId;
import java.time.format.DateTimeFormatter;
import java.util.ArrayList;
import java.util.EnumMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * Strictly read-only public query service for authoritative screening seat maps.
 * Never performs lazy inventory creation or writes on GET requests.
 */
@Service
@Transactional(readOnly = true)
public class SeatInventoryService {

    private static final DateTimeFormatter TIME_24_FORMAT = DateTimeFormatter.ofPattern("HH:mm", Locale.ENGLISH);
    private static final DateTimeFormatter TIME_LABEL_FORMAT = DateTimeFormatter.ofPattern("h:mm a", Locale.ENGLISH);

    private final ShowtimeRepository showtimeRepository;
    private final AuditoriumSeatRepository auditoriumSeatRepository;
    private final ShowtimeSeatInventoryRepository inventoryRepository;
    private final Clock clock;
    private final ZoneId businessZoneId;

    public SeatInventoryService(
        ShowtimeRepository showtimeRepository,
        AuditoriumSeatRepository auditoriumSeatRepository,
        ShowtimeSeatInventoryRepository inventoryRepository,
        Clock clock,
        ZoneId businessZoneId
    ) {
        this.showtimeRepository = showtimeRepository;
        this.auditoriumSeatRepository = auditoriumSeatRepository;
        this.inventoryRepository = inventoryRepository;
        this.clock = clock;
        this.businessZoneId = businessZoneId;
    }

    public SeatMapResponse getSeatMapByShowtimePublicId(String rawShowtimePublicId) {
        String publicId = rawShowtimePublicId != null ? rawShowtimePublicId.trim() : "";
        if (publicId.isEmpty()) {
            throw new ResourceNotFoundException("Showtime was not found.");
        }

        ShowtimeEntity showtime = showtimeRepository.findDetailedByPublicId(publicId)
            .filter(show -> show.getMovie().getReleaseStatus() == ReleaseStatus.NOW_SHOWING)
            .orElseThrow(() -> new ResourceNotFoundException("Showtime '%s' was not found.".formatted(publicId)));

        AuditoriumEntity auditorium = showtime.getAuditorium();
        long expectedActiveSeats = auditoriumSeatRepository.countByAuditoriumIdAndActiveTrue(auditorium.getId());
        if (expectedActiveSeats <= 0) {
            throw new SeatInventoryUnavailableException(
                "Seat inventory has not been initialized for screening '%s'.".formatted(publicId)
            );
        }

        List<ShowtimeSeatInventoryEntity> rows =
            inventoryRepository.findDetailedByShowtimeIdOrderByRowAndSeat(showtime.getId());

        if (rows.isEmpty()) {
            throw new SeatInventoryUnavailableException(
                "Seat inventory has not been initialized for screening '%s'.".formatted(publicId)
            );
        }

        long activeRowCount = rows.stream()
            .filter(inv -> inv.getAuditoriumSeat().isActive())
            .count();

        if (rows.size() != expectedActiveSeats || activeRowCount != expectedActiveSeats) {
            throw new SeatInventoryUnavailableException(
                "Seat inventory for screening '%s' is incomplete (%d of %d active physical seats present)."
                    .formatted(publicId, activeRowCount, expectedActiveSeats)
            );
        }

        Instant now = clock.instant();
        int availableCount = 0;
        int blockedCount = 0;
        int heldCount = 0;
        int bookedCount = 0;
        Integer minAvailablePrice = null;
        for (ShowtimeSeatInventoryEntity row : rows) {
            SeatInventoryStatus effectiveStatus = resolveEffectiveStatus(row, now);
            if (effectiveStatus == SeatInventoryStatus.AVAILABLE) {
                availableCount++;
                if (minAvailablePrice == null || row.getPriceInr() < minAvailablePrice) {
                    minAvailablePrice = row.getPriceInr();
                }
            } else if (effectiveStatus == SeatInventoryStatus.HELD) {
                heldCount++;
            } else if (effectiveStatus == SeatInventoryStatus.BOOKED) {
                bookedCount++;
            } else {
                blockedCount++;
            }
        }

        boolean elapsed = !showtime.getStartsAt().isAfter(now);
        boolean bookable = showtime.getMovie().getReleaseStatus() == ReleaseStatus.NOW_SHOWING
            && !elapsed
            && showtime.getAvailabilityStatus() != ShowtimeAvailability.SOLD_OUT
            && availableCount > 0;
        Integer startingAvailablePriceInr = bookable ? minAvailablePrice : null;

        Integer aisleAfterSeat = auditorium.getAisleAfterSeat();
        Map<SeatCategory, CategoryAccumulator> categoryStats = new EnumMap<>(SeatCategory.class);
        List<SeatInventoryItemResponse> seatItems = new ArrayList<>(rows.size());

        for (ShowtimeSeatInventoryEntity inv : rows) {
            AuditoriumSeatEntity physical = inv.getAuditoriumSeat();
            SeatInventoryStatus effectiveStatus = resolveEffectiveStatus(inv, now);
            boolean seatSelectable = bookable && effectiveStatus == SeatInventoryStatus.AVAILABLE;
            boolean aisleAfter = aisleAfterSeat != null && aisleAfterSeat > 0
                && physical.getSeatNumber().intValue() == aisleAfterSeat.intValue();

            seatItems.add(new SeatInventoryItemResponse(
                physical.getPublicId(),
                physical.getSeatCode(),
                physical.getRowLabel(),
                physical.getRowIndex(),
                physical.getSeatNumber(),
                aisleAfter,
                physical.getCategory(),
                physical.getPriceSurchargeInr(),
                inv.getPriceInr(),
                physical.isAccessible(),
                effectiveStatus,
                seatSelectable
            ));

            CategoryAccumulator acc = categoryStats.computeIfAbsent(
                physical.getCategory(),
                ignored -> new CategoryAccumulator(physical.getPriceSurchargeInr(), inv.getPriceInr())
            );
            acc.record(inv.getPriceInr(), effectiveStatus == SeatInventoryStatus.AVAILABLE);
        }

        List<SeatCategorySummary> categoryPricing = new ArrayList<>();
        for (SeatCategory category : SeatCategory.values()) {
            CategoryAccumulator acc = categoryStats.get(category);
            if (acc != null) {
                categoryPricing.add(new SeatCategorySummary(
                    category,
                    category.getDisplayLabel(),
                    acc.surchargeInr,
                    acc.minPriceInr,
                    acc.totalCount,
                    acc.availableCount
                ));
            }
        }

        MovieEntity movie = showtime.getMovie();
        CinemaEntity cinema = showtime.getCinema();
        ZonedDateTime istStart = CinemaTime.toBusinessDateTime(showtime.getStartsAt(), businessZoneId);

        return new SeatMapResponse(
            showtime.getPublicId(),
            new ShowtimeMovieRef(
                movie.getPublicId(),
                movie.getSlug(),
                movie.getTitle(),
                movie.getAgeRating(),
                movie.getDurationMinutes(),
                movie.getLanguage(),
                movie.getPosterPath(),
                movie.getReleaseStatus()
            ),
            new ShowtimeCinemaRef(
                cinema.getPublicId(),
                cinema.getShortCode(),
                cinema.getSlug(),
                cinema.getName(),
                cinema.getArea()
            ),
            new SeatMapAuditoriumRef(
                auditorium.getCode(),
                auditorium.getName(),
                auditorium.getTotalRows(),
                auditorium.getSeatsPerRow(),
                auditorium.getAisleAfterSeat()
            ),
            showtime.getStartsAt(),
            showtime.getEndsAt(),
            istStart.toLocalDate(),
            istStart.format(TIME_24_FORMAT),
            istStart.format(TIME_LABEL_FORMAT),
            businessZoneId.getId(),
            showtime.getFormat(),
            showtime.getLanguage(),
            showtime.getAvailabilityStatus(),
            elapsed,
            bookable,
            showtime.getBasePriceInr(),
            rows.size(),
            availableCount,
            blockedCount,
            heldCount,
            bookedCount,
            startingAvailablePriceInr,
            categoryPricing,
            seatItems
        );
    }

    public static SeatInventoryStatus resolveEffectiveStatus(
        ShowtimeSeatInventoryEntity inv,
        Instant now
    ) {
        if (inv.getStatus() == SeatInventoryStatus.BOOKED) {
            return SeatInventoryStatus.BOOKED;
        }
        if (inv.getStatus() == SeatInventoryStatus.BLOCKED) {
            return SeatInventoryStatus.BLOCKED;
        }
        if (inv.getStatus() == SeatInventoryStatus.HELD) {
            SeatHoldEntity activeHold = inv.getActiveHold();
            if (activeHold != null
                && activeHold.getStatus() == HoldStatus.ACTIVE
                && activeHold.getExpiresAt().isAfter(now)) {
                return SeatInventoryStatus.HELD;
            }
            return SeatInventoryStatus.AVAILABLE;
        }
        return SeatInventoryStatus.AVAILABLE;
    }

    private static final class CategoryAccumulator {
        private final int surchargeInr;
        private int minPriceInr;
        private int totalCount;
        private int availableCount;

        private CategoryAccumulator(int surchargeInr, int initialPriceInr) {
            this.surchargeInr = surchargeInr;
            this.minPriceInr = initialPriceInr;
        }

        private void record(int priceInr, boolean available) {
            if (priceInr < this.minPriceInr) {
                this.minPriceInr = priceInr;
            }
            this.totalCount++;
            if (available) {
                this.availableCount++;
            }
        }
    }
}
