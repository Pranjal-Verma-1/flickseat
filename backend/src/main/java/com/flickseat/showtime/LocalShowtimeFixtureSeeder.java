package com.flickseat.showtime;

import com.flickseat.catalog.MovieEntity;
import com.flickseat.catalog.MovieRepository;
import com.flickseat.catalog.ReleaseStatus;
import com.flickseat.cinema.AuditoriumEntity;
import com.flickseat.cinema.AuditoriumRepository;
import com.flickseat.cinema.CinemaEntity;
import com.flickseat.cinema.CinemaRepository;
import com.flickseat.cinema.PhysicalSeatInitializationService;
import com.flickseat.cinema.SeatCategory;
import com.flickseat.common.util.CatalogParsers;
import com.flickseat.inventory.SeatInventoryInitializationService;
import com.flickseat.inventory.ShowtimeSeatInventoryEntity;
import com.flickseat.inventory.ShowtimeSeatInventoryRepository;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.sql.Timestamp;
import java.time.Clock;
import java.time.DayOfWeek;
import java.time.Instant;
import java.time.LocalDate;
import java.time.LocalTime;
import java.time.ZonedDateTime;
import java.time.ZoneId;
import java.time.format.DateTimeFormatter;
import java.util.EnumMap;
import java.util.List;
import java.util.Map;
import java.util.function.Function;
import java.util.stream.Collectors;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.boot.ApplicationArguments;
import org.springframework.boot.ApplicationRunner;
import org.springframework.context.annotation.Profile;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;

/**
 * Repeatable local-development fixture seeder.
 * Enforces deterministic ordering:
 * Catalog & Auditoriums (Flyway V2/V5) -> Physical seats -> Showtimes -> Showtime inventory.
 *
 * Uses PostgreSQL {@code ON CONFLICT DO NOTHING} across showtimes, physical seats, and inventory
 * so restarts and concurrent startups never overwrite existing records or duplicate fixtures.
 * A {@code @Scheduled} IST midnight top-up ensures continuously running local servers populate
 * newly entering {@code today + 3} dates after midnight.
 */
@Component
@Profile("local")
public class LocalShowtimeFixtureSeeder implements ApplicationRunner {

    private static final Logger log = LoggerFactory.getLogger(LocalShowtimeFixtureSeeder.class);
    private static final DateTimeFormatter COMPACT_DATE = DateTimeFormatter.BASIC_ISO_DATE;
    private static final DateTimeFormatter COMPACT_TIME = DateTimeFormatter.ofPattern("HHmm");

    private static final Map<String, Integer> CINEMA_BASE_PRICE_INR = Map.of(
        "cin-lumiere", 280,
        "cin-metro", 320,
        "cin-arcade", 260
    );

    private static final Map<ScreeningFormat, Integer> FORMAT_UPLIFT_INR = Map.of(
        ScreeningFormat.FORMAT_2D, 0,
        ScreeningFormat.FORMAT_35MM, 40,
        ScreeningFormat.FORMAT_70MM, 60,
        ScreeningFormat.IMAX, 100
    );

    private record SlotTemplate(
        LocalTime localTime,
        boolean preferSpecialty,
        ShowtimeAvailability availability,
        String auditoriumCode
    ) {
    }

    private static final Map<String, List<SlotTemplate>> CINEMA_TEMPLATES = Map.of(
        "cin-lumiere", List.of(
            new SlotTemplate(LocalTime.of(11, 30), true, ShowtimeAvailability.AVAILABLE, "HALL_01"),
            new SlotTemplate(LocalTime.of(16, 15), false, ShowtimeAvailability.FILLING_FAST, "HALL_02"),
            new SlotTemplate(LocalTime.of(20, 0), true, ShowtimeAvailability.AVAILABLE, "HALL_01")
        ),
        "cin-metro", List.of(
            new SlotTemplate(LocalTime.of(13, 45), true, ShowtimeAvailability.AVAILABLE, "SCREEN_A"),
            new SlotTemplate(LocalTime.of(18, 30), false, ShowtimeAvailability.SOLD_OUT, "SCREEN_B"),
            new SlotTemplate(LocalTime.of(21, 45), true, ShowtimeAvailability.FILLING_FAST, "SCREEN_A")
        ),
        "cin-arcade", List.of(
            new SlotTemplate(LocalTime.of(14, 15), true, ShowtimeAvailability.AVAILABLE, "ROOM_1"),
            new SlotTemplate(LocalTime.of(19, 15), false, ShowtimeAvailability.AVAILABLE, "ROOM_1")
        )
    );

