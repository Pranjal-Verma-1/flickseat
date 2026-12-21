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
class Phase61AdminOverviewIntegrationTest {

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

    private record CsrfSession(String cookieHeader, String csrfToken) {
    }

    private CsrfSession fetchCsrf(String existingCookie) throws Exception {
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
        return new CsrfSession(cookie != null ? cookie : existingCookie, token);
    }

    private String login(String email, String rawPassword) throws Exception {
        CsrfSession pre = fetchCsrf(null);
        String payload = objectMapper.writeValueAsString(
            java.util.Map.of("email", email, "password", rawPassword)
        );
        HttpRequest req = HttpRequest.newBuilder(URI.create(url("/api/v1/auth/login")))
            .header("Origin", "http://localhost:5173")
            .header("Content-Type", "application/json")
            .header("Cookie", pre.cookieHeader())
            .header("X-CSRF-TOKEN", pre.csrfToken())
            .POST(HttpRequest.BodyPublishers.ofString(payload))
            .build();
        HttpResponse<String> resp = http.send(req, HttpResponse.BodyHandlers.ofString());
        assertThat(resp.statusCode()).isEqualTo(200);
        String rotated = extractSessionCookie(resp.headers().allValues("Set-Cookie"));
        return rotated != null ? rotated : pre.cookieHeader();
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

    private UserEntity createUser(String email, String rawPassword, UserRole role) {
        return userRepository.save(new UserEntity(
            "usr-" + UUID.randomUUID(),
            email,
            passwordEncoder.encode(rawPassword),
            role
        ));
    }

    @Test
    void overviewEnforcesRoleAccessAndReturnsAccurateZeroesOnEmptyDatabase() throws Exception {
        createUser("customer-admin-test@example.com", "StrongPass!123", UserRole.CUSTOMER);
        createUser("admin-overview-test@example.com", "AdminPass!123", UserRole.ADMIN);

        // 1. Anonymous request -> 401
        HttpResponse<String> anonResp = http.send(
            HttpRequest.newBuilder(URI.create(url("/api/v1/admin/overview"))).GET().build(),
            HttpResponse.BodyHandlers.ofString()
        );
        assertThat(anonResp.statusCode()).isEqualTo(401);
        assertThat(objectMapper.readTree(anonResp.body()).get("errorCode").asText())
            .isEqualTo("AUTHENTICATION_REQUIRED");

        // 2. CUSTOMER request (with spoofed role header/query) -> 403
        String customerCookie = login("customer-admin-test@example.com", "StrongPass!123");
        HttpResponse<String> customerResp = http.send(
            HttpRequest.newBuilder(URI.create(url("/api/v1/admin/overview?role=ADMIN")))
                .header("Cookie", customerCookie)
                .header("X-User-Role", "ADMIN")
                .header("X-Forwarded-Role", "ADMIN")
                .GET()
                .build(),
            HttpResponse.BodyHandlers.ofString()
        );
        assertThat(customerResp.statusCode()).isEqualTo(403);
        assertThat(objectMapper.readTree(customerResp.body()).get("errorCode").asText())
            .isEqualTo("ACCESS_DENIED");

        // 3. Public discovery remains anonymous -> 200
        HttpResponse<String> moviesResp = http.send(
            HttpRequest.newBuilder(URI.create(url("/api/v1/movies"))).GET().build(),
            HttpResponse.BodyHandlers.ofString()
        );
        assertThat(moviesResp.statusCode()).isEqualTo(200);

        // 4. ADMIN request on empty DB -> 200 with all zeroes and no customer PII
        String adminCookie = login("admin-overview-test@example.com", "AdminPass!123");
        HttpResponse<String> adminResp = http.send(
            HttpRequest.newBuilder(URI.create(url("/api/v1/admin/overview")))
                .header("Cookie", adminCookie)
                .GET()
                .build(),
            HttpResponse.BodyHandlers.ofString()
        );
        assertThat(adminResp.statusCode()).isEqualTo(200);
        JsonNode json = objectMapper.readTree(adminResp.body());
        assertThat(json.get("totalMovies").asLong()).isZero();
        assertThat(json.get("nowShowingMovies").asLong()).isZero();
        assertThat(json.get("comingSoonMovies").asLong()).isZero();
        assertThat(json.get("totalCinemas").asLong()).isZero();
        assertThat(json.get("totalAuditoriums").asLong()).isZero();
        assertThat(json.get("upcomingScreenings").asLong()).isZero();
        assertThat(json.get("totalConfirmedDemoBookings").asLong()).isZero();
        assertThat(json.get("totalBookedSeats").asLong()).isZero();
        assertThat(json.get("totalDemoTicketSubtotalInr").asLong()).isZero();
        assertThat(json.get("currency").asText()).isEqualTo("INR");
        assertThat(json.get("checkoutMode").asText()).isEqualTo("DEMO");
        assertThat(json.get("paymentCollected").asBoolean()).isFalse();
        assertThat(json.get("timezone").asText()).isEqualTo("Asia/Kolkata");
        assertThat(json.has("email")).isFalse();
        assertThat(json.has("users")).isFalse();
        assertThat(json.has("bookings")).isFalse();

        // 5. ADMIN cannot call customer-only /api/v1/bookings -> 403
        HttpResponse<String> adminBookingsResp = http.send(
            HttpRequest.newBuilder(URI.create(url("/api/v1/bookings")))
                .header("Cookie", adminCookie)
                .GET()
                .build(),
            HttpResponse.BodyHandlers.ofString()
        );
        assertThat(adminBookingsResp.statusCode()).isEqualTo(403);
    }

    @Test
    void overviewReturnsAccurateAggregatesForPopulatedDataset() throws Exception {
        UserEntity customer = createUser("buyer-61@example.com", "BuyerPass!123", UserRole.CUSTOMER);
        createUser("admin-61@example.com", "AdminPass!123", UserRole.ADMIN);

        MovieEntity nowShowingA = movieRepository.save(new MovieEntity(
            "mov-61-a", "film-a", "Film A", "Syn A", "Drama", 120,
            "English", "UA", ReleaseStatus.NOW_SHOWING, "/posters/a.svg", "2D"
        ));
        MovieEntity nowShowingB = movieRepository.save(new MovieEntity(
            "mov-61-b", "film-b", "Film B", "Syn B", "Thriller", 110,
            "Hindi", "A", ReleaseStatus.NOW_SHOWING, "/posters/b.svg", "2D"
        ));
        movieRepository.save(new MovieEntity(
            "mov-61-c", "film-c", "Film C", "Syn C", "Sci-Fi", 130,
            "English", "UA", ReleaseStatus.COMING_SOON, "/posters/c.svg", "2D"
        ));

        CinemaEntity cinema = cinemaRepository.save(new CinemaEntity(
            "cin-61-1", "grand-hall", "Grand Hall", "Central", "Central District", "1 Main St", "Short desc", "Desc", "/c/1.svg"
        ));
        AuditoriumEntity audi1 = auditoriumRepository.save(new AuditoriumEntity(cinema, "AUD-1", "Hall 1", 2, 4, 2, "2D"));
        auditoriumRepository.save(new AuditoriumEntity(cinema, "AUD-2", "Hall 2", 2, 4, 2, "2D"));

        AuditoriumSeatEntity s1 = auditoriumSeatRepository.save(
            new AuditoriumSeatEntity("seat-61-a1", audi1, "A1", "A", 0, 1, SeatCategory.CLASSIC, 0, false)
        );
        AuditoriumSeatEntity s2 = auditoriumSeatRepository.save(
            new AuditoriumSeatEntity("seat-61-a2", audi1, "A2", "A", 0, 2, SeatCategory.PREMIUM, 70, false)
        );

        Instant now = Instant.now();
        // 1 past screening (must NOT count in upcomingScreenings)
        showtimeRepository.save(new ShowtimeEntity(
            "sh-61-past", nowShowingA, cinema, audi1,
            now.minus(3, ChronoUnit.HOURS), now.minus(1, ChronoUnit.HOURS),
            ScreeningFormat.FORMAT_2D, "English", 280, ShowtimeAvailability.AVAILABLE
        ));
        // 2 upcoming screenings (MUST count)
        ShowtimeEntity upcoming1 = showtimeRepository.save(new ShowtimeEntity(
            "sh-61-up-1", nowShowingA, cinema, audi1,
            now.plus(2, ChronoUnit.HOURS), now.plus(4, ChronoUnit.HOURS),
            ScreeningFormat.FORMAT_2D, "English", 280, ShowtimeAvailability.AVAILABLE
        ));
        showtimeRepository.save(new ShowtimeEntity(
            "sh-61-up-2", nowShowingB, cinema, audi1,
            now.plus(5, ChronoUnit.HOURS), now.plus(7, ChronoUnit.HOURS),
            ScreeningFormat.FORMAT_2D, "Hindi", 300, ShowtimeAvailability.AVAILABLE
        ));

        // 1 confirmed DEMO booking with 2 seats: Classic 280 + Premium 350 = 630 INR
        SeatHoldEntity hold = seatHoldRepository.save(new SeatHoldEntity(
            "hold-61-1", customer, upcoming1, HoldStatus.ACTIVE, 630,
            now.minus(2, ChronoUnit.MINUTES), now.plus(3, ChronoUnit.MINUTES)
        ));
        hold.markConfirmed(now.minus(1, ChronoUnit.MINUTES));
        hold = seatHoldRepository.save(hold);

        ShowtimeSeatInventoryEntity inv1 = inventoryRepository.save(
            new ShowtimeSeatInventoryEntity(upcoming1, audi1, s1, SeatInventoryStatus.BOOKED, 280)
        );
        ShowtimeSeatInventoryEntity inv2 = inventoryRepository.save(
            new ShowtimeSeatInventoryEntity(upcoming1, audi1, s2, SeatInventoryStatus.BOOKED, 350)
        );

        BookingEntity booking = bookingRepository.save(new BookingEntity(
            "bkg-61-1", customer, upcoming1, hold,
            BookingStatus.CONFIRMED, CheckoutMode.DEMO, 2, 630,
            nowShowingA.getPublicId(), nowShowingA.getSlug(), nowShowingA.getTitle(),
            cinema.getPublicId(), cinema.getSlug(), cinema.getName(),
            audi1.getCode(), audi1.getName(),
            upcoming1.getStartsAt(), upcoming1.getFormat(), upcoming1.getLanguage(),
            now.minus(1, ChronoUnit.MINUTES)
        ));
        Instant confirmedAt = now.minus(1, ChronoUnit.MINUTES);
        bookingItemRepository.save(new BookingItemEntity(booking, upcoming1, inv1, s1.getPublicId(), "A1", SeatCategory.CLASSIC, 280, confirmedAt));
        bookingItemRepository.save(new BookingItemEntity(booking, upcoming1, inv2, s2.getPublicId(), "A2", SeatCategory.PREMIUM, 350, confirmedAt));

        String adminCookie = login("admin-61@example.com", "AdminPass!123");
        HttpResponse<String> resp = http.send(
            HttpRequest.newBuilder(URI.create(url("/api/v1/admin/overview")))
                .header("Cookie", adminCookie)
                .GET()
                .build(),
            HttpResponse.BodyHandlers.ofString()
        );
        assertThat(resp.statusCode()).isEqualTo(200);
        JsonNode json = objectMapper.readTree(resp.body());
        assertThat(json.get("totalMovies").asLong()).isEqualTo(3);
        assertThat(json.get("nowShowingMovies").asLong()).isEqualTo(2);
        assertThat(json.get("comingSoonMovies").asLong()).isEqualTo(1);
        assertThat(json.get("totalCinemas").asLong()).isEqualTo(1);
        assertThat(json.get("totalAuditoriums").asLong()).isEqualTo(2);
        assertThat(json.get("upcomingScreenings").asLong()).isEqualTo(2);
        assertThat(json.get("totalConfirmedDemoBookings").asLong()).isEqualTo(1);
        assertThat(json.get("totalBookedSeats").asLong()).isEqualTo(2);
        assertThat(json.get("totalDemoTicketSubtotalInr").asLong()).isEqualTo(630);
        assertThat(json.get("paymentCollected").asBoolean()).isFalse();
    }
}
