package com.flickseat.booking;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.flickseat.FlickSeatApplication;
import com.flickseat.auth.UserEntity;
import com.flickseat.auth.UserRepository;
import com.flickseat.auth.UserRole;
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
import com.flickseat.hold.HoldExpirationService;
import com.flickseat.hold.HoldIdempotencyRecordRepository;
import com.flickseat.hold.HoldStatus;
import com.flickseat.hold.SeatHoldItemRepository;
import com.flickseat.hold.SeatHoldRepository;
import com.flickseat.inventory.SeatInventoryInitializationService;
import com.flickseat.inventory.ShowtimeSeatInventoryRepository;
import com.flickseat.showtime.ScreeningFormat;
import com.flickseat.showtime.ShowtimeAvailability;
import com.flickseat.showtime.ShowtimeEntity;
import com.flickseat.showtime.ShowtimeRepository;
import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.time.Clock;
import java.time.Instant;
import java.time.ZoneId;
import java.time.ZoneOffset;
import java.time.temporal.ChronoUnit;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.concurrent.Callable;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.atomic.AtomicReference;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.builder.SpringApplicationBuilder;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.context.TestConfiguration;
import org.springframework.boot.test.web.server.LocalServerPort;
import org.springframework.boot.web.servlet.context.ServletWebServerApplicationContext;
import org.springframework.boot.testcontainers.service.connection.ServiceConnection;
import org.springframework.context.ConfigurableApplicationContext;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Primary;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.test.context.ActiveProfiles;
import org.testcontainers.containers.PostgreSQLContainer;
import org.testcontainers.junit.jupiter.Container;
import org.testcontainers.junit.jupiter.Testcontainers;

@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT)
@ActiveProfiles("test")
@Testcontainers
class Phase55BBookingConfirmationIntegrationTest {

    // 2026-12-20 14:30:00 IST (09:00:00 UTC)
    private static final Instant INITIAL_NOW = Instant.parse("2026-12-20T09:00:00Z");
    private static final String ORIGIN = "http://localhost:5173";

    @Container
    @ServiceConnection
    static final PostgreSQLContainer<?> POSTGRES = new PostgreSQLContainer<>("postgres:16.6-alpine");

    @TestConfiguration
    static class MutableClockConfig {
        @Bean
        AtomicReference<Instant> bookingTestNowRef() {
            return new AtomicReference<>(INITIAL_NOW);
        }

        @Bean
        @Primary
        Clock bookingMutableTestClock(AtomicReference<Instant> bookingTestNowRef) {
            return new Clock() {
                @Override
                public ZoneId getZone() {
                    return ZoneOffset.UTC;
                }

                @Override
                public Clock withZone(ZoneId zone) {
                    return this;
                }

                @Override
                public Instant instant() {
                    return bookingTestNowRef.get();
                }
            };
        }
    }

    @LocalServerPort
    private int port;

    @Autowired
    private AtomicReference<Instant> bookingTestNowRef;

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
    private SeatHoldItemRepository seatHoldItemRepository;

    @Autowired
    private HoldIdempotencyRecordRepository holdIdempotencyRepository;

    @Autowired
    private BookingRepository bookingRepository;

    @Autowired
    private BookingItemRepository bookingItemRepository;

    @Autowired
    private BookingIdempotencyRecordRepository bookingIdempotencyRepository;

    @Autowired
    private PhysicalSeatInitializationService physicalSeatInitializationService;

    @Autowired
    private SeatInventoryInitializationService inventoryInitializationService;

    @Autowired
    private HoldExpirationService holdExpirationService;

    private final HttpClient http = HttpClient.newBuilder()
        .followRedirects(HttpClient.Redirect.NEVER)
        .build();

    private MovieEntity nowShowingMovie;
    private CinemaEntity lumiere;
    private AuditoriumEntity hall01;
    private AuditoriumEntity hall02;
    private ShowtimeEntity futureShowtime;
    private ShowtimeEntity secondShowtime;
    private List<AuditoriumSeatEntity> hall01Seats;
    private List<AuditoriumSeatEntity> hall02Seats;
    private AuditoriumSeatEntity blockedSeatB4;

    private record CustomerSession(
        String email,
        String password,
        String userPublicId,
        String cookieHeader,
        String csrfToken
    ) {
    }

    @BeforeEach
    void setupFixtures() {
        bookingTestNowRef.set(INITIAL_NOW);

        jdbcTemplate.execute("DELETE FROM SPRING_SESSION");
        bookingIdempotencyRepository.deleteAllInBatch();
        bookingItemRepository.deleteAllInBatch();
        bookingRepository.deleteAllInBatch();
        holdIdempotencyRepository.deleteAllInBatch();
        seatHoldItemRepository.deleteAllInBatch();
        jdbcTemplate.execute(
            "UPDATE showtime_seat_inventory SET status = 'AVAILABLE', active_hold_id = NULL WHERE active_hold_id IS NOT NULL"
        );
        seatHoldRepository.deleteAllInBatch();
        inventoryRepository.deleteAllInBatch();
        showtimeRepository.deleteAllInBatch();
        auditoriumSeatRepository.deleteAllInBatch();
        auditoriumRepository.deleteAllInBatch();
        cinemaRepository.deleteAllInBatch();
        movieRepository.deleteAllInBatch();
        userRepository.deleteAllInBatch();

        nowShowingMovie = movieRepository.save(new MovieEntity(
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
        ));

        CinemaEntity lumiereEntity = new CinemaEntity(
            "cin-lumiere",
            "grand-lumiere",
            "Grand Lumiere",
            "Indiranagar",
            "100 Feet Road",
            "Indiranagar, Bengaluru",
            "Art deco auditorium.",
            "Grand repertory room.",
            "/cinemas/grand-lumiere.svg"
        );
        lumiereEntity.setShortCode("lumiere");
        lumiere = cinemaRepository.save(lumiereEntity);

        hall01 = auditoriumRepository.save(new AuditoriumEntity(lumiere, "HALL_01", "Hall 01", 8, 10, 5, "70mm,2D"));
        hall02 = auditoriumRepository.save(new AuditoriumEntity(lumiere, "HALL_02", "Hall 02", 8, 10, 5, "70mm,2D"));

        physicalSeatInitializationService.ensurePhysicalSeatsForAllAuditoriums();
        hall01Seats = auditoriumSeatRepository.findByAuditoriumIdAndActiveTrueOrderByRowIndexAscSeatNumberAsc(hall01.getId());
        hall02Seats = auditoriumSeatRepository.findByAuditoriumIdAndActiveTrueOrderByRowIndexAscSeatNumberAsc(hall02.getId());

        blockedSeatB4 = seatByCode(hall01Seats, "B4");

        futureShowtime = showtimeRepository.save(new ShowtimeEntity(
            "show-lumiere-h1-evening",
            nowShowingMovie,
            lumiere,
            hall01,
            INITIAL_NOW.plus(3, ChronoUnit.HOURS),
            INITIAL_NOW.plus(5, ChronoUnit.HOURS),
            ScreeningFormat.FORMAT_70MM,
            "English",
            340,
            ShowtimeAvailability.AVAILABLE
        ));
        inventoryInitializationService.initializeInventoryForShowtime(futureShowtime.getId());
        jdbcTemplate.update(
            "UPDATE showtime_seat_inventory SET status = 'BLOCKED' WHERE showtime_id = ? AND auditorium_seat_id = ?",
            futureShowtime.getId(),
            blockedSeatB4.getId()
        );

        secondShowtime = showtimeRepository.save(new ShowtimeEntity(
            "show-lumiere-h2-night",
            nowShowingMovie,
            lumiere,
            hall02,
            INITIAL_NOW.plus(4, ChronoUnit.HOURS),
            INITIAL_NOW.plus(6, ChronoUnit.HOURS),
            ScreeningFormat.FORMAT_2D,
            "English",
            300,
            ShowtimeAvailability.AVAILABLE
        ));
        inventoryInitializationService.initializeInventoryForShowtime(secondShowtime.getId());
    }

