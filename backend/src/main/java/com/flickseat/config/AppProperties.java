package com.flickseat.config;

import jakarta.validation.Valid;
import jakarta.validation.constraints.AssertTrue;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotEmpty;
import jakarta.validation.constraints.NotNull;
import java.time.Duration;
import java.time.ZoneId;
import java.util.List;
import org.springframework.boot.context.properties.ConfigurationProperties;
import org.springframework.validation.annotation.Validated;

@Validated
@ConfigurationProperties(prefix = "flickseat")
public class AppProperties {

    @NotBlank
    private final String serviceName;

    @NotBlank
    private final String apiName;

    @NotBlank
    private final String version;

    @NotBlank
    private final String apiVersion;

    @NotBlank
    private final String businessTimezone;

    @Valid
    @NotNull
    private final CorsProperties cors;

    @Valid
    private final HoldProperties holds;

    public AppProperties(
        String serviceName,
        String apiName,
        String version,
        String apiVersion,
        String businessTimezone,
        CorsProperties cors,
        HoldProperties holds
    ) {
        this.serviceName = serviceName;
        this.apiName = apiName;
        this.version = version;
        this.apiVersion = apiVersion;
        this.businessTimezone = businessTimezone;
        this.cors = cors;
        this.holds = holds != null ? holds : HoldProperties.defaults();
    }

    @AssertTrue(message = "flickseat.business-timezone must be a valid IANA ZoneId")
    public boolean isBusinessTimezoneValid() {
        try {
            ZoneId.of(businessTimezone);
            return true;
        } catch (Exception ex) {
            return false;
        }
    }

    public String getServiceName() {
        return serviceName;
    }

    public String getApiName() {
        return apiName;
    }

    public String getVersion() {
        return version;
    }

    public String getApiVersion() {
        return apiVersion;
    }

    public String getBusinessTimezone() {
        return businessTimezone;
    }

    public CorsProperties getCors() {
        return cors;
    }

    public HoldProperties getHolds() {
        return holds;
    }

    public static class HoldProperties {

        @NotNull
        private final Duration duration;

        @Min(1000)
        @Max(300000)
        private final long cleanupIntervalMs;

        @Min(1)
        @Max(500)
        private final int cleanupBatchSize;

        @Min(100)
        @Max(30000)
        private final long lockTimeoutMs;

        private final boolean cleanupEnabled;

        public HoldProperties(
            Duration duration,
            Long cleanupIntervalMs,
            Integer cleanupBatchSize,
            Long lockTimeoutMs,
            Boolean cleanupEnabled
        ) {
            this.duration = duration != null ? duration : Duration.ofMinutes(5);
            this.cleanupIntervalMs = cleanupIntervalMs != null ? cleanupIntervalMs : 30_000L;
            this.cleanupBatchSize = cleanupBatchSize != null ? cleanupBatchSize : 50;
            this.lockTimeoutMs = lockTimeoutMs != null ? lockTimeoutMs : 3_000L;
            this.cleanupEnabled = cleanupEnabled != null ? cleanupEnabled : true;
        }

        public static HoldProperties defaults() {
            return new HoldProperties(Duration.ofMinutes(5), 30_000L, 50, 3_000L, true);
        }

        @AssertTrue(message = "flickseat.holds.duration must be positive")
        public boolean isDurationPositive() {
            return duration != null && !duration.isNegative() && !duration.isZero();
        }

        public Duration getDuration() {
            return duration;
        }

        public long getCleanupIntervalMs() {
            return cleanupIntervalMs;
        }

        public int getCleanupBatchSize() {
            return cleanupBatchSize;
        }

        public long getLockTimeoutMs() {
            return lockTimeoutMs;
        }

        public boolean isCleanupEnabled() {
            return cleanupEnabled;
        }
    }

    public static class CorsProperties {

        @NotEmpty
        private final List<@NotBlank String> allowedOrigins;

        public CorsProperties(List<String> allowedOrigins) {
            this.allowedOrigins = allowedOrigins;
        }

        @AssertTrue(message = "Wildcard (*) origin is prohibited when credentials are allowed")
        public boolean isExplicitOriginsOnly() {
            return allowedOrigins != null && allowedOrigins.stream().noneMatch(origin -> "*".equals(origin.trim()));
        }

        public List<String> getAllowedOrigins() {
            return allowedOrigins;
        }
    }
}
