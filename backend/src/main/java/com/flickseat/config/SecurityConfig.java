package com.flickseat.config;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.flickseat.common.error.ProblemDetailFactory;
import jakarta.servlet.http.HttpServletResponse;
import java.io.IOException;
import java.util.List;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.http.HttpMethod;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ProblemDetail;
import org.springframework.security.authentication.AuthenticationManager;
import org.springframework.security.config.Customizer;
import org.springframework.security.config.annotation.authentication.configuration.AuthenticationConfiguration;
import org.springframework.security.config.annotation.web.builders.HttpSecurity;
import org.springframework.security.config.annotation.web.configuration.EnableWebSecurity;
import org.springframework.security.config.http.SessionCreationPolicy;
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.security.web.AuthenticationEntryPoint;
import org.springframework.security.web.SecurityFilterChain;
import org.springframework.security.web.access.AccessDeniedHandler;
import org.springframework.security.web.authentication.session.ChangeSessionIdAuthenticationStrategy;
import org.springframework.security.web.authentication.session.CompositeSessionAuthenticationStrategy;
import org.springframework.security.web.authentication.session.SessionAuthenticationStrategy;
import org.springframework.security.web.context.HttpSessionSecurityContextRepository;
import org.springframework.security.web.context.SecurityContextRepository;
import org.springframework.security.web.csrf.CsrfAuthenticationStrategy;
import org.springframework.security.web.csrf.CsrfException;
import org.springframework.security.web.csrf.CsrfTokenRepository;
import org.springframework.security.web.csrf.HttpSessionCsrfTokenRepository;
import org.springframework.security.web.csrf.XorCsrfTokenRequestAttributeHandler;

@Configuration
@EnableWebSecurity
public class SecurityConfig {

    @Bean
    public PasswordEncoder passwordEncoder() {
        return new BCryptPasswordEncoder();
    }

    @Bean
    public AuthenticationManager authenticationManager(
        AuthenticationConfiguration configuration
    ) throws Exception {
        return configuration.getAuthenticationManager();
    }

    @Bean
    public CsrfTokenRepository csrfTokenRepository() {
        HttpSessionCsrfTokenRepository repository = new HttpSessionCsrfTokenRepository();
        repository.setHeaderName("X-CSRF-TOKEN");
        repository.setParameterName("_csrf");
        return repository;
    }

    @Bean
    public SecurityContextRepository securityContextRepository() {
        return new HttpSessionSecurityContextRepository();
    }

    @Bean
    public SessionAuthenticationStrategy sessionAuthenticationStrategy(
        CsrfTokenRepository csrfTokenRepository
    ) {
        return new CompositeSessionAuthenticationStrategy(
            List.of(
                new ChangeSessionIdAuthenticationStrategy(),
                new CsrfAuthenticationStrategy(csrfTokenRepository)
            )
        );
    }

    @Bean
    public SecurityFilterChain securityFilterChain(
        HttpSecurity http,
        CsrfTokenRepository csrfTokenRepository,
        SecurityContextRepository securityContextRepository,
        ObjectMapper objectMapper
    ) throws Exception {
        XorCsrfTokenRequestAttributeHandler requestHandler = new XorCsrfTokenRequestAttributeHandler();
        // Materialize token eagerly when requested on /api/v1/auth/csrf
        requestHandler.setCsrfRequestAttributeName("_csrf");

        AuthenticationEntryPoint authEntryPoint = (request, response, authException) -> {
            ProblemDetail problem = ProblemDetailFactory.create(
                HttpStatus.UNAUTHORIZED,
                "AUTHENTICATION_REQUIRED",
                "Authentication required",
                "Authentication is required to access this resource.",
                request.getRequestURI()
            );
            writeProblemResponse(response, objectMapper, HttpStatus.UNAUTHORIZED, problem);
        };

        AccessDeniedHandler accessDeniedHandler = (request, response, accessDeniedException) -> {
            boolean isCsrfFailure = accessDeniedException instanceof CsrfException;
            ProblemDetail problem = ProblemDetailFactory.create(
                HttpStatus.FORBIDDEN,
                isCsrfFailure ? "CSRF_TOKEN_INVALID" : "ACCESS_DENIED",
                isCsrfFailure ? "Invalid or missing CSRF token" : "Access denied",
                isCsrfFailure
                    ? "Missing or invalid CSRF token. Fetch a fresh token from /api/v1/auth/csrf."
                    : "You do not have permission to access this resource.",
                request.getRequestURI()
            );
            writeProblemResponse(response, objectMapper, HttpStatus.FORBIDDEN, problem);
        };

        http
            .cors(Customizer.withDefaults())
            .csrf(csrf -> csrf
                .csrfTokenRepository(csrfTokenRepository)
                .csrfTokenRequestHandler(requestHandler)
            )
            .securityContext(context -> context
                .securityContextRepository(securityContextRepository)
            )
            .sessionManagement(session -> session
                .sessionCreationPolicy(SessionCreationPolicy.IF_REQUIRED)
            )
            .requestCache(cache -> cache.disable())
            .formLogin(form -> form.disable())
            .httpBasic(basic -> basic.disable())
            .logout(logout -> logout.disable())
            .exceptionHandling(exceptions -> exceptions
                .authenticationEntryPoint(authEntryPoint)
                .accessDeniedHandler(accessDeniedHandler)
            )
            .authorizeHttpRequests(auth -> auth
                .requestMatchers(HttpMethod.OPTIONS, "/**").permitAll()
                .requestMatchers("/api/v1/admin/**").hasRole("ADMIN")
                .requestMatchers(HttpMethod.POST, "/api/v1/showtimes/*/holds").hasRole("CUSTOMER")
                .requestMatchers("/api/v1/holds/**").hasRole("CUSTOMER")
                .requestMatchers("/api/v1/bookings/**").hasRole("CUSTOMER")
                .requestMatchers(HttpMethod.GET, "/api/v1/auth/me").authenticated()
                .requestMatchers(
                    HttpMethod.GET,
                    "/api/v1/auth/csrf",
                    "/api/v1/health",
                    "/api/v1/version",
                    "/api/v1/movies",
                    "/api/v1/movies/**",
                    "/api/v1/cinemas",
                    "/api/v1/cinemas/**",
                    "/api/v1/showtimes",
                    "/api/v1/showtimes/**",
                    "/actuator/health",
                    "/actuator/health/**",
                    "/",
                    "/index.html",
                    "/favicon.svg",
                    "/assets/**",
                    "/posters/**",
                    "/cinemas",
                    "/cinemas/**",
                    "/movies",
                    "/movies/**",
                    "/how-it-works",
                    "/booking/**",
                    "/login",
                    "/register",
                    "/my-bookings",
                    "/admin",
                    "/admin/**"
                ).permitAll()
                .requestMatchers(
                    HttpMethod.POST,
                    "/api/v1/auth/register",
                    "/api/v1/auth/login",
                    "/api/v1/auth/logout"
                ).permitAll()
                .requestMatchers("/api/v1/health", "/api/v1/version").permitAll()
                // Fail-closed default: unmatched routes (including future GET /api/v1/** and non-health /actuator/*) require authentication.
                .anyRequest().authenticated()
            );

        return http.build();
    }

    private void writeProblemResponse(
        HttpServletResponse response,
        ObjectMapper objectMapper,
        HttpStatus status,
        ProblemDetail problem
    ) throws IOException {
        response.setStatus(status.value());
        response.setContentType(MediaType.APPLICATION_PROBLEM_JSON_VALUE);
        objectMapper.writeValue(response.getOutputStream(), problem);
    }
}
