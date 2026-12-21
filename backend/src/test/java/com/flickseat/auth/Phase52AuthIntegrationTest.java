package com.flickseat.auth;

import static org.assertj.core.api.Assertions.assertThat;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.util.ArrayList;
import java.util.List;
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
class Phase52AuthIntegrationTest {

    @Container
    @ServiceConnection
    static final PostgreSQLContainer<?> POSTGRES = new PostgreSQLContainer<>("postgres:16.6-alpine");

    @LocalServerPort
    private int port;

    @Autowired
    private ObjectMapper objectMapper;

    @Autowired
    private UserRepository userRepository;

    @Autowired
    private PasswordEncoder passwordEncoder;

    @Autowired
    private JdbcTemplate jdbcTemplate;

    private final HttpClient http = HttpClient.newBuilder()
        .followRedirects(HttpClient.Redirect.NEVER)
        .build();

    @BeforeEach
    void cleanUsersAndSessions() {
        jdbcTemplate.execute("DELETE FROM SPRING_SESSION");
        userRepository.deleteAllInBatch();
    }

    private String url(String path) {
        return "http://localhost:" + port + path;
    }

    private record CsrfSession(String cookieHeader, String rawCookieValue, String csrfToken) {
    }

    private CsrfSession fetchCsrfSession(String existingCookie) throws Exception {
        HttpRequest.Builder builder = HttpRequest.newBuilder(URI.create(url("/api/v1/auth/csrf")))
            .header("Origin", "http://localhost:5173")
            .GET();
        if (existingCookie != null) {
            builder.header("Cookie", existingCookie);
        }
        HttpResponse<String> response = http.send(builder.build(), HttpResponse.BodyHandlers.ofString());
        assertThat(response.statusCode()).isEqualTo(200);

        JsonNode json = objectMapper.readTree(response.body());
        String csrfToken = json.get("token").asText();
        assertThat(csrfToken).isNotBlank();

        List<String> setCookies = response.headers().allValues("Set-Cookie");
        String cookiePair = extractSessionCookiePair(setCookies);
        String finalCookie = cookiePair != null ? cookiePair : existingCookie;
        assertThat(finalCookie).isNotBlank();

        String rawVal = finalCookie.substring("FLICKSEAT_SESSION=".length());
        return new CsrfSession(finalCookie, rawVal, csrfToken);
    }

    private String extractSessionCookiePair(List<String> setCookieHeaders) {
        for (String header : setCookieHeaders) {
            if (header.startsWith("FLICKSEAT_SESSION=")) {
                int semi = header.indexOf(';');
                return semi > 0 ? header.substring(0, semi) : header;
            }
        }
        return null;
    }

    private String findSessionCookieHeader(List<String> setCookieHeaders) {
        for (String header : setCookieHeaders) {
            if (header.startsWith("FLICKSEAT_SESSION=")) {
                return header;
            }
        }
        return null;
    }

