package com.flickseat.admin;

import static org.assertj.core.api.Assertions.assertThat;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.flickseat.auth.UserEntity;
import com.flickseat.auth.UserRepository;
import com.flickseat.auth.UserRole;
import com.flickseat.booking.BookingEntity;
import com.flickseat.booking.BookingItemEntity;
import com.flickseat.booking.BookingItemRepository;
import com.flickseat.booking.BookingRepository;
import com.flickseat.booking.BookingStatus;
import com.flickseat.booking.CheckoutMode;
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
import com.flickseat.hold.HoldStatus;
import com.flickseat.hold.SeatHoldEntity;
import com.flickseat.hold.SeatHoldRepository;
import com.flickseat.inventory.SeatInventoryStatus;
import com.flickseat.inventory.ShowtimeSeatInventoryEntity;
import com.flickseat.inventory.ShowtimeSeatInventoryRepository;
import com.flickseat.showtime.ScreeningFormat;
import com.flickseat.showtime.ShowtimeAvailability;
import com.flickseat.showtime.ShowtimeEntity;
import com.flickseat.showtime.ShowtimeRepository;
import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.List;
import java.util.Map;
import java.util.UUID;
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
class Phase62AdminMovieIntegrationTest {

    @Container
    @ServiceConnection
    static final PostgreSQLContainer<?> POSTGRES = new PostgreSQLContainer<>("postgres:16.6-alpine");

    @LocalServerPort
    private int port;

    @Autowired
    private ObjectMapper objectMapper;

    @Autowired
    private JdbcTemplate jdbcTemplate;

    @Autowired
    private PasswordEncoder passwordEncoder;

    @Autowired
    private UserRepository userRepository;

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
    private SeatHoldRepository seatHoldRepository;

    @Autowired
    private BookingRepository bookingRepository;

    @Autowired
    private BookingItemRepository bookingItemRepository;

    private final HttpClient http = HttpClient.newBuilder()
        .followRedirects(HttpClient.Redirect.NEVER)
        .build();

    @BeforeEach
    void resetDatabase() {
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
    }

    private String url(String path) {
        return "http://localhost:" + port + path;
    }

    private record AuthSession(String cookie, String csrfToken) {
    }

    private AuthSession fetchCsrf(String existingCookie) throws Exception {
        HttpRequest.Builder req = HttpRequest.newBuilder(URI.create(url("/api/v1/auth/csrf")))
            .header("Origin", "http://localhost:5173")
            .GET();
        if (existingCookie != null) {
            req.header("Cookie", existingCookie);
        }
        HttpResponse<String> resp = http.send(req.build(), HttpResponse.BodyHandlers.ofString());
        assertThat(resp.statusCode()).isEqualTo(200);
        String token = objectMapper.readTree(resp.body()).get("token").asText();
        String cookie = extractSessionCookie(resp.headers().allValues("Set-Cookie"));
        return new AuthSession(cookie != null ? cookie : existingCookie, token);
    }

    private AuthSession login(String email, String password) throws Exception {
        AuthSession pre = fetchCsrf(null);
        String body = objectMapper.writeValueAsString(Map.of("email", email, "password", password));
        HttpResponse<String> resp = http.send(
            HttpRequest.newBuilder(URI.create(url("/api/v1/auth/login")))
                .header("Origin", "http://localhost:5173")
                .header("Content-Type", "application/json")
                .header("Cookie", pre.cookie())
                .header("X-CSRF-TOKEN", pre.csrfToken())
                .POST(HttpRequest.BodyPublishers.ofString(body))
                .build(),
            HttpResponse.BodyHandlers.ofString()
        );
        assertThat(resp.statusCode()).isEqualTo(200);
        String rotated = extractSessionCookie(resp.headers().allValues("Set-Cookie"));
        return fetchCsrf(rotated != null ? rotated : pre.cookie());
    }

    private String extractSessionCookie(List<String> setCookies) {
        for (String header : setCookies) {
            if (header.startsWith("FLICKSEAT_SESSION=")) {
                int semi = header.indexOf(';');
                return semi > 0 ? header.substring(0, semi) : header;
            }
        }
        return null;
    }

