package com.flickseat.config;

import static org.assertj.core.api.Assertions.assertThat;

import java.util.List;
import org.junit.jupiter.api.Test;
import org.springframework.boot.context.properties.EnableConfigurationProperties;
import org.springframework.boot.test.context.runner.ApplicationContextRunner;

class ApplicationConfigurationValidationTest {

    private final ApplicationContextRunner contextRunner = new ApplicationContextRunner()
        .withUserConfiguration(TestPropsConfig.class);

    @Test
    void rejectsWildcardCorsOriginWhenCredentialsEnabled() {
        contextRunner
            .withPropertyValues(
                "flickseat.service-name=flickseat-backend",
                "flickseat.api-name=FlickSeat API",
                "flickseat.version=0.1.0",
                "flickseat.api-version=v1",
                "flickseat.business-timezone=Asia/Kolkata",
                "flickseat.cors.allowed-origins[0]=*"
            )
            .run(context -> assertThat(context).hasFailed());
    }

    @Test
    void rejectsInvalidTimezoneConfiguration() {
        contextRunner
            .withPropertyValues(
                "flickseat.service-name=flickseat-backend",
                "flickseat.api-name=FlickSeat API",
                "flickseat.version=0.1.0",
                "flickseat.api-version=v1",
                "flickseat.business-timezone=Invalid/Zone",
                "flickseat.cors.allowed-origins[0]=http://localhost:5173"
            )
            .run(context -> assertThat(context).hasFailed());
    }

    @Test
    void bindsValidPropertiesCleanly() {
        contextRunner
            .withPropertyValues(
                "flickseat.service-name=flickseat-backend",
                "flickseat.api-name=FlickSeat API",
                "flickseat.version=0.1.0",
                "flickseat.api-version=v1",
                "flickseat.business-timezone=Asia/Kolkata",
                "flickseat.cors.allowed-origins[0]=http://localhost:5173"
            )
            .run(context -> {
                assertThat(context).hasNotFailed();
                AppProperties props = context.getBean(AppProperties.class);
                assertThat(props.getBusinessTimezone()).isEqualTo("Asia/Kolkata");
                assertThat(props.getCors().getAllowedOrigins()).isEqualTo(List.of("http://localhost:5173"));
                assertThat(props.getHolds().getDuration()).hasMinutes(5);
                assertThat(props.getHolds().getLockTimeoutMs()).isEqualTo(3000L);
            });
    }

    @Test
    void rejectsNonPositiveHoldDuration() {
        contextRunner
            .withPropertyValues(
                "flickseat.service-name=flickseat-backend",
                "flickseat.api-name=FlickSeat API",
                "flickseat.version=0.1.0",
                "flickseat.api-version=v1",
                "flickseat.business-timezone=Asia/Kolkata",
                "flickseat.cors.allowed-origins[0]=http://localhost:5173",
                "flickseat.holds.duration=PT0S"
            )
            .run(context -> assertThat(context).hasFailed());
    }

    @EnableConfigurationProperties(AppProperties.class)
    static class TestPropsConfig {
    }
}