    @Test
    void registerNormalizesEmailHashesPasswordIgnoresRoleEscalationAndHandlesConcurrentDuplicates() throws Exception {
        CsrfSession session = fetchCsrfSession(null);

        // Attempt signup with mixed case, whitespace, and forged role=ADMIN
        String payload = """
            {
              "email": "  Cinema.Fan@Example.COM ",
              "password": "StrongPassword!123",
              "role": "ADMIN"
            }
            """;

        HttpRequest registerReq = HttpRequest.newBuilder(URI.create(url("/api/v1/auth/register")))
            .header("Content-Type", "application/json")
            .header("Origin", "http://localhost:5173")
            .header("Cookie", session.cookieHeader())
            .header("X-CSRF-TOKEN", session.csrfToken())
            .POST(HttpRequest.BodyPublishers.ofString(payload))
            .build();

        HttpResponse<String> registerRes = http.send(registerReq, HttpResponse.BodyHandlers.ofString());
        assertThat(registerRes.statusCode()).isEqualTo(201);

        JsonNode body = objectMapper.readTree(registerRes.body());
        assertThat(body.get("id").asText()).isNotBlank();
        assertThat(body.get("email").asText()).isEqualTo("cinema.fan@example.com");
        assertThat(body.get("role").asText()).isEqualTo("CUSTOMER");
        assertThat(body.has("password")).isFalse();
        assertThat(body.has("passwordHash")).isFalse();

        // Confirm password is BCrypt-hashed in PostgreSQL and stored role is CUSTOMER
        UserEntity stored = userRepository.findByEmail("cinema.fan@example.com").orElseThrow();
        assertThat(stored.getPasswordHash()).startsWith("$2");
        assertThat(stored.getPasswordHash()).isNotEqualTo("StrongPassword!123");
        assertThat(passwordEncoder.matches("StrongPassword!123", stored.getPasswordHash())).isTrue();
        assertThat(stored.getRole()).isEqualTo(UserRole.CUSTOMER);

        // Duplicate normalized email rejected with 409 Conflict ProblemDetail
        HttpResponse<String> dupRes = http.send(registerReq, HttpResponse.BodyHandlers.ofString());
        assertThat(dupRes.statusCode()).isEqualTo(409);
        JsonNode dupBody = objectMapper.readTree(dupRes.body());
        assertThat(dupBody.get("errorCode").asText()).isEqualTo("EMAIL_ALREADY_REGISTERED");

        // Concurrent registration race for same normalized email: 1 succeeds (201), 1 conflicts (409)
        CsrfSession raceSession1 = fetchCsrfSession(null);
        CsrfSession raceSession2 = fetchCsrfSession(null);
        CountDownLatch ready = new CountDownLatch(2);
        CountDownLatch go = new CountDownLatch(1);
        ExecutorService pool = Executors.newFixedThreadPool(2);

        try {
            Callable<Integer> task1 = () -> {
                ready.countDown();
                go.await();
                HttpRequest req = HttpRequest.newBuilder(URI.create(url("/api/v1/auth/register")))
                    .header("Content-Type", "application/json")
                    .header("Cookie", raceSession1.cookieHeader())
                    .header("X-CSRF-TOKEN", raceSession1.csrfToken())
                    .POST(HttpRequest.BodyPublishers.ofString(
                        "{\"email\":\"Race.User@Example.COM\",\"password\":\"StrongPassword!123\"}"
                    ))
                    .build();
                return http.send(req, HttpResponse.BodyHandlers.ofString()).statusCode();
            };
            Callable<Integer> task2 = () -> {
                ready.countDown();
                go.await();
                HttpRequest req = HttpRequest.newBuilder(URI.create(url("/api/v1/auth/register")))
                    .header("Content-Type", "application/json")
                    .header("Cookie", raceSession2.cookieHeader())
                    .header("X-CSRF-TOKEN", raceSession2.csrfToken())
                    .POST(HttpRequest.BodyPublishers.ofString(
                        "{\"email\":\"race.user@example.com\",\"password\":\"StrongPassword!123\"}"
                    ))
                    .build();
                return http.send(req, HttpResponse.BodyHandlers.ofString()).statusCode();
            };

            Future<Integer> f1 = pool.submit(task1);
            Future<Integer> f2 = pool.submit(task2);
            ready.await();
            go.countDown();

            List<Integer> statuses = List.of(f1.get(), f2.get());
            assertThat(statuses).containsExactlyInAnyOrder(201, 409);
            assertThat(userRepository.existsByEmail("race.user@example.com")).isTrue();
            Integer raceCount = jdbcTemplate.queryForObject(
                "SELECT count(*) FROM users WHERE email = 'race.user@example.com'",
                Integer.class
            );
            assertThat(raceCount).isEqualTo(1);
        } finally {
            pool.shutdownNow();
        }
    }