    private String urlOnPort(int targetPort, String path) {
        return "http://localhost:" + targetPort + path;
    }

    private AuditoriumSeatEntity seatByCode(List<AuditoriumSeatEntity> seats, String code) {
        return seats.stream()
            .filter(s -> s.getSeatCode().equals(code))
            .findFirst()
            .orElseThrow();
    }

    private CustomerSession registerAndSignIn(String emailPrefix, UserRole role) throws Exception {
        String email = emailPrefix + "-" + UUID.randomUUID().toString().substring(0, 8) + "@example.com";
        String password = "Pass!" + UUID.randomUUID().toString().substring(0, 10);

        UserEntity saved = userRepository.save(
            new UserEntity("usr-" + UUID.randomUUID(), email, passwordEncoder.encode(password), role)
        );
        return signInExistingUserOnPort(port, email, password, saved.getPublicId());
    }

    private CustomerSession signInExistingUserOnPort(
        int targetPort,
        String email,
        String password,
        String publicId
    ) throws Exception {
        HttpResponse<String> csrfRes = http.send(
            HttpRequest.newBuilder(URI.create(urlOnPort(targetPort, "/api/v1/auth/csrf")))
                .header("Origin", ORIGIN)
                .GET()
                .build(),
            HttpResponse.BodyHandlers.ofString()
        );
        assertThat(csrfRes.statusCode()).isEqualTo(200);
        String initialCookie = extractSessionCookie(csrfRes);
        String initialCsrf = objectMapper.readTree(csrfRes.body()).get("token").asText();

        String loginJson = objectMapper.writeValueAsString(Map.of("email", email, "password", password));
        HttpResponse<String> loginRes = http.send(
            HttpRequest.newBuilder(URI.create(urlOnPort(targetPort, "/api/v1/auth/login")))
                .header("Origin", ORIGIN)
                .header("Content-Type", "application/json")
                .header("Cookie", initialCookie)
                .header("X-CSRF-TOKEN", initialCsrf)
                .POST(HttpRequest.BodyPublishers.ofString(loginJson))
                .build(),
            HttpResponse.BodyHandlers.ofString()
        );
        assertThat(loginRes.statusCode()).isEqualTo(200);
        String rotatedCookie = extractSessionCookie(loginRes);
        String finalCookie = rotatedCookie != null ? rotatedCookie : initialCookie;

        HttpResponse<String> postLoginCsrf = http.send(
            HttpRequest.newBuilder(URI.create(urlOnPort(targetPort, "/api/v1/auth/csrf")))
                .header("Origin", ORIGIN)
                .header("Cookie", finalCookie)
                .GET()
                .build(),
            HttpResponse.BodyHandlers.ofString()
        );
        assertThat(postLoginCsrf.statusCode()).isEqualTo(200);
        String csrfToken = objectMapper.readTree(postLoginCsrf.body()).get("token").asText();
        return new CustomerSession(email, password, publicId, finalCookie, csrfToken);
    }

    private HttpResponse<String> postHold(
        CustomerSession session,
        String showtimeId,
        String idempotencyKey,
        List<String> seatIds
    ) throws Exception {
        String body = objectMapper.writeValueAsString(Map.of("seatIds", seatIds));
        HttpRequest.Builder builder = HttpRequest.newBuilder(URI.create(urlOnPort(port, "/api/v1/showtimes/" + showtimeId + "/holds")))
            .header("Origin", ORIGIN)
            .header("Content-Type", "application/json");
        if (session != null) {
            builder.header("Cookie", session.cookieHeader())
                .header("X-CSRF-TOKEN", session.csrfToken());
        }
        if (idempotencyKey != null) {
            builder.header("Idempotency-Key", idempotencyKey);
        }
        return http.send(builder.POST(HttpRequest.BodyPublishers.ofString(body)).build(), HttpResponse.BodyHandlers.ofString());
    }

    private String acquireHold(CustomerSession session, String showtimeId, List<String> seatIds) throws Exception {
        HttpResponse<String> res = postHold(session, showtimeId, "hold-" + UUID.randomUUID(), seatIds);
        assertThat(res.statusCode()).isEqualTo(201);
        return objectMapper.readTree(res.body()).get("holdId").asText();
    }

    private HttpResponse<String> postConfirm(
        int targetPort,
        CustomerSession session,
        String holdId,
        String idempotencyKey,
        String jsonBody,
        boolean includeCsrf
    ) throws Exception {
        HttpRequest.Builder builder = HttpRequest.newBuilder(URI.create(urlOnPort(targetPort, "/api/v1/holds/" + holdId + "/confirm")))
            .header("Origin", ORIGIN)
            .header("Content-Type", "application/json");
        if (session != null) {
            builder.header("Cookie", session.cookieHeader());
            if (includeCsrf) {
                builder.header("X-CSRF-TOKEN", session.csrfToken());
            }
        }
        if (idempotencyKey != null) {
            builder.header("Idempotency-Key", idempotencyKey);
        }
        HttpRequest.BodyPublisher publisher = jsonBody != null
            ? HttpRequest.BodyPublishers.ofString(jsonBody)
            : HttpRequest.BodyPublishers.noBody();
        return http.send(builder.POST(publisher).build(), HttpResponse.BodyHandlers.ofString());
    }

    private HttpResponse<String> postConfirm(
        CustomerSession session,
        String holdId,
        String idempotencyKey,
        boolean includeCsrf
    ) throws Exception {
        return postConfirm(port, session, holdId, idempotencyKey, "{}", includeCsrf);
    }

    private HttpResponse<String> deleteHold(CustomerSession session, String holdId) throws Exception {
        return http.send(
            HttpRequest.newBuilder(URI.create(urlOnPort(port, "/api/v1/holds/" + holdId)))
                .header("Origin", ORIGIN)
                .header("Cookie", session.cookieHeader())
                .header("X-CSRF-TOKEN", session.csrfToken())
                .DELETE()
                .build(),
            HttpResponse.BodyHandlers.ofString()
        );
    }

