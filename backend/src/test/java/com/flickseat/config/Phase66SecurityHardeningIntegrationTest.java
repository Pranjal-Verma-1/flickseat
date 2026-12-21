package com.flickseat.config;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.options;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.header;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import java.util.Properties;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.config.YamlPropertiesFactoryBean;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.testcontainers.service.connection.ServiceConnection;
import org.springframework.core.io.ClassPathResource;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.web.servlet.MockMvc;
import org.testcontainers.containers.PostgreSQLContainer;
import org.testcontainers.junit.jupiter.Container;
import org.testcontainers.junit.jupiter.Testcontainers;

@SpringBootTest
@AutoConfigureMockMvc
@ActiveProfiles("test")
@Testcontainers
class Phase66SecurityHardeningIntegrationTest {

    @Container
    @ServiceConnection
    static PostgreSQLContainer<?> postgres = new PostgreSQLContainer<>("postgres:16.6-alpine");

    @Autowired
    private MockMvc mockMvc;

    @Test
    void unmatchedApiGetRouteFailsClosedWith401() throws Exception {
        mockMvc.perform(get("/api/v1/unmatched-private-probe"))
            .andExpect(status().isUnauthorized());
    }

    @Test
    void nonHealthActuatorEndpointsAreNotPublic() throws Exception {
        mockMvc.perform(get("/actuator/env")).andExpect(status().isUnauthorized());
        mockMvc.perform(get("/actuator/beans")).andExpect(status().isUnauthorized());
    }

    @Test
    void publicHealthAndDiscoveryRemainAccessibleAnonymously() throws Exception {
        mockMvc.perform(get("/api/v1/health")).andExpect(status().isOk());
        mockMvc.perform(get("/api/v1/version")).andExpect(status().isOk());
        mockMvc.perform(get("/actuator/health")).andExpect(status().isOk());
        mockMvc.perform(get("/api/v1/movies")).andExpect(status().isOk());
        mockMvc.perform(get("/api/v1/cinemas")).andExpect(status().isOk());
        mockMvc.perform(get("/api/v1/showtimes")).andExpect(status().isOk());
    }

    @Test
    void corsAllowsConfiguredOriginIncludingPatchAndRejectsUnknownOrigin() throws Exception {
        mockMvc.perform(
                options("/api/v1/admin/movies/mov-1")
                    .header("Origin", "http://localhost:5173")
                    .header("Access-Control-Request-Method", "PATCH")
                    .header("Access-Control-Request-Headers", "Content-Type,X-CSRF-TOKEN")
            )
            .andExpect(status().isOk())
            .andExpect(header().string("Access-Control-Allow-Origin", "http://localhost:5173"))
            .andExpect(header().string("Access-Control-Allow-Credentials", "true"))
            .andExpect(header().string("Access-Control-Allow-Methods", org.hamcrest.Matchers.containsString("PATCH")));

        mockMvc.perform(
                options("/api/v1/movies")
                    .header("Origin", "https://evil.example")
                    .header("Access-Control-Request-Method", "GET")
            )
            .andExpect(header().doesNotExist("Access-Control-Allow-Origin"));
    }

    @Test
    void defaultAndProductionConfigsEnforceSecureCookiesAndCanonicalCorsVar() {
        YamlPropertiesFactoryBean baseYaml = new YamlPropertiesFactoryBean();
        baseYaml.setResources(new ClassPathResource("application.yml"));
        Properties base = baseYaml.getObject();
        assertThat(base).isNotNull();
        assertThat(base.getProperty("server.servlet.session.cookie.secure"))
            .isEqualTo("${SESSION_COOKIE_SECURE:true}");
        assertThat(base.getProperty("server.servlet.session.cookie.http-only"))
            .isEqualTo("true");
        assertThat(base.getProperty("flickseat.cors.allowed-origins"))
            .isEqualTo("${FLICKSEAT_CORS_ALLOWED_ORIGINS}");

        YamlPropertiesFactoryBean prodYaml = new YamlPropertiesFactoryBean();
        prodYaml.setResources(new ClassPathResource("application-prod.yml"));
        Properties prod = prodYaml.getObject();
        assertThat(prod).isNotNull();
        assertThat(prod.getProperty("server.servlet.session.cookie.secure")).isEqualTo("true");
        assertThat(prod.getProperty("server.servlet.session.cookie.http-only")).isEqualTo("true");
        assertThat(prod.getProperty("server.forward-headers-strategy")).isEqualTo("native");
        assertThat(prod.getProperty("management.endpoint.health.show-components")).isEqualTo("never");
        assertThat(prod.getProperty("flickseat.cors.allowed-origins"))
            .isEqualTo("${FLICKSEAT_CORS_ALLOWED_ORIGINS}");
    }
}
