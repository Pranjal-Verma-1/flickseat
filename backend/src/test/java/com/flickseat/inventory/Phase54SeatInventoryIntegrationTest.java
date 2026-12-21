package com.flickseat.inventory;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.hamcrest.Matchers.contains;
import static org.hamcrest.Matchers.hasSize;
import static org.hamcrest.Matchers.nullValue;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.csrf;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.flickseat.catalog.MovieEntity;
import com.flickseat.catalog.MovieRepository;
import com.flickseat.catalog.ReleaseStatus;
import com.flickseat.cinema.AuditoriumEntity;
import com.flickseat.cinema.AuditoriumRepository;
import com.flickseat.cinema.AuditoriumSeatEntity;
import com.flickseat.cinema.AuditoriumSeatRepository;
import com.flickseat.cinema.CinemaEntity;
import com.flickseat.cinema.CinemaRepository;
import com.flickseat.cinema.PhysicalSeatInitializationService;
import com.flickseat.cinema.SeatCategory;
import com.flickseat.common.time.CinemaTime;
import com.flickseat.inventory.SeatInventoryInitializationService.InitializationOutcome;
import com.flickseat.showtime.ScreeningFormat;
import com.flickseat.showtime.ShowtimeAvailability;
import com.flickseat.showtime.ShowtimeEntity;
import com.flickseat.showtime.ShowtimeRepository;
import java.time.Clock;
import java.time.Instant;
import java.time.LocalDate;
import java.time.LocalTime;
import java.time.ZonedDateTime;
import java.time.ZoneOffset;
import java.util.ArrayList;
import java.util.HashSet;
import java.util.List;
import java.util.Set;
import java.util.concurrent.Callable;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;
import java.util.concurrent.TimeUnit;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.context.TestConfiguration;
import org.springframework.boot.testcontainers.service.connection.ServiceConnection;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Primary;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.TransactionDefinition;
import org.springframework.transaction.support.TransactionTemplate;
import org.testcontainers.containers.PostgreSQLContainer;
import org.testcontainers.junit.jupiter.Container;
import org.testcontainers.junit.jupiter.Testcontainers;

@SpringBootTest
@AutoConfigureMockMvc
@ActiveProfiles("test")
@Testcontainers
class Phase54SeatInventoryIntegrationTest {

    // Fixed instant: 2026-12-14 15:00:00 IST (09:30:00 UTC)
    private static final Instant FIXED_NOW = Instant.parse("2026-12-14T09:30:00Z");

    @Container
    @ServiceConnection
    static final PostgreSQLContainer<?> POSTGRES = new PostgreSQLContainer<>("postgres:16.6-alpine");

    @TestConfiguration
    static class FixedClockConfig {
        @Bean
        @Primary
        Clock fixedTestClock() {
            return Clock.fixed(FIXED_NOW, ZoneOffset.UTC);
        }
    }

    @Autowired
    private MockMvc mockMvc;

    @Autowired
    private ObjectMapper objectMapper;

    @Autowired
    private JdbcTemplate jdbcTemplate;

    @Autowired
    private PlatformTransactionManager transactionManager;

    @Autowired
    private MovieRepository movieRepository;

    @Autowired
    private CinemaRepository cinemaRepository;

    @Autowired
    private AuditoriumRepository auditoriumRepository;

    @Autowired
    private AuditoriumSeatRepository auditoriumSeatRepository;

    @Autowired
    private ShowtimeRepository showtimeRepository;

    @Autowired
    private ShowtimeSeatInventoryRepository inventoryRepository;

    @Autowired
    private PhysicalSeatInitializationService physicalSeatInitializationService;

    @Autowired
    private SeatInventoryInitializationService inventoryInitializationService;

    private MovieEntity lastMatinee;
    private MovieEntity comingSoonEchoes;
    private CinemaEntity lumiere;
    private CinemaEntity metro;
    private CinemaEntity arcade;
    private AuditoriumEntity hall01;
    private AuditoriumEntity hall02;
    private AuditoriumEntity screenA;
    private AuditoriumEntity screenB;
    private AuditoriumEntity room1;
    private AuditoriumEntity room2;