    private HttpResponse<String> getHold(CustomerSession session, String holdId) throws Exception {
        return http.send(
            HttpRequest.newBuilder(URI.create(urlOnPort(port, "/api/v1/holds/" + holdId)))
                .header("Origin", ORIGIN)
                .header("Cookie", session.cookieHeader())
                .GET()
                .build(),
            HttpResponse.BodyHandlers.ofString()
        );
    }

    private HttpResponse<String> getJson(int targetPort, CustomerSession session, String path) throws Exception {
        HttpRequest.Builder builder = HttpRequest.newBuilder(URI.create(urlOnPort(targetPort, path)))
            .header("Origin", ORIGIN)
            .GET();
        if (session != null) {
            builder.header("Cookie", session.cookieHeader());
        }
        return http.send(builder.build(), HttpResponse.BodyHandlers.ofString());
    }

    private static String extractSessionCookie(HttpResponse<?> response) {
        return response.headers().allValues("Set-Cookie").stream()
            .filter(h -> h.startsWith("FLICKSEAT_SESSION="))
            .map(h -> h.split(";", 2)[0])
            .findFirst()
            .orElse(null);
    }

    // -------------------------------------------------------------------------
    // Security, Ownership, Idempotency, Snapshots, Pagination & DB Constraints
    // -------------------------------------------------------------------------

    @Test
    void enforcesSecurityCsrfRolesMissingIdempotencyKeyAndPrivacyOnBookings() throws Exception {
        CustomerSession cust = registerAndSignIn("sec-cust", UserRole.CUSTOMER);
        CustomerSession otherCust = registerAndSignIn("sec-other", UserRole.CUSTOMER);
        CustomerSession admin = registerAndSignIn("sec-admin", UserRole.ADMIN);

        String a1 = seatByCode(hall01Seats, "A1").getPublicId();
        String holdId = acquireHold(cust, futureShowtime.getPublicId(), List.of(a1));

        // Pre-auth CSRF token so requests reach authorization checks cleanly
        HttpResponse<String> preAuthCsrf = getJson(port, null, "/api/v1/auth/csrf");
        CustomerSession anonWithCsrf = new CustomerSession(
            "anon", "", "anon",
            extractSessionCookie(preAuthCsrf),
            objectMapper.readTree(preAuthCsrf.body()).get("token").asText()
        );

        // Anonymous confirm / list / detail -> 401
        assertThat(postConfirm(port, anonWithCsrf, holdId, "k-anon", "{}", true).statusCode()).isEqualTo(401);
        assertThat(getJson(port, null, "/api/v1/bookings").statusCode()).isEqualTo(401);
        assertThat(getJson(port, null, "/api/v1/bookings/bkg-missing").statusCode()).isEqualTo(401);

        // Missing CSRF -> 403 CSRF_TOKEN_INVALID
        HttpResponse<String> noCsrfConfirm = postConfirm(cust, holdId, "k-nocsrf", false);
        assertThat(noCsrfConfirm.statusCode()).isEqualTo(403);
        assertThat(objectMapper.readTree(noCsrfConfirm.body()).get("errorCode").asText()).isEqualTo("CSRF_TOKEN_INVALID");

        // ADMIN role denied on customer booking confirmation and read routes -> 403 ACCESS_DENIED
        HttpResponse<String> adminConfirm = postConfirm(admin, holdId, "k-admin", true);
        assertThat(adminConfirm.statusCode()).isEqualTo(403);
        assertThat(objectMapper.readTree(adminConfirm.body()).get("errorCode").asText()).isEqualTo("ACCESS_DENIED");
        assertThat(getJson(port, admin, "/api/v1/bookings").statusCode()).isEqualTo(403);

        // Missing or blank Idempotency-Key -> 400 INVALID_IDEMPOTENCY_KEY
        HttpResponse<String> missingKey = postConfirm(cust, holdId, null, true);
        assertThat(missingKey.statusCode()).isEqualTo(400);
        assertThat(objectMapper.readTree(missingKey.body()).get("errorCode").asText()).isEqualTo("INVALID_IDEMPOTENCY_KEY");
        HttpResponse<String> blankKey = postConfirm(cust, holdId, "   ", true);
        assertThat(blankKey.statusCode()).isEqualTo(400);
        assertThat(objectMapper.readTree(blankKey.body()).get("errorCode").asText()).isEqualTo("INVALID_IDEMPOTENCY_KEY");

        // Non-owner confirm -> privacy-preserving 404
        assertThat(postConfirm(otherCust, holdId, "k-other", true).statusCode()).isEqualTo(404);

        // Confirm by owner -> 201
        HttpResponse<String> okConfirm = postConfirm(cust, holdId, "k-owner-ok", true);
        assertThat(okConfirm.statusCode()).isEqualTo(201);
        String bookingId = objectMapper.readTree(okConfirm.body()).get("bookingId").asText();

        // Non-owner GET /api/v1/bookings/{id} -> 404; non-owner holdId query -> empty 0
        assertThat(getJson(port, otherCust, "/api/v1/bookings/" + bookingId).statusCode()).isEqualTo(404);
        assertThat(getJson(port, otherCust, "/api/v1/bookings/bkg-does-not-exist").statusCode()).isEqualTo(404);
        JsonNode otherList = objectMapper.readTree(
            getJson(port, otherCust, "/api/v1/bookings?holdId=" + holdId).body()
        );
        assertThat(otherList.get("totalElements").asLong()).isZero();
        assertThat(otherList.get("bookings")).isEmpty();
    }

