package com.flickseat.admin;

import static org.assertj.core.api.Assertions.assertThat;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.flickseat.auth.UserEntity;
import com.flickseat.auth.UserRepository;
import com.flickseat.auth.UserRole;
import com.flickseat.catalog.MovieEntity;
import com.flickseat.catalog.MovieRepository;
import com.flickseat.catalog.ReleaseStatus;
import com.flickseat.cinema.AuditoriumEntity;
import com.flickseat.cinema.AuditoriumRepository;
import com.flickseat.cinema.CinemaEntity;
import com.flickseat.cinema.CinemaRepository;
import com.flickseat.cinema.PhysicalSeatInitializationService;
import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.concurrent.Callable;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.web.server.LocalServerPort;
import org.springframework.boot.testcontainers.service.connection.ServiceConnection;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.test.context.ActiveProfiles;
import org.testcontainers.containers.PostgreSQLContainer;
import org.testcontainers.junit.jupiter.Container;
import org.testcontainers.junit.jupiter.Testcontainers;

@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT)
@ActiveProfiles("test")
@Testcontainers
class Phase64AdminShowtimeIntegrationTest {

    @Container
    @ServiceConnection
    static final PostgreSQLContainer<?> POSTGRES = new PostgreSQLContainer<>("postgres:16.6-alpine");

    @LocalServerPort private int port;

    @Autowired private ObjectMapper objectMapper;
    @Autowired private JdbcTemplate jdbcTemplate;
    @Autowired private PasswordEncoder passwordEncoder;
    @Autowired private UserRepository userRepository;
    @Autowired private MovieRepository movieRepository;
    @Autowired private CinemaRepository cinemaRepository;
    @Autowired private AuditoriumRepository auditoriumRepository;
    @Autowired private PhysicalSeatInitializationService physicalSeatInit;

    private final HttpClient http = HttpClient.newBuilder()
        .followRedirects(HttpClient.Redirect.NEVER)
        .build();

    private MovieEntity movie;
    private MovieEntity comingSoonMovie;
    private CinemaEntity cinema;
    private AuditoriumEntity auditorium;

    @BeforeEach
    void setup() {
        jdbcTemplate.execute("DELETE FROM SPRING_SESSION");
        jdbcTemplate.execute("DELETE FROM booking_idempotency_records");
        jdbcTemplate.execute("DELETE FROM booking_items");
        jdbcTemplate.execute("DELETE FROM bookings");
        jdbcTemplate.execute("DELETE FROM hold_idempotency_records");
        jdbcTemplate.execute("DELETE FROM seat_hold_items");
        jdbcTemplate.execute("DELETE FROM showtime_seat_inventory");
        jdbcTemplate.execute("DELETE FROM seat_holds");
        jdbcTemplate.execute("DELETE FROM showtimes");
        jdbcTemplate.execute("DELETE FROM auditorium_seats");
        jdbcTemplate.execute("DELETE FROM auditoriums");
        jdbcTemplate.execute("DELETE FROM cinemas");
        jdbcTemplate.execute("DELETE FROM movies");
        jdbcTemplate.execute("DELETE FROM users");

        movie = movieRepository.save(new MovieEntity(
            "mov-64-1", "night-reel", "Night Reel", "Syn", "Drama", 120,
            "English", "UA", ReleaseStatus.NOW_SHOWING, "/posters/night-reel.svg", "2D, 70mm"
        ));
        comingSoonMovie = movieRepository.save(new MovieEntity(
            "mov-64-cs", "future-film", "Future Film", "Syn", "Sci-Fi", 100,
            "English", "UA", ReleaseStatus.COMING_SOON, "/posters/future.svg", "2D"
        ));
        cinema = cinemaRepository.save(new CinemaEntity(
            "cin-64-1", "lumiere-hall", "Lumiere Hall", "Central", "Central", "1 Main St", "Short", "Long", "/c/1.svg"
        ));
        auditorium = auditoriumRepository.save(
            new AuditoriumEntity(cinema, "HALL-1", "Hall One", 4, 5, 2, "2D, 70mm")
        );
        physicalSeatInit.ensurePhysicalSeatsForAuditorium(auditorium); // 20 physical seats
    }

    private String url(String path) {
        return "http://localhost:" + port + path;
    }

    private record AuthSession(String cookie, String csrfToken) {
    }

    private AuthSession fetchCsrf(String existingCookie) throws Exception {
        HttpRequest.Builder req = HttpRequest.newBuilder(URI.create(url("/api/v1/auth/csrf")))
            .header("Origin", "http://localhost:5173").GET();
        if (existingCookie != null) req.header("Cookie", existingCookie);
        HttpResponse<String> resp = http.send(req.build(), HttpResponse.BodyHandlers.ofString());
        assertThat(resp.statusCode()).isEqualTo(200);
        String token = objectMapper.readTree(resp.body()).get("token").asText();
        String cookie = extractCookie(resp.headers().allValues("Set-Cookie"));
        return new AuthSession(cookie != null ? cookie : existingCookie, token);
    }

