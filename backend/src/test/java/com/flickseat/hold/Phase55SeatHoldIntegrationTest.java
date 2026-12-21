package com.flickseat.hold;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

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
import com.flickseat.cinema.AuditoriumSeatEntity;
import com.flickseat.cinema.AuditoriumSeatRepository;
import com.flickseat.cinema.CinemaEntity;
import com.flickseat.cinema.CinemaRepository;
import com.flickseat.cinema.PhysicalSeatInitializationService;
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
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.context.TestConfiguration;
import org.springframework.boot.test.web.server.LocalServerPort;
import org.springframework.boot.testcontainers.service.connection.ServiceConnection;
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
class Phase55SeatHoldIntegrationTest {

    // 2026-12-14 14:30:00 IST (09:00:00 UTC)
    private static final Instant INITIAL_NOW = Instant.parse("2026-12-14T09:00:00Z");
    private static final String ORIGIN = "http://localhost:5173";

    @Container
    @ServiceConnection
    static final PostgreSQLContainer<?> POSTGRES = new PostgreSQLContainer<>("postgres:16.6-alpine");

    @TestConfiguration
    static class MutableClockConfig {
        @Bean
        AtomicReference<Instant> testNowRef() {
            return new AtomicReference<>(INITIAL_NOW);
        }