    @Test
    void confirmsMultiSeatHoldPreservesHistoricalSnapshotsAcrossElapsedShowAndPaginationOrder() throws Exception {
        CustomerSession cust = registerAndSignIn("snap-cust", UserRole.CUSTOMER);

        // Booking 1 at T=0: A1 (340) + D1 (410) + G1 (490) = ₹1240 (no demo fee persisted)
        String h1 = acquireHold(
            cust,
            futureShowtime.getPublicId(),
            List.of(
                seatByCode(hall01Seats, "G1").getPublicId(),
                seatByCode(hall01Seats, "A1").getPublicId(),
                seatByCode(hall01Seats, "D1").getPublicId()
            )
        );
        HttpResponse<String> c1 = postConfirm(cust, h1, "confirm-1", true);
        assertThat(c1.statusCode()).isEqualTo(201);
        JsonNode b1 = objectMapper.readTree(c1.body());
        assertThat(b1.get("bookingId").asText()).startsWith("bkg-");
        assertThat(b1.get("holdId").asText()).isEqualTo(h1);
        assertThat(b1.get("status").asText()).isEqualTo("CONFIRMED");
        assertThat(b1.get("checkoutMode").asText()).isEqualTo("DEMO");
        assertThat(b1.get("paymentCaptured").asBoolean()).isFalse();
        assertThat(b1.get("demoNotice").asText()).contains("no real payment");
        assertThat(b1.get("seatCount").asInt()).isEqualTo(3);
        assertThat(b1.get("ticketSubtotalInr").asInt()).isEqualTo(1240);
        assertThat(b1.get("seats").get(0).get("seatCode").asText()).isEqualTo("A1");
        assertThat(b1.get("seats").get(1).get("seatCode").asText()).isEqualTo("D1");
        assertThat(b1.get("seats").get(2).get("seatCode").asText()).isEqualTo("G1");
        assertThat(c1.body()).doesNotContain("\"id\":").doesNotContain(cust.userPublicId());

        // Booking 2 at T+10s (same customer on SAME screening works once hold 1 is CONFIRMED)
        bookingTestNowRef.set(INITIAL_NOW.plusSeconds(10));
        String h2 = acquireHold(cust, futureShowtime.getPublicId(), List.of(seatByCode(hall01Seats, "A2").getPublicId()));
        HttpResponse<String> c2 = postConfirm(cust, h2, "confirm-2", true);
        assertThat(c2.statusCode()).isEqualTo(201);
        String b2Id = objectMapper.readTree(c2.body()).get("bookingId").asText();

        // Booking 3 at T+10s (same confirmedAt instant tests deterministic id DESC tie-breaking!)
        String h3 = acquireHold(cust, secondShowtime.getPublicId(), List.of(seatByCode(hall02Seats, "A1").getPublicId()));
        HttpResponse<String> c3 = postConfirm(cust, h3, "confirm-3", true);
        assertThat(c3.statusCode()).isEqualTo(201);
        String b3Id = objectMapper.readTree(c3.body()).get("bookingId").asText();

        // Timeout recovery via GET /api/v1/holds/{holdId} and GET /api/v1/bookings?holdId=...
        JsonNode holdLookup = objectMapper.readTree(getHold(cust, h1).body());
        assertThat(holdLookup.get("status").asText()).isEqualTo("CONFIRMED");
        assertThat(holdLookup.get("bookingId").asText()).isEqualTo(b1.get("bookingId").asText());

        JsonNode recoveryList = objectMapper.readTree(getJson(port, cust, "/api/v1/bookings?holdId=" + h2).body());
        assertThat(recoveryList.get("totalElements").asLong()).isEqualTo(1L);
        assertThat(recoveryList.get("bookings").get(0).get("bookingId").asText()).isEqualTo(b2Id);

        // Bounded pagination newest first with deterministic tie-breaker (b3, b2, then b1)
        JsonNode page0 = objectMapper.readTree(getJson(port, cust, "/api/v1/bookings?page=0&size=2").body());
        assertThat(page0.get("totalElements").asLong()).isEqualTo(3L);
        assertThat(page0.get("totalPages").asInt()).isEqualTo(2);
        assertThat(page0.get("hasNext").asBoolean()).isTrue();
        assertThat(page0.get("hasPrevious").asBoolean()).isFalse();
        assertThat(page0.get("bookings").get(0).get("bookingId").asText()).isEqualTo(b3Id);
        assertThat(page0.get("bookings").get(1).get("bookingId").asText()).isEqualTo(b2Id);

        JsonNode page1 = objectMapper.readTree(getJson(port, cust, "/api/v1/bookings?page=1&size=2").body());
        assertThat(page1.get("hasNext").asBoolean()).isFalse();
        assertThat(page1.get("hasPrevious").asBoolean()).isTrue();
        assertThat(page1.get("bookings")).hasSize(1);
        assertThat(page1.get("bookings").get(0).get("bookingId").asText()).isEqualTo(b1.get("bookingId").asText());

        assertThat(getJson(port, cust, "/api/v1/bookings?page=-1&size=10").statusCode()).isEqualTo(400);
        assertThat(getJson(port, cust, "/api/v1/bookings?page=0&size=51").statusCode()).isEqualTo(400);

        // Advance time PAST screening end & mutate showtime base price in DB -> historical booking snapshot remains untouched!
        bookingTestNowRef.set(INITIAL_NOW.plus(12, ChronoUnit.HOURS));
        jdbcTemplate.update("UPDATE showtimes SET base_price_inr = 999 WHERE id = ?", futureShowtime.getId());

        HttpResponse<String> historicalRes = getJson(port, cust, "/api/v1/bookings/" + b1.get("bookingId").asText());
        assertThat(historicalRes.statusCode()).isEqualTo(200);
        JsonNode historicalJson = objectMapper.readTree(historicalRes.body());
        assertThat(historicalJson.get("ticketSubtotalInr").asInt()).isEqualTo(1240);
        assertThat(historicalJson.get("status").asText()).isEqualTo("CONFIRMED");
    }