    private final MovieRepository movieRepository;
    private final CinemaRepository cinemaRepository;
    private final AuditoriumRepository auditoriumRepository;
    private final ShowtimeRepository showtimeRepository;
    private final ShowtimeSeatInventoryRepository inventoryRepository;
    private final PhysicalSeatInitializationService physicalSeatInitializationService;
    private final SeatInventoryInitializationService seatInventoryInitializationService;
    private final JdbcTemplate jdbcTemplate;
    private final Clock clock;
    private final ZoneId businessZoneId;

    public LocalShowtimeFixtureSeeder(
        MovieRepository movieRepository,
        CinemaRepository cinemaRepository,
        AuditoriumRepository auditoriumRepository,
        ShowtimeRepository showtimeRepository,
        ShowtimeSeatInventoryRepository inventoryRepository,
        PhysicalSeatInitializationService physicalSeatInitializationService,
        SeatInventoryInitializationService seatInventoryInitializationService,
        JdbcTemplate jdbcTemplate,
        Clock clock,
        ZoneId businessZoneId
    ) {
        this.movieRepository = movieRepository;
        this.cinemaRepository = cinemaRepository;
        this.auditoriumRepository = auditoriumRepository;
        this.showtimeRepository = showtimeRepository;
        this.inventoryRepository = inventoryRepository;
        this.physicalSeatInitializationService = physicalSeatInitializationService;
        this.seatInventoryInitializationService = seatInventoryInitializationService;
        this.jdbcTemplate = jdbcTemplate;
        this.clock = clock;
        this.businessZoneId = businessZoneId;
    }

    @Override
    @Transactional
    public void run(ApplicationArguments args) {
        seedFixturesForRollingWindow();
    }

    @Scheduled(cron = "5 0 0 * * *", zone = "Asia/Kolkata")
    @Transactional
    public void topUpAtIstMidnight() {
        seedFixturesForRollingWindow();
    }