    private UserEntity createUser(String email, String password, UserRole role) {
        return userRepository.save(new UserEntity(
            "usr-" + UUID.randomUUID(),
            email,
            passwordEncoder.encode(password),
            role
        ));
    }

    private Map<String, Object> validCreatePayload(String slug, String title) {
        return Map.ofEntries(
            Map.entry("slug", slug),
            Map.entry("title", title),
            Map.entry("tagline", "A late night at the booth."),
            Map.entry("synopsis", "An intimate portrait of a single-screen projectionist."),
            Map.entry("genre", "Drama"),
            Map.entry("durationMinutes", 118),
            Map.entry("language", "English"),
            Map.entry("ageRating", "UA"),
            Map.entry("director", "Meera Nair"),
            Map.entry("releaseWindow", "December 2026"),
            Map.entry("releaseLabel", "Now Showing"),
            Map.entry("releaseStatus", "NOW_SHOWING"),
            Map.entry("posterPath", "/posters/projectionist.svg"),
            Map.entry("posterAlt", "Geometric cinema projector poster"),
            Map.entry("supportedFormats", List.of("70mm", "2D", "2d")),
            Map.entry("castMembers", List.of("Ananya Rao", "Dev Kulkarni"))
        );
    }

    @Test
    void enforcesRoleAccessAndCsrfProtectionOnAdminMovieEndpoints() throws Exception {
        createUser("cust-62@example.com", "CustPass!123", UserRole.CUSTOMER);
        createUser("adm-62@example.com", "AdminPass!123", UserRole.ADMIN);

        String createJson = objectMapper.writeValueAsString(validCreatePayload("silver-reel", "Silver Reel"));

        // Anonymous GET -> 401
        HttpResponse<String> anonGet = http.send(
            HttpRequest.newBuilder(URI.create(url("/api/v1/admin/movies"))).GET().build(),
            HttpResponse.BodyHandlers.ofString()
        );
        assertThat(anonGet.statusCode()).isEqualTo(401);

        // CUSTOMER GET & POST (with spoofed role header) -> 403
        AuthSession cust = login("cust-62@example.com", "CustPass!123");
        HttpResponse<String> custGet = http.send(
            HttpRequest.newBuilder(URI.create(url("/api/v1/admin/movies")))
                .header("Cookie", cust.cookie())
                .header("X-User-Role", "ADMIN")
                .GET()
                .build(),
            HttpResponse.BodyHandlers.ofString()
        );
        assertThat(custGet.statusCode()).isEqualTo(403);

        HttpResponse<String> custPost = http.send(
            HttpRequest.newBuilder(URI.create(url("/api/v1/admin/movies")))
                .header("Cookie", cust.cookie())
                .header("X-CSRF-TOKEN", cust.csrfToken())
                .header("X-User-Role", "ADMIN")
                .header("Content-Type", "application/json")
                .POST(HttpRequest.BodyPublishers.ofString(createJson))
                .build(),
            HttpResponse.BodyHandlers.ofString()
        );
        assertThat(custPost.statusCode()).isEqualTo(403);

        // ADMIN POST without CSRF -> 403 CSRF_TOKEN_INVALID
        AuthSession adm = login("adm-62@example.com", "AdminPass!123");
        HttpResponse<String> missingCsrf = http.send(
            HttpRequest.newBuilder(URI.create(url("/api/v1/admin/movies")))
                .header("Cookie", adm.cookie())
                .header("Content-Type", "application/json")
                .POST(HttpRequest.BodyPublishers.ofString(createJson))
                .build(),
            HttpResponse.BodyHandlers.ofString()
        );
        assertThat(missingCsrf.statusCode()).isEqualTo(403);
        assertThat(objectMapper.readTree(missingCsrf.body()).get("errorCode").asText())
            .isEqualTo("CSRF_TOKEN_INVALID");
    }