    @BeforeEach
    void setupFixtures() {
        inventoryRepository.deleteAllInBatch();
        showtimeRepository.deleteAllInBatch();
        auditoriumSeatRepository.deleteAllInBatch();
        auditoriumRepository.deleteAllInBatch();
        cinemaRepository.deleteAllInBatch();
        movieRepository.deleteAllInBatch();

        lastMatinee = new MovieEntity(
            "mov-last-matinee",
            "last-matinee",
            "Last Matinee",
            "Forgotten 70mm reel.",
            "Drama",
            124,
            "English",
            "PG-13",
            ReleaseStatus.NOW_SHOWING,
            "/posters/last-matinee.svg",
            "70mm,2D"
        );
        lastMatinee = movieRepository.save(lastMatinee);

        comingSoonEchoes = new MovieEntity(
            "mov-glass-echoes",
            "glass-echoes",
            "Glass Echoes",
            "Edited archival tape.",
            "Thriller",
            118,
            "English",
            "PG-13",
            ReleaseStatus.COMING_SOON,
            "/posters/glass-echoes.svg",
            "IMAX,2D"
        );
        comingSoonEchoes = movieRepository.save(comingSoonEchoes);

        lumiere = cinema("cin-lumiere", "lumiere", "grand-lumiere", "Grand Lumiere", "Indiranagar");
        metro = cinema("cin-metro", "metro", "metro-picture-house", "Metro Picture House", "Church Street");
        arcade = cinema("cin-arcade", "arcade", "arcade-screening-room", "Arcade Screening Room", "Koramangala");

        hall01 = auditoriumRepository.save(new AuditoriumEntity(lumiere, "HALL_01", "Hall 01", 8, 10, 5, "70mm,2D"));
        hall02 = auditoriumRepository.save(new AuditoriumEntity(lumiere, "HALL_02", "Hall 02", 8, 10, 5, "70mm,2D"));
        screenA = auditoriumRepository.save(new AuditoriumEntity(metro, "SCREEN_A", "Screen A", 9, 12, 6, "IMAX,70mm,35mm,2D"));
        screenB = auditoriumRepository.save(new AuditoriumEntity(metro, "SCREEN_B", "Screen B", 9, 12, 6, "35mm,2D"));
        room1 = auditoriumRepository.save(new AuditoriumEntity(arcade, "ROOM_1", "Room 1", 7, 8, 4, "35mm,2D"));
        room2 = auditoriumRepository.save(new AuditoriumEntity(arcade, "ROOM_2", "Room 2", 7, 8, 4, "2D"));
    }

    @Test
    void physicalSeatGenerationProducesExactGeometryCategoriesAccessibilityAndStableIds() {
        int insertedFirst = physicalSeatInitializationService.ensurePhysicalSeatsForAllAuditoriums();
        assertThat(insertedFirst).isEqualTo(488);

        // Idempotent second run creates 0 rows and preserves every public_id
        List<String> initialPublicIds = auditoriumSeatRepository.findAll().stream()
            .map(AuditoriumSeatEntity::getPublicId)
            .toList();
        int insertedSecond = physicalSeatInitializationService.ensurePhysicalSeatsForAllAuditoriums();
        assertThat(insertedSecond).isZero();
        List<String> afterSecondPublicIds = auditoriumSeatRepository.findAll().stream()
            .map(AuditoriumSeatEntity::getPublicId)
            .toList();
        assertThat(afterSecondPublicIds).containsExactlyInAnyOrderElementsOf(initialPublicIds);

        // Verify exact counts across all six auditoriums
        assertThat(auditoriumSeatRepository.countByAuditoriumIdAndActiveTrue(hall01.getId())).isEqualTo(80);
        assertThat(auditoriumSeatRepository.countByAuditoriumIdAndActiveTrue(hall02.getId())).isEqualTo(80);
        assertThat(auditoriumSeatRepository.countByAuditoriumIdAndActiveTrue(screenA.getId())).isEqualTo(108);
        assertThat(auditoriumSeatRepository.countByAuditoriumIdAndActiveTrue(screenB.getId())).isEqualTo(108);
        assertThat(auditoriumSeatRepository.countByAuditoriumIdAndActiveTrue(room1.getId())).isEqualTo(56);
        assertThat(auditoriumSeatRepository.countByAuditoriumIdAndActiveTrue(room2.getId())).isEqualTo(56);

        // Verify unique public_ids and unique seat codes per auditorium
        assertThat(new HashSet<>(initialPublicIds)).hasSize(488);

        // Verify Lumiere HALL_01 geometry, categories, surcharges, and accessible coordinates
        List<AuditoriumSeatEntity> hall01Seats =
            auditoriumSeatRepository.findByAuditoriumIdOrderByRowIndexAscSeatNumberAsc(hall01.getId());
        assertThat(hall01Seats).hasSize(80);
        assertThat(hall01Seats.get(0).getPublicId()).isEqualTo("seat-lumiere-hall-01-a1");
        assertThat(hall01Seats.get(0).getSeatCode()).isEqualTo("A1");
        assertThat(hall01Seats.get(0).getCategory()).isEqualTo(SeatCategory.CLASSIC);
        assertThat(hall01Seats.get(0).getPriceSurchargeInr()).isZero();
        assertThat(hall01Seats.get(0).isAccessible()).isTrue();

        List<String> hall01Accessible = hall01Seats.stream()
            .filter(AuditoriumSeatEntity::isAccessible)
            .map(AuditoriumSeatEntity::getSeatCode)
            .toList();
        assertThat(hall01Accessible).containsExactly("A1", "A10");

        assertThat(countCategory(hall01Seats, SeatCategory.CLASSIC)).isEqualTo(30); // A-C
        assertThat(countCategory(hall01Seats, SeatCategory.PREMIUM)).isEqualTo(30); // D-F
        assertThat(countCategory(hall01Seats, SeatCategory.ROYAL)).isEqualTo(20);   // G-H
        assertThat(hall01Seats.stream().filter(s -> s.getCategory() == SeatCategory.PREMIUM))
            .allMatch(s -> s.getPriceSurchargeInr() == 70);
        assertThat(hall01Seats.stream().filter(s -> s.getCategory() == SeatCategory.ROYAL))
            .allMatch(s -> s.getPriceSurchargeInr() == 150);

        // Verify Metro SCREEN_A (9x12)
        List<AuditoriumSeatEntity> screenASeats =
            auditoriumSeatRepository.findByAuditoriumIdOrderByRowIndexAscSeatNumberAsc(screenA.getId());
        assertThat(screenASeats.stream().filter(AuditoriumSeatEntity::isAccessible).map(AuditoriumSeatEntity::getSeatCode))
            .containsExactly("A1", "A12");
        assertThat(countCategory(screenASeats, SeatCategory.CLASSIC)).isEqualTo(36); // A-C
        assertThat(countCategory(screenASeats, SeatCategory.PREMIUM)).isEqualTo(48); // D-G
        assertThat(countCategory(screenASeats, SeatCategory.ROYAL)).isEqualTo(24);   // H-I

        // Verify Arcade ROOM_1 (7x8)
        List<AuditoriumSeatEntity> room1Seats =
            auditoriumSeatRepository.findByAuditoriumIdOrderByRowIndexAscSeatNumberAsc(room1.getId());
        assertThat(room1Seats.stream().filter(AuditoriumSeatEntity::isAccessible).map(AuditoriumSeatEntity::getSeatCode))
            .containsExactly("A1", "A8");
        assertThat(countCategory(room1Seats, SeatCategory.CLASSIC)).isEqualTo(16); // A-B
        assertThat(countCategory(room1Seats, SeatCategory.PREMIUM)).isEqualTo(24); // C-E
        assertThat(countCategory(room1Seats, SeatCategory.ROYAL)).isEqualTo(16);   // F-G
    }

