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
import java.util.HashMap;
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
class Phase63AdminCinemaIntegrationTest {

    @Container
    @ServiceConnection
    static final PostgreSQLContainer<?> POSTGRES = new PostgreSQLContainer<>("postgres:16.6-alpine");

    @LocalServerPort
    private int port;

    @Autowired private ObjectMapper objectMapper;
    @Autowired private JdbcTemplate jdbcTemplate;
    @Autowired private PasswordEncoder passwordEncoder;
    @Autowired private UserRepository userRepository;
    @Autowired private MovieRepository movieRepository;
    @Autowired private CinemaRepository cinemaRepository;
    @Autowired private AuditoriumRepository auditoriumRepository;
    @Autowired private AuditoriumSeatRepository auditoriumSeatRepository;
    @Autowired private ShowtimeRepository showtimeRepository;
    @Autowired private ShowtimeSeatInventoryRepository inventoryRepository;
    @Autowired private SeatHoldRepository seatHoldRepository;
    @Autowired private BookingRepository bookingRepository;
    @Autowired private BookingItemRepository bookingItemRepository;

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
            "usr-" + UUID.randomUUID(), email, passwordEncoder.encode(password), role
        ));
    }

    private Map<String, Object> validCinemaPayload(String slug, String name, String shortCode) {
        return new HashMap<>(Map.ofEntries(
            Map.entry("slug", slug),
            Map.entry("name", name),
            Map.entry("area", "Indiranagar"),
            Map.entry("location", "100 Feet Road"),
            Map.entry("address", "42 Cinema Lane, Indiranagar"),
            Map.entry("shortDescription", "Independent projection house."),
            Map.entry("description", "A curated screening room featuring dual 4K laser and 35mm."),
            Map.entry("screenSummary", "2 screens"),
            Map.entry("auditoriumInfo", "Intimate tiered seating"),
            Map.entry("illustrationPath", "/cinemas/grand-lumiere.svg"),
            Map.entry("illustrationAlt", "Art deco cinema entrance"),
            Map.entry("timezone", "Asia/Kolkata"),
            Map.entry("shortCode", shortCode),
            Map.entry("amenities", List.of("Wheelchair Access", "Espresso Bar"))
        ));
    }

    @Test
    void enforcesRoleAccessAndCsrfOnAdminCinemaEndpoints() throws Exception {
        createUser("cust-63@example.com", "CustPass!123", UserRole.CUSTOMER);
        createUser("adm-63@example.com", "AdminPass!123", UserRole.ADMIN);

        String body = objectMapper.writeValueAsString(validCinemaPayload("aurora-cinema", "Aurora Cinema", "aur"));

        HttpResponse<String> anonGet = http.send(
            HttpRequest.newBuilder(URI.create(url("/api/v1/admin/cinemas"))).GET().build(),
            HttpResponse.BodyHandlers.ofString()
        );
        assertThat(anonGet.statusCode()).isEqualTo(401);

        AuthSession cust = login("cust-63@example.com", "CustPass!123");
        HttpResponse<String> custPost = http.send(
            HttpRequest.newBuilder(URI.create(url("/api/v1/admin/cinemas")))
                .header("Cookie", cust.cookie())
                .header("X-CSRF-TOKEN", cust.csrfToken())
                .header("X-User-Role", "ADMIN")
                .header("Content-Type", "application/json")
                .POST(HttpRequest.BodyPublishers.ofString(body))
                .build(),
            HttpResponse.BodyHandlers.ofString()
        );
        assertThat(custPost.statusCode()).isEqualTo(403);

        AuthSession adm = login("adm-63@example.com", "AdminPass!123");
        HttpResponse<String> noCsrf = http.send(
            HttpRequest.newBuilder(URI.create(url("/api/v1/admin/cinemas")))
                .header("Cookie", adm.cookie())
                .header("Content-Type", "application/json")
                .POST(HttpRequest.BodyPublishers.ofString(body))
                .build(),
            HttpResponse.BodyHandlers.ofString()
        );
        assertThat(noCsrf.statusCode()).isEqualTo(403);
        assertThat(objectMapper.readTree(noCsrf.body()).get("errorCode").asText())
            .isEqualTo("CSRF_TOKEN_INVALID");
    }

    @Test
    void cinemaCrudAuditoriumAtomicSeatProvisioningOwnershipAndValidation() throws Exception {
        createUser("adm-63b@example.com", "AdminPass!123", UserRole.ADMIN);
        AuthSession adm = login("adm-63b@example.com", "AdminPass!123");

        // Create cinema 1
        HttpResponse<String> create1 = http.send(
            HttpRequest.newBuilder(URI.create(url("/api/v1/admin/cinemas")))
                .header("Cookie", adm.cookie())
                .header("X-CSRF-TOKEN", adm.csrfToken())
                .header("Content-Type", "application/json")
                .POST(HttpRequest.BodyPublishers.ofString(
                    objectMapper.writeValueAsString(validCinemaPayload("aurora-cinema", "Aurora Cinema", "aur"))
                ))
                .build(),
            HttpResponse.BodyHandlers.ofString()
        );
        assertThat(create1.statusCode()).isEqualTo(201);
        JsonNode c1 = objectMapper.readTree(create1.body());
        String c1Id = c1.get("cinemaId").asText();
        assertThat(c1Id).startsWith("cin-");

        // Duplicate slug -> 409
        HttpResponse<String> dupSlug = http.send(
            HttpRequest.newBuilder(URI.create(url("/api/v1/admin/cinemas")))
                .header("Cookie", adm.cookie())
                .header("X-CSRF-TOKEN", adm.csrfToken())
                .header("Content-Type", "application/json")
                .POST(HttpRequest.BodyPublishers.ofString(
                    objectMapper.writeValueAsString(validCinemaPayload("aurora-cinema", "Other", "oth"))
                ))
                .build(),
            HttpResponse.BodyHandlers.ofString()
        );
        assertThat(dupSlug.statusCode()).isEqualTo(409);
        assertThat(objectMapper.readTree(dupSlug.body()).get("errorCode").asText())
            .isEqualTo("DUPLICATE_CINEMA_SLUG");

        // Duplicate shortCode -> 409
        HttpResponse<String> dupCode = http.send(
            HttpRequest.newBuilder(URI.create(url("/api/v1/admin/cinemas")))
                .header("Cookie", adm.cookie())
                .header("X-CSRF-TOKEN", adm.csrfToken())
                .header("Content-Type", "application/json")
                .POST(HttpRequest.BodyPublishers.ofString(
                    objectMapper.writeValueAsString(validCinemaPayload("second-cinema", "Second Cinema", "aur"))
                ))
                .build(),
            HttpResponse.BodyHandlers.ofString()
        );
        assertThat(dupCode.statusCode()).isEqualTo(409);
        assertThat(objectMapper.readTree(dupCode.body()).get("errorCode").asText())
            .isEqualTo("DUPLICATE_CINEMA_SHORT_CODE");

        // Create cinema 2 (for ownership checks)
        HttpResponse<String> create2 = http.send(
            HttpRequest.newBuilder(URI.create(url("/api/v1/admin/cinemas")))
                .header("Cookie", adm.cookie())
                .header("X-CSRF-TOKEN", adm.csrfToken())
                .header("Content-Type", "application/json")
                .POST(HttpRequest.BodyPublishers.ofString(
                    objectMapper.writeValueAsString(validCinemaPayload("beacon-house", "Beacon House", "bcn"))
                ))
                .build(),
            HttpResponse.BodyHandlers.ofString()
        );
        assertThat(create2.statusCode()).isEqualTo(201);
        String c2Id = objectMapper.readTree(create2.body()).get("cinemaId").asText();

        // Update cinema 1 safe metadata -> reflected in public /api/v1/cinemas/{slug}
        HttpResponse<String> patchC1 = http.send(
            HttpRequest.newBuilder(URI.create(url("/api/v1/admin/cinemas/" + c1Id)))
                .header("Cookie", adm.cookie())
                .header("X-CSRF-TOKEN", adm.csrfToken())
                .header("Content-Type", "application/json")
                .method("PATCH", HttpRequest.BodyPublishers.ofString(
                    objectMapper.writeValueAsString(Map.of("name", "Aurora Cinema (Restored)"))
                ))
                .build(),
            HttpResponse.BodyHandlers.ofString()
        );
        assertThat(patchC1.statusCode()).isEqualTo(200);

        HttpResponse<String> pubC1 = http.send(
            HttpRequest.newBuilder(URI.create(url("/api/v1/cinemas/aurora-cinema"))).GET().build(),
            HttpResponse.BodyHandlers.ofString()
        );
        assertThat(pubC1.statusCode()).isEqualTo(200);
        assertThat(objectMapper.readTree(pubC1.body()).get("name").asText())
            .isEqualTo("Aurora Cinema (Restored)");

        // Slug immutability -> 400
        HttpResponse<String> slugPatch = http.send(
            HttpRequest.newBuilder(URI.create(url("/api/v1/admin/cinemas/" + c1Id)))
                .header("Cookie", adm.cookie())
                .header("X-CSRF-TOKEN", adm.csrfToken())
                .header("Content-Type", "application/json")
                .method("PATCH", HttpRequest.BodyPublishers.ofString(
                    objectMapper.writeValueAsString(Map.of("slug", "new-slug"))
                ))
                .build(),
            HttpResponse.BodyHandlers.ofString()
        );
        assertThat(slugPatch.statusCode()).isEqualTo(400);

        // Create auditorium inside cinema 1 -> atomically creates 4 * 6 = 24 physical seats
        Map<String, Object> audiPayload = Map.of(
            "code", "HALL-01",
            "name", "Screen One",
            "totalRows", 4,
            "seatsPerRow", 6,
            "aisleAfterSeat", 3,
            "supportedFormats", List.of("2D", "35mm")
        );
        HttpResponse<String> createAudi = http.send(
            HttpRequest.newBuilder(URI.create(url("/api/v1/admin/cinemas/" + c1Id + "/auditoriums")))
                .header("Cookie", adm.cookie())
                .header("X-CSRF-TOKEN", adm.csrfToken())
                .header("Content-Type", "application/json")
                .POST(HttpRequest.BodyPublishers.ofString(objectMapper.writeValueAsString(audiPayload)))
                .build(),
            HttpResponse.BodyHandlers.ofString()
        );
        assertThat(createAudi.statusCode()).isEqualTo(201);
        JsonNode a1 = objectMapper.readTree(createAudi.body());
        assertThat(a1.get("physicalSeatCount").asLong()).isEqualTo(24);
        assertThat(a1.get("code").asText()).isEqualTo("HALL-01");

        // Duplicate auditorium code in same cinema -> 409
        HttpResponse<String> dupAudi = http.send(
            HttpRequest.newBuilder(URI.create(url("/api/v1/admin/cinemas/" + c1Id + "/auditoriums")))
                .header("Cookie", adm.cookie())
                .header("X-CSRF-TOKEN", adm.csrfToken())
                .header("Content-Type", "application/json")
                .POST(HttpRequest.BodyPublishers.ofString(objectMapper.writeValueAsString(audiPayload)))
                .build(),
            HttpResponse.BodyHandlers.ofString()
        );
        assertThat(dupAudi.statusCode()).isEqualTo(409);

        // Cross-cinema ownership check -> 404
        HttpResponse<String> crossCinema = http.send(
            HttpRequest.newBuilder(URI.create(url("/api/v1/admin/cinemas/" + c2Id + "/auditoriums/HALL-01")))
                .header("Cookie", adm.cookie())
                .GET()
                .build(),
            HttpResponse.BodyHandlers.ofString()
        );
        assertThat(crossCinema.statusCode()).isEqualTo(404);

        // Geometry immutability -> 400
        HttpResponse<String> resizeAudi = http.send(
            HttpRequest.newBuilder(URI.create(url("/api/v1/admin/cinemas/" + c1Id + "/auditoriums/HALL-01")))
                .header("Cookie", adm.cookie())
                .header("X-CSRF-TOKEN", adm.csrfToken())
                .header("Content-Type", "application/json")
                .method("PATCH", HttpRequest.BodyPublishers.ofString(
                    objectMapper.writeValueAsString(Map.of("totalRows", 8))
                ))
                .build(),
            HttpResponse.BodyHandlers.ofString()
        );
        assertThat(resizeAudi.statusCode()).isEqualTo(400);

        // Search & pagination
        HttpResponse<String> searchResp = http.send(
            HttpRequest.newBuilder(URI.create(url("/api/v1/admin/cinemas?page=0&size=1&q=beacon")))
                .header("Cookie", adm.cookie())
                .GET()
                .build(),
            HttpResponse.BodyHandlers.ofString()
        );
        assertThat(searchResp.statusCode()).isEqualTo(200);
        assertThat(objectMapper.readTree(searchResp.body()).get("totalElements").asLong()).isEqualTo(1);
    }

    @Test
    void blocksRemovingFormatUsedByUpcomingScreeningAndPreservesBookingSnapshot() throws Exception {
        UserEntity customer = createUser("buyer-63@example.com", "BuyerPass!123", UserRole.CUSTOMER);
        createUser("adm-63c@example.com", "AdminPass!123", UserRole.ADMIN);

        MovieEntity movie = movieRepository.save(new MovieEntity(
            "mov-63-1", "film-63", "Film 63", "Syn", "Drama", 110,
            "English", "UA", ReleaseStatus.NOW_SHOWING, "/posters/63.svg", "70mm, 2D"
        ));
        CinemaEntity cinema = cinemaRepository.save(new CinemaEntity(
            "cin-63-1", "old-palace", "Old Palace", "Central", "Central", "1 Main", "Short", "Long", "/c/1.svg"
        ));
        AuditoriumEntity audi = auditoriumRepository.save(new AuditoriumEntity(cinema, "HALL-1", "Original Hall", 2, 4, 2, "70mm, 2D"));
        AuditoriumSeatEntity seat = auditoriumSeatRepository.save(
            new AuditoriumSeatEntity("seat-63-a1", audi, "A1", "A", 0, 1, SeatCategory.CLASSIC, 0, false)
        );
        Instant now = Instant.now();
        ShowtimeEntity showtime = showtimeRepository.save(new ShowtimeEntity(
            "sh-63-1", movie, cinema, audi,
            now.plus(3, ChronoUnit.HOURS), now.plus(5, ChronoUnit.HOURS),
            ScreeningFormat.FORMAT_70MM, "English", 340, ShowtimeAvailability.AVAILABLE
        ));
        SeatHoldEntity hold = seatHoldRepository.save(new SeatHoldEntity(
            "hold-63-1", customer, showtime, HoldStatus.ACTIVE, 340,
            now.minus(2, ChronoUnit.MINUTES), now.plus(3, ChronoUnit.MINUTES)
        ));
        hold.markConfirmed(now.minus(1, ChronoUnit.MINUTES));
        hold = seatHoldRepository.save(hold);
        ShowtimeSeatInventoryEntity inv = inventoryRepository.save(
            new ShowtimeSeatInventoryEntity(showtime, audi, seat, SeatInventoryStatus.BOOKED, 340)
        );
        BookingEntity booking = bookingRepository.save(new BookingEntity(
            "bkg-63-1", customer, showtime, hold,
            BookingStatus.CONFIRMED, CheckoutMode.DEMO, 1, 340,
            movie.getPublicId(), movie.getSlug(), movie.getTitle(),
            cinema.getPublicId(), cinema.getSlug(), cinema.getName(),
            audi.getCode(), audi.getName(),
            showtime.getStartsAt(), showtime.getFormat(), showtime.getLanguage(),
            now.minus(1, ChronoUnit.MINUTES)
        ));
        bookingItemRepository.save(new BookingItemEntity(booking, showtime, inv, seat.getPublicId(), "A1", SeatCategory.CLASSIC, 340, now.minus(1, ChronoUnit.MINUTES)));

        AuthSession adm = login("adm-63c@example.com", "AdminPass!123");

        // Removing 70mm while an upcoming 70mm screening exists -> 409 AUDITORIUM_FORMAT_IN_USE
        HttpResponse<String> badFmt = http.send(
            HttpRequest.newBuilder(URI.create(url("/api/v1/admin/cinemas/" + cinema.getPublicId() + "/auditoriums/HALL-1")))
                .header("Cookie", adm.cookie())
                .header("X-CSRF-TOKEN", adm.csrfToken())
                .header("Content-Type", "application/json")
                .method("PATCH", HttpRequest.BodyPublishers.ofString(
                    objectMapper.writeValueAsString(Map.of("supportedFormats", List.of("2D")))
                ))
                .build(),
            HttpResponse.BodyHandlers.ofString()
        );
        assertThat(badFmt.statusCode()).isEqualTo(409);
        assertThat(objectMapper.readTree(badFmt.body()).get("errorCode").asText())
            .isEqualTo("AUDITORIUM_FORMAT_IN_USE");

        // Safe name edit does NOT alter historical booking snapshot
        HttpResponse<String> renameResp = http.send(
            HttpRequest.newBuilder(URI.create(url("/api/v1/admin/cinemas/" + cinema.getPublicId() + "/auditoriums/HALL-1")))
                .header("Cookie", adm.cookie())
                .header("X-CSRF-TOKEN", adm.csrfToken())
                .header("Content-Type", "application/json")
                .method("PATCH", HttpRequest.BodyPublishers.ofString(
                    objectMapper.writeValueAsString(Map.of("name", "Renamed Hall"))
                ))
                .build(),
            HttpResponse.BodyHandlers.ofString()
        );
        assertThat(renameResp.statusCode()).isEqualTo(200);
        BookingEntity reloaded = bookingRepository.findById(booking.getId()).orElseThrow();
        assertThat(reloaded.getAuditoriumName()).isEqualTo("Original Hall");
        assertThat(reloaded.getAuditoriumCode()).isEqualTo("HALL-1");
    }
}