    @Test
    void supportsCreateUpdateValidationDuplicateSlugSearchPaginationAndPublicDiscovery() throws Exception {
        createUser("adm-62b@example.com", "AdminPass!123", UserRole.ADMIN);
        AuthSession adm = login("adm-62b@example.com", "AdminPass!123");

        // 1. Create movie -> 201
        HttpResponse<String> createResp = http.send(
            HttpRequest.newBuilder(URI.create(url("/api/v1/admin/movies")))
                .header("Cookie", adm.cookie())
                .header("X-CSRF-TOKEN", adm.csrfToken())
                .header("Content-Type", "application/json")
                .POST(HttpRequest.BodyPublishers.ofString(
                    objectMapper.writeValueAsString(validCreatePayload("alpha-film", "Alpha Film"))
                ))
                .build(),
            HttpResponse.BodyHandlers.ofString()
        );
        assertThat(createResp.statusCode()).isEqualTo(201);
        JsonNode created = objectMapper.readTree(createResp.body());
        String movieId = created.get("movieId").asText();
        assertThat(movieId).startsWith("mov-");
        assertThat(created.get("slug").asText()).isEqualTo("alpha-film");
        assertThat(created.get("supportedFormats")).hasSize(2); // 70mm, 2D deduplicated

        // 2. Duplicate slug -> 409 DUPLICATE_MOVIE_SLUG
        HttpResponse<String> dupResp = http.send(
            HttpRequest.newBuilder(URI.create(url("/api/v1/admin/movies")))
                .header("Cookie", adm.cookie())
                .header("X-CSRF-TOKEN", adm.csrfToken())
                .header("Content-Type", "application/json")
                .POST(HttpRequest.BodyPublishers.ofString(
                    objectMapper.writeValueAsString(validCreatePayload("alpha-film", "Alpha Copy"))
                ))
                .build(),
            HttpResponse.BodyHandlers.ofString()
        );
        assertThat(dupResp.statusCode()).isEqualTo(409);
        assertThat(objectMapper.readTree(dupResp.body()).get("errorCode").asText())
            .isEqualTo("DUPLICATE_MOVIE_SLUG");

        // 3. Validation failures: invalid poster scheme + negative duration -> 400
        Map<String, Object> badPayload = new java.util.HashMap<>(validCreatePayload("bad-film", "Bad Film"));
        badPayload.put("durationMinutes", 0);
        HttpResponse<String> badDur = http.send(
            HttpRequest.newBuilder(URI.create(url("/api/v1/admin/movies")))
                .header("Cookie", adm.cookie())
                .header("X-CSRF-TOKEN", adm.csrfToken())
                .header("Content-Type", "application/json")
                .POST(HttpRequest.BodyPublishers.ofString(objectMapper.writeValueAsString(badPayload)))
                .build(),
            HttpResponse.BodyHandlers.ofString()
        );
        assertThat(badDur.statusCode()).isEqualTo(400);

        badPayload.put("durationMinutes", 100);
        badPayload.put("posterPath", "javascript:alert(1)");
        HttpResponse<String> badPoster = http.send(
            HttpRequest.newBuilder(URI.create(url("/api/v1/admin/movies")))
                .header("Cookie", adm.cookie())
                .header("X-CSRF-TOKEN", adm.csrfToken())
                .header("Content-Type", "application/json")
                .POST(HttpRequest.BodyPublishers.ofString(objectMapper.writeValueAsString(badPayload)))
                .build(),
            HttpResponse.BodyHandlers.ofString()
        );
        assertThat(badPoster.statusCode()).isEqualTo(400);

        // 4. Create second movie for pagination & search
        Map<String, Object> secondPayload = new java.util.HashMap<>(validCreatePayload("beta-film", "Beta Film"));
        secondPayload.put("releaseStatus", "COMING_SOON");
        HttpResponse<String> secondResp = http.send(
            HttpRequest.newBuilder(URI.create(url("/api/v1/admin/movies")))
                .header("Cookie", adm.cookie())
                .header("X-CSRF-TOKEN", adm.csrfToken())
                .header("Content-Type", "application/json")
                .POST(HttpRequest.BodyPublishers.ofString(objectMapper.writeValueAsString(secondPayload)))
                .build(),
            HttpResponse.BodyHandlers.ofString()
        );
        assertThat(secondResp.statusCode()).isEqualTo(201);

        // 5. Paginated list & status/query filter
        HttpResponse<String> listPage0 = http.send(
            HttpRequest.newBuilder(URI.create(url("/api/v1/admin/movies?page=0&size=1")))
                .header("Cookie", adm.cookie())
                .GET()
                .build(),
            HttpResponse.BodyHandlers.ofString()
        );
        assertThat(listPage0.statusCode()).isEqualTo(200);
        JsonNode page0 = objectMapper.readTree(listPage0.body());
        assertThat(page0.get("totalElements").asLong()).isEqualTo(2);
        assertThat(page0.get("hasNext").asBoolean()).isTrue();
        assertThat(page0.get("movies").get(0).get("slug").asText()).isEqualTo("alpha-film");

        HttpResponse<String> filtered = http.send(
            HttpRequest.newBuilder(URI.create(url("/api/v1/admin/movies?status=COMING_SOON&q=beta")))
                .header("Cookie", adm.cookie())
                .GET()
                .build(),
            HttpResponse.BodyHandlers.ofString()
        );
        assertThat(filtered.statusCode()).isEqualTo(200);
        assertThat(objectMapper.readTree(filtered.body()).get("totalElements").asLong()).isEqualTo(1);

        // 6. Attempt slug change via PATCH -> 400
        HttpResponse<String> slugPatch = http.send(
            HttpRequest.newBuilder(URI.create(url("/api/v1/admin/movies/" + movieId)))
                .header("Cookie", adm.cookie())
                .header("X-CSRF-TOKEN", adm.csrfToken())
                .header("Content-Type", "application/json")
                .method("PATCH", HttpRequest.BodyPublishers.ofString(
                    objectMapper.writeValueAsString(Map.of("slug", "renamed-slug"))
                ))
                .build(),
            HttpResponse.BodyHandlers.ofString()
        );
        assertThat(slugPatch.statusCode()).isEqualTo(400);

        // 7. Safe metadata PATCH -> 200 and visible in anonymous public discovery
        HttpResponse<String> patchResp = http.send(
            HttpRequest.newBuilder(URI.create(url("/api/v1/admin/movies/" + movieId)))
                .header("Cookie", adm.cookie())
                .header("X-CSRF-TOKEN", adm.csrfToken())
                .header("Content-Type", "application/json")
                .method("PATCH", HttpRequest.BodyPublishers.ofString(
                    objectMapper.writeValueAsString(Map.of(
                        "title", "Alpha Film (Director's Cut)",
                        "durationMinutes", 124
                    ))
                ))
                .build(),
            HttpResponse.BodyHandlers.ofString()
        );
        assertThat(patchResp.statusCode()).isEqualTo(200);

        HttpResponse<String> publicDetail = http.send(
            HttpRequest.newBuilder(URI.create(url("/api/v1/movies/alpha-film"))).GET().build(),
            HttpResponse.BodyHandlers.ofString()
        );
        assertThat(publicDetail.statusCode()).isEqualTo(200);
        JsonNode pub = objectMapper.readTree(publicDetail.body());
        assertThat(pub.get("title").asText()).isEqualTo("Alpha Film (Director's Cut)");
        assertThat(pub.get("durationMinutes").asInt()).isEqualTo(124);

        // 8. Unknown movieId -> 404
        HttpResponse<String> missing = http.send(
            HttpRequest.newBuilder(URI.create(url("/api/v1/admin/movies/mov-does-not-exist")))
                .header("Cookie", adm.cookie())
                .GET()
                .build(),
            HttpResponse.BodyHandlers.ofString()
        );
        assertThat(missing.statusCode()).isEqualTo(404);
    }