    @Test
    void concurrentInitializationUsingSeparateTransactionsCreatesExactOnceInventoryWithoutErrors()
        throws Exception {
        physicalSeatInitializationService.ensurePhysicalSeatsForAllAuditoriums();
        ShowtimeEntity showtime = saveIstShowtime(
            "fs-last-matinee-lumiere-20261214-2000",
            lastMatinee, lumiere, hall01,
            LocalDate.of(2026, 12, 14), LocalTime.of(20, 0),
            ScreeningFormat.FORMAT_70MM, 340, ShowtimeAvailability.AVAILABLE
        );

        int threads = 8;
        CountDownLatch readyLatch = new CountDownLatch(threads);
        CountDownLatch startGate = new CountDownLatch(1);
        ExecutorService executor = Executors.newFixedThreadPool(threads);
        TransactionTemplate requiresNewTx = new TransactionTemplate(transactionManager);
        requiresNewTx.setPropagationBehavior(TransactionDefinition.PROPAGATION_REQUIRES_NEW);

        try {
            List<Future<InitializationOutcome>> futures = new ArrayList<>();
            for (int i = 0; i < threads; i++) {
                Callable<InitializationOutcome> task = () -> {
                    readyLatch.countDown();
                    assertThat(startGate.await(10, TimeUnit.SECONDS)).isTrue();
                    return requiresNewTx.execute(status ->
                        inventoryInitializationService.initializeInventoryForShowtime(showtime.getId())
                    );
                };
                futures.add(executor.submit(task));
            }

            assertThat(readyLatch.await(10, TimeUnit.SECONDS)).isTrue();
            startGate.countDown();

            int totalCreatedAcrossThreads = 0;
            for (Future<InitializationOutcome> future : futures) {
                InitializationOutcome outcome = future.get(15, TimeUnit.SECONDS);
                assertThat(outcome.expectedSeatCount()).isEqualTo(80);
                assertThat(outcome.totalInventoryCount()).isEqualTo(80);
                totalCreatedAcrossThreads += outcome.createdCount();
            }

            assertThat(totalCreatedAcrossThreads).isEqualTo(80);
            assertThat(inventoryRepository.countByShowtimeId(showtime.getId())).isEqualTo(80);
        } finally {
            executor.shutdownNow();
        }
    }