    private AuthSession login(String email, String password) throws Exception {
        AuthSession pre = fetchCsrf(null);
        HttpResponse<String> resp = http.send(
            HttpRequest.newBuilder(URI.create(url("/api/v1/auth/login")))
                .header("Origin", "http://localhost:5173")
                .header("Content-Type", "application/json")
                .header("Cookie", pre.cookie())
                .header("X-CSRF-TOKEN", pre.csrfToken())
                .POST(HttpRequest.BodyPublishers.ofString(
                    objectMapper.writeValueAsString(Map.of("email", email, "password", password))
                ))
                .build(),
            HttpResponse.BodyHandlers.ofString()
        );
        assertThat(resp.statusCode()).isEqualTo(200);
        String rotated = extractCookie(resp.headers().allValues("Set-Cookie"));
        return fetchCsrf(rotated != null ? rotated : pre.cookie());
    }

    private String extractCookie(List<String> headers) {
        for (String h : headers) {
            if (h.startsWith("FLICKSEAT_SESSION=")) {
                int semi = h.indexOf(';');
                return semi > 0 ? h.substring(0, semi) : h;
            }
        }
        return null;
    }

    private void createUser(String email, String pass, UserRole role) {
        userRepository.save(new UserEntity("usr-" + UUID.randomUUID(), email, passwordEncoder.encode(pass), role));
    }

    @Test
    void enforcesRbacCsrfAndValidationOnAdminShowtimes() throws Exception {
        createUser("cust-64@example.com", "CustPass!123", UserRole.CUSTOMER);
        createUser("adm-64@example.com", "AdminPass!123", UserRole.ADMIN);

        Instant start = Instant.now().plus(2, ChronoUnit.DAYS).truncatedTo(ChronoUnit.MINUTES);
        String validJson = objectMapper.writeValueAsString(Map.of(
            "movieId", movie.getPublicId(),
            "cinemaId", cinema.getPublicId(),
            "auditoriumCode", auditorium.getCode(),
            "format", "2D",
            "language", "English",
            "startsAt", start.toString(),
            "basePriceInr", 300
        ));

        // Anonymous GET -> 401
        assertThat(http.send(
            HttpRequest.newBuilder(URI.create(url("/api/v1/admin/showtimes"))).GET().build(),
            HttpResponse.BodyHandlers.ofString()
        ).statusCode()).isEqualTo(401);

        // CUSTOMER POST (spoofed header) -> 403
        AuthSession cust = login("cust-64@example.com", "CustPass!123");
        assertThat(http.send(
            HttpRequest.newBuilder(URI.create(url("/api/v1/admin/showtimes")))
                .header("Cookie", cust.cookie()).header("X-CSRF-TOKEN", cust.csrfToken())
                .header("X-User-Role", "ADMIN").header("Content-Type", "application/json")
                .POST(HttpRequest.BodyPublishers.ofString(validJson)).build(),
            HttpResponse.BodyHandlers.ofString()
        ).statusCode()).isEqualTo(403);

        // ADMIN missing CSRF -> 403 CSRF_TOKEN_INVALID
        AuthSession adm = login("adm-64@example.com", "AdminPass!123");
        HttpResponse<String> noCsrf = http.send(
            HttpRequest.newBuilder(URI.create(url("/api/v1/admin/showtimes")))
                .header("Cookie", adm.cookie()).header("Content-Type", "application/json")
                .POST(HttpRequest.BodyPublishers.ofString(validJson)).build(),
            HttpResponse.BodyHandlers.ofString()
        );
        assertThat(noCsrf.statusCode()).isEqualTo(403);

        // COMING_SOON movie rejected -> 400
        String csJson = objectMapper.writeValueAsString(Map.of(
            "movieId", comingSoonMovie.getPublicId(),
            "cinemaId", cinema.getPublicId(),
            "auditoriumCode", auditorium.getCode(),
            "format", "2D", "language", "English",
            "startsAt", start.toString(), "basePriceInr", 300
        ));
        assertThat(http.send(
            HttpRequest.newBuilder(URI.create(url("/api/v1/admin/showtimes")))
                .header("Cookie", adm.cookie()).header("X-CSRF-TOKEN", adm.csrfToken())
                .header("Content-Type", "application/json")
                .POST(HttpRequest.BodyPublishers.ofString(csJson)).build(),
            HttpResponse.BodyHandlers.ofString()
        ).statusCode()).isEqualTo(400);

        // Unsupported format -> 400
        String badFmtJson = objectMapper.writeValueAsString(Map.of(
            "movieId", movie.getPublicId(), "cinemaId", cinema.getPublicId(),
            "auditoriumCode", auditorium.getCode(), "format", "IMAX",
            "language", "English", "startsAt", start.toString(), "basePriceInr", 300
        ));
        assertThat(http.send(
            HttpRequest.newBuilder(URI.create(url("/api/v1/admin/showtimes")))
                .header("Cookie", adm.cookie()).header("X-CSRF-TOKEN", adm.csrfToken())
                .header("Content-Type", "application/json")
                .POST(HttpRequest.BodyPublishers.ofString(badFmtJson)).build(),
            HttpResponse.BodyHandlers.ofString()
        ).statusCode()).isEqualTo(400);

        // Past start time -> 400
        String pastJson = objectMapper.writeValueAsString(Map.of(
            "movieId", movie.getPublicId(), "cinemaId", cinema.getPublicId(),
            "auditoriumCode", auditorium.getCode(), "format", "2D",
            "language", "English", "startsAt", Instant.now().minus(1, ChronoUnit.HOURS).toString(),
            "basePriceInr", 300
        ));
        assertThat(http.send(
            HttpRequest.newBuilder(URI.create(url("/api/v1/admin/showtimes")))
                .header("Cookie", adm.cookie()).header("X-CSRF-TOKEN", adm.csrfToken())
                .header("Content-Type", "application/json")
                .POST(HttpRequest.BodyPublishers.ofString(pastJson)).build(),
            HttpResponse.BodyHandlers.ofString()
        ).statusCode()).isEqualTo(400);
    }