    @Test
    void blocksUnsafeStatusTransitionAndPreservesExistingBookingSnapshots() throws Exception {
        UserEntity customer = createUser("buyer-62@example.com", "BuyerPass!123", UserRole.CUSTOMER);
        createUser("adm-62c@example.com", "AdminPass!123", UserRole.ADMIN);

        MovieEntity movie = movieRepository.save(new MovieEntity(
            "mov-62-live", "live-story", "Original Title", "Syn", "Drama", 120,
            "English", "UA", ReleaseStatus.NOW_SHOWING, "/posters/live.svg", "2D"
        ));
        CinemaEntity cinema = cinemaRepository.save(new CinemaEntity(
            "cin-62-1", "grand-hall", "Grand Hall", "Central", "Central", "1 Main", "Short", "Long", "/c/1.svg"
        ));
        AuditoriumEntity audi = auditoriumRepository.save(new AuditoriumEntity(cinema, "AUD-1", "Hall 1", 2, 4, 2, "2D"));
        AuditoriumSeatEntity seat = auditoriumSeatRepository.save(
            new AuditoriumSeatEntity("seat-62-a1", audi, "A1", "A", 0, 1, SeatCategory.CLASSIC, 0, false)
        );
        Instant now = Instant.now();
        ShowtimeEntity showtime = showtimeRepository.save(new ShowtimeEntity(
            "sh-62-up", movie, cinema, audi,
            now.plus(3, ChronoUnit.HOURS), now.plus(5, ChronoUnit.HOURS),
            ScreeningFormat.FORMAT_2D, "English", 300, ShowtimeAvailability.AVAILABLE
        ));
        SeatHoldEntity hold = seatHoldRepository.save(new SeatHoldEntity(
            "hold-62-1", customer, showtime, HoldStatus.ACTIVE, 300,
            now.minus(2, ChronoUnit.MINUTES), now.plus(3, ChronoUnit.MINUTES)
        ));
        hold.markConfirmed(now.minus(1, ChronoUnit.MINUTES));
        hold = seatHoldRepository.save(hold);
        ShowtimeSeatInventoryEntity inv = inventoryRepository.save(
            new ShowtimeSeatInventoryEntity(showtime, audi, seat, SeatInventoryStatus.BOOKED, 300)
        );
        BookingEntity booking = bookingRepository.save(new BookingEntity(
            "bkg-62-1", customer, showtime, hold,
            BookingStatus.CONFIRMED, CheckoutMode.DEMO, 1, 300,
            movie.getPublicId(), movie.getSlug(), movie.getTitle(),
            cinema.getPublicId(), cinema.getSlug(), cinema.getName(),
            audi.getCode(), audi.getName(),
            showtime.getStartsAt(), showtime.getFormat(), showtime.getLanguage(),
            now.minus(1, ChronoUnit.MINUTES)
        ));
        bookingItemRepository.save(new BookingItemEntity(booking, showtime, inv, seat.getPublicId(), "A1", SeatCategory.CLASSIC, 300, now.minus(1, ChronoUnit.MINUTES)));

        AuthSession adm = login("adm-62c@example.com", "AdminPass!123");

        // Unsafe status change NOW_SHOWING -> COMING_SOON must be rejected with 409
        HttpResponse<String> statusResp = http.send(
            HttpRequest.newBuilder(URI.create(url("/api/v1/admin/movies/" + movie.getPublicId())))
                .header("Cookie", adm.cookie())
                .header("X-CSRF-TOKEN", adm.csrfToken())
                .header("Content-Type", "application/json")
                .method("PATCH", HttpRequest.BodyPublishers.ofString(
                    objectMapper.writeValueAsString(Map.of("releaseStatus", "COMING_SOON"))
                ))
                .build(),
            HttpResponse.BodyHandlers.ofString()
        );
        assertThat(statusResp.statusCode()).isEqualTo(409);
        assertThat(objectMapper.readTree(statusResp.body()).get("errorCode").asText())
            .isEqualTo("MOVIE_STATUS_CONFLICT");

        // Safe title edit must NOT rewrite historical booking snapshot
        HttpResponse<String> titleResp = http.send(
            HttpRequest.newBuilder(URI.create(url("/api/v1/admin/movies/" + movie.getPublicId())))
                .header("Cookie", adm.cookie())
                .header("X-CSRF-TOKEN", adm.csrfToken())
                .header("Content-Type", "application/json")
                .method("PATCH", HttpRequest.BodyPublishers.ofString(
                    objectMapper.writeValueAsString(Map.of("title", "Updated Title"))
                ))
                .build(),
            HttpResponse.BodyHandlers.ofString()
        );
        assertThat(titleResp.statusCode()).isEqualTo(200);
        BookingEntity reloaded = bookingRepository.findById(booking.getId()).orElseThrow();
        assertThat(reloaded.getMovieTitle()).isEqualTo("Original Title");
        assertThat(reloaded.getMovieSlug()).isEqualTo("live-story");
    }
}