    @Test
    void databaseConstraintsRejectCrossAuditoriumSeatsDuplicatesInvalidStatusesAndNegativePrices() {
        physicalSeatInitializationService.ensurePhysicalSeatsForAllAuditoriums();
        ShowtimeEntity hall1Show = saveIstShowtime(
            "fs-last-matinee-lumiere-20261214-2000",
            lastMatinee, lumiere, hall01,
            LocalDate.of(2026, 12, 14), LocalTime.of(20, 0),
            ScreeningFormat.FORMAT_70MM, 340, ShowtimeAvailability.AVAILABLE
        );
        inventoryInitializationService.initializeInventoryForShowtime(hall1Show.getId());

        AuditoriumSeatEntity hall1Seat = auditoriumSeatRepository
            .findByAuditoriumIdOrderByRowIndexAscSeatNumberAsc(hall01.getId()).get(0);
        AuditoriumSeatEntity screenASeat = auditoriumSeatRepository
            .findByAuditoriumIdOrderByRowIndexAscSeatNumberAsc(screenA.getId()).get(0);

        // 1. Duplicate (showtime_id, auditorium_seat_id)
        assertThatThrownBy(() -> jdbcTemplate.update(
            "INSERT INTO showtime_seat_inventory (showtime_id, auditorium_id, auditorium_seat_id, status, price_inr) VALUES (?, ?, ?, ?, ?)",
            hall1Show.getId(), hall01.getId(), hall1Seat.getId(), "AVAILABLE", 340
        )).isInstanceOf(DataIntegrityViolationException.class);

        // 2. Cross-auditorium seat mismatch (hall1Show is in hall01, screenASeat is in screenA)
        assertThatThrownBy(() -> jdbcTemplate.update(
            "INSERT INTO showtime_seat_inventory (showtime_id, auditorium_id, auditorium_seat_id, status, price_inr) VALUES (?, ?, ?, ?, ?)",
            hall1Show.getId(), hall01.getId(), screenASeat.getId(), "AVAILABLE", 340
        )).isInstanceOf(DataIntegrityViolationException.class);

        assertThatThrownBy(() -> jdbcTemplate.update(
            "INSERT INTO showtime_seat_inventory (showtime_id, auditorium_id, auditorium_seat_id, status, price_inr) VALUES (?, ?, ?, ?, ?)",
            hall1Show.getId(), screenA.getId(), screenASeat.getId(), "AVAILABLE", 340
        )).isInstanceOf(DataIntegrityViolationException.class);

        // 3. Invalid inventory status (HELD not allowed in Phase 5.4A; unknown blocked)
        ShowtimeEntity screenAShow = saveIstShowtime(
            "fs-last-matinee-metro-20261214-2100",
            lastMatinee, metro, screenA,
            LocalDate.of(2026, 12, 14), LocalTime.of(21, 0),
            ScreeningFormat.IMAX, 420, ShowtimeAvailability.AVAILABLE
        );
        assertThatThrownBy(() -> jdbcTemplate.update(
            "INSERT INTO showtime_seat_inventory (showtime_id, auditorium_id, auditorium_seat_id, status, price_inr) VALUES (?, ?, ?, ?, ?)",
            screenAShow.getId(), screenA.getId(), screenASeat.getId(), "HELD", 420
        )).isInstanceOf(DataIntegrityViolationException.class);

        // 4. Negative price_inr rejected
        assertThatThrownBy(() -> jdbcTemplate.update(
            "INSERT INTO showtime_seat_inventory (showtime_id, auditorium_id, auditorium_seat_id, status, price_inr) VALUES (?, ?, ?, ?, ?)",
            screenAShow.getId(), screenA.getId(), screenASeat.getId(), "AVAILABLE", -10
        )).isInstanceOf(DataIntegrityViolationException.class);
    }