    @Test
    void seatMapAndDiscoveryExcludeBookedSeatsRejectNewHoldsAndEnforceIdempotencyAndExactExpiry() throws Exception {
        CustomerSession buyer1 = registerAndSignIn("map-b1", UserRole.CUSTOMER);
        CustomerSession buyer2 = registerAndSignIn("map-b2", UserRole.CUSTOMER);

        // Book all 29 open Classic seats across futureShowtime so lowest remaining seat becomes Premium (₹410)
        List<AuditoriumSeatEntity> openClassic = hall01Seats.stream()
            .filter(s -> s.getRowIndex() < 3 && !s.getSeatCode().equals("B4"))
            .toList();
        assertThat(openClassic).hasSize(29);

        String lastHoldId = null;
        String lastIdemKey = null;
        for (int i = 0; i < openClassic.size(); i += 6) {
            List<String> chunk = openClassic.subList(i, Math.min(i + 6, openClassic.size()))
                .stream()
                .map(AuditoriumSeatEntity::getPublicId)
                .toList();
            String holdId = acquireHold(buyer1, futureShowtime.getPublicId(), chunk);
            String key = "confirm-classic-" + i;
            assertThat(postConfirm(buyer1, holdId, key, true).statusCode()).isEqualTo(201);
            lastHoldId = holdId;
            lastIdemKey = key;
        }

        // Same key + different request (different hold or different payload) -> 409 IDEMPOTENCY_KEY_REUSED
        String extraHoldId = acquireHold(buyer1, futureShowtime.getPublicId(), List.of(seatByCode(hall01Seats, "D1").getPublicId()));
        HttpResponse<String> diffHoldMismatch = postConfirm(buyer1, extraHoldId, lastIdemKey, true);
        assertThat(diffHoldMismatch.statusCode()).isEqualTo(409);
        assertThat(objectMapper.readTree(diffHoldMismatch.body()).get("errorCode").asText()).isEqualTo("IDEMPOTENCY_KEY_REUSED");

        HttpResponse<String> diffBodyMismatch = postConfirm(port, buyer1, lastHoldId, lastIdemKey, "{\"acknowledgment\":true}", true);
        assertThat(diffBodyMismatch.statusCode()).isEqualTo(409);
        assertThat(objectMapper.readTree(diffBodyMismatch.body()).get("errorCode").asText()).isEqualTo("IDEMPOTENCY_KEY_REUSED");

        // Confirmed hold cannot be re-confirmed with a NEW key -> 409 HOLD_ALREADY_CONFIRMED
        HttpResponse<String> dupConfirmDiffKey = postConfirm(buyer1, lastHoldId, "brand-new-key", true);
        assertThat(dupConfirmDiffKey.statusCode()).isEqualTo(409);
        assertThat(objectMapper.readTree(dupConfirmDiffKey.body()).get("errorCode").asText()).isEqualTo("HOLD_ALREADY_CONFIRMED");

        // Confirmed hold cannot be released -> 409 HOLD_ALREADY_CONFIRMED
        HttpResponse<String> releaseConfirmed = deleteHold(buyer1, lastHoldId);
        assertThat(releaseConfirmed.statusCode()).isEqualTo(409);
        assertThat(objectMapper.readTree(releaseConfirmed.body()).get("errorCode").asText()).isEqualTo("HOLD_ALREADY_CONFIRMED");

        // Seat map reflects 29 BOOKED (selectable=false), 1 HELD (D1), 1 BLOCKED (B4), 49 AVAILABLE, no user/booking owner leakage
        HttpResponse<String> seatMapRes = getJson(port, null, "/api/v1/showtimes/" + futureShowtime.getPublicId() + "/seats");
        assertThat(seatMapRes.statusCode()).isEqualTo(200);
        assertThat(seatMapRes.body()).doesNotContain(buyer1.userPublicId()).doesNotContain("bkg-");
        JsonNode seatMap = objectMapper.readTree(seatMapRes.body());
        assertThat(seatMap.get("bookedSeats").asInt()).isEqualTo(29);
        assertThat(seatMap.get("heldSeats").asInt()).isEqualTo(1);
        assertThat(seatMap.get("blockedSeats").asInt()).isEqualTo(1);
        assertThat(seatMap.get("availableSeats").asInt()).isEqualTo(49);
        assertThat(seatMap.get("startingAvailablePriceInr").asInt()).isEqualTo(410);

        // Discovery showtime / movie / cinema starting price agrees on 410 (excluding BLOCKED, BOOKED, and HELD D1)
        JsonNode showDiscovery = objectMapper.readTree(getJson(port, null, "/api/v1/showtimes/" + futureShowtime.getPublicId()).body());
        assertThat(showDiscovery.get("startingAvailablePriceInr").asInt()).isEqualTo(410);

        // Second customer cannot hold a BOOKED seat -> 409 SEAT_UNAVAILABLE
        HttpResponse<String> holdBookedAttempt = postHold(
            buyer2,
            futureShowtime.getPublicId(),
            "try-booked",
            List.of(openClassic.getFirst().getPublicId())
        );
        assertThat(holdBookedAttempt.statusCode()).isEqualTo(409);
        assertThat(objectMapper.readTree(holdBookedAttempt.body()).get("errorCode").asText()).isEqualTo("SEAT_UNAVAILABLE");

        // Exact expiry boundary (now == expiresAt) on extraHoldId -> 409 HOLD_EXPIRED
        bookingTestNowRef.set(INITIAL_NOW.plus(5, ChronoUnit.MINUTES));
        HttpResponse<String> exactBoundaryConfirm = postConfirm(buyer1, extraHoldId, "exact-expiry-confirm", true);
        assertThat(exactBoundaryConfirm.statusCode()).isEqualTo(409);
        assertThat(objectMapper.readTree(exactBoundaryConfirm.body()).get("errorCode").asText()).isEqualTo("HOLD_EXPIRED");
    }

    @Test
    void databaseConstraintsEnforceUniqueBookingPerHoldPerSeatValidTransitionsAndPreventDeletes() throws Exception {
        CustomerSession cust = registerAndSignIn("db-cust", UserRole.CUSTOMER);
        AuditoriumSeatEntity a1 = seatByCode(hall01Seats, "A1");
        AuditoriumSeatEntity a2 = seatByCode(hall01Seats, "A2");
        String holdId = acquireHold(cust, futureShowtime.getPublicId(), List.of(a1.getPublicId()));

        HttpResponse<String> confirmRes = postConfirm(cust, holdId, "db-confirm", true);
        assertThat(confirmRes.statusCode()).isEqualTo(201);
        String bookingPublicId = objectMapper.readTree(confirmRes.body()).get("bookingId").asText();

        Long bookingPk = jdbcTemplate.queryForObject("SELECT id FROM bookings WHERE public_id = ?", Long.class, bookingPublicId);
        Long holdPk = jdbcTemplate.queryForObject("SELECT id FROM seat_holds WHERE public_id = ?", Long.class, holdId);
        Long userPk = jdbcTemplate.queryForObject("SELECT id FROM users WHERE public_id = ?", Long.class, cust.userPublicId());
        Long invA1Pk = jdbcTemplate.queryForObject(
            "SELECT id FROM showtime_seat_inventory WHERE showtime_id = ? AND auditorium_seat_id = ?",
            Long.class,
            futureShowtime.getId(),
            a1.getId()
        );
        Long invA2Pk = jdbcTemplate.queryForObject(
            "SELECT id FROM showtime_seat_inventory WHERE showtime_id = ? AND auditorium_seat_id = ?",
            Long.class,
            futureShowtime.getId(),
            a2.getId()
        );

        // Unique confirmed booking per hold (uq_bookings_hold_id)
        assertThatThrownBy(() -> jdbcTemplate.update(
            """
            INSERT INTO bookings (
                public_id, user_id, showtime_id, hold_id, status, checkout_mode, seat_count, ticket_subtotal_inr,
                movie_public_id, movie_slug, movie_title, cinema_public_id, cinema_slug, cinema_name,
                auditorium_code, auditorium_name, showtime_starts_at, screening_format, screening_language, confirmed_at
            ) VALUES (
                'bkg-dup-sql', ?, ?, ?, 'CONFIRMED', 'DEMO', 1, 340,
                'mov-last-matinee', 'last-matinee', 'Last Matinee', 'cin-lumiere', 'grand-lumiere', 'Grand Lumiere',
                'HALL_01', 'Hall 01', CURRENT_TIMESTAMP + INTERVAL '3 hours', 'FORMAT_70MM', 'English', CURRENT_TIMESTAMP
            )
            """,
            userPk, futureShowtime.getId(), holdPk
        )).isInstanceOf(DataIntegrityViolationException.class);

        // Unique booking item per inventory seat (uq_booking_items_inventory)
        assertThatThrownBy(() -> jdbcTemplate.update(
            """
            INSERT INTO booking_items (booking_id, showtime_id, showtime_seat_inventory_id, seat_public_id, seat_code, category, price_inr)
            VALUES (?, ?, ?, ?, 'A1', 'CLASSIC', 340)
            """,
            bookingPk, futureShowtime.getId(), invA1Pk, a1.getPublicId()
        )).isInstanceOf(DataIntegrityViolationException.class);

        // DB trigger blocks BOOKED -> AVAILABLE reversion
        assertThatThrownBy(() -> jdbcTemplate.update(
            "UPDATE showtime_seat_inventory SET status = 'AVAILABLE' WHERE id = ?",
            invA1Pk
        )).isInstanceOf(DataIntegrityViolationException.class);

        // DB trigger blocks AVAILABLE -> BOOKED bypass without HELD + CONFIRMED booking item
        assertThatThrownBy(() -> jdbcTemplate.update(
            "UPDATE showtime_seat_inventory SET status = 'BOOKED' WHERE id = ?",
            invA2Pk
        )).isInstanceOf(DataIntegrityViolationException.class);

        // ON DELETE RESTRICT protects confirmed bookings and booking items
        assertThatThrownBy(() -> jdbcTemplate.update("DELETE FROM bookings WHERE id = ?", bookingPk))
            .isInstanceOf(DataIntegrityViolationException.class);
        assertThatThrownBy(() -> jdbcTemplate.update("DELETE FROM seat_holds WHERE id = ?", holdPk))
            .isInstanceOf(DataIntegrityViolationException.class);
    }

