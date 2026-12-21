package com.flickseat.admin;

import com.flickseat.admin.AdminDtos.AdminOverviewResponse;
import com.flickseat.common.time.CinemaTime;
import java.sql.Timestamp;
import java.time.Clock;
import java.time.Instant;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
public class AdminOverviewService {

    static final String OVERVIEW_AGGREGATE_SQL = """
        SELECT
          (SELECT COUNT(*) FROM movies) AS total_movies,
          (SELECT COUNT(*) FROM movies WHERE release_status = 'NOW_SHOWING') AS now_showing_movies,
          (SELECT COUNT(*) FROM movies WHERE release_status = 'COMING_SOON') AS coming_soon_movies,
          (SELECT COUNT(*) FROM cinemas) AS total_cinemas,
          (SELECT COUNT(*) FROM auditoriums) AS total_auditoriums,
          (SELECT COUNT(*) FROM showtimes WHERE starts_at > ?) AS upcoming_screenings,
          (SELECT COUNT(*) FROM bookings WHERE status = 'CONFIRMED' AND checkout_mode = 'DEMO') AS total_confirmed_demo_bookings,
          (SELECT COUNT(*) FROM booking_items bi
             JOIN bookings b ON b.id = bi.booking_id
            WHERE b.status = 'CONFIRMED' AND b.checkout_mode = 'DEMO') AS total_booked_seats,
          (SELECT COALESCE(SUM(ticket_subtotal_inr), 0)
             FROM bookings
            WHERE status = 'CONFIRMED' AND checkout_mode = 'DEMO') AS total_demo_ticket_subtotal_inr
        """;

    static final String DEMO_REVENUE_DISCLAIMER =
        "DEMO ticket subtotals only — no real payments have been collected and this figure does not represent actual revenue.";

    private final JdbcTemplate jdbcTemplate;
    private final Clock clock;

    public AdminOverviewService(JdbcTemplate jdbcTemplate, Clock clock) {
        this.jdbcTemplate = jdbcTemplate;
        this.clock = clock;
    }

    @Transactional(readOnly = true)
    public AdminOverviewResponse getOverview() {
        Instant now = clock.instant();
        return jdbcTemplate.queryForObject(
            OVERVIEW_AGGREGATE_SQL,
            (rs, rowNum) -> new AdminOverviewResponse(
                rs.getLong("total_movies"),
                rs.getLong("now_showing_movies"),
                rs.getLong("coming_soon_movies"),
                rs.getLong("total_cinemas"),
                rs.getLong("total_auditoriums"),
                rs.getLong("upcoming_screenings"),
                rs.getLong("total_confirmed_demo_bookings"),
                rs.getLong("total_booked_seats"),
                rs.getLong("total_demo_ticket_subtotal_inr"),
                "INR",
                "DEMO",
                false,
                DEMO_REVENUE_DISCLAIMER,
                now,
                CinemaTime.BUSINESS_ZONE.getId()
            ),
            Timestamp.from(now)
        );
    }
}
