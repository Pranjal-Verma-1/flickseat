package com.flickseat.discovery;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.hamcrest.Matchers.contains;
import static org.hamcrest.Matchers.containsInAnyOrder;
import static org.hamcrest.Matchers.hasSize;
import static org.hamcrest.Matchers.nullValue;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.flickseat.catalog.MovieEntity;
import com.flickseat.catalog.MovieRepository;
import com.flickseat.catalog.ReleaseStatus;
import com.flickseat.cinema.AuditoriumEntity;
import com.flickseat.cinema.AuditoriumRepository;
import com.flickseat.cinema.AuditoriumSeatRepository;
import com.flickseat.cinema.CinemaEntity;
import com.flickseat.cinema.CinemaRepository;
import com.flickseat.cinema.PhysicalSeatInitializationService;
import com.flickseat.common.time.CinemaTime;
import com.flickseat.inventory.SeatInventoryInitializationService;
import com.flickseat.inventory.ShowtimeSeatInventoryRepository;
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
import java.util.List;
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
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.web.servlet.MockMvc;
import org.testcontainers.containers.PostgreSQLContainer;
import org.testcontainers.junit.jupiter.Container;
import org.testcontainers.junit.jupiter.Testcontainers;

@SpringBootTest
@AutoConfigureMockMvc
@ActiveProfiles("test")
@Testcontainers
class Phase53DiscoveryIntegrationTest {

    // Fixed instant: 2026-12-14 18:30:00 IST (13:00:00 UTC)
    private static final Instant FIXED_NOW = Instant.parse("2026-12-14T13:00:00Z");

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
    private MovieRepository movieRepository;

    @Autowired
    private CinemaRepository cinemaRepository;

    @Autowired
    private AuditoriumRepository auditoriumRepository;

    @Autowired
    private ShowtimeRepository showtimeRepository;

    @Autowired
    private AuditoriumSeatRepository auditoriumSeatRepository;

    @Autowired
    private ShowtimeSeatInventoryRepository showtimeSeatInventoryRepository;

    @Autowired
    private PhysicalSeatInitializationService physicalSeatInitializationService;

    @Autowired
    private SeatInventoryInitializationService seatInventoryInitializationService;

    private MovieEntity lastMatinee;
    private MovieEntity paperHarbor;
    private MovieEntity alphaSameRuntime;
    private MovieEntity comingSoonEchoes;

    private CinemaEntity lumiere;
    private CinemaEntity metro;
    private CinemaEntity arcade;

    private AuditoriumEntity lumiereHall1;
    private AuditoriumEntity metroScreenA;
    private AuditoriumEntity metroScreenB;