    @Test
    void initializationRollsBackCleanlyOnFailureAndPreservesExistingPricesAndStatesAcrossRestarts() {
        // 1. Failing initialization against auditorium without physical seats creates 0 rows
        ShowtimeEntity emptyHallShow = saveIstShowtime(
            "fs-last-matinee-lumiere-20261214-1700",
            lastMatinee, lumiere, hall01,
            LocalDate.of(2026, 12, 14), LocalTime.of(17, 0),
            ScreeningFormat.FORMAT_2D, 280, ShowtimeAvailability.AVAILABLE
        );
        assertThatThrownBy(() -> inventoryInitializationService.initializeInventoryForShowtime(emptyHallShow.getId()))
            .isInstanceOf(SeatInventoryInitializationException.class);
        assertThat(inventoryRepository.countByShowtimeId(emptyHallShow.getId())).isZero();

        // 2. Integer price overflow triggers rollback leaving 0 partial rows
        physicalSeatInitializationService.ensurePhysicalSeatsForAuditorium(hall01);
        ShowtimeEntity overflowShow = saveIstShowtime(
            "fs-last-matinee-lumiere-20261214-2300",
            lastMatinee, lumiere, hall01,
            LocalDate.of(2026, 12, 14), LocalTime.of(23, 0),
            ScreeningFormat.FORMAT_2D, Integer.MAX_VALUE - 50, ShowtimeAvailability.AVAILABLE
        );
        assertThatThrownBy(() -> inventoryInitializationService.initializeInventoryForShowtime(overflowShow.getId()))
            .isInstanceOf(SeatInventoryInitializationException.class);
        assertThat(inventoryRepository.countByShowtimeId(overflowShow.getId())).isZero();

        // 3. Valid initialization followed by blocked status & base price change never overwrites existing rows
        var initialOutcome = inventoryInitializationService.initializeInventoryForShowtime(emptyHallShow.getId());
        assertThat(initialOutcome.createdCount()).isEqualTo(80);

        // Mark D1 as BLOCKED and bump showtimes.base_price_inr directly
        jdbcTemplate.update(
            """
            UPDATE showtime_seat_inventory inv
            SET status = 'BLOCKED'
            FROM auditorium_seats s
            WHERE inv.auditorium_seat_id = s.id
              AND inv.showtime_id = ?
              AND s.seat_code = 'D1'
            """,
            emptyHallShow.getId()
        );
        jdbcTemplate.update(
            "UPDATE showtimes SET base_price_inr = 500 WHERE id = ?",
            emptyHallShow.getId()
        );

        // Re-running initialization creates 0 rows and preserves D1=BLOCKED and original 280/350/430 prices
        var rerunOutcome = inventoryInitializationService.initializeInventoryForShowtime(emptyHallShow.getId());
        assertThat(rerunOutcome.createdCount()).isZero();
        assertThat(rerunOutcome.totalInventoryCount()).isEqualTo(80);

        Integer d1Price = jdbcTemplate.queryForObject(
            """
            SELECT inv.price_inr
            FROM showtime_seat_inventory inv
            JOIN auditorium_seats s ON s.id = inv.auditorium_seat_id
            WHERE inv.showtime_id = ? AND s.seat_code = 'D1'
            """,
            Integer.class,
            emptyHallShow.getId()
        );
        String d1Status = jdbcTemplate.queryForObject(
            """
            SELECT inv.status
            FROM showtime_seat_inventory inv
            JOIN auditorium_seats s ON s.id = inv.auditorium_seat_id
            WHERE inv.showtime_id = ? AND s.seat_code = 'D1'
            """,
            String.class,
            emptyHallShow.getId()
        );
        assertThat(d1Price).isEqualTo(350); // 280 + 70 retained instead of 500 + 70
        assertThat(d1Status).isEqualTo("BLOCKED");
    }

    @Test
    void twoShowtimesInSameAuditoriumMaintainCompletelyIndependentInventory() throws Exception {
        physicalSeatInitializationService.ensurePhysicalSeatsForAuditorium(hall01);

        ShowtimeEntity matinee = saveIstShowtime(
            "fs-last-matinee-lumiere-20261214-1600",
            lastMatinee, lumiere, hall01,
            LocalDate.of(2026, 12, 14), LocalTime.of(16, 0),
            ScreeningFormat.FORMAT_70MM, 340, ShowtimeAvailability.AVAILABLE
        );
        ShowtimeEntity evening = saveIstShowtime(
            "fs-last-matinee-lumiere-20261214-2000",
            lastMatinee, lumiere, hall01,
            LocalDate.of(2026, 12, 14), LocalTime.of(20, 0),
            ScreeningFormat.FORMAT_70MM, 380, ShowtimeAvailability.AVAILABLE
        );
        inventoryInitializationService.initializeInventoryForShowtime(matinee.getId());
        inventoryInitializationService.initializeInventoryForShowtime(evening.getId());

        // Block C4 only in matinee
        jdbcTemplate.update(
            """
            UPDATE showtime_seat_inventory inv
            SET status = 'BLOCKED'
            FROM auditorium_seats s
            WHERE inv.auditorium_seat_id = s.id
              AND inv.showtime_id = ?
              AND s.seat_code = 'C4'
            """,
            matinee.getId()
        );

        mockMvc.perform(get("/api/v1/showtimes/{id}/seats", matinee.getPublicId()))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.availableSeats").value(79))
            .andExpect(jsonPath("$.blockedSeats").value(1))
            .andExpect(jsonPath("$.seats[?(@.seatCode=='C4')].status", contains("BLOCKED")))
            .andExpect(jsonPath("$.seats[?(@.seatCode=='C4')].selectable", contains(false)))
            .andExpect(jsonPath("$.seats[?(@.seatCode=='C4')].priceInr", contains(340)));

        mockMvc.perform(get("/api/v1/showtimes/{id}/seats", evening.getPublicId()))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.availableSeats").value(80))
            .andExpect(jsonPath("$.blockedSeats").value(0))
            .andExpect(jsonPath("$.seats[?(@.seatCode=='C4')].status", contains("AVAILABLE")))
            .andExpect(jsonPath("$.seats[?(@.seatCode=='C4')].selectable", contains(true)))
            .andExpect(jsonPath("$.seats[?(@.seatCode=='C4')].priceInr", contains(380)));
    }