    // -------------------------------------------------------------------------
    // Mandatory Concurrency & Recovery Matrix: Scenarios A through J
    // -------------------------------------------------------------------------

    @Test
    void scenarioA_twoConcurrentConfirmationsOfSameHoldCreateOnlyOneBooking() throws Exception {
        CustomerSession cust = registerAndSignIn("scen-a", UserRole.CUSTOMER);
        String holdId = acquireHold(cust, futureShowtime.getPublicId(), List.of(seatByCode(hall01Seats, "A1").getPublicId()));

        List<HttpResponse<String>> responses = runConcurrentBarrier(List.of(
            () -> postConfirm(cust, holdId, "scen-a-k1", true),
            () -> postConfirm(cust, holdId, "scen-a-k2", true)
        ));

        assertThat(responses.stream().map(HttpResponse::statusCode).sorted().toList()).containsExactly(201, 409);
        HttpResponse<String> winner = responses.stream().filter(r -> r.statusCode() == 201).findFirst().orElseThrow();
        HttpResponse<String> loser = responses.stream().filter(r -> r.statusCode() == 409).findFirst().orElseThrow();

        String winnerBookingId = objectMapper.readTree(winner.body()).get("bookingId").asText();
        JsonNode loserJson = objectMapper.readTree(loser.body());
        assertThat(loserJson.get("errorCode").asText()).isEqualTo("HOLD_ALREADY_CONFIRMED");
        assertThat(loserJson.get("bookingId").asText()).isEqualTo(winnerBookingId);
        assertThat(bookingRepository.count()).isEqualTo(1L);
        assertThat(bookingItemRepository.count()).isEqualTo(1L);
    }

    @Test
    void scenarioB_concurrentConfirmationsWithSameIdempotencyKeyReturnIdenticalBooking() throws Exception {
        CustomerSession cust = registerAndSignIn("scen-b", UserRole.CUSTOMER);
        String holdId = acquireHold(
            cust,
            futureShowtime.getPublicId(),
            List.of(seatByCode(hall01Seats, "A2").getPublicId(), seatByCode(hall01Seats, "A3").getPublicId())
        );

        List<HttpResponse<String>> responses = runConcurrentBarrier(List.of(
            () -> postConfirm(cust, holdId, "same-confirm-key", true),
            () -> postConfirm(cust, holdId, "same-confirm-key", true)
        ));

        assertThat(responses.stream().map(HttpResponse::statusCode).sorted().toList()).containsExactly(200, 201);
        String b1 = objectMapper.readTree(responses.get(0).body()).get("bookingId").asText();
        String b2 = objectMapper.readTree(responses.get(1).body()).get("bookingId").asText();
        assertThat(b1).isEqualTo(b2);
        assertThat(bookingRepository.count()).isEqualTo(1L);
        assertThat(bookingItemRepository.count()).isEqualTo(2L);
    }

    @Test
    void scenarioC_confirmationVersusExpirationProducesConsistentOutcomeWithZeroSeatLeakage() throws Exception {
        CustomerSession cust = registerAndSignIn("scen-c", UserRole.CUSTOMER);
        String a4 = seatByCode(hall01Seats, "A4").getPublicId();
        String holdId = acquireHold(cust, futureShowtime.getPublicId(), List.of(a4));

        // At exact expiry instant, race confirmHold against batch expiration worker
        bookingTestNowRef.set(INITIAL_NOW.plus(5, ChronoUnit.MINUTES));

        ExecutorService pool = Executors.newFixedThreadPool(2);
        CountDownLatch ready = new CountDownLatch(2);
        CountDownLatch go = new CountDownLatch(1);
        try {
            Future<HttpResponse<String>> fConfirm = pool.submit(() -> {
                ready.countDown();
                assertThat(go.await(10, TimeUnit.SECONDS)).isTrue();
                return postConfirm(cust, holdId, "scen-c-confirm", true);
            });
            Future<Integer> fExpire = pool.submit(() -> {
                ready.countDown();
                assertThat(go.await(10, TimeUnit.SECONDS)).isTrue();
                return holdExpirationService.expireExpiredHoldsBatch();
            });

            assertThat(ready.await(10, TimeUnit.SECONDS)).isTrue();
            go.countDown();

            HttpResponse<String> confirmRes = fConfirm.get(15, TimeUnit.SECONDS);
            Integer expiredCount = fExpire.get(15, TimeUnit.SECONDS);

            assertThat(confirmRes.statusCode()).isEqualTo(409);
            assertThat(objectMapper.readTree(confirmRes.body()).get("errorCode").asText()).isEqualTo("HOLD_EXPIRED");
            assertThat(expiredCount).isIn(0, 1);
            assertThat(bookingRepository.count()).isZero();
            // Run cleanup once more if it missed while confirm held read locks -> inventory guaranteed AVAILABLE
            holdExpirationService.expireExpiredHoldsBatch();
            String status = jdbcTemplate.queryForObject(
                """
                SELECT inv.status FROM showtime_seat_inventory inv
                JOIN auditorium_seats s ON s.id = inv.auditorium_seat_id
                WHERE inv.showtime_id = ? AND s.public_id = ?
                """,
                String.class,
                futureShowtime.getId(),
                a4
            );
            assertThat(status).isEqualTo("AVAILABLE");
        } finally {
            pool.shutdownNow();
        }
    }