    @BeforeEach
    void setupFixtures() {
        showtimeSeatInventoryRepository.deleteAllInBatch();
        showtimeRepository.deleteAllInBatch();
        auditoriumSeatRepository.deleteAllInBatch();
        auditoriumRepository.deleteAllInBatch();
        cinemaRepository.deleteAllInBatch();
        movieRepository.deleteAllInBatch();

        lastMatinee = new MovieEntity(
            "mov-last-matinee",
            "last-matinee",
            "Last Matinee",
            "Forgotten 70mm print.",
            "Drama",
            124,
            "English",
            "PG-13",
            ReleaseStatus.NOW_SHOWING,
            "/posters/last-matinee.svg",
            "70mm,2D"
        );
        lastMatinee.setTagline("70mm Archive Edition");
        lastMatinee.setExpandedSynopsis("Longer repertory theater note.");
        lastMatinee.setDirector("Nadia Vance");
        lastMatinee.setCastMembers("Julian Mercer|Meera Nair");
        lastMatinee.setReleaseWindow("Now Playing · Demo Programme");
        lastMatinee.setReleaseLabel("Now Showing · Demo");
        lastMatinee = movieRepository.save(lastMatinee);

        paperHarbor = new MovieEntity(
            "mov-paper-harbor",
            "paper-harbor",
            "Paper Harbor",
            "Folded paper boats return.",
            "Animation",
            112,
            "Japanese (Subtitled)",
            "PG",
            ReleaseStatus.NOW_SHOWING,
            "/posters/paper-harbor.svg",
            "IMAX,2D"
        );
        paperHarbor.setDirector("Kenji Takahashi");
        paperHarbor.setCastMembers("Aoi Sato|Haruto Mori");
        paperHarbor = movieRepository.save(paperHarbor);

        // Same runtime (112) as Paper Harbor to test deterministic sort tie-breakers
        alphaSameRuntime = new MovieEntity(
            "mov-alpha-train",
            "alpha-train",
            "Alpha Train",
            "Sleeper mystery.",
            "Drama",
            112,
            "English",
            "PG-13",
            ReleaseStatus.NOW_SHOWING,
            "/posters/night-train-09.svg",
            "35mm,2D"
        );
        alphaSameRuntime = movieRepository.save(alphaSameRuntime);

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
        comingSoonEchoes.setDirector("Soren Lind");
        comingSoonEchoes.setCastMembers("Nina Patel|David Okafor");
        comingSoonEchoes.setReleaseWindow("Upcoming Programme · Demo Slate");
        comingSoonEchoes.setReleaseLabel("Coming Soon · Demo");
        comingSoonEchoes = movieRepository.save(comingSoonEchoes);

        lumiere = new CinemaEntity(
            "cin-lumiere",
            "grand-lumiere",
            "Grand Lumiere",
            "Indiranagar",
            "100 Feet Road",
            "100 Feet Road, Bengaluru",
            "Art Deco 70mm palace.",
            "Full Art Deco lobby description.",
            "/cinemas/grand-lumiere.svg"
        );
        lumiere.setShortCode("lumiere");
        lumiere.setAmenities("70mm Celluloid|Café Lobby");
        lumiere = cinemaRepository.save(lumiere);

        metro = new CinemaEntity(
            "cin-metro",
            "metro-picture-house",
            "Metro Picture House",
            "Church Street",
            "Church Street",
            "Church Street, Bengaluru",
            "Modern multi-format cinema.",
            "Full modernist house description.",
            "/cinemas/metro-picture-house.svg"
        );
        metro.setShortCode("metro");
        metro.setAmenities("IMAX Laser|Bookshop Kiosk");
        metro = cinemaRepository.save(metro);

        arcade = new CinemaEntity(
            "cin-arcade",
            "arcade-screening-room",
            "Arcade Screening Room",
            "Koramangala",
            "4th Block",
            "Koramangala, Bengaluru",
            "Intimate indie room.",
            "Full timber hall description.",
            "/cinemas/arcade-screening-room.svg"
        );
        arcade.setShortCode("arcade");
        arcade.setAmenities("35mm Archival|Vinyl Lounge");
        arcade = cinemaRepository.save(arcade);

        lumiereHall1 = auditoriumRepository.save(new AuditoriumEntity(
            lumiere, "HALL_01", "Hall 01", 8, 10, 5, "70mm,2D"
        ));
        metroScreenA = auditoriumRepository.save(new AuditoriumEntity(
            metro, "SCREEN_A", "Screen A", 9, 12, 6, "IMAX,70mm,35mm,2D"
        ));
        metroScreenB = auditoriumRepository.save(new AuditoriumEntity(
            metro, "SCREEN_B", "Screen B", 9, 12, 6, "35mm,2D"
        ));
        auditoriumRepository.save(new AuditoriumEntity(
            arcade, "ROOM_1", "Room 1", 7, 8, 4, "35mm,2D"
        ));
        physicalSeatInitializationService.ensurePhysicalSeatsForAllAuditoriums();
    }

