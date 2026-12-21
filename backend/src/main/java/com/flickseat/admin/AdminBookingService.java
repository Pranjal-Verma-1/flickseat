package com.flickseat.admin;

import com.flickseat.admin.AdminBookingDtos.AdminBookingDetailResponse;
import com.flickseat.admin.AdminBookingDtos.AdminBookingListResponse;
import com.flickseat.admin.AdminBookingDtos.AdminBookingSeatItemResponse;
import com.flickseat.admin.AdminBookingDtos.AdminBookingSummaryResponse;
import com.flickseat.booking.BookingStatus;
import com.flickseat.common.error.InvalidQueryParameterException;
import com.flickseat.common.error.ResourceNotFoundException;
import com.flickseat.common.time.CinemaTime;
import com.flickseat.showtime.ScreeningFormat;
import java.sql.ResultSet;
import java.sql.SQLException;
import java.sql.Timestamp;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZonedDateTime;
import java.time.format.DateTimeFormatter;
import java.time.format.DateTimeParseException;
import java.util.ArrayList;
import java.util.List;
import java.util.Locale;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
@Transactional(readOnly = true)
public class AdminBookingService {

    private static final int MAX_PAGE_SIZE = 50;
    private static final DateTimeFormatter IST_DATE_FMT = DateTimeFormatter.ISO_LOCAL_DATE;
    private static final DateTimeFormatter IST_TIME_FMT = DateTimeFormatter.ofPattern("HH:mm:ss");

    static final String DEMO_BOOKING_NOTICE =
        "DEMO booking record only — no real payment was collected and no internal customer credentials are exposed.";

    private static final String SUMMARY_SELECT_SQL = """
        SELECT
          b.public_id AS booking_id,
          b.created_at,
          b.confirmed_at,
          b.status,
          b.checkout_mode,
          b.movie_public_id,
          b.movie_slug,
          b.movie_title,
          b.cinema_public_id,
          b.cinema_slug,
          b.cinema_name,
          s.public_id AS showtime_id,
          b.showtime_starts_at,
          b.seat_count,
          b.ticket_subtotal_inr
        FROM bookings b
        JOIN showtimes s ON s.id = b.showtime_id
        """;

    private static final String DETAIL_SELECT_SQL = """
        SELECT
          b.id AS internal_id,
          b.public_id AS booking_id,
          b.created_at,
          b.confirmed_at,
          b.status,
          b.checkout_mode,
          b.movie_public_id,
          b.movie_slug,
          b.movie_title,
          b.cinema_public_id,
          b.cinema_slug,
          b.cinema_name,
          b.auditorium_code,
          b.auditorium_name,
          s.public_id AS showtime_id,
          b.showtime_starts_at,
          b.screening_format,
          b.screening_language,
          b.seat_count,
          b.ticket_subtotal_inr
        FROM bookings b
        JOIN showtimes s ON s.id = b.showtime_id
        WHERE b.public_id = ?
        """;

    private static final String DETAIL_SEATS_SQL = """
        SELECT
          bi.seat_public_id,
          bi.seat_code,
          bi.category,
          bi.price_inr
        FROM booking_items bi
        JOIN showtime_seat_inventory ssi ON ssi.id = bi.showtime_seat_inventory_id
        JOIN auditorium_seats aseat ON aseat.id = ssi.auditorium_seat_id
        WHERE bi.booking_id = ?
        ORDER BY aseat.row_index ASC, aseat.seat_number ASC
        """;

    private final JdbcTemplate jdbcTemplate;

    public AdminBookingService(JdbcTemplate jdbcTemplate) {
        this.jdbcTemplate = jdbcTemplate;
    }