    @Test
    void scenarioD_confirmationVersusExplicitReleaseAlwaysProducesOneConsistentOutcome() throws Exception {
        for (int i = 0; i < 4; i++) {
            final int round = i;
            CustomerSession cust = registerAndSignIn("scen-d-" + round, UserRole.CUSTOMER);
            String seatId = hall01Seats.get(20 + round).getPublicId(); // C1..C4
            String holdId = acquireHold(cust, futureShowtime.getPublicId(), List.of(seatId));

            List<HttpResponse<String>> responses = runConcurrentBarrier(List.of(
                () -> postConfirm(cust, holdId, "scen-d-confirm-" + round, true),
                () -> deleteHold(cust, holdId)
            ));

            HttpResponse<String> confirmRes = responses.get(0);
            HttpResponse<String> releaseRes = responses.get(1);
            HoldStatus finalHoldStatus = seatHoldRepository.findDetailedByPublicId(holdId).orElseThrow().getStatus();
            String finalInvStatus = jdbcTemplate.queryForObject(
                """
                SELECT inv.status FROM showtime_seat_inventory inv
                JOIN auditorium_seats s ON s.id = inv.auditorium_seat_id
                WHERE inv.showtime_id = ? AND s.public_id = ?
                """,
                String.class,
                futureShowtime.getId(),
                seatId
            );

            if (confirmRes.statusCode() == 201) {
                assertThat(releaseRes.statusCode()).isEqualTo(409);
                assertThat(objectMapper.readTree(releaseRes.body()).get("errorCode").asText()).isEqualTo("HOLD_ALREADY_CONFIRMED");
                assertThat(finalHoldStatus).isEqualTo(HoldStatus.CONFIRMED);
                assertThat(finalInvStatus).isEqualTo("BOOKED");
            } else {
                assertThat(confirmRes.statusCode()).isEqualTo(409);
                assertThat(objectMapper.readTree(confirmRes.body()).get("errorCode").asText()).isEqualTo("HOLD_NOT_ACTIVE");
                assertThat(releaseRes.statusCode()).isEqualTo(200);
                assertThat(finalHoldStatus).isEqualTo(HoldStatus.RELEASED);
                assertThat(finalInvStatus).isEqualTo("AVAILABLE");
            }
        }
    }

    @Test
    void scenarioE_multiSeatHoldConfirmationTransitionsAllSeatsToBookedAtomically() throws Exception {
        CustomerSession cust = registerAndSignIn("scen-e", UserRole.CUSTOMER);
        List<String> seatIds = List.of(
            seatByCode(hall01Seats, "A1").getPublicId(), // 340
            seatByCode(hall01Seats, "D1").getPublicId(), // 410
            seatByCode(hall01Seats, "G1").getPublicId(), // 490
            seatByCode(hall01Seats, "G2").getPublicId()  // 490 -> total 1730
        );
        String holdId = acquireHold(cust, futureShowtime.getPublicId(), seatIds);

        HttpResponse<String> res = postConfirm(cust, holdId, "scen-e-multi", true);
        assertThat(res.statusCode()).isEqualTo(201);
        assertThat(objectMapper.readTree(res.body()).get("ticketSubtotalInr").asInt()).isEqualTo(1730);

        Integer bookedCount = jdbcTemplate.queryForObject(
            """
            SELECT COUNT(*) FROM showtime_seat_inventory inv
            JOIN auditorium_seats s ON s.id = inv.auditorium_seat_id
            WHERE inv.showtime_id = ? AND s.public_id IN (?, ?, ?, ?)
              AND inv.status = 'BOOKED' AND inv.active_hold_id IS NULL
            """,
            Integer.class,
            futureShowtime.getId(), seatIds.get(0), seatIds.get(1), seatIds.get(2), seatIds.get(3)
        );
        assertThat(bookedCount).isEqualTo(4);
        assertThat(seatHoldRepository.findDetailedByPublicId(holdId).orElseThrow().getStatus()).isEqualTo(HoldStatus.CONFIRMED);
    }

    @Test
    void scenarioF_delayedExpirationWorkerLeavesConfirmedBookingsAndBookedSeatsUntouched() throws Exception {
        CustomerSession cust = registerAndSignIn("scen-f", UserRole.CUSTOMER);
        String d2 = seatByCode(hall01Seats, "D2").getPublicId();
        String holdId = acquireHold(cust, futureShowtime.getPublicId(), List.of(d2));

        HttpResponse<String> confirmRes = postConfirm(cust, holdId, "scen-f-confirm", true);
        assertThat(confirmRes.statusCode()).isEqualTo(201);
        String bookingId = objectMapper.readTree(confirmRes.body()).get("bookingId").asText();

        // Advance clock well past hold expiration and trigger batch expiration worker
        bookingTestNowRef.set(INITIAL_NOW.plus(15, ChronoUnit.MINUTES));
        assertThat(holdExpirationService.expireExpiredHoldsBatch()).isZero();

        assertThat(seatHoldRepository.findDetailedByPublicId(holdId).orElseThrow().getStatus()).isEqualTo(HoldStatus.CONFIRMED);
        String invStatus = jdbcTemplate.queryForObject(
            """
            SELECT inv.status FROM showtime_seat_inventory inv
            JOIN auditorium_seats s ON s.id = inv.auditorium_seat_id
            WHERE inv.showtime_id = ? AND s.public_id = ?
            """,
            String.class,
            futureShowtime.getId(),
            d2
        );
        assertThat(invStatus).isEqualTo("BOOKED");
        assertThat(getJson(port, cust, "/api/v1/bookings/" + bookingId).statusCode()).isEqualTo(200);
    }

    @Test
    void scenarioG_failedConfirmationTransactionRollsBackBookingsAndInventoryChanges() throws Exception {
        CustomerSession cust = registerAndSignIn("scen-g", UserRole.CUSTOMER);
        String e1 = seatByCode(hall01Seats, "E1").getPublicId();
        String e2 = seatByCode(hall01Seats, "E2").getPublicId();
        String holdId = acquireHold(cust, futureShowtime.getPublicId(), List.of(e1, e2));

        // Corrupt hold subtotal directly in DB to trigger mid-transaction failure after locking inventory
        jdbcTemplate.update("UPDATE seat_holds SET ticket_subtotal_inr = 99999 WHERE public_id = ?", holdId);

        HttpResponse<String> failRes = postConfirm(cust, holdId, "scen-g-fail", true);
        assertThat(failRes.statusCode()).isEqualTo(409);
        assertThat(objectMapper.readTree(failRes.body()).get("errorCode").asText()).isEqualTo("HOLD_STATE_INCONSISTENT");

        assertThat(bookingRepository.count()).isZero();
        assertThat(bookingItemRepository.count()).isZero();
        assertThat(bookingIdempotencyRepository.count()).isZero();
        Integer heldCount = jdbcTemplate.queryForObject(
            """
            SELECT COUNT(*) FROM showtime_seat_inventory inv
            JOIN auditorium_seats s ON s.id = inv.auditorium_seat_id
            WHERE inv.showtime_id = ? AND s.public_id IN (?, ?) AND inv.status = 'HELD'
            """,
            Integer.class,
            futureShowtime.getId(), e1, e2
        );
        assertThat(heldCount).isEqualTo(2);
    }