    @Transactional
    public void seedFixturesForRollingWindow() {
        // Step 1: Ensure physical seats exist for all persisted auditoriums before showtimes/inventory
        int physicalSeatsInserted = physicalSeatInitializationService.ensurePhysicalSeatsForAllAuditoriums();

        List<MovieEntity> nowShowingMovies = movieRepository.findAll().stream()
            .filter(m -> m.getReleaseStatus() == ReleaseStatus.NOW_SHOWING)
            .toList();
        List<CinemaEntity> cinemas = cinemaRepository.findAll();

        int showtimesInserted = 0;
        LocalDate todayIst = LocalDate.now(clock.withZone(businessZoneId));

        if (!nowShowingMovies.isEmpty() && !cinemas.isEmpty()) {
            for (CinemaEntity cinema : cinemas) {
                List<SlotTemplate> templates = CINEMA_TEMPLATES.get(cinema.getPublicId());
                if (templates == null || cinema.getShortCode().isBlank()) {
                    continue;
                }

                List<AuditoriumEntity> cinemaAuditoriums =
                    auditoriumRepository.findByCinemaIdOrderByCodeAsc(cinema.getId());
                Map<String, AuditoriumEntity> auditoriumsByCode = cinemaAuditoriums.stream()
                    .collect(Collectors.toMap(AuditoriumEntity::getCode, Function.identity()));

                int basePrice = CINEMA_BASE_PRICE_INR.getOrDefault(cinema.getPublicId(), 280);

                for (MovieEntity movie : nowShowingMovies) {
                    List<ScreeningFormat> movieFormats =
                        CatalogParsers.parseFormatEnums(movie.getSupportedFormats());

                    for (int dayOffset = 0; dayOffset <= 3; dayOffset++) {
                        LocalDate screeningDate = todayIst.plusDays(dayOffset);
                        DayOfWeek dayOfWeek = screeningDate.getDayOfWeek();

                        if ("cin-arcade".equals(cinema.getPublicId())
                            && (dayOfWeek == DayOfWeek.SATURDAY || screeningDate.getDayOfMonth() % 7 == 0)) {
                            continue;
                        }
                        if ("cin-metro".equals(cinema.getPublicId())
                            && "sunday-encore".equals(movie.getSlug())
                            && dayOfWeek == DayOfWeek.FRIDAY) {
                            continue;
                        }

                        for (SlotTemplate slot : templates) {
                            AuditoriumEntity auditorium = auditoriumsByCode.get(slot.auditoriumCode());
                            if (auditorium == null) {
                                continue;
                            }

                            String publicId = "fs-%s-%s-%s-%s".formatted(
                                movie.getSlug(),
                                cinema.getShortCode(),
                                screeningDate.format(COMPACT_DATE),
                                slot.localTime().format(COMPACT_TIME)
                            );

                            List<ScreeningFormat> auditoriumFormats =
                                CatalogParsers.parseFormatEnums(auditorium.getSupportedFormats());
                            ScreeningFormat chosenFormat =
                                selectCompatibleFormat(movieFormats, auditoriumFormats, slot.preferSpecialty());
                            int priceInr = basePrice + FORMAT_UPLIFT_INR.getOrDefault(chosenFormat, 0);

                            ShowtimeAvailability availability = slot.availability();
                            if ((dayOfWeek == DayOfWeek.FRIDAY || dayOfWeek == DayOfWeek.SATURDAY)
                                && availability == ShowtimeAvailability.SOLD_OUT) {
                                availability = ShowtimeAvailability.AVAILABLE;
                            }

                            ZonedDateTime istStart =
                                ZonedDateTime.of(screeningDate, slot.localTime(), businessZoneId);
                            Instant startsAt = istStart.toInstant();
                            Instant endsAt = startsAt.plusSeconds(movie.getDurationMinutes() * 60L);

                            int inserted = jdbcTemplate.update(
                                """
                                INSERT INTO showtimes (
                                    public_id, movie_id, cinema_id, auditorium_id,
                                    starts_at, ends_at, format, language,
                                    base_price_inr, availability_status, created_at, updated_at
                                )
                                VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP)
                                ON CONFLICT (public_id) DO NOTHING
                                """,
                                publicId,
                                movie.getId(),
                                cinema.getId(),
                                auditorium.getId(),
                                Timestamp.from(startsAt),
                                Timestamp.from(endsAt),
                                chosenFormat.name(),
                                movie.getLanguage(),
                                priceInr,
                                availability.name()
                            );
                            showtimesInserted += inserted;
                        }
                    }
                }
            }
        }

        // Step 3: Initialize inventory for any NOW_SHOWING showtimes without existing inventory rows
        List<Long> uninitializedShowtimeIds = jdbcTemplate.queryForList(
            """
            SELECT s.id
            FROM showtimes s
            JOIN movies m ON m.id = s.movie_id
            LEFT JOIN showtime_seat_inventory inv ON inv.showtime_id = s.id
            WHERE m.release_status = 'NOW_SHOWING'
            GROUP BY s.id
            HAVING COUNT(inv.id) = 0
            ORDER BY s.id ASC
            """,
            Long.class
        );

        int inventoryRowsCreated = 0;
        for (Long showtimeId : uninitializedShowtimeIds) {
            var outcome = seatInventoryInitializationService.initializeInventoryForShowtime(showtimeId);
            inventoryRowsCreated += outcome.createdCount();
            if (outcome.createdCount() > 0 && outcome.createdCount() == outcome.totalInventoryCount()) {
                applyDeterministicDemoOccupancyIfNew(showtimeId);
            }
        }

        if (physicalSeatsInserted > 0 || showtimesInserted > 0 || inventoryRowsCreated > 0) {
            log.info(
                "Local fixture sync complete (date={} IST): {} physical seats, {} showtimes, {} inventory rows inserted.",
                todayIst, physicalSeatsInserted, showtimesInserted, inventoryRowsCreated
            );
        }
    }