    @Test
    void fullCookieSessionLifecycleRotationMeCsrfLogoutAndInvalidCookieReuse() throws Exception {
        // 1. Anonymous /me returns 401 ProblemDetail
        HttpResponse<String> anonMe = http.send(
            HttpRequest.newBuilder(URI.create(url("/api/v1/auth/me"))).GET().build(),
            HttpResponse.BodyHandlers.ofString()
        );
        assertThat(anonMe.statusCode()).isEqualTo(401);
        assertThat(objectMapper.readTree(anonMe.body()).get("errorCode").asText())
            .isEqualTo("AUTHENTICATION_REQUIRED");

        // 2. Fetch CSRF + register customer
        CsrfSession preLoginCsrf = fetchCsrfSession(null);
        HttpResponse<String> regRes = http.send(
            HttpRequest.newBuilder(URI.create(url("/api/v1/auth/register")))
                .header("Content-Type", "application/json")
                .header("Origin", "http://localhost:5173")
                .header("Cookie", preLoginCsrf.cookieHeader())
                .header("X-CSRF-TOKEN", preLoginCsrf.csrfToken())
                .POST(HttpRequest.BodyPublishers.ofString(
                    "{\"email\":\"Patron@FlickSeat.local\",\"password\":\"TicketPass!99\"}"
                ))
                .build(),
            HttpResponse.BodyHandlers.ofString()
        );
        assertThat(regRes.statusCode()).isEqualTo(201);

        // Register does NOT establish authenticated session
        HttpResponse<String> meAfterRegister = http.send(
            HttpRequest.newBuilder(URI.create(url("/api/v1/auth/me")))
                .header("Cookie", preLoginCsrf.cookieHeader())
                .GET()
                .build(),
            HttpResponse.BodyHandlers.ofString()
        );
        assertThat(meAfterRegister.statusCode()).isEqualTo(401);

        // 3. Unknown email & wrong password yield identical consistent 401 error contract
        HttpResponse<String> unknownLogin = http.send(
            HttpRequest.newBuilder(URI.create(url("/api/v1/auth/login")))
                .header("Content-Type", "application/json")
                .header("Cookie", preLoginCsrf.cookieHeader())
                .header("X-CSRF-TOKEN", preLoginCsrf.csrfToken())
                .POST(HttpRequest.BodyPublishers.ofString(
                    "{\"email\":\"missing@flickseat.local\",\"password\":\"TicketPass!99\"}"
                ))
                .build(),
            HttpResponse.BodyHandlers.ofString()
        );
        HttpResponse<String> wrongPassLogin = http.send(
            HttpRequest.newBuilder(URI.create(url("/api/v1/auth/login")))
                .header("Content-Type", "application/json")
                .header("Cookie", preLoginCsrf.cookieHeader())
                .header("X-CSRF-TOKEN", preLoginCsrf.csrfToken())
                .POST(HttpRequest.BodyPublishers.ofString(
                    "{\"email\":\"patron@flickseat.local\",\"password\":\"WrongPassword!\"}"
                ))
                .build(),
            HttpResponse.BodyHandlers.ofString()
        );
        assertThat(unknownLogin.statusCode()).isEqualTo(401);
        assertThat(wrongPassLogin.statusCode()).isEqualTo(401);
        JsonNode unknownJson = objectMapper.readTree(unknownLogin.body());
        JsonNode wrongJson = objectMapper.readTree(wrongPassLogin.body());
        assertThat(unknownJson.get("errorCode").asText()).isEqualTo("INVALID_CREDENTIALS");
        assertThat(wrongJson.get("errorCode").asText()).isEqualTo("INVALID_CREDENTIALS");
        assertThat(unknownJson.get("detail").asText()).isEqualTo(wrongJson.get("detail").asText());

        // 4. Valid login establishes HttpOnly cookie AND rotates session ID
        HttpResponse<String> loginRes = http.send(
            HttpRequest.newBuilder(URI.create(url("/api/v1/auth/login")))
                .header("Content-Type", "application/json")
                .header("Origin", "http://localhost:5173")
                .header("Cookie", preLoginCsrf.cookieHeader())
                .header("X-CSRF-TOKEN", preLoginCsrf.csrfToken())
                .POST(HttpRequest.BodyPublishers.ofString(
                    "{\"email\":\"  PATRON@flickseat.local \",\"password\":\"TicketPass!99\"}"
                ))
                .build(),
            HttpResponse.BodyHandlers.ofString()
        );
        assertThat(loginRes.statusCode()).isEqualTo(200);
        String loginCookieFull = findSessionCookieHeader(loginRes.headers().allValues("Set-Cookie"));
        assertThat(loginCookieFull).contains("HttpOnly");
        assertThat(loginCookieFull).contains("SameSite=Lax");
        String postLoginCookiePair = extractSessionCookiePair(loginRes.headers().allValues("Set-Cookie"));
        assertThat(postLoginCookiePair).isNotBlank();
        assertThat(postLoginCookiePair).isNotEqualTo(preLoginCsrf.cookieHeader());

        // Session persisted in PostgreSQL SPRING_SESSION for authenticated principal
        Integer authSessions = jdbcTemplate.queryForObject(
            "SELECT count(*) FROM SPRING_SESSION WHERE PRINCIPAL_NAME = 'patron@flickseat.local'",
            Integer.class
        );
        Integer totalSessions = jdbcTemplate.queryForObject("SELECT count(*) FROM SPRING_SESSION", Integer.class);
        assertThat(authSessions).as("totalSessions=" + totalSessions + ", rows=" + jdbcTemplate.queryForList("SELECT PRIMARY_ID, SESSION_ID, PRINCIPAL_NAME FROM SPRING_SESSION")).isEqualTo(1);
        assertThat(totalSessions).as("rows=" + jdbcTemplate.queryForList("SELECT PRIMARY_ID, SESSION_ID, PRINCIPAL_NAME FROM SPRING_SESSION")).isEqualTo(1);

        // 5. Authenticated /me succeeds with rotated session cookie
        HttpResponse<String> meRes = http.send(
            HttpRequest.newBuilder(URI.create(url("/api/v1/auth/me")))
                .header("Origin", "http://localhost:5173")
                .header("Cookie", postLoginCookiePair)
                .GET()
                .build(),
            HttpResponse.BodyHandlers.ofString()
        );
        assertThat(meRes.statusCode()).isEqualTo(200);
        JsonNode meJson = objectMapper.readTree(meRes.body());
        assertThat(meJson.get("email").asText()).isEqualTo("patron@flickseat.local");
        assertThat(meJson.get("role").asText()).isEqualTo("CUSTOMER");

        // 6. Pre-login CSRF token cannot be reused after session/CSRF rotation on login
        HttpResponse<String> staleCsrfLogout = http.send(
            HttpRequest.newBuilder(URI.create(url("/api/v1/auth/logout")))
                .header("Cookie", postLoginCookiePair)
                .header("X-CSRF-TOKEN", preLoginCsrf.csrfToken())
                .POST(HttpRequest.BodyPublishers.noBody())
                .build(),
            HttpResponse.BodyHandlers.ofString()
        );
        assertThat(staleCsrfLogout.statusCode()).isEqualTo(403);
        assertThat(objectMapper.readTree(staleCsrfLogout.body()).get("errorCode").asText())
            .isEqualTo("CSRF_TOKEN_INVALID");

        // 7. Fetch fresh CSRF token under authenticated session and logout -> 204
        CsrfSession postLoginCsrf = fetchCsrfSession(postLoginCookiePair);
        HttpResponse<String> logoutRes = http.send(
            HttpRequest.newBuilder(URI.create(url("/api/v1/auth/logout")))
                .header("Origin", "http://localhost:5173")
                .header("Cookie", postLoginCsrf.cookieHeader())
                .header("X-CSRF-TOKEN", postLoginCsrf.csrfToken())
                .POST(HttpRequest.BodyPublishers.noBody())
                .build(),
            HttpResponse.BodyHandlers.ofString()
        );
        assertThat(logoutRes.statusCode()).isEqualTo(204);

        // Session deleted in PostgreSQL SPRING_SESSION
        Integer postLogoutRows = jdbcTemplate.queryForObject("SELECT count(*) FROM SPRING_SESSION", Integer.class);
        assertThat(postLogoutRows).isZero();

        // 8. Reusing invalidated cookie on /me fails with 401
        HttpResponse<String> reuseMe = http.send(
            HttpRequest.newBuilder(URI.create(url("/api/v1/auth/me")))
                .header("Cookie", postLoginCookiePair)
                .GET()
                .build(),
            HttpResponse.BodyHandlers.ofString()
        );
        assertThat(reuseMe.statusCode()).isEqualTo(401);
    }

