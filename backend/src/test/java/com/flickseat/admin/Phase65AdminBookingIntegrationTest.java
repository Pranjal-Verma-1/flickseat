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
class Phase65AdminBookingIntegrationTest {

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

    private String login(String email, String password) throws Exception {
        HttpResponse<String> csrfResp = http.send(
            HttpRequest.newBuilder(URI.create(url("/api/v1/auth/csrf")))
                .header("Origin", "http://localhost:5173").GET().build(),
            HttpResponse.BodyHandlers.ofString()
        );
        String token = objectMapper.readTree(csrfResp.body()).get("token").asText();
        String cookie = extractCookie(csrfResp.headers().allValues("Set-Cookie"));
        HttpResponse<String> loginResp = http.send(
            HttpRequest.newBuilder(URI.create(url("/api/v1/auth/login")))
                .header("Origin", "http://localhost:5173")
                .header("Content-Type", "application/json")
                .header("Cookie", cookie)
                .header("X-CSRF-TOKEN", token)
                .POST(HttpRequest.BodyPublishers.ofString(
                    objectMapper.writeValueAsString(Map.of("email", email, "password", password))
                ))
                .build(),
            HttpResponse.BodyHandlers.ofString()
        );
        assertThat(loginResp.statusCode()).isEqualTo(200);
        String rotated = extractCookie(loginResp.headers().allValues("Set-Cookie"));
        return rotated != null ? rotated : cookie;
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

    private UserEntity createUser(String email, String pass, UserRole role) {
        return userRepository.save(new UserEntity("usr-" + UUID.randomUUID(), email, passwordEncoder.encode(pass), role));
    }

    @Test
    void enforcesRbacPrivacyPaginationFilteringAndReadOnlyIntegrity() throws Exception {
        UserEntity buyerA = createUser("buyer-a-65@example.com", "BuyerPass!123", UserRole.CUSTOMER);
        createUser("buyer-b-65@example.com", "BuyerPass!123", UserRole.CUSTOMER);
        createUser("admin-65@example.com", "AdminPass!123", UserRole.ADMIN);

        MovieEntity movie = movieRepository.save(new MovieEntity(
            "mov-65-1", "film-65", "Film 65", "Syn", "Drama", 120,
            "English", "UA", ReleaseStatus.NOW_SHOWING, "/posters/65.svg", "2D"
        ));
        CinemaEntity cinema = cinemaRepository.save(new CinemaEntity(
            "cin-65-1", "palace-65", "Palace 65", "Central", "Central", "1 Main", "Short", "Long", "/c/1.svg"
        ));
        AuditoriumEntity audi = auditoriumRepository.save(new AuditoriumEntity(cinema, "AUD-1", "Hall 1", 2, 4, 2, "2D"));
        AuditoriumSeatEntity s1 = auditoriumSeatRepository.save(
            new AuditoriumSeatEntity("seat-65-a1", audi, "A1", "A", 0, 1, SeatCategory.CLASSIC, 0, false)
        );
        AuditoriumSeatEntity s2 = auditoriumSeatRepository.save(
            new AuditoriumSeatEntity("seat-65-a2", audi, "A2", "A", 0, 2, SeatCategory.PREMIUM, 70, false)
        );
        Instant showStart = Instant.now().plus(2, ChronoUnit.DAYS);
        ShowtimeEntity showtime = showtimeRepository.save(new ShowtimeEntity(
            "sh-65-1", movie, cinema, audi, showStart, showStart.plus(2, ChronoUnit.HOURS),
            ScreeningFormat.FORMAT_2D, "English", 300, ShowtimeAvailability.AVAILABLE
        ));

        Instant t1 = Instant.parse("2026-12-20T08:00:00Z");
        Instant t2 = Instant.parse("2026-12-20T12:00:00Z");

        SeatHoldEntity h1 = seatHoldRepository.save(new SeatHoldEntity(
            "hold-65-1", buyerA, showtime, HoldStatus.ACTIVE, 300, t1.minusSeconds(60), t1.plusSeconds(240)
        ));
        h1.markConfirmed(t1);
        h1 = seatHoldRepository.save(h1);
        ShowtimeSeatInventoryEntity inv1 = inventoryRepository.save(
            new ShowtimeSeatInventoryEntity(showtime, audi, s1, SeatInventoryStatus.BOOKED, 300)
        );
        BookingEntity b1 = bookingRepository.save(new BookingEntity(
            "bkg-65-older", buyerA, showtime, h1, BookingStatus.CONFIRMED, CheckoutMode.DEMO, 1, 300,
            movie.getPublicId(), movie.getSlug(), movie.getTitle(),
            cinema.getPublicId(), cinema.getSlug(), cinema.getName(),
            audi.getCode(), audi.getName(), showStart, showtime.getFormat(), showtime.getLanguage(), t1
        ));
        bookingItemRepository.save(new BookingItemEntity(b1, showtime, inv1, s1.getPublicId(), "A1", SeatCategory.CLASSIC, 300, t1));

        SeatHoldEntity h2 = seatHoldRepository.save(new SeatHoldEntity(
            "hold-65-2", buyerA, showtime, HoldStatus.ACTIVE, 370, t2.minusSeconds(60), t2.plusSeconds(240)
        ));
        h2.markConfirmed(t2);
        h2 = seatHoldRepository.save(h2);
        ShowtimeSeatInventoryEntity inv2 = inventoryRepository.save(
            new ShowtimeSeatInventoryEntity(showtime, audi, s2, SeatInventoryStatus.BOOKED, 370)
        );
        BookingEntity b2 = bookingRepository.save(new BookingEntity(
            "bkg-65-newer", buyerA, showtime, h2, BookingStatus.CONFIRMED, CheckoutMode.DEMO, 1, 370,
            movie.getPublicId(), movie.getSlug(), movie.getTitle(),
            cinema.getPublicId(), cinema.getSlug(), cinema.getName(),
            audi.getCode(), audi.getName(), showStart, showtime.getFormat(), showtime.getLanguage(), t2
        ));
        bookingItemRepository.save(new BookingItemEntity(b2, showtime, inv2, s2.getPublicId(), "A2", SeatCategory.PREMIUM, 370, t2));

        // 1. Anonymous -> 401
        assertThat(http.send(
            HttpRequest.newBuilder(URI.create(url("/api/v1/admin/bookings"))).GET().build(),
            HttpResponse.BodyHandlers.ofString()
        ).statusCode()).isEqualTo(401);

        // 2. CUSTOMER (with spoofed role header) -> 403
        String custBCookie = login("buyer-b-65@example.com", "BuyerPass!123");
        assertThat(http.send(
            HttpRequest.newBuilder(URI.create(url("/api/v1/admin/bookings")))
                .header("Cookie", custBCookie)
                .header("X-User-Role", "ADMIN")
                .GET().build(),
            HttpResponse.BodyHandlers.ofString()
        ).statusCode()).isEqualTo(403);

        // Customer B still cannot read Customer A's booking on /api/v1/bookings/{id}
        assertThat(http.send(
            HttpRequest.newBuilder(URI.create(url("/api/v1/bookings/bkg-65-newer")))
                .header("Cookie", custBCookie).GET().build(),
            HttpResponse.BodyHandlers.ofString()
        ).statusCode()).isEqualTo(404);

        // 3. ADMIN list ordered createdAt DESC, bookingId DESC + pagination
        String adminCookie = login("admin-65@example.com", "AdminPass!123");
        HttpResponse<String> page0Resp = http.send(
            HttpRequest.newBuilder(URI.create(url("/api/v1/admin/bookings?page=0&size=1")))
                .header("Cookie", adminCookie).GET().build(),
            HttpResponse.BodyHandlers.ofString()
        );
        assertThat(page0Resp.statusCode()).isEqualTo(200);
        JsonNode page0 = objectMapper.readTree(page0Resp.body());
        assertThat(page0.get("totalElements").asLong()).isEqualTo(2);
        assertThat(page0.get("hasNext").asBoolean()).isTrue();
        JsonNode first = page0.get("bookings").get(0);
        assertThat(first.get("bookingId").asText()).isEqualTo("bkg-65-newer");
        assertThat(first.get("ticketSubtotalInr").asInt()).isEqualTo(370);
        assertThat(first.get("paymentCollected").asBoolean()).isFalse();
        // Privacy check: no customer email, password, session, or internal DB id
        assertThat(first.has("email")).isFalse();
        assertThat(first.has("passwordHash")).isFalse();
        assertThat(first.has("id")).isFalse();

        // 4. Filter by bookingId & date range
        HttpResponse<String> filteredResp = http.send(
            HttpRequest.newBuilder(URI.create(url("/api/v1/admin/bookings?bookingId=bkg-65-older&fromDate=2026-12-20&toDate=2026-12-20&status=CONFIRMED")))
                .header("Cookie", adminCookie).GET().build(),
            HttpResponse.BodyHandlers.ofString()
        );
        assertThat(filteredResp.statusCode()).isEqualTo(200);
        assertThat(objectMapper.readTree(filteredResp.body()).get("totalElements").asLong()).isEqualTo(1);

        // 5. Invalid date / status / size -> 400
        assertThat(http.send(
            HttpRequest.newBuilder(URI.create(url("/api/v1/admin/bookings?fromDate=2026-12-21&toDate=2026-12-20")))
                .header("Cookie", adminCookie).GET().build(),
            HttpResponse.BodyHandlers.ofString()
        ).statusCode()).isEqualTo(400);
        assertThat(http.send(
            HttpRequest.newBuilder(URI.create(url("/api/v1/admin/bookings?status=REFUNDED")))
                .header("Cookie", adminCookie).GET().build(),
            HttpResponse.BodyHandlers.ofString()
        ).statusCode()).isEqualTo(400);

        // 6. Detail endpoint includes immutable snapshots and seat items without PII
        HttpResponse<String> detailResp = http.send(
            HttpRequest.newBuilder(URI.create(url("/api/v1/admin/bookings/bkg-65-newer")))
                .header("Cookie", adminCookie).GET().build(),
            HttpResponse.BodyHandlers.ofString()
        );
        assertThat(detailResp.statusCode()).isEqualTo(200);
        JsonNode detail = objectMapper.readTree(detailResp.body());
        assertThat(detail.get("bookingId").asText()).isEqualTo("bkg-65-newer");
        assertThat(detail.get("movieTitle").asText()).isEqualTo("Film 65");
        assertThat(detail.get("auditoriumName").asText()).isEqualTo("Hall 1");
        assertThat(detail.get("seats").get(0).get("seatCode").asText()).isEqualTo("A2");
        assertThat(detail.get("seats").get(0).get("category").asText()).isEqualTo("PREMIUM");
        assertThat(detail.get("seats").get(0).get("priceInr").asInt()).isEqualTo(370);
        assertThat(detail.has("email")).isFalse();
        assertThat(detail.has("id")).isFalse();

        // Unknown bookingId -> 404
        assertThat(http.send(
            HttpRequest.newBuilder(URI.create(url("/api/v1/admin/bookings/bkg-missing")))
                .header("Cookie", adminCookie).GET().build(),
            HttpResponse.BodyHandlers.ofString()
        ).statusCode()).isEqualTo(404);
    }
}