    @Test
    void atomicInventoryOverlapAdjacentConcurrentCreationAndSafePatch() throws Exception {
        createUser("adm-64b@example.com", "AdminPass!123", UserRole.ADMIN);
        AuthSession adm = login("adm-64b@example.com", "AdminPass!123");

        Instant t0 = Instant.now().plus(2, ChronoUnit.DAYS).truncatedTo(ChronoUnit.MINUTES);
        String body1 = objectMapper.writeValueAsString(Map.of(
            "movieId", movie.getPublicId(), "cinemaId", cinema.getPublicId(),
            "auditoriumCode", auditorium.getCode(), "format", "2D",
            "language", "English", "startsAt", t0.toString(), "basePriceInr", 300
        ));

        // 1. Create screening -> 201 with 20 available seats
        HttpResponse<String> r1 = http.send(
            HttpRequest.newBuilder(URI.create(url("/api/v1/admin/showtimes")))
                .header("Cookie", adm.cookie()).header("X-CSRF-TOKEN", adm.csrfToken())
                .header("Content-Type", "application/json")
                .POST(HttpRequest.BodyPublishers.ofString(body1)).build(),
            HttpResponse.BodyHandlers.ofString()
        );
        assertThat(r1.statusCode()).isEqualTo(201);
        JsonNode s1 = objectMapper.readTree(r1.body());
        String sid1 = s1.get("showtimeId").asText();
        assertThat(s1.get("totalSeats").asLong()).isEqualTo(20);
        assertThat(s1.get("availableSeats").asLong()).isEqualTo(20);
        assertThat(s1.get("bookedSeats").asLong()).isZero();
        assertThat(s1.get("heldSeats").asLong()).isZero();

        // 2. Public discovery agrees on canonical showtime ID
        HttpResponse<String> pub = http.send(
            HttpRequest.newBuilder(URI.create(url("/api/v1/showtimes/" + sid1))).GET().build(),
            HttpResponse.BodyHandlers.ofString()
        );
        assertThat(pub.statusCode()).isEqualTo(200);
        assertThat(objectMapper.readTree(pub.body()).get("id").asText()).isEqualTo(sid1);

        // 3. Overlapping screening (t0 + 60m) -> 409 SHOWTIME_SCHEDULE_CONFLICT
        String overlapBody = objectMapper.writeValueAsString(Map.of(
            "movieId", movie.getPublicId(), "cinemaId", cinema.getPublicId(),
            "auditoriumCode", auditorium.getCode(), "format", "70mm",
            "language", "English", "startsAt", t0.plus(60, ChronoUnit.MINUTES).toString(),
            "basePriceInr", 350
        ));
        HttpResponse<String> overlap = http.send(
            HttpRequest.newBuilder(URI.create(url("/api/v1/admin/showtimes")))
                .header("Cookie", adm.cookie()).header("X-CSRF-TOKEN", adm.csrfToken())
                .header("Content-Type", "application/json")
                .POST(HttpRequest.BodyPublishers.ofString(overlapBody)).build(),
            HttpResponse.BodyHandlers.ofString()
        );
        assertThat(overlap.statusCode()).isEqualTo(409);
        assertThat(objectMapper.readTree(overlap.body()).get("errorCode").asText())
            .isEqualTo("SHOWTIME_SCHEDULE_CONFLICT");

        // 4. Adjacent non-overlapping screening (t0 + 120m) -> 201
        String adjBody = objectMapper.writeValueAsString(Map.of(
            "movieId", movie.getPublicId(), "cinemaId", cinema.getPublicId(),
            "auditoriumCode", auditorium.getCode(), "format", "2D",
            "language", "English", "startsAt", t0.plus(120, ChronoUnit.MINUTES).toString(),
            "basePriceInr", 320
        ));
        assertThat(http.send(
            HttpRequest.newBuilder(URI.create(url("/api/v1/admin/showtimes")))
                .header("Cookie", adm.cookie()).header("X-CSRF-TOKEN", adm.csrfToken())
                .header("Content-Type", "application/json")
                .POST(HttpRequest.BodyPublishers.ofString(adjBody)).build(),
            HttpResponse.BodyHandlers.ofString()
        ).statusCode()).isEqualTo(201);

        // 5. Concurrent overlapping creation (t0 + 300m): exactly ONE 201 and ONE 409
        Instant tRace = t0.plus(300, ChronoUnit.MINUTES);
        String raceBody = objectMapper.writeValueAsString(Map.of(
            "movieId", movie.getPublicId(), "cinemaId", cinema.getPublicId(),
            "auditoriumCode", auditorium.getCode(), "format", "2D",
            "language", "English", "startsAt", tRace.toString(), "basePriceInr", 300
        ));
        CountDownLatch ready = new CountDownLatch(2);
        CountDownLatch go = new CountDownLatch(1);
        ExecutorService pool = Executors.newFixedThreadPool(2);
        Callable<Integer> task = () -> {
            ready.countDown();
            go.await();
            return http.send(
                HttpRequest.newBuilder(URI.create(url("/api/v1/admin/showtimes")))
                    .header("Cookie", adm.cookie()).header("X-CSRF-TOKEN", adm.csrfToken())
                    .header("Content-Type", "application/json")
                    .POST(HttpRequest.BodyPublishers.ofString(raceBody)).build(),
                HttpResponse.BodyHandlers.ofString()
            ).statusCode();
        };
        Future<Integer> f1 = pool.submit(task);
        Future<Integer> f2 = pool.submit(task);
        ready.await();
        go.countDown();
        List<Integer> statuses = List.of(f1.get(), f2.get());
        pool.shutdown();
        assertThat(statuses).containsExactlyInAnyOrder(201, 409);

        // 6. Safe PATCH: language allowed (200), basePriceInr immutable (400)
        HttpResponse<String> patchOk = http.send(
            HttpRequest.newBuilder(URI.create(url("/api/v1/admin/showtimes/" + sid1)))
                .header("Cookie", adm.cookie()).header("X-CSRF-TOKEN", adm.csrfToken())
                .header("Content-Type", "application/json")
                .method("PATCH", HttpRequest.BodyPublishers.ofString(
                    objectMapper.writeValueAsString(Map.of("language", "English (Subtitled)"))
                )).build(),
            HttpResponse.BodyHandlers.ofString()
        );
        assertThat(patchOk.statusCode()).isEqualTo(200);
        assertThat(objectMapper.readTree(patchOk.body()).get("language").asText())
            .isEqualTo("English (Subtitled)");

        HttpResponse<String> patchPrice = http.send(
            HttpRequest.newBuilder(URI.create(url("/api/v1/admin/showtimes/" + sid1)))
                .header("Cookie", adm.cookie()).header("X-CSRF-TOKEN", adm.csrfToken())
                .header("Content-Type", "application/json")
                .method("PATCH", HttpRequest.BodyPublishers.ofString(
                    objectMapper.writeValueAsString(Map.of("basePriceInr", 999))
                )).build(),
            HttpResponse.BodyHandlers.ofString()
        );
        assertThat(patchPrice.statusCode()).isEqualTo(400);

        // 7. Listing with filters
        HttpResponse<String> listed = http.send(
            HttpRequest.newBuilder(URI.create(url("/api/v1/admin/showtimes?timing=UPCOMING&movieId=" + movie.getPublicId())))
                .header("Cookie", adm.cookie()).GET().build(),
            HttpResponse.BodyHandlers.ofString()
        );
        assertThat(listed.statusCode()).isEqualTo(200);
        assertThat(objectMapper.readTree(listed.body()).get("totalElements").asLong()).isEqualTo(3);
    }
}