    @Test
    void scenarioH_customerCannotConfirmAnotherCustomersHoldOrReadTheirBooking() throws Exception {
        CustomerSession owner = registerAndSignIn("scen-h-owner", UserRole.CUSTOMER);
        CustomerSession intruder = registerAndSignIn("scen-h-intruder", UserRole.CUSTOMER);
        String holdId = acquireHold(owner, futureShowtime.getPublicId(), List.of(seatByCode(hall01Seats, "F1").getPublicId()));

        HttpResponse<String> intruderConfirm = postConfirm(intruder, holdId, "scen-h-intrude", true);
        assertThat(intruderConfirm.statusCode()).isEqualTo(404);
        assertThat(bookingRepository.count()).isZero();

        HttpResponse<String> ownerConfirm = postConfirm(owner, holdId, "scen-h-owner", true);
        assertThat(ownerConfirm.statusCode()).isEqualTo(201);
        String bookingId = objectMapper.readTree(ownerConfirm.body()).get("bookingId").asText();
        assertThat(getJson(port, intruder, "/api/v1/bookings/" + bookingId).statusCode()).isEqualTo(404);
    }

    @Test
    void scenarioI_concurrentIndependentBookingsOnDifferentScreeningsSucceed() throws Exception {
        CustomerSession custA = registerAndSignIn("scen-i-a", UserRole.CUSTOMER);
        CustomerSession custB = registerAndSignIn("scen-i-b", UserRole.CUSTOMER);

        String h1 = acquireHold(custA, futureShowtime.getPublicId(), List.of(seatByCode(hall01Seats, "G3").getPublicId()));
        String h2 = acquireHold(custB, secondShowtime.getPublicId(), List.of(seatByCode(hall02Seats, "G3").getPublicId()));

        List<HttpResponse<String>> responses = runConcurrentBarrier(List.of(
            () -> postConfirm(custA, h1, "scen-i-k1", true),
            () -> postConfirm(custB, h2, "scen-i-k2", true)
        ));

        assertThat(responses).allSatisfy(r -> assertThat(r.statusCode()).isEqualTo(201));
        assertThat(bookingRepository.count()).isEqualTo(2L);
    }

    @Test
    void scenarioJ_applicationRestartPreservesConfirmedBookingsAndPreventsDuplicateConfirmation() throws Exception {
        CustomerSession cust = registerAndSignIn("scen-j", UserRole.CUSTOMER);
        String b1 = seatByCode(hall01Seats, "B1").getPublicId();
        String b2 = seatByCode(hall01Seats, "B2").getPublicId();
        String holdId = acquireHold(cust, futureShowtime.getPublicId(), List.of(b1, b2));
        String confirmKey = "scen-j-idem";

        HttpResponse<String> initialConfirm = postConfirm(cust, holdId, confirmKey, true);
        assertThat(initialConfirm.statusCode()).isEqualTo(201);
        String bookingId = objectMapper.readTree(initialConfirm.body()).get("bookingId").asText();

        // Start a fresh Spring Boot application context against the same PostgreSQL container to prove restart durability
        try (ConfigurableApplicationContext restartedCtx = new SpringApplicationBuilder(FlickSeatApplication.class)
            .profiles("test")
            .run(
                "--server.port=0",
                "--spring.main.banner-mode=off",
                "--spring.datasource.url=" + POSTGRES.getJdbcUrl(),
                "--spring.datasource.username=" + POSTGRES.getUsername(),
                "--spring.datasource.password=" + POSTGRES.getPassword(),
                "--flickseat.holds.cleanup-enabled=false"
            )) {
            int restartedPort = ((ServletWebServerApplicationContext) restartedCtx).getWebServer().getPort();
            CustomerSession restartedSession = signInExistingUserOnPort(
                restartedPort,
                cust.email(),
                cust.password(),
                cust.userPublicId()
            );

            HttpResponse<String> getBookedRes = getJson(restartedPort, restartedSession, "/api/v1/bookings/" + bookingId);
            assertThat(getBookedRes.statusCode()).isEqualTo(200);
            JsonNode getBookedJson = objectMapper.readTree(getBookedRes.body());
            assertThat(getBookedJson.get("bookingId").asText()).isEqualTo(bookingId);
            assertThat(getBookedJson.get("status").asText()).isEqualTo("CONFIRMED");
            assertThat(getBookedJson.get("seatCount").asInt()).isEqualTo(2);

            // Replaying original key succeeds idempotently (200 same bookingId)
            HttpResponse<String> replayAfterRestart = postConfirm(
                restartedPort,
                restartedSession,
                holdId,
                confirmKey,
                "{}",
                true
            );
            assertThat(replayAfterRestart.statusCode()).isEqualTo(200);
            assertThat(objectMapper.readTree(replayAfterRestart.body()).get("bookingId").asText()).isEqualTo(bookingId);

            // Re-confirming with a new key is blocked cleanly (409 HOLD_ALREADY_CONFIRMED)
            HttpResponse<String> dupAfterRestart = postConfirm(
                restartedPort,
                restartedSession,
                holdId,
                "scen-j-new-key",
                "{}",
                true
            );
            assertThat(dupAfterRestart.statusCode()).isEqualTo(409);
            assertThat(objectMapper.readTree(dupAfterRestart.body()).get("errorCode").asText())
                .isEqualTo("HOLD_ALREADY_CONFIRMED");

            // Seat map on restarted instance shows bookedSeats == 2
            JsonNode restartedSeatMap = objectMapper.readTree(
                getJson(restartedPort, null, "/api/v1/showtimes/" + futureShowtime.getPublicId() + "/seats").body()
            );
            assertThat(restartedSeatMap.get("bookedSeats").asInt()).isEqualTo(2);
        }
    }

    private <T> List<T> runConcurrentBarrier(List<Callable<T>> tasks) throws Exception {
        ExecutorService pool = Executors.newFixedThreadPool(tasks.size());
        CountDownLatch ready = new CountDownLatch(tasks.size());
        CountDownLatch start = new CountDownLatch(1);
        try {
            List<Future<T>> futures = new ArrayList<>(tasks.size());
            for (Callable<T> task : tasks) {
                futures.add(pool.submit(() -> {
                    ready.countDown();
                    assertThat(start.await(10, TimeUnit.SECONDS)).isTrue();
                    return task.call();
                }));
            }
            assertThat(ready.await(10, TimeUnit.SECONDS)).isTrue();
            start.countDown();

            List<T> results = new ArrayList<>(tasks.size());
            for (Future<T> future : futures) {
                results.add(future.get(15, TimeUnit.SECONDS));
            }
            return results;
        } finally {
            pool.shutdownNow();
        }
    }
}
