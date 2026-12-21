package com.flickseat;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.hamcrest.Matchers.containsString;
import static org.hamcrest.Matchers.not;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.csrf;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.options;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.header;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.flickseat.catalog.MovieEntity;
import com.flickseat.catalog.MovieRepository;
import com.flickseat.catalog.ReleaseStatus;
import com.flickseat.cinema.AuditoriumEntity;
import com.flickseat.cinema.AuditoriumRepository;
import com.flickseat.cinema.AuditoriumSeatEntity;
import com.flickseat.cinema.AuditoriumSeatRepository;
import com.flickseat.cinema.CinemaEntity;
import com.flickseat.cinema.CinemaRepository;
import com.flickseat.cinema.SeatCategory;
import com.flickseat.inventory.ShowtimeSeatInventoryRepository;
import com.flickseat.showtime.ScreeningFormat;
import com.flickseat.showtime.ShowtimeAvailability;
import com.flickseat.showtime.ShowtimeEntity;
import com.flickseat.showtime.ShowtimeRepository;
import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.List;
import org.flywaydb.core.Flyway;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.testcontainers.service.connection.ServiceConnection;
import org.springframework.context.ApplicationContext;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.http.HttpHeaders;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.web.servlet.MockMvc;
import org.testcontainers.containers.PostgreSQLContainer;
import org.testcontainers.junit.jupiter.Container;
import org.testcontainers.junit.jupiter.Testcontainers;

@SpringBootTest
@AutoConfigureMockMvc
@ActiveProfiles("test")
@Testcontainers
class FlickSeatFoundationIntegrationTest {

    @Container
    @ServiceConnection
    static final PostgreSQLContainer<?> POSTGRES = new PostgreSQLContainer<>("postgres:16.6-alpine");

    @Autowired
    private ApplicationContext applicationContext;

    @Autowired
    private MockMvc mockMvc;

    @Autowired
    private Flyway flyway;

    @Autowired
    private JdbcTemplate jdbcTemplate;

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
    private ShowtimeSeatInventoryRepository showtimeSeatInventoryRepository;

    @BeforeEach
    void cleanDatabase() {
        jdbcTemplate.execute("DELETE FROM booking_idempotency_records");
        jdbcTemplate.execute("DELETE FROM booking_items");
        jdbcTemplate.execute("DELETE FROM bookings");
        jdbcTemplate.execute("DELETE FROM hold_idempotency_records");
        jdbcTemplate.execute("DELETE FROM seat_hold_items");
        jdbcTemplate.execute("UPDATE showtime_seat_inventory SET status = 'AVAILABLE', active_hold_id = NULL WHERE active_hold_id IS NOT NULL");
        jdbcTemplate.execute("DELETE FROM seat_holds");
        showtimeSeatInventoryRepository.deleteAllInBatch();
        showtimeRepository.deleteAllInBatch();
        auditoriumSeatRepository.deleteAllInBatch();
        auditoriumRepository.deleteAllInBatch();
        cinemaRepository.deleteAllInBatch();
        movieRepository.deleteAllInBatch();
    }

    @Test
    void contextLoadsFlywayAppliedAndSchemaValidatedAgainstEmptyDb() {
        assertThat(applicationContext).isNotNull();
        assertThat(flyway.info().applied()).hasSize(6);
        assertThat(flyway.info().applied()[0].getVersion().getVersion()).isEqualTo("1");
        assertThat(flyway.info().applied()[1].getVersion().getVersion()).isEqualTo("3");
        assertThat(flyway.info().applied()[2].getVersion().getVersion()).isEqualTo("4");
        assertThat(flyway.info().applied()[3].getVersion().getVersion()).isEqualTo("6");
        assertThat(flyway.info().applied()[4].getVersion().getVersion()).isEqualTo("7");
        assertThat(flyway.info().applied()[5].getVersion().getVersion()).isEqualTo("8");

        // Confirm core tables exist and are not pre-seeded by production migration
        List<String> tables = jdbcTemplate.queryForList(
            "SELECT tablename FROM pg_tables WHERE schemaname = 'public'",
            String.class
        );
        assertThat(tables).contains(
            "movies",
            "cinemas",
            "auditoriums",
            "auditorium_seats",
            "showtimes",
            "showtime_seat_inventory",
            "seat_holds",
            "seat_hold_items",
            "hold_idempotency_records",
            "bookings",
            "booking_items",
            "booking_idempotency_records",
            "users",
            "spring_session",
            "spring_session_attributes",
            "flyway_schema_history"
        );
        assertThat(movieRepository.count()).isZero();
    }