    @Test
    void enforcesCustomerVsAdminAuthorizationAndCsrfAndCorsRules() throws Exception {
        // Seed CUSTOMER via public endpoint and ADMIN strictly inside test fixture
        CsrfSession csrf1 = fetchCsrfSession(null);
        http.send(
            HttpRequest.newBuilder(URI.create(url("/api/v1/auth/register")))
                .header("Content-Type", "application/json")
                .header("Cookie", csrf1.cookieHeader())
                .header("X-CSRF-TOKEN", csrf1.csrfToken())
                .POST(HttpRequest.BodyPublishers.ofString(
                    "{\"email\":\"customer@flickseat.local\",\"password\":\"CustomerPass!1\"}"
                ))
                .build(),
            HttpResponse.BodyHandlers.ofString()
        );

        userRepository.saveAndFlush(new UserEntity(
            UUID.randomUUID().toString(),
            "admin@flickseat.local",
            passwordEncoder.encode("AdminPass!1"),
            UserRole.ADMIN
        ));

        // Anonymous admin ping -> 401
        HttpResponse<String> anonAdmin = http.send(
            HttpRequest.newBuilder(URI.create(url("/api/v1/admin/test-ping"))).GET().build(),
            HttpResponse.BodyHandlers.ofString()
        );
        assertThat(anonAdmin.statusCode()).isEqualTo(401);

        // Customer login & attempt admin ping -> 403 ACCESS_DENIED
        HttpResponse<String> custLogin = http.send(
            HttpRequest.newBuilder(URI.create(url("/api/v1/auth/login")))
                .header("Content-Type", "application/json")
                .header("Cookie", csrf1.cookieHeader())
                .header("X-CSRF-TOKEN", csrf1.csrfToken())
                .POST(HttpRequest.BodyPublishers.ofString(
                    "{\"email\":\"customer@flickseat.local\",\"password\":\"CustomerPass!1\"}"
                ))
                .build(),
            HttpResponse.BodyHandlers.ofString()
        );
        assertThat(custLogin.statusCode()).isEqualTo(200);
        String custCookie = extractSessionCookiePair(custLogin.headers().allValues("Set-Cookie"));

        HttpResponse<String> custAdmin = http.send(
            HttpRequest.newBuilder(URI.create(url("/api/v1/admin/test-ping")))
                .header("Cookie", custCookie)
                .GET()
                .build(),
            HttpResponse.BodyHandlers.ofString()
        );
        assertThat(custAdmin.statusCode()).isEqualTo(403);
        assertThat(objectMapper.readTree(custAdmin.body()).get("errorCode").asText())
            .isEqualTo("ACCESS_DENIED");

        // Admin login & admin ping -> 200 OK
        CsrfSession adminCsrf = fetchCsrfSession(null);
        HttpResponse<String> adminLogin = http.send(
            HttpRequest.newBuilder(URI.create(url("/api/v1/auth/login")))
                .header("Content-Type", "application/json")
                .header("Cookie", adminCsrf.cookieHeader())
                .header("X-CSRF-TOKEN", adminCsrf.csrfToken())
                .POST(HttpRequest.BodyPublishers.ofString(
                    "{\"email\":\"admin@flickseat.local\",\"password\":\"AdminPass!1\"}"
                ))
                .build(),
            HttpResponse.BodyHandlers.ofString()
        );
        assertThat(adminLogin.statusCode()).isEqualTo(200);
        String adminCookie = extractSessionCookiePair(adminLogin.headers().allValues("Set-Cookie"));

        HttpResponse<String> adminPing = http.send(
            HttpRequest.newBuilder(URI.create(url("/api/v1/admin/test-ping")))
                .header("Cookie", adminCookie)
                .GET()
                .build(),
            HttpResponse.BodyHandlers.ofString()
        );
        assertThat(adminPing.statusCode()).isEqualTo(200);
        assertThat(objectMapper.readTree(adminPing.body()).get("scope").asText()).isEqualTo("admin");

        // Missing CSRF token on mutation rejected -> 403 CSRF_TOKEN_INVALID
        HttpResponse<String> missingCsrf = http.send(
            HttpRequest.newBuilder(URI.create(url("/api/v1/auth/login")))
                .header("Content-Type", "application/json")
                .POST(HttpRequest.BodyPublishers.ofString(
                    "{\"email\":\"customer@flickseat.local\",\"password\":\"CustomerPass!1\"}"
                ))
                .build(),
            HttpResponse.BodyHandlers.ofString()
        );
        assertThat(missingCsrf.statusCode()).isEqualTo(403);
        assertThat(objectMapper.readTree(missingCsrf.body()).get("errorCode").asText())
            .isEqualTo("CSRF_TOKEN_INVALID");

        // CORS preflight permits http://localhost:5173 with credentials & X-CSRF-TOKEN
        HttpResponse<String> allowedCors = http.send(
            HttpRequest.newBuilder(URI.create(url("/api/v1/auth/login")))
                .header("Origin", "http://localhost:5173")
                .header("Access-Control-Request-Method", "POST")
                .header("Access-Control-Request-Headers", "Content-Type, X-CSRF-TOKEN")
                .method("OPTIONS", HttpRequest.BodyPublishers.noBody())
                .build(),
            HttpResponse.BodyHandlers.ofString()
        );
        assertThat(allowedCors.statusCode()).isEqualTo(200);
        assertThat(allowedCors.headers().firstValue("Access-Control-Allow-Origin"))
            .contains("http://localhost:5173");
        assertThat(allowedCors.headers().firstValue("Access-Control-Allow-Credentials"))
            .contains("true");

        // Unapproved origin is denied CORS headers
        HttpResponse<String> deniedCors = http.send(
            HttpRequest.newBuilder(URI.create(url("/api/v1/auth/csrf")))
                .header("Origin", "https://evil.example.com")
                .GET()
                .build(),
            HttpResponse.BodyHandlers.ofString()
        );
        assertThat(deniedCors.statusCode()).isEqualTo(403);
        assertThat(deniedCors.headers().firstValue("Access-Control-Allow-Origin")).isEmpty();
    }
}