    @Test
    void movieDiscoverySupportsSearchCombinedFiltersDeterministicTies404And400() throws Exception {
        // Seed one cheapest sold-out slot and one pricier available slot for Last Matinee
        saveIstShowtime(
            "fs-last-matinee-lumiere-20261214-2000",
            lastMatinee,
            lumiere,
            lumiereHall1,
            LocalDate.of(2026, 12, 14),
            LocalTime.of(20, 0),
            ScreeningFormat.FORMAT_70MM,
            390,
            ShowtimeAvailability.AVAILABLE
        );
        saveIstShowtime(
            "fs-last-matinee-metro-20261214-1900",
            lastMatinee,
            metro,
            metroScreenB,
            LocalDate.of(2026, 12, 14),
            LocalTime.of(19, 0),
            ScreeningFormat.FORMAT_2D,
            240,
            ShowtimeAvailability.SOLD_OUT
        );

        // Anonymous GET /api/v1/movies default sort (title-asc)
        mockMvc.perform(get("/api/v1/movies"))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.count").value(4))
            .andExpect(jsonPath("$.movies[*].slug", contains(
                "alpha-train", "glass-echoes", "last-matinee", "paper-harbor"
            )));

        // Runtime sort tie-breaking: Alpha Train (112) before Paper Harbor (112) in both asc and desc
        mockMvc.perform(get("/api/v1/movies").param("sort", "runtime-asc"))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.movies[*].slug", contains(
                "alpha-train", "paper-harbor", "glass-echoes", "last-matinee"
            )));
        mockMvc.perform(get("/api/v1/movies").param("sort", "runtime-desc"))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.movies[*].slug", contains(
                "last-matinee", "glass-echoes", "alpha-train", "paper-harbor"
            )));

        // Combined search + status + genre + language filter
        mockMvc.perform(get("/api/v1/movies")
                .param("q", "LAST")
                .param("status", "now-showing")
                .param("genre", "drama")
                .param("language", "english"))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.count").value(1))
            .andExpect(jsonPath("$.movies[0].slug").value("last-matinee"))
            .andExpect(jsonPath("$.movies[0].startingPriceInr").value(390))
            .andExpect(jsonPath("$.movies[0].bookableShowtimeCount").value(1))
            .andExpect(jsonPath("$.movies[0].firstBookableShowtimeId").value("fs-last-matinee-lumiere-20261214-2000"));

        // Valid filter with no matches -> 200 and empty list
        mockMvc.perform(get("/api/v1/movies").param("q", "NoSuchMovieTitle"))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.count").value(0))
            .andExpect(jsonPath("$.movies", hasSize(0)));

        // Detail endpoint includes cast, expandedSynopsis, startingPriceInr
        mockMvc.perform(get("/api/v1/movies/last-matinee"))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.id").value("mov-last-matinee"))
            .andExpect(jsonPath("$.director").value("Nadia Vance"))
            .andExpect(jsonPath("$.cast", contains("Julian Mercer", "Meera Nair")))
            .andExpect(jsonPath("$.startingPriceInr").value(390))
            .andExpect(jsonPath("$.bookableShowtimeCount").value(1))
            .andExpect(jsonPath("$.firstBookableShowtimeId").value("fs-last-matinee-lumiere-20261214-2000"));

        // Unknown slug -> 404 ProblemDetail; invalid filter -> 400 ProblemDetail
        mockMvc.perform(get("/api/v1/movies/does-not-exist"))
            .andExpect(status().isNotFound())
            .andExpect(jsonPath("$.errorCode").value("RESOURCE_NOT_FOUND"));
        mockMvc.perform(get("/api/v1/movies").param("status", "archived"))
            .andExpect(status().isBadRequest())
            .andExpect(jsonPath("$.errorCode").value("INVALID_QUERY_PARAMETER"));
        mockMvc.perform(get("/api/v1/movies").param("sort", "rating-desc"))
            .andExpect(status().isBadRequest())
            .andExpect(jsonPath("$.errorCode").value("INVALID_QUERY_PARAMETER"));
    }

    @Test
    void cinemaDiscoverySupportsSearchFiltersSortingAuditoriumsTodayCountsAnd404And400() throws Exception {
        // 2 today slots at Grand Lumiere: 1 elapsed (18:00 IST), 1 bookable (20:00 IST, 340 INR)
        saveIstShowtime(
            "fs-last-matinee-lumiere-20261214-1800",
            lastMatinee, lumiere, lumiereHall1,
            LocalDate.of(2026, 12, 14), LocalTime.of(18, 0),
            ScreeningFormat.FORMAT_70MM, 300, ShowtimeAvailability.AVAILABLE
        );
        saveIstShowtime(
            "fs-last-matinee-lumiere-20261214-2000",
            lastMatinee, lumiere, lumiereHall1,
            LocalDate.of(2026, 12, 14), LocalTime.of(20, 0),
            ScreeningFormat.FORMAT_70MM, 340, ShowtimeAvailability.AVAILABLE
        );

        // Anonymous GET /api/v1/cinemas sorted descending
        mockMvc.perform(get("/api/v1/cinemas").param("sort", "name-desc"))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.count").value(3))
            .andExpect(jsonPath("$.cinemas[*].slug", contains(
                "metro-picture-house", "grand-lumiere", "arcade-screening-room"
            )));

        // Combined area + format filter
        mockMvc.perform(get("/api/v1/cinemas")
                .param("area", "Indiranagar")
                .param("format", "70mm"))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.count").value(1))
            .andExpect(jsonPath("$.cinemas[0].slug").value("grand-lumiere"))
            .andExpect(jsonPath("$.cinemas[0].todayShowtimeCount").value(2))
            .andExpect(jsonPath("$.cinemas[0].todayBookableCount").value(1))
            .andExpect(jsonPath("$.cinemas[0].todayStartingPriceInr").value(340));

        // No match -> 200 []
        mockMvc.perform(get("/api/v1/cinemas").param("q", "Atlantis"))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.count").value(0))
            .andExpect(jsonPath("$.cinemas", hasSize(0)));

        // Detail includes auditoriums and canonical formats
        mockMvc.perform(get("/api/v1/cinemas/metro-picture-house"))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.slug").value("metro-picture-house"))
            .andExpect(jsonPath("$.auditoriums[*].code", contains("SCREEN_A", "SCREEN_B")))
            .andExpect(jsonPath("$.supportedFormats", containsInAnyOrder("70mm", "35mm", "IMAX", "2D")));

        // Unknown cinema -> 404; invalid format/sort -> 400
        mockMvc.perform(get("/api/v1/cinemas/unknown-house"))
            .andExpect(status().isNotFound())
            .andExpect(jsonPath("$.errorCode").value("RESOURCE_NOT_FOUND"));
        mockMvc.perform(get("/api/v1/cinemas").param("format", "VIP"))
            .andExpect(status().isBadRequest())
            .andExpect(jsonPath("$.errorCode").value("INVALID_QUERY_PARAMETER"));
    }

    @Test
    void istMidnightBoundariesElapsedSoldOutStartingPriceComingSoonAndCrossJourneyAgreement() throws Exception {
        // 1) Half-open IST date interval boundaries:
        // Exactly midnight 2026-12-14 00:00 IST -> belongs ONLY to 2026-12-14 (already elapsed vs 18:30 IST)
        saveIstShowtime(
            "fs-last-matinee-lumiere-20261214-0000",
            lastMatinee, lumiere, lumiereHall1,
            LocalDate.of(2026, 12, 14), LocalTime.of(0, 0),
            ScreeningFormat.FORMAT_2D, 220, ShowtimeAvailability.AVAILABLE
        );
        // Exact clock cutoff 18:30 IST -> elapsed == true, bookable == false
        saveIstShowtime(
            "fs-last-matinee-metro-20261214-1830",
            lastMatinee, metro, metroScreenB,
            LocalDate.of(2026, 12, 14), LocalTime.of(18, 30),
            ScreeningFormat.FORMAT_2D, 250, ShowtimeAvailability.AVAILABLE
        );
        // Cheapest future screening on 2026-12-14 is SOLD_OUT (260 INR)
        saveIstShowtime(
            "fs-last-matinee-metro-20261214-1915",
            lastMatinee, metro, metroScreenB,
            LocalDate.of(2026, 12, 14), LocalTime.of(19, 15),
            ScreeningFormat.FORMAT_2D, 260, ShowtimeAvailability.SOLD_OUT
        );
        // Next future screening on 2026-12-14 is bookable (390 INR, 70mm)
        saveIstShowtime(
            "fs-last-matinee-lumiere-20261214-2000",
            lastMatinee, lumiere, lumiereHall1,
            LocalDate.of(2026, 12, 14), LocalTime.of(20, 0),
            ScreeningFormat.FORMAT_70MM, 390, ShowtimeAvailability.AVAILABLE
        );
        // 23:59 IST on 2026-12-14 -> still in 2026-12-14 (420 INR IMAX at Metro)
        saveIstShowtime(
            "fs-last-matinee-metro-20261214-2359",
            lastMatinee, metro, metroScreenA,
            LocalDate.of(2026, 12, 14), LocalTime.of(23, 59),
            ScreeningFormat.IMAX, 420, ShowtimeAvailability.FILLING_FAST
        );
        // Midnight 2026-12-15 00:00 IST -> excluded from 2026-12-14, included in 2026-12-15
        saveIstShowtime(
            "fs-last-matinee-lumiere-20261215-0000",
            lastMatinee, lumiere, lumiereHall1,
            LocalDate.of(2026, 12, 15), LocalTime.of(0, 0),
            ScreeningFormat.FORMAT_70MM, 340, ShowtimeAvailability.AVAILABLE
        );
        // Coming Soon movie stray row in DB -> must be completely excluded from bookable results
        saveIstShowtime(
            "fs-glass-echoes-metro-20261214-2100",
            comingSoonEchoes, metro, metroScreenA,
            LocalDate.of(2026, 12, 14), LocalTime.of(21, 0),
            ScreeningFormat.IMAX, 199, ShowtimeAvailability.AVAILABLE
        );

        // Verify 2026-12-13 has 0 matches (midnight 2026-12-14 00:00 did NOT leak into previous UTC/IST day)
        mockMvc.perform(get("/api/v1/showtimes").param("date", "2026-12-13"))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.count").value(0))
            .andExpect(jsonPath("$.bookableCount").value(0))
            .andExpect(jsonPath("$.startingPriceInr").value(nullValue()));

        // Verify 2026-12-14 contains all 5 slots (00:00, 18:30, 19:15, 20:00, 23:59), excludes 2026-12-15 00:00 and Coming Soon
        // Starting price must ignore elapsed (220, 250) and cheaper SOLD_OUT (260), returning 390!
        mockMvc.perform(get("/api/v1/showtimes").param("date", "2026-12-14"))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.count").value(5))
            .andExpect(jsonPath("$.bookableCount").value(2))
            .andExpect(jsonPath("$.startingPriceInr").value(390))
            .andExpect(jsonPath("$.showtimes[*].id", contains(
                "fs-last-matinee-lumiere-20261214-0000",
                "fs-last-matinee-metro-20261214-1830",
                "fs-last-matinee-metro-20261214-1915",
                "fs-last-matinee-lumiere-20261214-2000",
                "fs-last-matinee-metro-20261214-2359"
            )))
            .andExpect(jsonPath("$.showtimes[0].elapsed").value(true))
            .andExpect(jsonPath("$.showtimes[0].bookable").value(false))
            .andExpect(jsonPath("$.showtimes[1].elapsed").value(true))
            .andExpect(jsonPath("$.showtimes[1].bookable").value(false))
            .andExpect(jsonPath("$.showtimes[2].availability").value("SOLD_OUT"))
            .andExpect(jsonPath("$.showtimes[2].bookable").value(false))
            .andExpect(jsonPath("$.showtimes[3].priceInr").value(390))
            .andExpect(jsonPath("$.showtimes[3].bookable").value(true));

        // Verify 2026-12-15 gets ONLY the 00:00 IST midnight slot
        mockMvc.perform(get("/api/v1/showtimes").param("date", "2026-12-15"))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.count").value(1))
            .andExpect(jsonPath("$.showtimes[0].id").value("fs-last-matinee-lumiere-20261215-0000"))
            .andExpect(jsonPath("$.startingPriceInr").value(340));

        // Verify Coming Soon exclusion across movies detail, showtimes filter, and showtime by ID
        mockMvc.perform(get("/api/v1/movies/glass-echoes"))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.releaseStatus").value("COMING_SOON"))
            .andExpect(jsonPath("$.bookableShowtimeCount").value(0))
            .andExpect(jsonPath("$.startingPriceInr").value(nullValue()))
            .andExpect(jsonPath("$.firstBookableShowtimeId").value(nullValue()));
        mockMvc.perform(get("/api/v1/showtimes").param("movie", "glass-echoes"))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.count").value(0))
            .andExpect(jsonPath("$.startingPriceInr").value(nullValue()));
        mockMvc.perform(get("/api/v1/showtimes/fs-glass-echoes-metro-20261214-2100"))
            .andExpect(status().isNotFound())
            .andExpect(jsonPath("$.errorCode").value("RESOURCE_NOT_FOUND"));

        // Verify all-unbookable filter returns explicit startingPriceInr: null
        mockMvc.perform(get("/api/v1/showtimes")
                .param("date", "2026-12-14")
                .param("format", "2D"))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.count").value(3))
            .andExpect(jsonPath("$.bookableCount").value(0))
            .andExpect(jsonPath("$.startingPriceInr").value(nullValue()));

        // Verify cross-journey agreement: movie direction vs cinema direction vs canonical ID lookup
        String byMovieJson = mockMvc.perform(get("/api/v1/showtimes")
                .param("movie", "last-matinee")
                .param("date", "2026-12-14")
                .param("format", "70mm"))
            .andExpect(status().isOk())
            .andReturn()
            .getResponse()
            .getContentAsString();

        String byCinemaJson = mockMvc.perform(get("/api/v1/showtimes")
                .param("cinema", "grand-lumiere")
                .param("date", "2026-12-14")
                .param("format", "70mm"))
            .andExpect(status().isOk())
            .andReturn()
            .getResponse()
            .getContentAsString();

        String byIdJson = mockMvc.perform(get("/api/v1/showtimes/fs-last-matinee-lumiere-20261214-2000"))
            .andExpect(status().isOk())
            .andReturn()
            .getResponse()
            .getContentAsString();

        JsonNode fromMovie = objectMapper.readTree(byMovieJson).get("showtimes").get(0);
        JsonNode fromCinema = objectMapper.readTree(byCinemaJson).get("showtimes").get(0);
        JsonNode fromId = objectMapper.readTree(byIdJson);

        assertThat(fromMovie).isEqualTo(fromCinema);
        assertThat(fromMovie).isEqualTo(fromId);

        // Malformed date / unsupported format / unknown showtime -> proper 400 / 404 ProblemDetail
        mockMvc.perform(get("/api/v1/showtimes").param("date", "14-12-2026"))
            .andExpect(status().isBadRequest())
            .andExpect(jsonPath("$.errorCode").value("INVALID_QUERY_PARAMETER"));
        mockMvc.perform(get("/api/v1/showtimes").param("format", "4DX"))
            .andExpect(status().isBadRequest())
            .andExpect(jsonPath("$.errorCode").value("INVALID_QUERY_PARAMETER"));
        mockMvc.perform(get("/api/v1/showtimes/fs-missing-screening"))
            .andExpect(status().isNotFound())
            .andExpect(jsonPath("$.errorCode").value("RESOURCE_NOT_FOUND"));
    }

    @Test
    void databaseRejectsShowtimeWithMismatchedCinemaAndAuditorium() {
        ZonedDateTime istStart = ZonedDateTime.of(2026, 12, 16, 19, 0, 0, 0, CinemaTime.BUSINESS_ZONE);
        Instant start = istStart.toInstant();

        // lumiere paired with metroScreenA (belongs to metro!) must fail FK constraint fk_showtimes_cinema_auditorium
        assertThatThrownBy(() -> showtimeRepository.saveAndFlush(new ShowtimeEntity(
            "fs-invalid-auditorium-owner",
            lastMatinee,
            lumiere,
            metroScreenA,
            start,
            start.plusSeconds(7200),
            ScreeningFormat.FORMAT_70MM,
            "English",
            350,
            ShowtimeAvailability.AVAILABLE
        ))).isInstanceOf(DataIntegrityViolationException.class);
    }

    private void saveIstShowtime(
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
        ShowtimeEntity saved = showtimeRepository.save(new ShowtimeEntity(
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
        if (movie.getReleaseStatus() == ReleaseStatus.NOW_SHOWING) {
            seatInventoryInitializationService.initializeInventoryForShowtime(saved.getId());
        }
    }
}