    @Test
    void healthAndVersionAndActuatorEndpointsWorkCorrectly() throws Exception {
        mockMvc.perform(get("/api/v1/health"))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.status").value("UP"))
            .andExpect(jsonPath("$.service").value("flickseat-backend"));

        mockMvc.perform(get("/api/v1/version"))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.name").value("FlickSeat API"))
            .andExpect(jsonPath("$.version").value("0.1.0"))
            .andExpect(jsonPath("$.apiVersion").value("v1"));

        mockMvc.perform(get("/actuator/health"))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.status").value("UP"))
            .andExpect(jsonPath("$.components.db.status").value("UP"))
            .andExpect(jsonPath("$.components.db.details").doesNotExist());

        mockMvc.perform(get("/actuator/health/readiness"))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.status").value("UP"));

        // Sensitive actuator endpoints are not exposed and fail closed (SEC-04)
        mockMvc.perform(get("/actuator/env"))
            .andExpect(status().isUnauthorized());
    }

    @Test
    void unknownRoutesAndUnsupportedMethodsReturnConsistentJsonProblemDetails() throws Exception {
        // Unmatched API GET routes fail closed with 401 ProblemDetail (SEC-03)
        mockMvc.perform(get("/api/v1/does-not-exist"))
            .andExpect(status().isUnauthorized())
            .andExpect(jsonPath("$.status").value(401))
            .andExpect(jsonPath("$.errorCode").value("AUTHENTICATION_REQUIRED"))
            .andExpect(jsonPath("$.timestamp").exists())
            .andExpect(jsonPath("$.detail", not(containsString("jdbc:"))));

        mockMvc.perform(post("/api/v1/health").with(csrf()))
            .andExpect(status().isMethodNotAllowed())
            .andExpect(jsonPath("$.status").value(405))
            .andExpect(jsonPath("$.errorCode").value("METHOD_NOT_ALLOWED"));
    }

    @Test
    void corsAllowsConfiguredOriginAndRejectsUnapprovedOrigins() throws Exception {
        mockMvc.perform(options("/api/v1/health")
                .header(HttpHeaders.ORIGIN, "http://localhost:5173")
                .header(HttpHeaders.ACCESS_CONTROL_REQUEST_METHOD, "GET"))
            .andExpect(status().isOk())
            .andExpect(header().string(HttpHeaders.ACCESS_CONTROL_ALLOW_ORIGIN, "http://localhost:5173"))
            .andExpect(header().string(HttpHeaders.ACCESS_CONTROL_ALLOW_CREDENTIALS, "true"));

        mockMvc.perform(get("/api/v1/health")
                .header(HttpHeaders.ORIGIN, "https://untrusted.example.com"))
            .andExpect(status().isForbidden())
            .andExpect(header().doesNotExist(HttpHeaders.ACCESS_CONTROL_ALLOW_ORIGIN));
    }

    @Test
    void rejectsDuplicateMovieAndCinemaSlugs() {
        movieRepository.saveAndFlush(sampleMovie("mov-1", "last-matinee"));

        assertThatThrownBy(() -> movieRepository.saveAndFlush(sampleMovie("mov-2", "last-matinee")))
            .isInstanceOf(DataIntegrityViolationException.class);

        cinemaRepository.saveAndFlush(sampleCinema("cin-1", "grand-lumiere"));

        assertThatThrownBy(() -> cinemaRepository.saveAndFlush(sampleCinema("cin-2", "grand-lumiere")))
            .isInstanceOf(DataIntegrityViolationException.class);
    }

    @Test
    void rejectsDuplicateAuditoriumSeatCoordinates() {
        CinemaEntity cinema = cinemaRepository.saveAndFlush(sampleCinema("cin-1", "grand-lumiere"));
        AuditoriumEntity hall = auditoriumRepository.saveAndFlush(
            new AuditoriumEntity(cinema, "HALL_01", "Hall 01", 8, 10, 5, "70mm,2D")
        );

        auditoriumSeatRepository.saveAndFlush(
            new AuditoriumSeatEntity(hall, "A1", "A", 0, 1, SeatCategory.CLASSIC, 0, true)
        );

        // Same (auditorium_id, row_label, seat_number) with different seat_code violates coordinate uniqueness
        assertThatThrownBy(() -> auditoriumSeatRepository.saveAndFlush(
            new AuditoriumSeatEntity(hall, "A1_DUP", "A", 0, 1, SeatCategory.CLASSIC, 0, false)
        )).isInstanceOf(DataIntegrityViolationException.class);
    }