    /**
     * Seeds deterministic visual BLOCKED occupancy exclusively when a brand-new local demo
     * screening's inventory is initialized for the first time. Never touches pre-existing rows.
     */
    private void applyDeterministicDemoOccupancyIfNew(Long showtimeId) {
        ShowtimeEntity showtime = showtimeRepository.findById(showtimeId).orElse(null);
        if (showtime == null) {
            return;
        }

        List<ShowtimeSeatInventoryEntity> rows =
            inventoryRepository.findDetailedByShowtimeIdOrderByRowAndSeat(showtimeId);
        if (rows.isEmpty()) {
            return;
        }

        if (showtime.getAvailabilityStatus() == ShowtimeAvailability.SOLD_OUT) {
            jdbcTemplate.update(
                "UPDATE showtime_seat_inventory SET status = 'BLOCKED', updated_at = CURRENT_TIMESTAMP WHERE showtime_id = ?",
                showtimeId
            );
            return;
        }

        int thresholdPct = showtime.getAvailabilityStatus() == ShowtimeAvailability.FILLING_FAST ? 50 : 22;

        // Track remaining available seats per category so every non-sold-out show keeps open tiers
        Map<SeatCategory, Integer> availableByCategory = new EnumMap<>(SeatCategory.class);
        for (ShowtimeSeatInventoryEntity row : rows) {
            availableByCategory.merge(row.getAuditoriumSeat().getCategory(), 1, Integer::sum);
        }

        List<Long> idsToBlock = new java.util.ArrayList<>();
        for (ShowtimeSeatInventoryEntity row : rows) {
            var physical = row.getAuditoriumSeat();
            if (physical.isAccessible()) {
                continue;
            }
            int remainingInCategory = availableByCategory.getOrDefault(physical.getCategory(), 0);
            if (remainingInCategory <= 2) {
                continue;
            }
            int score = deterministicPercent(showtime.getPublicId() + ":" + physical.getSeatCode());
            if (score < thresholdPct) {
                idsToBlock.add(row.getId());
                availableByCategory.put(physical.getCategory(), remainingInCategory - 1);
            }
        }

        if (!idsToBlock.isEmpty()) {
            jdbcTemplate.batchUpdate(
                "UPDATE showtime_seat_inventory SET status = 'BLOCKED', updated_at = CURRENT_TIMESTAMP WHERE id = ?",
                idsToBlock,
                100,
                (ps, id) -> ps.setLong(1, id)
            );
        }
    }

    private int deterministicPercent(String input) {
        try {
            MessageDigest digest = MessageDigest.getInstance("SHA-256");
            byte[] hash = digest.digest(input.getBytes(StandardCharsets.UTF_8));
            int unsigned = ((hash[0] & 0xFF) << 8) | (hash[1] & 0xFF);
            return unsigned % 100;
        } catch (NoSuchAlgorithmException ex) {
            return Math.abs(input.hashCode()) % 100;
        }
    }

    private ScreeningFormat selectCompatibleFormat(
        List<ScreeningFormat> movieFormats,
        List<ScreeningFormat> cinemaFormats,
        boolean preferSpecialty
    ) {
        List<ScreeningFormat> compatible = movieFormats.stream()
            .filter(cinemaFormats::contains)
            .toList();
        List<ScreeningFormat> pool = compatible.isEmpty() ? List.of(ScreeningFormat.FORMAT_2D) : compatible;

        if (preferSpecialty) {
            return pool.stream()
                .filter(f -> f != ScreeningFormat.FORMAT_2D)
                .findFirst()
                .orElse(pool.get(0));
        }
        return pool.contains(ScreeningFormat.FORMAT_2D) ? ScreeningFormat.FORMAT_2D : pool.get(pool.size() - 1);
    }
}
