package com.flickseat.common.api;

import com.flickseat.config.AppProperties;
import javax.sql.DataSource;
import java.sql.Connection;
import java.sql.SQLException;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/v1")
public class HealthController {

    private final AppProperties appProperties;
    private final DataSource dataSource;

    public HealthController(AppProperties appProperties, DataSource dataSource) {
        this.appProperties = appProperties;
        this.dataSource = dataSource;
    }

    @GetMapping("/health")
    public ResponseEntity<HealthResponse> health() {
        if (isDatabaseReachable()) {
            return ResponseEntity.ok(new HealthResponse("UP", appProperties.getServiceName()));
        }
        return ResponseEntity.status(HttpStatus.SERVICE_UNAVAILABLE)
            .body(new HealthResponse("DOWN", appProperties.getServiceName()));
    }

    @GetMapping("/version")
    public VersionResponse version() {
        return new VersionResponse(
            appProperties.getApiName(),
            appProperties.getVersion(),
            appProperties.getApiVersion()
        );
    }

    private boolean isDatabaseReachable() {
        try (Connection connection = dataSource.getConnection()) {
            return connection.isValid(2);
        } catch (SQLException ex) {
            return false;
        }
    }

    public record HealthResponse(String status, String service) {
    }

    public record VersionResponse(String name, String version, String apiVersion) {
    }
}