    public AdminBookingListResponse listBookings(
        int page,
        int size,
        String bookingId,
        String movieId,
        String cinemaId,
        String showtimeId,
        String rawStatus,
        String rawFromDate,
        String rawToDate
    ) {
        if (page < 0) {
            throw new InvalidQueryParameterException("page", "Page index must be 0 or greater.");
        }
        if (size < 1 || size > MAX_PAGE_SIZE) {
            throw new InvalidQueryParameterException(
                "size",
                "Page size must be between 1 and %d.".formatted(MAX_PAGE_SIZE)
            );
        }

        List<String> where = new ArrayList<>();
        List<Object> args = new ArrayList<>();

        if (bookingId != null && !bookingId.isBlank()) {
            where.add("b.public_id = ?");
            args.add(bookingId.trim());
        }
        if (movieId != null && !movieId.isBlank()) {
            where.add("b.movie_public_id = ?");
            args.add(movieId.trim());
        }
        if (cinemaId != null && !cinemaId.isBlank()) {
            where.add("b.cinema_public_id = ?");
            args.add(cinemaId.trim());
        }
        if (showtimeId != null && !showtimeId.isBlank()) {
            where.add("s.public_id = ?");
            args.add(showtimeId.trim());
        }
        if (rawStatus != null && !rawStatus.isBlank()) {
            String normalized = rawStatus.trim().toUpperCase(Locale.ROOT);
            try {
                BookingStatus parsed = BookingStatus.valueOf(normalized);
                where.add("b.status = ?");
                args.add(parsed.name());
            } catch (IllegalArgumentException ex) {
                throw new InvalidQueryParameterException(
                    "status",
                    "Unsupported booking status '%s'. Expected CONFIRMED.".formatted(rawStatus)
                );
            }
        }

        LocalDate fromDate = parseOptionalDate(rawFromDate, "fromDate");
        LocalDate toDate = parseOptionalDate(rawToDate, "toDate");
        if (fromDate != null && toDate != null && fromDate.isAfter(toDate)) {
            throw new InvalidQueryParameterException(
                "fromDate",
                "fromDate must not be after toDate."
            );
        }
        if (fromDate != null) {
            Instant start = fromDate.atStartOfDay(CinemaTime.BUSINESS_ZONE).toInstant();
            where.add("b.created_at >= ?");
            args.add(Timestamp.from(start));
        }
        if (toDate != null) {
            Instant endExclusive = toDate.plusDays(1).atStartOfDay(CinemaTime.BUSINESS_ZONE).toInstant();
            where.add("b.created_at < ?");
            args.add(Timestamp.from(endExclusive));
        }

        String whereClause = where.isEmpty() ? "" : " WHERE " + String.join(" AND ", where);
        String countSql = "SELECT COUNT(*) FROM bookings b JOIN showtimes s ON s.id = b.showtime_id" + whereClause;
        Long total = jdbcTemplate.queryForObject(countSql, Long.class, args.toArray());
        long totalElements = total != null ? total : 0L;
        int totalPages = totalElements == 0 ? 0 : (int) Math.ceil((double) totalElements / size);

        List<Object> pageArgs = new ArrayList<>(args);
        pageArgs.add(size);
        pageArgs.add((long) page * size);

        String pageSql = SUMMARY_SELECT_SQL
            + whereClause
            + " ORDER BY b.created_at DESC, b.public_id DESC LIMIT ? OFFSET ?";

        List<AdminBookingSummaryResponse> rows = jdbcTemplate.query(
            pageSql,
            (rs, rowNum) -> mapSummary(rs),
            pageArgs.toArray()
        );

        return new AdminBookingListResponse(
            rows,
            page,
            size,
            totalElements,
            totalPages,
            page + 1 < totalPages,
            page > 0 && totalPages > 0
        );
    }