    @Test
    void seatMapEndpointValidatesPricingOrderingReadOnlyReadsElapsedSoldOutZeroAvailableAndMissingIncomplete()
        throws Exception {
        physicalSeatInitializationService.ensurePhysicalSeatsForAllAuditoriums();

        // 1. Valid upcoming showtime with ALL CLASSIC seats blocked -> cheapest open seat is PREMIUM (340 + 70 = 410)
        ShowtimeEntity classicBlockedShow = saveIstShowtime(
            "fs-last-matinee-lumiere-20261214-2000",
            lastMatinee, lumiere, hall01,
            LocalDate.of(2026, 12, 14), LocalTime.of(20, 0),
            ScreeningFormat.FORMAT_70MM, 340, ShowtimeAvailability.AVAILABLE
        );
        inventoryInitializationService.initializeInventoryForShowtime(classicBlockedShow.getId());
        jdbcTemplate.update(
            """
            UPDATE showtime_seat_inventory inv
            SET status = 'BLOCKED'
            FROM auditorium_seats s
            WHERE inv.auditorium_seat_id = s.id
              AND inv.showtime_id = ?
              AND s.category = 'CLASSIC'
            """,
            classicBlockedShow.getId()
        );

        long inventoryCountBeforeGet = inventoryRepository.count();
        String responseJson = mockMvc.perform(get("/api/v1/showtimes/{id}/seats", classicBlockedShow.getPublicId()))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.showtimeId").value("fs-last-matinee-lumiere-20261214-2000"))
            .andExpect(jsonPath("$.movie.slug").value("last-matinee"))
            .andExpect(jsonPath("$.cinema.slug").value("grand-lumiere"))
            .andExpect(jsonPath("$.auditorium.code").value("HALL_01"))
            .andExpect(jsonPath("$.auditorium.totalRows").value(8))
            .andExpect(jsonPath("$.auditorium.seatsPerRow").value(10))
            .andExpect(jsonPath("$.auditorium.aisleAfterSeat").value(5))
            .andExpect(jsonPath("$.istDate").value("2026-12-14"))
            .andExpect(jsonPath("$.timezone").value("Asia/Kolkata"))
            .andExpect(jsonPath("$.format").value("70mm"))
            .andExpect(jsonPath("$.bookable").value(true))
            .andExpect(jsonPath("$.elapsed").value(false))
            .andExpect(jsonPath("$.basePriceInr").value(340))
            .andExpect(jsonPath("$.totalSeats").value(80))
            .andExpect(jsonPath("$.availableSeats").value(50))
            .andExpect(jsonPath("$.blockedSeats").value(30))
            .andExpect(jsonPath("$.startingAvailablePriceInr").value(410))
            .andExpect(jsonPath("$.seats", hasSize(80)))
            .andReturn()
            .getResponse()
            .getContentAsString();

        // Read-only GET caused zero writes
        assertThat(inventoryRepository.count()).isEqualTo(inventoryCountBeforeGet);

        // Verify deterministic row/seat ordering, aisle flag, and non-PK IDs
        JsonNode root = objectMapper.readTree(responseJson);
        JsonNode seatsNode = root.get("seats");
        assertThat(seatsNode.get(0).get("id").asText()).isEqualTo("seat-lumiere-hall-01-a1");
        assertThat(seatsNode.get(0).get("seatCode").asText()).isEqualTo("A1");
        assertThat(seatsNode.get(0).get("accessible").asBoolean()).isTrue();
        assertThat(seatsNode.get(0).get("priceInr").asInt()).isEqualTo(340);
        assertThat(seatsNode.get(0).get("selectable").asBoolean()).isFalse();
        assertThat(seatsNode.get(4).get("aisleAfter").asBoolean()).isTrue(); // seat 5
        assertThat(seatsNode.get(30).get("seatCode").asText()).isEqualTo("D1");
        assertThat(seatsNode.get(30).get("priceInr").asInt()).isEqualTo(410);
        assertThat(seatsNode.get(30).get("selectable").asBoolean()).isTrue();
        assertThat(seatsNode.get(60).get("seatCode").asText()).isEqualTo("G1");
        assertThat(seatsNode.get(60).get("priceInr").asInt()).isEqualTo(490);
        assertThat(seatsNode.get(79).get("seatCode").asText()).isEqualTo("H10");

        // Verify Discovery API consistency across all endpoints (all agree on starting price 410!)
        mockMvc.perform(get("/api/v1/movies"))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.movies[?(@.slug=='last-matinee')].startingPriceInr", contains(410)));
        mockMvc.perform(get("/api/v1/movies/last-matinee"))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.startingPriceInr").value(410))
            .andExpect(jsonPath("$.bookableShowtimeCount").value(1));
        mockMvc.perform(get("/api/v1/cinemas"))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.cinemas[?(@.slug=='grand-lumiere')].todayStartingPriceInr", contains(410)));
        mockMvc.perform(get("/api/v1/cinemas/grand-lumiere"))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.todayStartingPriceInr").value(410))
            .andExpect(jsonPath("$.todayBookableCount").value(1));
        mockMvc.perform(get("/api/v1/showtimes").param("movie", "last-matinee"))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.startingPriceInr").value(410))
            .andExpect(jsonPath("$.showtimes[0].priceInr").value(410))
            .andExpect(jsonPath("$.showtimes[0].basePriceInr").value(340))
            .andExpect(jsonPath("$.showtimes[0].startingAvailablePriceInr").value(410))
            .andExpect(jsonPath("$.showtimes[0].availableSeats").value(50));
        mockMvc.perform(get("/api/v1/showtimes/{id}", classicBlockedShow.getPublicId()))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.priceInr").value(410))
            .andExpect(jsonPath("$.basePriceInr").value(340))
            .andExpect(jsonPath("$.startingAvailablePriceInr").value(410));

        // 2. Elapsed screening (12:00 IST < 15:00 IST) -> historical seat map returned, 0 selectable, starting price null
        ShowtimeEntity elapsedShow = saveIstShowtime(
            "fs-last-matinee-lumiere-20261214-1200",
            lastMatinee, lumiere, hall02,
            LocalDate.of(2026, 12, 14), LocalTime.of(12, 0),
            ScreeningFormat.FORMAT_70MM, 340, ShowtimeAvailability.AVAILABLE
        );
        inventoryInitializationService.initializeInventoryForShowtime(elapsedShow.getId());
        mockMvc.perform(get("/api/v1/showtimes/{id}/seats", elapsedShow.getPublicId()))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.elapsed").value(true))
            .andExpect(jsonPath("$.bookable").value(false))
            .andExpect(jsonPath("$.availableSeats").value(80))
            .andExpect(jsonPath("$.startingAvailablePriceInr").value(nullValue()))
            .andExpect(jsonPath("$.seats[0].selectable").value(false));

        // 3. Administratively SOLD_OUT screening even with AVAILABLE physical inventory -> non-selectable & null starting price
        ShowtimeEntity soldOutShow = saveIstShowtime(
            "fs-last-matinee-metro-20261214-1900",
            lastMatinee, metro, screenB,
            LocalDate.of(2026, 12, 14), LocalTime.of(19, 0),
            ScreeningFormat.FORMAT_35MM, 360, ShowtimeAvailability.SOLD_OUT
        );
        inventoryInitializationService.initializeInventoryForShowtime(soldOutShow.getId());
        mockMvc.perform(get("/api/v1/showtimes/{id}/seats", soldOutShow.getPublicId()))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.availability").value("SOLD_OUT"))
            .andExpect(jsonPath("$.bookable").value(false))
            .andExpect(jsonPath("$.availableSeats").value(108))
            .andExpect(jsonPath("$.startingAvailablePriceInr").value(nullValue()))
            .andExpect(jsonPath("$.seats[0].selectable").value(false));

        // 4. Zero available inventory on an AVAILABLE showtime -> bookable=false, null starting price across endpoints
        ShowtimeEntity allBlockedShow = saveIstShowtime(
            "fs-last-matinee-arcade-20261214-2100",
            lastMatinee, arcade, room1,
            LocalDate.of(2026, 12, 14), LocalTime.of(21, 0),
            ScreeningFormat.FORMAT_2D, 260, ShowtimeAvailability.AVAILABLE
        );
        inventoryInitializationService.initializeInventoryForShowtime(allBlockedShow.getId());
        jdbcTemplate.update(
            "UPDATE showtime_seat_inventory SET status = 'BLOCKED' WHERE showtime_id = ?",
            allBlockedShow.getId()
        );
        mockMvc.perform(get("/api/v1/showtimes/{id}/seats", allBlockedShow.getPublicId()))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.availableSeats").value(0))
            .andExpect(jsonPath("$.blockedSeats").value(56))
            .andExpect(jsonPath("$.bookable").value(false))
            .andExpect(jsonPath("$.startingAvailablePriceInr").value(nullValue()));
        mockMvc.perform(get("/api/v1/showtimes/{id}", allBlockedShow.getPublicId()))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.bookable").value(false))
            .andExpect(jsonPath("$.availableSeats").value(0))
            .andExpect(jsonPath("$.startingAvailablePriceInr").value(nullValue()));

        // 5. Missing inventory -> 409 SEAT_INVENTORY_UNAVAILABLE & zero DB rows created by GET
        ShowtimeEntity uninitializedShow = saveIstShowtime(
            "fs-last-matinee-arcade-20261214-2200",
            lastMatinee, arcade, room2,
            LocalDate.of(2026, 12, 14), LocalTime.of(22, 0),
            ScreeningFormat.FORMAT_2D, 260, ShowtimeAvailability.AVAILABLE
        );
        mockMvc.perform(get("/api/v1/showtimes/{id}/seats", uninitializedShow.getPublicId()))
            .andExpect(status().isConflict())
            .andExpect(jsonPath("$.errorCode").value("SEAT_INVENTORY_UNAVAILABLE"));
        assertThat(inventoryRepository.countByShowtimeId(uninitializedShow.getId())).isZero();
        mockMvc.perform(get("/api/v1/showtimes/{id}", uninitializedShow.getPublicId()))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.inventoryInitialized").value(false))
            .andExpect(jsonPath("$.bookable").value(false))
            .andExpect(jsonPath("$.startingAvailablePriceInr").value(nullValue()));

        // 6. Incomplete inventory -> 409 SEAT_INVENTORY_UNAVAILABLE
        inventoryInitializationService.initializeInventoryForShowtime(uninitializedShow.getId());
        jdbcTemplate.update(
            "DELETE FROM showtime_seat_inventory WHERE id = (SELECT MIN(id) FROM showtime_seat_inventory WHERE showtime_id = ?)",
            uninitializedShow.getId()
        );
        mockMvc.perform(get("/api/v1/showtimes/{id}/seats", uninitializedShow.getPublicId()))
            .andExpect(status().isConflict())
            .andExpect(jsonPath("$.errorCode").value("SEAT_INVENTORY_UNAVAILABLE"));

        // 7. Unknown screening ID & Coming Soon screening -> 404 RESOURCE_NOT_FOUND
        mockMvc.perform(get("/api/v1/showtimes/fs-does-not-exist/seats"))
            .andExpect(status().isNotFound())
            .andExpect(jsonPath("$.errorCode").value("RESOURCE_NOT_FOUND"));

        ShowtimeEntity comingSoonShow = saveIstShowtime(
            "fs-glass-echoes-metro-20261214-2230",
            comingSoonEchoes, metro, screenA,
            LocalDate.of(2026, 12, 14), LocalTime.of(22, 30),
            ScreeningFormat.IMAX, 420, ShowtimeAvailability.AVAILABLE
        );
        inventoryInitializationService.initializeInventoryForShowtime(comingSoonShow.getId());
        mockMvc.perform(get("/api/v1/showtimes/{id}/seats", comingSoonShow.getPublicId()))
            .andExpect(status().isNotFound())
            .andExpect(jsonPath("$.errorCode").value("RESOURCE_NOT_FOUND"));

        // 8. Non-GET mutation remains protected (401 without session)
        mockMvc.perform(post("/api/v1/showtimes/{id}/seats", classicBlockedShow.getPublicId()).with(csrf()))
            .andExpect(status().isUnauthorized())
            .andExpect(jsonPath("$.errorCode").value("AUTHENTICATION_REQUIRED"));
    }