    @Test
    void rejectsInvalidForeignKeysNegativeMoneyAndInvalidTimeRanges() {
        MovieEntity movie = movieRepository.saveAndFlush(sampleMovie("mov-1", "last-matinee"));
        CinemaEntity cinema = cinemaRepository.saveAndFlush(sampleCinema("cin-1", "grand-lumiere"));
        AuditoriumEntity hall = auditoriumRepository.saveAndFlush(
            new AuditoriumEntity(cinema, "HALL_01", "Hall 01", 8, 10, 5, "70mm,2D")
        );

        // Invalid foreign keys via native insert
        assertThatThrownBy(() -> jdbcTemplate.update(
            "INSERT INTO auditoriums (cinema_id, code, name, total_rows, seats_per_row, supported_formats) VALUES (?, ?, ?, ?, ?, ?)",
            999999L, "GHOST", "Ghost Hall", 5, 5, "2D"
        )).isInstanceOf(DataIntegrityViolationException.class);

        Instant now = Instant.now().truncatedTo(ChronoUnit.SECONDS);

        // Invalid FK in showtimes
        assertThatThrownBy(() -> jdbcTemplate.update(
            "INSERT INTO showtimes (public_id, movie_id, cinema_id, auditorium_id, starts_at, ends_at, format, language, base_price_inr, availability_status) " +
                "VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)",
            "fs-bad-fk", 999999L, cinema.getId(), hall.getId(),
            java.sql.Timestamp.from(now.plus(2, ChronoUnit.HOURS)),
            java.sql.Timestamp.from(now.plus(4, ChronoUnit.HOURS)),
            "FORMAT_2D", "English", 300, "AVAILABLE"
        )).isInstanceOf(DataIntegrityViolationException.class);

        // Negative monetary surcharge on seat
        assertThatThrownBy(() -> auditoriumSeatRepository.saveAndFlush(
            new AuditoriumSeatEntity(hall, "B1", "B", 1, 1, SeatCategory.PREMIUM, -50, false)
        )).isInstanceOf(DataIntegrityViolationException.class);

        // Negative base_price_inr on showtime
        assertThatThrownBy(() -> showtimeRepository.saveAndFlush(
            new ShowtimeEntity(
                "fs-neg-price",
                movie,
                cinema,
                hall,
                now.plus(2, ChronoUnit.HOURS),
                now.plus(4, ChronoUnit.HOURS),
                ScreeningFormat.FORMAT_70MM,
                "English",
                -100,
                ShowtimeAvailability.AVAILABLE
            )
        )).isInstanceOf(DataIntegrityViolationException.class);

        // Invalid showtime range (ends_at == starts_at)
        assertThatThrownBy(() -> showtimeRepository.saveAndFlush(
            new ShowtimeEntity(
                "fs-equal-times",
                movie,
                cinema,
                hall,
                now.plus(2, ChronoUnit.HOURS),
                now.plus(2, ChronoUnit.HOURS),
                ScreeningFormat.FORMAT_70MM,
                "English",
                340,
                ShowtimeAvailability.AVAILABLE
            )
        )).isInstanceOf(DataIntegrityViolationException.class);

        // Invalid showtime range (ends_at < starts_at)
        assertThatThrownBy(() -> showtimeRepository.saveAndFlush(
            new ShowtimeEntity(
                "fs-inverted-times",
                movie,
                cinema,
                hall,
                now.plus(4, ChronoUnit.HOURS),
                now.plus(2, ChronoUnit.HOURS),
                ScreeningFormat.FORMAT_70MM,
                "English",
                340,
                ShowtimeAvailability.AVAILABLE
            )
        )).isInstanceOf(DataIntegrityViolationException.class);

        // Valid showtime persists and reads cleanly
        ShowtimeEntity validShow = showtimeRepository.saveAndFlush(
            new ShowtimeEntity(
                "fs-last-matinee-lumiere-test",
                movie,
                cinema,
                hall,
                now.plus(2, ChronoUnit.HOURS),
                now.plus(4, ChronoUnit.HOURS),
                ScreeningFormat.FORMAT_70MM,
                "English",
                340,
                ShowtimeAvailability.AVAILABLE
            )
        );
        assertThat(showtimeRepository.findByPublicId(validShow.getPublicId())).isPresent();
    }

    private MovieEntity sampleMovie(String publicId, String slug) {
        return new MovieEntity(
            publicId,
            slug,
            "Last Matinee",
            "A projectionist discovers an unlabeled 70mm reel.",
            "Drama",
            124,
            "English",
            "PG-13",
            ReleaseStatus.NOW_SHOWING,
            "/posters/last-matinee.svg",
            "70mm,2D"
        );
    }

    private CinemaEntity sampleCinema(String publicId, String slug) {
        return new CinemaEntity(
            publicId,
            slug,
            "Grand Lumiere",
            "Indiranagar",
            "100 Feet Road, Indiranagar",
            "100 Feet Road, Indiranagar, Bengaluru",
            "Art Deco repertory cinema.",
            "Dual-projector 70mm repertory palace.",
            "/cinemas/grand-lumiere.svg"
        );
    }
}