    public AdminBookingDetailResponse getBooking(String bookingPublicId) {
        String trimmed = bookingPublicId != null ? bookingPublicId.trim() : "";
        if (trimmed.isEmpty()) {
            throw new ResourceNotFoundException("Booking was not found.");
        }

        List<DetailRow> found = jdbcTemplate.query(
            DETAIL_SELECT_SQL,
            (rs, rowNum) -> {
                long internalId = rs.getLong("internal_id");
                Instant startsAt = rs.getTimestamp("showtime_starts_at").toInstant();
                ZonedDateTime ist = CinemaTime.toBusinessDateTime(startsAt, CinemaTime.BUSINESS_ZONE);
                String rawFormat = rs.getString("screening_format");
                String displayFormat = formatDisplayLabel(rawFormat);
                int subtotal = rs.getInt("ticket_subtotal_inr");
                return new DetailRow(
                    internalId,
                    new AdminBookingDetailResponse(
                        rs.getString("booking_id"),
                        rs.getTimestamp("created_at").toInstant(),
                        rs.getTimestamp("confirmed_at").toInstant(),
                        rs.getString("status"),
                        rs.getString("checkout_mode"),
                        false,
                        DEMO_BOOKING_NOTICE,
                        rs.getString("movie_public_id"),
                        rs.getString("movie_slug"),
                        rs.getString("movie_title"),
                        rs.getString("cinema_public_id"),
                        rs.getString("cinema_slug"),
                        rs.getString("cinema_name"),
                        rs.getString("auditorium_code"),
                        rs.getString("auditorium_name"),
                        rs.getString("showtime_id"),
                        startsAt,
                        ist.toLocalDate().format(IST_DATE_FMT),
                        ist.toLocalTime().format(IST_TIME_FMT),
                        CinemaTime.BUSINESS_ZONE.getId(),
                        displayFormat,
                        rs.getString("screening_language"),
                        rs.getInt("seat_count"),
                        subtotal,
                        subtotal,
                        "INR",
                        List.of()
                    )
                );
            },
            trimmed
        );

        if (found.isEmpty()) {
            throw new ResourceNotFoundException("Booking '%s' was not found.".formatted(trimmed));
        }

        DetailRow row = found.get(0);
        List<AdminBookingSeatItemResponse> seats = jdbcTemplate.query(
            DETAIL_SEATS_SQL,
            (rs, rowNum) -> new AdminBookingSeatItemResponse(
                rs.getString("seat_public_id"),
                rs.getString("seat_code"),
                rs.getString("category"),
                rs.getInt("price_inr")
            ),
            row.internalId()
        );

        AdminBookingDetailResponse d = row.detail();
        return new AdminBookingDetailResponse(
            d.bookingId(),
            d.createdAt(),
            d.confirmedAt(),
            d.status(),
            d.checkoutMode(),
            d.paymentCollected(),
            d.demoNotice(),
            d.movieId(),
            d.movieSlug(),
            d.movieTitle(),
            d.cinemaId(),
            d.cinemaSlug(),
            d.cinemaName(),
            d.auditoriumCode(),
            d.auditoriumName(),
            d.showtimeId(),
            d.showtimeStartsAt(),
            d.screeningDateIst(),
            d.screeningTimeIst(),
            d.timezone(),
            d.format(),
            d.language(),
            d.seatCount(),
            d.ticketSubtotalInr(),
            d.totalAmountInr(),
            d.currency(),
            seats
        );
    }

    private record DetailRow(long internalId, AdminBookingDetailResponse detail) {
    }

    private AdminBookingSummaryResponse mapSummary(ResultSet rs) throws SQLException {
        Instant startsAt = rs.getTimestamp("showtime_starts_at").toInstant();
        ZonedDateTime ist = CinemaTime.toBusinessDateTime(startsAt, CinemaTime.BUSINESS_ZONE);
        int subtotal = rs.getInt("ticket_subtotal_inr");
        return new AdminBookingSummaryResponse(
            rs.getString("booking_id"),
            rs.getTimestamp("created_at").toInstant(),
            rs.getTimestamp("confirmed_at").toInstant(),
            rs.getString("status"),
            rs.getString("checkout_mode"),
            false,
            rs.getString("movie_public_id"),
            rs.getString("movie_slug"),
            rs.getString("movie_title"),
            rs.getString("cinema_public_id"),
            rs.getString("cinema_slug"),
            rs.getString("cinema_name"),
            rs.getString("showtime_id"),
            startsAt,
            ist.toLocalDate().format(IST_DATE_FMT),
            ist.toLocalTime().format(IST_TIME_FMT),
            rs.getInt("seat_count"),
            subtotal,
            subtotal,
            "INR"
        );
    }

    private LocalDate parseOptionalDate(String raw, String paramName) {
        if (raw == null || raw.isBlank()) return null;
        try {
            return LocalDate.parse(raw.trim());
        } catch (DateTimeParseException ex) {
            throw new InvalidQueryParameterException(
                paramName,
                "%s must use ISO format YYYY-MM-DD.".formatted(paramName)
            );
        }
    }

    private String formatDisplayLabel(String rawFormat) {
        try {
            return ScreeningFormat.valueOf(rawFormat).getDisplayLabel();
        } catch (RuntimeException ex) {
            return rawFormat;
        }
    }
}