    private CinemaEntity cinema(String publicId, String shortCode, String slug, String name, String area) {
        CinemaEntity entity = new CinemaEntity(
            publicId,
            slug,
            name,
            area,
            area + " Road",
            area + " Bengaluru",
            name + " short description.",
            name + " description.",
            "/cinemas/" + slug + ".svg"
        );
        entity.setShortCode(shortCode);
        return cinemaRepository.save(entity);
    }

    private ShowtimeEntity saveIstShowtime(
        String publicId,
        MovieEntity movie,
        CinemaEntity cinema,
        AuditoriumEntity auditorium,
        LocalDate istDate,
        LocalTime istTime,
        ScreeningFormat format,
        int priceInr,
        ShowtimeAvailability availability
    ) {
        Instant startsAt = ZonedDateTime.of(istDate, istTime, CinemaTime.BUSINESS_ZONE).toInstant();
        Instant endsAt = startsAt.plusSeconds(movie.getDurationMinutes() * 60L);
        return showtimeRepository.save(new ShowtimeEntity(
            publicId,
            movie,
            cinema,
            auditorium,
            startsAt,
            endsAt,
            format,
            movie.getLanguage(),
            priceInr,
            availability
        ));
    }

    private long countCategory(List<AuditoriumSeatEntity> seats, SeatCategory category) {
        return seats.stream().filter(s -> s.getCategory() == category).count();
    }
}