        @Bean
        @Primary
        Clock mutableTestClock(AtomicReference<Instant> testNowRef) {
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
                    return testNowRef.get();
                }
            };
        }
    }

    @LocalServerPort
    private int port;

    @Autowired
    private AtomicReference<Instant> testNowRef;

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
    private HoldIdempotencyRecordRepository idempotencyRepository;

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
    private MovieEntity comingSoonMovie;
    private CinemaEntity lumiere;
    private AuditoriumEntity hall01;
    private AuditoriumEntity hall02;
    private ShowtimeEntity futureShowtime;
    private ShowtimeEntity secondShowtime;
    private ShowtimeEntity imminentShowtime;
    private ShowtimeEntity elapsedShowtime;
    private ShowtimeEntity soldOutShowtime;
    private ShowtimeEntity uninitializedShowtime;
    private ShowtimeEntity comingSoonShowtime;

    private List<AuditoriumSeatEntity> hall01Seats;
    private AuditoriumSeatEntity blockedSeatB4;

    private record CustomerSession(
        String email,
        String userPublicId,
        String cookieHeader,
        String csrfToken
    ) {
    }

    @BeforeEach
    void setupFixtures() {
        testNowRef.set(INITIAL_NOW);

        jdbcTemplate.execute("DELETE FROM SPRING_SESSION");
        jdbcTemplate.execute("DELETE FROM booking_idempotency_records");
        jdbcTemplate.execute("DELETE FROM booking_items");
        jdbcTemplate.execute("DELETE FROM bookings");
        idempotencyRepository.deleteAllInBatch();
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

        comingSoonMovie = movieRepository.save(new MovieEntity(
            "mov-silent-horizon",
            "silent-horizon",
            "Silent Horizon",
            "Upcoming feature.",
            "Sci-Fi",
            118,
            "English",
            "U/A 13+",
            ReleaseStatus.COMING_SOON,
            "/posters/silent-horizon.svg",
            "2D"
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

        // Block B4 persistently in futureShowtime to verify blocked seat rejection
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

        imminentShowtime = showtimeRepository.save(new ShowtimeEntity(
            "show-lumiere-h1-imminent",
            nowShowingMovie,
            lumiere,
            hall01,
            INITIAL_NOW.plusSeconds(90),
            INITIAL_NOW.plus(2, ChronoUnit.HOURS),
            ScreeningFormat.FORMAT_70MM,
            "English",
            340,
            ShowtimeAvailability.AVAILABLE
        ));
        inventoryInitializationService.initializeInventoryForShowtime(imminentShowtime.getId());

        elapsedShowtime = showtimeRepository.save(new ShowtimeEntity(
            "show-lumiere-h1-elapsed",
            nowShowingMovie,
            lumiere,
            hall01,
            INITIAL_NOW.minus(30, ChronoUnit.MINUTES),
            INITIAL_NOW.plus(90, ChronoUnit.MINUTES),
            ScreeningFormat.FORMAT_70MM,
            "English",
            340,
            ShowtimeAvailability.AVAILABLE
        ));
        inventoryInitializationService.initializeInventoryForShowtime(elapsedShowtime.getId());

        soldOutShowtime = showtimeRepository.save(new ShowtimeEntity(
            "show-lumiere-h1-soldout",
            nowShowingMovie,
            lumiere,
            hall01,
            INITIAL_NOW.plus(6, ChronoUnit.HOURS),
            INITIAL_NOW.plus(8, ChronoUnit.HOURS),
            ScreeningFormat.FORMAT_70MM,
            "English",
            340,
            ShowtimeAvailability.SOLD_OUT
        ));
        inventoryInitializationService.initializeInventoryForShowtime(soldOutShowtime.getId());

        uninitializedShowtime = showtimeRepository.save(new ShowtimeEntity(
            "show-lumiere-h2-uninit",
            nowShowingMovie,
            lumiere,
            hall02,
            INITIAL_NOW.plus(7, ChronoUnit.HOURS),
            INITIAL_NOW.plus(9, ChronoUnit.HOURS),
            ScreeningFormat.FORMAT_2D,
            "English",
            300,
            ShowtimeAvailability.AVAILABLE
        ));

        comingSoonShowtime = showtimeRepository.save(new ShowtimeEntity(
            "show-lumiere-h2-comingsoon",
            comingSoonMovie,
            lumiere,
            hall02,
            INITIAL_NOW.plus(8, ChronoUnit.HOURS),
            INITIAL_NOW.plus(10, ChronoUnit.HOURS),
            ScreeningFormat.FORMAT_2D,
            "English",
            300,
            ShowtimeAvailability.AVAILABLE
        ));
        inventoryInitializationService.initializeInventoryForShowtime(comingSoonShowtime.getId());
    }

    private String url(String path) {
        return "http://localhost:" + port + path;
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

        HttpResponse<String> csrfRes = http.send(
            HttpRequest.newBuilder(URI.create(url("/api/v1/auth/csrf")))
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
            HttpRequest.newBuilder(URI.create(url("/api/v1/auth/login")))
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
            HttpRequest.newBuilder(URI.create(url("/api/v1/auth/csrf")))
                .header("Origin", ORIGIN)
                .header("Cookie", finalCookie)
                .GET()
                .build(),
            HttpResponse.BodyHandlers.ofString()
        );
        assertThat(postLoginCsrf.statusCode()).isEqualTo(200);
        String csrfToken = objectMapper.readTree(postLoginCsrf.body()).get("token").asText();
        return new CustomerSession(email, saved.getPublicId(), finalCookie, csrfToken);
    }

    private HttpResponse<String> postHold(
        CustomerSession session,
        String showtimeId,
        String idempotencyKey,
        List<String> seatIds,
        boolean includeCsrf
    ) throws Exception {
        String body = objectMapper.writeValueAsString(Map.of("seatIds", seatIds));
        HttpRequest.Builder builder = HttpRequest.newBuilder(URI.create(url("/api/v1/showtimes/" + showtimeId + "/holds")))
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
        return http.send(builder.POST(HttpRequest.BodyPublishers.ofString(body)).build(), HttpResponse.BodyHandlers.ofString());
    }

    private HttpResponse<String> getHold(CustomerSession session, String holdId) throws Exception {
        HttpRequest.Builder builder = HttpRequest.newBuilder(URI.create(url("/api/v1/holds/" + holdId)))
            .header("Origin", ORIGIN)
            .GET();
        if (session != null) {
            builder.header("Cookie", session.cookieHeader());
        }
        return http.send(builder.build(), HttpResponse.BodyHandlers.ofString());
    }

    private HttpResponse<String> deleteHold(CustomerSession session, String holdId, boolean includeCsrf) throws Exception {
        HttpRequest.Builder builder = HttpRequest.newBuilder(URI.create(url("/api/v1/holds/" + holdId)))
            .header("Origin", ORIGIN);
        if (session != null) {
            builder.header("Cookie", session.cookieHeader());
            if (includeCsrf) {
                builder.header("X-CSRF-TOKEN", session.csrfToken());
            }
        }
        return http.send(builder.DELETE().build(), HttpResponse.BodyHandlers.ofString());
    }

    private HttpResponse<String> getPublicJson(String path) throws Exception {
        return http.send(
            HttpRequest.newBuilder(URI.create(url(path))).GET().build(),
            HttpResponse.BodyHandlers.ofString()
        );
    }

    private static String extractSessionCookie(HttpResponse<?> response) {
        return response.headers().allValues("Set-Cookie").stream()
            .filter(h -> h.startsWith("FLICKSEAT_SESSION="))
            .map(h -> h.split(";", 2)[0])
            .findFirst()
            .orElse(null);
    }

    // -------------------------------------------------------------------------
    // Functional, Security, Idempotency, Effective Expiration & Constraints
    // -------------------------------------------------------------------------

    @Test
    void enforcesAuthenticationRolesCsrfAndMissingIdempotencyKey() throws Exception {
        AuditoriumSeatEntity a1 = seatByCode(hall01Seats, "A1");
        CustomerSession customer = registerAndSignIn("cust-sec", UserRole.CUSTOMER);
        CustomerSession admin = registerAndSignIn("admin-sec", UserRole.ADMIN);

        // Fetch an anonymous pre-auth CSRF token so requests pass CsrfFilter and hit role enforcement
        HttpResponse<String> preAuthCsrfRes = http.send(
            HttpRequest.newBuilder(URI.create(url("/api/v1/auth/csrf")))
                .header("Origin", ORIGIN)
                .GET()
                .build(),
            HttpResponse.BodyHandlers.ofString()
        );
        CustomerSession anonWithCsrf = new CustomerSession(
            "anon",
            "anon",
            extractSessionCookie(preAuthCsrfRes),
            objectMapper.readTree(preAuthCsrfRes.body()).get("token").asText()
        );

        // Unauthenticated requests -> 401 AUTHENTICATION_REQUIRED
        HttpResponse<String> anonPost = postHold(anonWithCsrf, futureShowtime.getPublicId(), "idem-anon", List.of(a1.getPublicId()), true);
        assertThat(anonPost.statusCode()).isEqualTo(401);
        assertThat(objectMapper.readTree(anonPost.body()).get("errorCode").asText()).isEqualTo("AUTHENTICATION_REQUIRED");

        HttpResponse<String> anonGet = getHold(null, "hold-missing");
        assertThat(anonGet.statusCode()).isEqualTo(401);

        HttpResponse<String> anonDel = deleteHold(anonWithCsrf, "hold-missing", true);
        assertThat(anonDel.statusCode()).isEqualTo(401);

        // Mutations without any CSRF token -> 403 CSRF_TOKEN_INVALID
        HttpResponse<String> bareAnonPost = postHold(null, futureShowtime.getPublicId(), "idem-anon-bare", List.of(a1.getPublicId()), false);
        assertThat(bareAnonPost.statusCode()).isEqualTo(403);
        assertThat(objectMapper.readTree(bareAnonPost.body()).get("errorCode").asText()).isEqualTo("CSRF_TOKEN_INVALID");

        // ADMIN role denied on customer hold routes -> 403
        HttpResponse<String> adminPost = postHold(admin, futureShowtime.getPublicId(), "idem-admin", List.of(a1.getPublicId()), true);
        assertThat(adminPost.statusCode()).isEqualTo(403);
        assertThat(objectMapper.readTree(adminPost.body()).get("errorCode").asText()).isEqualTo("ACCESS_DENIED");

        // Missing CSRF token -> 403 CSRF_TOKEN_INVALID
        HttpResponse<String> noCsrfPost = postHold(customer, futureShowtime.getPublicId(), "idem-nocsrf", List.of(a1.getPublicId()), false);
        assertThat(noCsrfPost.statusCode()).isEqualTo(403);
        assertThat(objectMapper.readTree(noCsrfPost.body()).get("errorCode").asText()).isEqualTo("CSRF_TOKEN_INVALID");

        HttpResponse<String> noCsrfDelete = deleteHold(customer, "hold-nonexistent", false);
        assertThat(noCsrfDelete.statusCode()).isEqualTo(403);
        assertThat(objectMapper.readTree(noCsrfDelete.body()).get("errorCode").asText()).isEqualTo("CSRF_TOKEN_INVALID");

        // Missing or blank Idempotency-Key -> 400 INVALID_IDEMPOTENCY_KEY
        HttpResponse<String> missingKey = postHold(customer, futureShowtime.getPublicId(), null, List.of(a1.getPublicId()), true);
        assertThat(missingKey.statusCode()).isEqualTo(400);
        assertThat(objectMapper.readTree(missingKey.body()).get("errorCode").asText()).isEqualTo("INVALID_IDEMPOTENCY_KEY");

        HttpResponse<String> blankKey = postHold(customer, futureShowtime.getPublicId(), "   ", List.of(a1.getPublicId()), true);
        assertThat(blankKey.statusCode()).isEqualTo(400);
        assertThat(objectMapper.readTree(blankKey.body()).get("errorCode").asText()).isEqualTo("INVALID_IDEMPOTENCY_KEY");
    }

    @Test
    void happyPathHoldServerPricingPrivacyPublicReadsAndEffectiveExpiration() throws Exception {
        CustomerSession custA = registerAndSignIn("cust-a", UserRole.CUSTOMER);
        CustomerSession custB = registerAndSignIn("cust-b", UserRole.CUSTOMER);

        // Classic A1 (₹340) + Premium D1 (₹410) + Royal G1 (₹490) -> subtotal ₹1240
        AuditoriumSeatEntity a1 = seatByCode(hall01Seats, "A1");
        AuditoriumSeatEntity d1 = seatByCode(hall01Seats, "D1");
        AuditoriumSeatEntity g1 = seatByCode(hall01Seats, "G1");

        HttpResponse<String> createRes = postHold(
            custA,
            futureShowtime.getPublicId(),
            "idem-happy-1",
            List.of(g1.getPublicId(), a1.getPublicId(), d1.getPublicId()),
            true
        );
        assertThat(createRes.statusCode()).isEqualTo(201);
        JsonNode created = objectMapper.readTree(createRes.body());
        String holdId = created.get("holdId").asText();
        assertThat(holdId).startsWith("hold-");
        assertThat(created.get("status").asText()).isEqualTo("ACTIVE");
        assertThat(created.get("seatCount").asInt()).isEqualTo(3);
        assertThat(created.get("ticketSubtotalInr").asInt()).isEqualTo(1240);
        assertThat(created.get("remainingSeconds").asLong()).isEqualTo(300L);
        assertThat(created.get("expiresAt").asText()).isEqualTo(INITIAL_NOW.plus(5, ChronoUnit.MINUTES).toString());
        assertThat(created.get("seats").get(0).get("seatCode").asText()).isEqualTo("A1");
        assertThat(created.get("seats").get(1).get("seatCode").asText()).isEqualTo("D1");
        assertThat(created.get("seats").get(2).get("seatCode").asText()).isEqualTo("G1");

        // Privacy: Customer B gets 404 on Customer A's hold (GET and DELETE)
        HttpResponse<String> bGet = getHold(custB, holdId);
        assertThat(bGet.statusCode()).isEqualTo(404);
        HttpResponse<String> bDelete = deleteHold(custB, holdId, true);
        assertThat(bDelete.statusCode()).isEqualTo(404);
        assertThat(getHold(custB, "hold-does-not-exist").statusCode()).isEqualTo(404);

        // Customer A retrieves their hold -> 200
        HttpResponse<String> aGet = getHold(custA, holdId);
        assertThat(aGet.statusCode()).isEqualTo(200);
        assertThat(objectMapper.readTree(aGet.body()).get("holdId").asText()).isEqualTo(holdId);

        // Public seat map reflects HELD seats cleanly without leaking holdId or userId
        HttpResponse<String> seatMapRes = getPublicJson("/api/v1/showtimes/" + futureShowtime.getPublicId() + "/seats");
        assertThat(seatMapRes.statusCode()).isEqualTo(200);
        assertThat(seatMapRes.body()).doesNotContain(holdId).doesNotContain(custA.userPublicId());
        JsonNode seatMapJson = objectMapper.readTree(seatMapRes.body());
        assertThat(seatMapJson.get("totalSeats").asInt()).isEqualTo(80);
        assertThat(seatMapJson.get("blockedSeats").asInt()).isEqualTo(1);
        assertThat(seatMapJson.get("heldSeats").asInt()).isEqualTo(3);
        assertThat(seatMapJson.get("availableSeats").asInt()).isEqualTo(76);

        // Just before expiration (expiresAt - 1s): still HELD
        Instant expiresAt = INITIAL_NOW.plus(5, ChronoUnit.MINUTES);
        testNowRef.set(expiresAt.minusSeconds(1));
        JsonNode justBeforeSeatMap = objectMapper.readTree(
            getPublicJson("/api/v1/showtimes/" + futureShowtime.getPublicId() + "/seats").body()
        );
        assertThat(justBeforeSeatMap.get("heldSeats").asInt()).isEqualTo(3);
        assertThat(objectMapper.readTree(getHold(custA, holdId).body()).get("status").asText()).isEqualTo("ACTIVE");

        // Exact expiration boundary (now == expiresAt): effective expiration on GETs with ZERO writes!
        testNowRef.set(expiresAt);
        JsonNode expiredReadHold = objectMapper.readTree(getHold(custA, holdId).body());
        assertThat(expiredReadHold.get("status").asText()).isEqualTo("EXPIRED");
        assertThat(expiredReadHold.get("remainingSeconds").asLong()).isZero();

        JsonNode expiredReadSeatMap = objectMapper.readTree(
            getPublicJson("/api/v1/showtimes/" + futureShowtime.getPublicId() + "/seats").body()
        );
        assertThat(expiredReadSeatMap.get("heldSeats").asInt()).isZero();
        assertThat(expiredReadSeatMap.get("availableSeats").asInt()).isEqualTo(79);

        // DELETE on expired hold returns 409 HOLD_EXPIRED
        HttpResponse<String> expiredDelete = deleteHold(custA, holdId, true);
        assertThat(expiredDelete.statusCode()).isEqualTo(409);
        assertThat(objectMapper.readTree(expiredDelete.body()).get("errorCode").asText()).isEqualTo("HOLD_EXPIRED");

        // Verify DB still had ACTIVE before scheduler runs, then scheduler expires cleanly & preserves items
        assertThat(seatHoldRepository.findDetailedByPublicId(holdId).orElseThrow().getStatus()).isEqualTo(HoldStatus.ACTIVE);
        int expiredCount = holdExpirationService.expireExpiredHoldsBatch();
        assertThat(expiredCount).isEqualTo(1);
        assertThat(seatHoldRepository.findDetailedByPublicId(holdId).orElseThrow().getStatus()).isEqualTo(HoldStatus.EXPIRED);
        assertThat(seatHoldItemRepository.findDetailedByHoldIdOrderByRowAndSeat(
            seatHoldRepository.findDetailedByPublicId(holdId).orElseThrow().getId()
        )).hasSize(3);
    }

    @Test
    void validatesSeatCountsDuplicatesCrossAuditoriumScreeningEligibilityAndBlockedSeats() throws Exception {
        CustomerSession cust = registerAndSignIn("cust-val", UserRole.CUSTOMER);
        List<AuditoriumSeatEntity> hall02Seats = auditoriumSeatRepository.findByAuditoriumIdAndActiveTrueOrderByRowIndexAscSeatNumberAsc(
            hall02.getId()
        );
        AuditoriumSeatEntity a1 = seatByCode(hall01Seats, "A1");
        AuditoriumSeatEntity a2 = seatByCode(hall01Seats, "A2");

        // Empty list -> 400 INVALID_SEAT_SELECTION
        HttpResponse<String> emptyRes = postHold(cust, futureShowtime.getPublicId(), "val-1", List.of(), true);
        assertThat(emptyRes.statusCode()).isEqualTo(400);
        assertThat(objectMapper.readTree(emptyRes.body()).get("errorCode").asText()).isEqualTo("INVALID_SEAT_SELECTION");

        // > 6 seats -> 400 INVALID_SEAT_SELECTION
        List<String> sevenSeats = hall01Seats.subList(0, 7).stream().map(AuditoriumSeatEntity::getPublicId).toList();
        HttpResponse<String> sevenRes = postHold(cust, futureShowtime.getPublicId(), "val-2", sevenSeats, true);
        assertThat(sevenRes.statusCode()).isEqualTo(400);
        assertThat(objectMapper.readTree(sevenRes.body()).get("errorCode").asText()).isEqualTo("INVALID_SEAT_SELECTION");

        // Duplicate seat IDs -> 400 INVALID_SEAT_SELECTION
        HttpResponse<String> dupRes = postHold(cust, futureShowtime.getPublicId(), "val-3", List.of(a1.getPublicId(), a1.getPublicId()), true);
        assertThat(dupRes.statusCode()).isEqualTo(400);
        assertThat(objectMapper.readTree(dupRes.body()).get("errorCode").asText()).isEqualTo("INVALID_SEAT_SELECTION");

        // Seat belonging to hall02 sent for hall01 showtime -> 400 INVALID_SEAT_SELECTION
        HttpResponse<String> wrongAudRes = postHold(
            cust,
            futureShowtime.getPublicId(),
            "val-4",
            List.of(hall02Seats.getFirst().getPublicId()),
            true
        );
        assertThat(wrongAudRes.statusCode()).isEqualTo(400);
        assertThat(objectMapper.readTree(wrongAudRes.body()).get("errorCode").asText()).isEqualTo("INVALID_SEAT_SELECTION");

        // Unknown showtime -> 404
        HttpResponse<String> missingShow = postHold(cust, "show-unknown-999", "val-5", List.of(a1.getPublicId()), true);
        assertThat(missingShow.statusCode()).isEqualTo(404);

        // Elapsed, Sold Out, Uninitialized, Coming Soon -> 409 SCREENING_NOT_BOOKABLE
        for (ShowtimeEntity ineligible : List.of(elapsedShowtime, soldOutShowtime)) {
            HttpResponse<String> res = postHold(cust, ineligible.getPublicId(), "val-" + ineligible.getPublicId(), List.of(a1.getPublicId()), true);
            assertThat(res.statusCode()).isEqualTo(409);
            assertThat(objectMapper.readTree(res.body()).get("errorCode").asText()).isEqualTo("SCREENING_NOT_BOOKABLE");
        }
        for (ShowtimeEntity ineligibleH2 : List.of(uninitializedShowtime, comingSoonShowtime)) {
            HttpResponse<String> res = postHold(
                cust,
                ineligibleH2.getPublicId(),
                "val-" + ineligibleH2.getPublicId(),
                List.of(hall02Seats.getFirst().getPublicId()),
                true
            );
            assertThat(res.statusCode()).isEqualTo(409);
            assertThat(objectMapper.readTree(res.body()).get("errorCode").asText()).isEqualTo("SCREENING_NOT_BOOKABLE");
        }

        // Mixed [available A2, blocked B4] -> atomic 409 SEAT_UNAVAILABLE with zero holds created
        HttpResponse<String> blockedMix = postHold(
            cust,
            futureShowtime.getPublicId(),
            "val-blocked",
            List.of(a2.getPublicId(), blockedSeatB4.getPublicId()),
            true
        );
        assertThat(blockedMix.statusCode()).isEqualTo(409);
        JsonNode blockedJson = objectMapper.readTree(blockedMix.body());
        assertThat(blockedJson.get("errorCode").asText()).isEqualTo("SEAT_UNAVAILABLE");
        assertThat(blockedJson.get("conflictingSeats")).hasSize(1);
        assertThat(blockedJson.get("conflictingSeats").get(0).get("seatCode").asText()).isEqualTo("B4");
        assertThat(seatHoldRepository.count()).isZero();
    }

    @Test
    void capsHoldExpirationAtStartsAtSupportsMultiScreeningAndEnforcesIdempotencyAndRelease() throws Exception {
        CustomerSession cust = registerAndSignIn("cust-flow", UserRole.CUSTOMER);
        AuditoriumSeatEntity a1 = seatByCode(hall01Seats, "A1");
        AuditoriumSeatEntity a2 = seatByCode(hall01Seats, "A2");
        AuditoriumSeatEntity a3 = seatByCode(hall01Seats, "A3");
        List<AuditoriumSeatEntity> hall02Seats = auditoriumSeatRepository.findByAuditoriumIdAndActiveTrueOrderByRowIndexAscSeatNumberAsc(
            hall02.getId()
        );
        AuditoriumSeatEntity h2A1 = seatByCode(hall02Seats, "A1");

        // Imminent showtime (90s until start) caps expiresAt at startsAt
        HttpResponse<String> capRes = postHold(cust, imminentShowtime.getPublicId(), "idem-cap", List.of(a1.getPublicId()), true);
        assertThat(capRes.statusCode()).isEqualTo(201);
        JsonNode capJson = objectMapper.readTree(capRes.body());
        assertThat(capJson.get("expiresAt").asText()).isEqualTo(imminentShowtime.getStartsAt().toString());
        assertThat(capJson.get("remainingSeconds").asLong()).isEqualTo(90L);

        // Customer can hold seats on a DIFFERENT screening concurrently
        HttpResponse<String> createRes = postHold(
            cust,
            futureShowtime.getPublicId(),
            "idem-retest-1",
            List.of(a2.getPublicId(), a1.getPublicId()),
            true
        );
        assertThat(createRes.statusCode()).isEqualTo(201);
        String holdId = objectMapper.readTree(createRes.body()).get("holdId").asText();
        String originalExpiresAt = objectMapper.readTree(createRes.body()).get("expiresAt").asText();

        // Advance clock by 45s -> same key & canonical-equivalent reversed seat array replays 200 with SAME expiresAt
        testNowRef.set(INITIAL_NOW.plusSeconds(45));
        HttpResponse<String> replayRes = postHold(
            cust,
            futureShowtime.getPublicId(),
            "idem-retest-1",
            List.of(a1.getPublicId(), a2.getPublicId()),
            true
        );
        assertThat(replayRes.statusCode()).isEqualTo(200);
        JsonNode replayJson = objectMapper.readTree(replayRes.body());
        assertThat(replayJson.get("holdId").asText()).isEqualTo(holdId);
        assertThat(replayJson.get("expiresAt").asText()).isEqualTo(originalExpiresAt);

        // Same key with different seats OR different showtime -> 409 IDEMPOTENCY_KEY_REUSED
        HttpResponse<String> diffSeats = postHold(
            cust,
            futureShowtime.getPublicId(),
            "idem-retest-1",
            List.of(a1.getPublicId(), a3.getPublicId()),
            true
        );
        assertThat(diffSeats.statusCode()).isEqualTo(409);
        assertThat(objectMapper.readTree(diffSeats.body()).get("errorCode").asText()).isEqualTo("IDEMPOTENCY_KEY_REUSED");

        HttpResponse<String> diffShow = postHold(
            cust,
            secondShowtime.getPublicId(),
            "idem-retest-1",
            List.of(h2A1.getPublicId()),
            true
        );
        assertThat(diffShow.statusCode()).isEqualTo(409);
        assertThat(objectMapper.readTree(diffShow.body()).get("errorCode").asText()).isEqualTo("IDEMPOTENCY_KEY_REUSED");

        // Second request with a NEW key while active hold exists -> 409 ACTIVE_HOLD_EXISTS
        HttpResponse<String> secondHoldAttempt = postHold(
            cust,
            futureShowtime.getPublicId(),
            "idem-new-2",
            List.of(a3.getPublicId()),
            true
        );
        assertThat(secondHoldAttempt.statusCode()).isEqualTo(409);
        JsonNode activeExistsJson = objectMapper.readTree(secondHoldAttempt.body());
        assertThat(activeExistsJson.get("errorCode").asText()).isEqualTo("ACTIVE_HOLD_EXISTS");
        assertThat(activeExistsJson.get("existingHold").get("holdId").asText()).isEqualTo(holdId);

        // Explicit release -> 200 RELEASED, idempotent repeated DELETE -> 200 RELEASED
        HttpResponse<String> rel1 = deleteHold(cust, holdId, true);
        assertThat(rel1.statusCode()).isEqualTo(200);
        assertThat(objectMapper.readTree(rel1.body()).get("status").asText()).isEqualTo("RELEASED");
        assertThat(objectMapper.readTree(rel1.body()).get("releasedAt").isNull()).isFalse();

        HttpResponse<String> rel2 = deleteHold(cust, holdId, true);
        assertThat(rel2.statusCode()).isEqualTo(200);
        assertThat(objectMapper.readTree(rel2.body()).get("status").asText()).isEqualTo("RELEASED");

        // Customer can now acquire a new hold on the released screening
        HttpResponse<String> newHoldAfterRelease = postHold(
            cust,
            futureShowtime.getPublicId(),
            "idem-after-release",
            List.of(a3.getPublicId()),
            true
        );
        assertThat(newHoldAfterRelease.statusCode()).isEqualTo(201);

        // Replay released idempotency key after time passes -> remains 200 RELEASED; replay expired hold key -> 200 EXPIRED
        testNowRef.set(INITIAL_NOW.plus(10, ChronoUnit.MINUTES));
        HttpResponse<String> releasedReplay = postHold(
            cust,
            futureShowtime.getPublicId(),
            "idem-retest-1",
            List.of(a1.getPublicId(), a2.getPublicId()),
            true
        );
        assertThat(releasedReplay.statusCode()).isEqualTo(200);
        assertThat(objectMapper.readTree(releasedReplay.body()).get("status").asText()).isEqualTo("RELEASED");

        HttpResponse<String> expiredReplay = postHold(
            cust,
            futureShowtime.getPublicId(),
            "idem-after-release",
            List.of(a3.getPublicId()),
            true
        );
        assertThat(expiredReplay.statusCode()).isEqualTo(200);
        assertThat(objectMapper.readTree(expiredReplay.body()).get("status").asText()).isEqualTo("EXPIRED");
        assertThat(objectMapper.readTree(expiredReplay.body()).get("remainingSeconds").asLong()).isZero();
    }

    @Test
    void discoveryStartingPriceAdjustsWhenCheapestSeatsAreHeldAndRestoresAfterRelease() throws Exception {
        CustomerSession cust = registerAndSignIn("cust-price", UserRole.CUSTOMER);

        // Hold ALL Classic seats (rows A-C = 30 seats minus 1 blocked B4 = 29 seats) across 5 batches
        // Wait: max 6 per hold and 1 active hold per customer per screening, so use 5 customers to hold all 29 Classic seats!
        List<AuditoriumSeatEntity> openClassicSeats = hall01Seats.stream()
            .filter(s -> s.getRowIndex() < 3 && !s.getSeatCode().equals("B4"))
            .toList();
        assertThat(openClassicSeats).hasSize(29);

        List<String> holdIds = new ArrayList<>();
        for (int i = 0; i < openClassicSeats.size(); i += 6) {
            List<String> chunk = openClassicSeats.subList(i, Math.min(i + 6, openClassicSeats.size()))
                .stream()
                .map(AuditoriumSeatEntity::getPublicId)
                .toList();
            CustomerSession buyer = i == 0 ? cust : registerAndSignIn("cust-classic-" + i, UserRole.CUSTOMER);
            HttpResponse<String> res = postHold(buyer, futureShowtime.getPublicId(), "classic-" + i, chunk, true);
            assertThat(res.statusCode()).isEqualTo(201);
            holdIds.add(objectMapper.readTree(res.body()).get("holdId").asText());
        }

        // Now cheapest remaining unheld seat in futureShowtime is Premium (₹410)
        JsonNode discoveryAfterHold = objectMapper.readTree(
            getPublicJson("/api/v1/showtimes/" + futureShowtime.getPublicId()).body()
        );
        assertThat(discoveryAfterHold.get("availableSeats").asInt()).isEqualTo(50);
        assertThat(discoveryAfterHold.get("startingAvailablePriceInr").asInt()).isEqualTo(410);

        // Release first Classic hold -> ₹340 returns as startingAvailablePriceInr
        assertThat(deleteHold(cust, holdIds.getFirst(), true).statusCode()).isEqualTo(200);
        JsonNode discoveryAfterRelease = objectMapper.readTree(
            getPublicJson("/api/v1/showtimes/" + futureShowtime.getPublicId()).body()
        );
        assertThat(discoveryAfterRelease.get("startingAvailablePriceInr").asInt()).isEqualTo(340);
    }

    @Test
    void databaseConstraintsEnforceHoldOwnershipSameShowtimeAndUniqueActiveUserHold() throws Exception {
        CustomerSession cust = registerAndSignIn("cust-db", UserRole.CUSTOMER);
        AuditoriumSeatEntity a1 = seatByCode(hall01Seats, "A1");
        AuditoriumSeatEntity a2 = seatByCode(hall01Seats, "A2");

        HttpResponse<String> holdRes = postHold(cust, futureShowtime.getPublicId(), "db-1", List.of(a1.getPublicId()), true);
        assertThat(holdRes.statusCode()).isEqualTo(201);
        String holdId = objectMapper.readTree(holdRes.body()).get("holdId").asText();
        Long holdPk = jdbcTemplate.queryForObject("SELECT id FROM seat_holds WHERE public_id = ?", Long.class, holdId);
        Long userPk = jdbcTemplate.queryForObject("SELECT id FROM users WHERE public_id = ?", Long.class, cust.userPublicId());

        // HELD without active_hold_id violates chk_ssi_hold_ownership
        assertThatThrownBy(() -> jdbcTemplate.update(
            "UPDATE showtime_seat_inventory SET status = 'HELD', active_hold_id = NULL WHERE showtime_id = ? AND auditorium_seat_id = ?",
            futureShowtime.getId(),
            a2.getId()
        )).isInstanceOf(DataIntegrityViolationException.class);

        // Cross-showtime active_hold_id violates fk_ssi_hold_same_showtime
        List<AuditoriumSeatEntity> h2Seats = auditoriumSeatRepository.findByAuditoriumIdAndActiveTrueOrderByRowIndexAscSeatNumberAsc(
            hall02.getId()
        );
        assertThatThrownBy(() -> jdbcTemplate.update(
            "UPDATE showtime_seat_inventory SET status = 'HELD', active_hold_id = ? WHERE showtime_id = ? AND auditorium_seat_id = ?",
            holdPk,
            secondShowtime.getId(),
            h2Seats.getFirst().getId()
        )).isInstanceOf(DataIntegrityViolationException.class);

        // Second ACTIVE hold row for same (user_id, showtime_id) violates uq_seat_holds_active_user_showtime
        assertThatThrownBy(() -> jdbcTemplate.update(
            """
            INSERT INTO seat_holds (public_id, user_id, showtime_id, status, ticket_subtotal_inr, created_at, expires_at, updated_at)
            VALUES ('hold-dup-sql', ?, ?, 'ACTIVE', 340, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP + INTERVAL '5 minutes', CURRENT_TIMESTAMP)
            """,
            userPk,
            futureShowtime.getId()
        )).isInstanceOf(DataIntegrityViolationException.class);

        // ON DELETE RESTRICT protects referenced holds
        assertThatThrownBy(() -> jdbcTemplate.update("DELETE FROM seat_holds WHERE id = ?", holdPk))
            .isInstanceOf(DataIntegrityViolationException.class);
    }

    // -------------------------------------------------------------------------
    // Mandatory Concurrency Matrix: Scenarios A through I
    // -------------------------------------------------------------------------

    @Test
    void scenarioA_singleSeatRaceRepeatedAcrossIterationsOnlyAllowsOneWinner() throws Exception {
        CustomerSession custA = registerAndSignIn("race-a1", UserRole.CUSTOMER);
        CustomerSession custB = registerAndSignIn("race-a2", UserRole.CUSTOMER);

        // Repeat 5 times across distinct seats + screenings to surface any timing-window flaw
        for (int round = 0; round < 5; round++) {
            final int iteration = round;
            CustomerSession cA = round == 0 ? custA : registerAndSignIn("race-a-r" + round, UserRole.CUSTOMER);
            CustomerSession cB = round == 0 ? custB : registerAndSignIn("race-b-r" + round, UserRole.CUSTOMER);
            String targetSeatId = hall01Seats.get(round).getPublicId(); // A1..A5

            List<HttpResponse<String>> responses = runConcurrentBarrier(List.of(
                () -> postHold(cA, futureShowtime.getPublicId(), "race-a-" + iteration, List.of(targetSeatId), true),
                () -> postHold(cB, futureShowtime.getPublicId(), "race-b-" + iteration, List.of(targetSeatId), true)
            ));

            List<Integer> statuses = responses.stream().map(HttpResponse::statusCode).sorted().toList();
            assertThat(statuses).containsExactly(201, 409);
            HttpResponse<String> loser = responses.stream().filter(r -> r.statusCode() == 409).findFirst().orElseThrow();
            assertThat(objectMapper.readTree(loser.body()).get("errorCode").asText()).isEqualTo("SEAT_UNAVAILABLE");

            Integer heldRowCount = jdbcTemplate.queryForObject(
                """
                SELECT COUNT(*)
                FROM showtime_seat_inventory inv
                JOIN auditorium_seats s ON s.id = inv.auditorium_seat_id
                WHERE inv.showtime_id = ? AND s.public_id = ? AND inv.status = 'HELD' AND inv.active_hold_id IS NOT NULL
                """,
                Integer.class,
                futureShowtime.getId(),
                targetSeatId
            );
            assertThat(heldRowCount).isEqualTo(1);
        }
    }

    @Test
    void scenarioB_overlappingMultiSeatRaceIsStrictlyAtomicWithZeroPartialHolds() throws Exception {
        CustomerSession custA = registerAndSignIn("race-b1", UserRole.CUSTOMER);
        CustomerSession custB = registerAndSignIn("race-b2", UserRole.CUSTOMER);

        String a1 = seatByCode(hall01Seats, "A1").getPublicId();
        String a2 = seatByCode(hall01Seats, "A2").getPublicId();
        String a3 = seatByCode(hall01Seats, "A3").getPublicId();

        List<HttpResponse<String>> responses = runConcurrentBarrier(List.of(
            () -> postHold(custA, futureShowtime.getPublicId(), "overlap-a", List.of(a1, a2), true),
            () -> postHold(custB, futureShowtime.getPublicId(), "overlap-b", List.of(a2, a3), true)
        ));

        assertThat(responses.stream().map(HttpResponse::statusCode).sorted().toList()).containsExactly(201, 409);

        HttpResponse<String> winner = responses.stream().filter(r -> r.statusCode() == 201).findFirst().orElseThrow();
        HttpResponse<String> loser = responses.stream().filter(r -> r.statusCode() == 409).findFirst().orElseThrow();

        JsonNode loserJson = objectMapper.readTree(loser.body());
        assertThat(loserJson.get("errorCode").asText()).isEqualTo("SEAT_UNAVAILABLE");
        assertThat(loserJson.get("conflictingSeats")).hasSize(1);
        assertThat(loserJson.get("conflictingSeats").get(0).get("seatCode").asText()).isEqualTo("A2");

        // Total held seats must be strictly 2 (no partial reservation from the losing request!)
        assertThat(seatHoldRepository.count()).isEqualTo(1L);
        String winnerHoldId = objectMapper.readTree(winner.body()).get("holdId").asText();
        List<String> heldCodes = jdbcTemplate.queryForList(
            """
            SELECT s.seat_code
            FROM showtime_seat_inventory inv
            JOIN auditorium_seats s ON s.id = inv.auditorium_seat_id
            JOIN seat_holds sh ON sh.id = inv.active_hold_id
            WHERE inv.showtime_id = ? AND inv.status = 'HELD' AND sh.public_id = ?
            ORDER BY s.seat_code
            """,
            String.class,
            futureShowtime.getId(),
            winnerHoldId
        );
        assertThat(heldCodes).hasSize(2).contains("A2");
    }

    @Test
    void scenarioC_sameCustomerDoubleClickDifferentKeysAllowsOnlyOneActiveHold() throws Exception {
        CustomerSession cust = registerAndSignIn("race-c", UserRole.CUSTOMER);
        String c1 = seatByCode(hall01Seats, "C1").getPublicId();
        String c2 = seatByCode(hall01Seats, "C2").getPublicId();

        List<HttpResponse<String>> responses = runConcurrentBarrier(List.of(
            () -> postHold(cust, futureShowtime.getPublicId(), "dbl-key-1", List.of(c1), true),
            () -> postHold(cust, futureShowtime.getPublicId(), "dbl-key-2", List.of(c2), true)
        ));

        assertThat(responses.stream().map(HttpResponse::statusCode).sorted().toList()).containsExactly(201, 409);
        HttpResponse<String> rejected = responses.stream().filter(r -> r.statusCode() == 409).findFirst().orElseThrow();
        assertThat(objectMapper.readTree(rejected.body()).get("errorCode").asText()).isEqualTo("ACTIVE_HOLD_EXISTS");
        assertThat(seatHoldRepository.count()).isEqualTo(1L);
    }

    @Test
    void scenarioD_sameCustomerConcurrentRetrySameIdempotencyKeyReturnsIdenticalHold() throws Exception {
        CustomerSession cust = registerAndSignIn("race-d", UserRole.CUSTOMER);
        String d1 = seatByCode(hall01Seats, "D1").getPublicId();
        String d2 = seatByCode(hall01Seats, "D2").getPublicId();

        List<HttpResponse<String>> responses = runConcurrentBarrier(List.of(
            () -> postHold(cust, futureShowtime.getPublicId(), "same-idem-key", List.of(d1, d2), true),
            () -> postHold(cust, futureShowtime.getPublicId(), "same-idem-key", List.of(d2, d1), true)
        ));

        assertThat(responses.stream().map(HttpResponse::statusCode).sorted().toList()).containsExactly(200, 201);
        String id1 = objectMapper.readTree(responses.get(0).body()).get("holdId").asText();
        String id2 = objectMapper.readTree(responses.get(1).body()).get("holdId").asText();
        assertThat(id1).isEqualTo(id2);
        assertThat(seatHoldRepository.count()).isEqualTo(1L);
    }

    @Test
    void scenarioE_reverseSeatOrderLockingAvoidsDeadlocksUnderContention() throws Exception {
        String a1 = seatByCode(hall01Seats, "A1").getPublicId();
        String f8 = seatByCode(hall01Seats, "F8").getPublicId();

        for (int round = 0; round < 5; round++) {
            final int iteration = round;
            // Re-seed clean future showtime state per round via distinct hall02/future showtime or release winner
            CustomerSession cA = registerAndSignIn("dead-a-" + round, UserRole.CUSTOMER);
            CustomerSession cB = registerAndSignIn("dead-b-" + round, UserRole.CUSTOMER);

            List<HttpResponse<String>> responses = runConcurrentBarrier(List.of(
                () -> postHold(cA, futureShowtime.getPublicId(), "rev-1-" + iteration, List.of(a1, f8), true),
                () -> postHold(cB, futureShowtime.getPublicId(), "rev-2-" + iteration, List.of(f8, a1), true)
            ));

            assertThat(responses.stream().map(HttpResponse::statusCode).sorted().toList()).containsExactly(201, 409);

            // Release winner so next reverse-order round immediately collides on the same two seats
            HttpResponse<String> winnerRes = responses.stream().filter(r -> r.statusCode() == 201).findFirst().orElseThrow();
            String winnerHoldId = objectMapper.readTree(winnerRes.body()).get("holdId").asText();
            CustomerSession winnerSession = responses.indexOf(winnerRes) == 0 ? cA : cB;
            assertThat(deleteHold(winnerSession, winnerHoldId, true).statusCode()).isEqualTo(200);
        }
    }

    @Test
    void scenarioF_disjointSeatsForSameScreeningSucceedConcurrently() throws Exception {
        CustomerSession custA = registerAndSignIn("disjoint-a", UserRole.CUSTOMER);
        CustomerSession custB = registerAndSignIn("disjoint-b", UserRole.CUSTOMER);

        String e1 = seatByCode(hall01Seats, "E1").getPublicId();
        String e2 = seatByCode(hall01Seats, "E2").getPublicId();
        String e3 = seatByCode(hall01Seats, "E3").getPublicId();
        String e4 = seatByCode(hall01Seats, "E4").getPublicId();

        List<HttpResponse<String>> responses = runConcurrentBarrier(List.of(
            () -> postHold(custA, futureShowtime.getPublicId(), "disj-a", List.of(e1, e2), true),
            () -> postHold(custB, futureShowtime.getPublicId(), "disj-b", List.of(e3, e4), true)
        ));

        assertThat(responses).allSatisfy(r -> assertThat(r.statusCode()).isEqualTo(201));
        assertThat(seatHoldRepository.count()).isEqualTo(2L);
    }

    @Test
    void scenarioG_holdVsReleaseRacePreservesInventoryOwnershipInvariant() throws Exception {
        CustomerSession owner = registerAndSignIn("rel-owner", UserRole.CUSTOMER);
        CustomerSession contender = registerAndSignIn("rel-contender", UserRole.CUSTOMER);
        String g5 = seatByCode(hall01Seats, "G5").getPublicId();

        HttpResponse<String> createRes = postHold(owner, futureShowtime.getPublicId(), "rel-init", List.of(g5), true);
        assertThat(createRes.statusCode()).isEqualTo(201);
        String originalHoldId = objectMapper.readTree(createRes.body()).get("holdId").asText();

        List<HttpResponse<String>> responses = runConcurrentBarrier(List.of(
            () -> deleteHold(owner, originalHoldId, true),
            () -> postHold(contender, futureShowtime.getPublicId(), "rel-takeover", List.of(g5), true)
        ));

        HttpResponse<String> releaseRes = responses.get(0);
        HttpResponse<String> takeoverRes = responses.get(1);
        assertThat(releaseRes.statusCode()).isEqualTo(200);
        assertThat(takeoverRes.statusCode()).isIn(201, 409);

        // Verify ownership invariant regardless of execution order
        Integer badOwnership = jdbcTemplate.queryForObject(
            """
            SELECT COUNT(*) FROM showtime_seat_inventory
            WHERE (status = 'HELD' AND active_hold_id IS NULL)
               OR (status IN ('AVAILABLE', 'BLOCKED') AND active_hold_id IS NOT NULL)
            """,
            Integer.class
        );
        assertThat(badOwnership).isZero();
    }

    @Test
    void scenarioH_expirationCleanupAndConcurrentReacquisitionRaceAvoidsDoubleHoldOrDeadlock() throws Exception {
        CustomerSession originalHolder = registerAndSignIn("exp-orig", UserRole.CUSTOMER);
        CustomerSession buyerA = registerAndSignIn("exp-buyer-a", UserRole.CUSTOMER);
        CustomerSession buyerB = registerAndSignIn("exp-buyer-b", UserRole.CUSTOMER);
        String f1 = seatByCode(hall01Seats, "F1").getPublicId();

        HttpResponse<String> initial = postHold(originalHolder, futureShowtime.getPublicId(), "exp-init", List.of(f1), true);
        assertThat(initial.statusCode()).isEqualTo(201);
        String initialHoldId = objectMapper.readTree(initial.body()).get("holdId").asText();

        // Advance clock to exact expiration instant
        testNowRef.set(INITIAL_NOW.plus(5, ChronoUnit.MINUTES));

        // Race buyerA, buyerB, AND scheduled batch expiration simultaneously!
        ExecutorService pool = Executors.newFixedThreadPool(3);
        CountDownLatch ready = new CountDownLatch(3);
        CountDownLatch go = new CountDownLatch(1);
        try {
            Future<HttpResponse<String>> fA = pool.submit(() -> {
                ready.countDown();
                assertThat(go.await(10, TimeUnit.SECONDS)).isTrue();
                return postHold(buyerA, futureShowtime.getPublicId(), "exp-race-a", List.of(f1), true);
            });
            Future<HttpResponse<String>> fB = pool.submit(() -> {
                ready.countDown();
                assertThat(go.await(10, TimeUnit.SECONDS)).isTrue();
                return postHold(buyerB, futureShowtime.getPublicId(), "exp-race-b", List.of(f1), true);
            });
            Future<Integer> fCleanup = pool.submit(() -> {
                ready.countDown();
                assertThat(go.await(10, TimeUnit.SECONDS)).isTrue();
                return holdExpirationService.expireExpiredHoldsBatch();
            });

            assertThat(ready.await(10, TimeUnit.SECONDS)).isTrue();
            go.countDown();

            HttpResponse<String> rA = fA.get(15, TimeUnit.SECONDS);
            HttpResponse<String> rB = fB.get(15, TimeUnit.SECONDS);
            Integer cleaned = fCleanup.get(15, TimeUnit.SECONDS);
            assertThat(cleaned).isIn(0, 1);

            assertThat(List.of(rA.statusCode(), rB.statusCode()).stream().sorted().toList()).containsExactly(201, 409);
            assertThat(seatHoldRepository.findDetailedByPublicId(initialHoldId).orElseThrow().getStatus()).isEqualTo(HoldStatus.EXPIRED);

            Integer activeHoldsForShowtime = jdbcTemplate.queryForObject(
                "SELECT COUNT(*) FROM seat_holds WHERE showtime_id = ? AND status = 'ACTIVE'",
                Integer.class,
                futureShowtime.getId()
            );
            assertThat(activeHoldsForShowtime).isEqualTo(1);
        } finally {
            pool.shutdownNow();
        }
    }

    @Test
    void scenarioI_sameCustomerReplacesOwnExpiredHoldCleanlyWithoutWaitingForScheduler() throws Exception {
        CustomerSession cust = registerAndSignIn("cust-reclaim-own", UserRole.CUSTOMER);
        String a4 = seatByCode(hall01Seats, "A4").getPublicId();
        String a5 = seatByCode(hall01Seats, "A5").getPublicId();

        HttpResponse<String> first = postHold(cust, futureShowtime.getPublicId(), "own-1", List.of(a4), true);
        assertThat(first.statusCode()).isEqualTo(201);
        String firstHoldId = objectMapper.readTree(first.body()).get("holdId").asText();

        // Advance past expiration WITHOUT calling HoldExpirationService
        testNowRef.set(INITIAL_NOW.plus(5, ChronoUnit.MINUTES));

        // Same customer requests a DIFFERENT seat -> seamlessly expires old hold, releases A4, holds A5
        HttpResponse<String> second = postHold(cust, futureShowtime.getPublicId(), "own-2", List.of(a5), true);
        assertThat(second.statusCode()).isEqualTo(201);
        String secondHoldId = objectMapper.readTree(second.body()).get("holdId").asText();
        assertThat(secondHoldId).isNotEqualTo(firstHoldId);

        assertThat(seatHoldRepository.findDetailedByPublicId(firstHoldId).orElseThrow().getStatus()).isEqualTo(HoldStatus.EXPIRED);
        assertThat(seatHoldRepository.findDetailedByPublicId(secondHoldId).orElseThrow().getStatus()).isEqualTo(HoldStatus.ACTIVE);

        JsonNode seatMap = objectMapper.readTree(
            getPublicJson("/api/v1/showtimes/" + futureShowtime.getPublicId() + "/seats").body()
        );
        assertThat(seatMap.get("heldSeats").asInt()).isEqualTo(1);
        Map<String, String> statusByCode = new java.util.HashMap<>();
        seatMap.get("seats").forEach(n -> statusByCode.put(n.get("seatCode").asText(), n.get("status").asText()));
        assertThat(statusByCode.get("A4")).isEqualTo("AVAILABLE");
        assertThat(statusByCode.get("A5")).isEqualTo("HELD");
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
