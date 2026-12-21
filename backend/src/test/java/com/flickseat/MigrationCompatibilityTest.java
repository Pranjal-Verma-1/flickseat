package com.flickseat;

import static org.assertj.core.api.Assertions.assertThat;

import java.util.Arrays;
import java.util.List;
import org.flywaydb.core.Flyway;
import org.flywaydb.core.api.MigrationInfo;
import org.junit.jupiter.api.Test;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.datasource.DriverManagerDataSource;
import org.testcontainers.containers.PostgreSQLContainer;
import org.testcontainers.junit.jupiter.Container;
import org.testcontainers.junit.jupiter.Testcontainers;

@Testcontainers
class MigrationCompatibilityTest {

    @Container
    static final PostgreSQLContainer<?> POSTGRES_EMPTY_PATH = new PostgreSQLContainer<>("postgres:16.6-alpine");

    @Container
    static final PostgreSQLContainer<?> POSTGRES_LOCAL_UPGRADE_PATH = new PostgreSQLContainer<>("postgres:16.6-alpine");

    @Test
    void emptySchemaOnlyDatabaseMigratesV1AndV3WithoutDemoRowsAndSurvivesRestart() {
        DriverManagerDataSource dataSource = new DriverManagerDataSource(
            POSTGRES_EMPTY_PATH.getJdbcUrl(),
            POSTGRES_EMPTY_PATH.getUsername(),
            POSTGRES_EMPTY_PATH.getPassword()
        );
        JdbcTemplate jdbc = new JdbcTemplate(dataSource);

        Flyway schemaOnly = Flyway.configure()
            .dataSource(dataSource)
            .locations("classpath:db/migration")
            .load();

        var firstRun = schemaOnly.migrate();
        assertThat(firstRun.migrationsExecuted).isEqualTo(6);

        List<String> versions = Arrays.stream(schemaOnly.info().applied())
            .map(m -> m.getVersion().getVersion())
            .toList();
        assertThat(versions).containsExactly("1", "3", "4", "6", "7", "8");
        assertThat(jdbc.queryForObject("SELECT count(*) FROM movies", Integer.class)).isZero();
        assertThat(jdbc.queryForObject("SELECT count(*) FROM users", Integer.class)).isZero();
        assertThat(jdbc.queryForObject("SELECT count(*) FROM showtime_seat_inventory", Integer.class)).isZero();
        assertThat(jdbc.queryForObject("SELECT count(*) FROM seat_holds", Integer.class)).isZero();
        assertThat(jdbc.queryForObject("SELECT count(*) FROM seat_hold_items", Integer.class)).isZero();
        assertThat(jdbc.queryForObject("SELECT count(*) FROM hold_idempotency_records", Integer.class)).isZero();
        assertThat(jdbc.queryForObject("SELECT count(*) FROM bookings", Integer.class)).isZero();
        assertThat(jdbc.queryForObject("SELECT count(*) FROM booking_items", Integer.class)).isZero();
        assertThat(jdbc.queryForObject("SELECT count(*) FROM booking_idempotency_records", Integer.class)).isZero();

        // Simulate restart: re-validate + migrate must execute zero new migrations and keep checksums valid
        schemaOnly.validate();
        var restartRun = schemaOnly.migrate();
        assertThat(restartRun.migrationsExecuted).isZero();
    }

    @Test
    void existingLocalV1AndV2DatabaseUpgradesToV3PreservingSeedRowsAndChecksums() {
        DriverManagerDataSource dataSource = new DriverManagerDataSource(
            POSTGRES_LOCAL_UPGRADE_PATH.getJdbcUrl(),
            POSTGRES_LOCAL_UPGRADE_PATH.getUsername(),
            POSTGRES_LOCAL_UPGRADE_PATH.getPassword()
        );
        JdbcTemplate jdbc = new JdbcTemplate(dataSource);

        // Simulate existing Phase 5.1 local database currently at V1 + V2
        Flyway beforeV3 = Flyway.configure()
            .dataSource(dataSource)
            .locations("classpath:db/migration", "classpath:db/devdata")
            .target("2")
            .load();
        var initial = beforeV3.migrate();
        assertThat(initial.migrationsExecuted).isEqualTo(2);

        Integer preMovies = jdbc.queryForObject("SELECT count(*) FROM movies", Integer.class);
        Integer preCinemas = jdbc.queryForObject("SELECT count(*) FROM cinemas", Integer.class);
        assertThat(preMovies).isEqualTo(3);
        assertThat(preCinemas).isEqualTo(2);

        // Upgrade through Phase 5.5B migrations (V3, V4, local V5 catalog enrichment, V6 inventory, V7 holds, V8 bookings)
        Flyway upgraded = Flyway.configure()
            .dataSource(dataSource)
            .locations("classpath:db/migration", "classpath:db/devdata")
            .load();
        var upgradeResult = upgraded.migrate();
        assertThat(upgradeResult.migrationsExecuted).isEqualTo(6);

        List<String> versions = Arrays.stream(upgraded.info().applied())
            .map(m -> m.getVersion().getVersion())
            .toList();
        assertThat(versions).containsExactly("1", "2", "3", "4", "5", "6", "7", "8");
        assertThat(Arrays.stream(upgraded.info().applied()).allMatch(MigrationInfo::isChecksumMatching))
            .isTrue();

        Integer activeHoldColCount = jdbc.queryForObject(
            "SELECT count(*) FROM information_schema.columns WHERE table_name = 'showtime_seat_inventory' AND column_name = 'active_hold_id'",
            Integer.class
        );
        assertThat(activeHoldColCount).isEqualTo(1);
        assertThat(jdbc.queryForObject("SELECT count(*) FROM seat_holds", Integer.class)).isZero();
        assertThat(jdbc.queryForObject("SELECT count(*) FROM bookings", Integer.class)).isZero();
        assertThat(jdbc.queryForObject("SELECT count(*) FROM booking_items", Integer.class)).isZero();

        // Also explicitly verify Phase 5.3A (V5) -> Phase 5.4A (V6) target upgrade invariants
        Integer publicIdColCount = jdbc.queryForObject(
            "SELECT count(*) FROM information_schema.columns WHERE table_name = 'auditorium_seats' AND column_name = 'public_id'",
            Integer.class
        );
        assertThat(publicIdColCount).isEqualTo(1);

        // Verify original V2 seed rows remain present alongside V5 enrichment and users table exists
        assertThat(jdbc.queryForObject("SELECT count(*) FROM movies", Integer.class)).isEqualTo(9);
        assertThat(jdbc.queryForObject("SELECT count(*) FROM cinemas", Integer.class)).isEqualTo(3);
        assertThat(jdbc.queryForObject("SELECT count(*) FROM auditoriums", Integer.class)).isEqualTo(6);
        assertThat(jdbc.queryForObject("SELECT count(*) FROM users", Integer.class)).isZero();

        // Simulate restart
        upgraded.validate();
        assertThat(upgraded.migrate().migrationsExecuted).isZero();
    }
}
