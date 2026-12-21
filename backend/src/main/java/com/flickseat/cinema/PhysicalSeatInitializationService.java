package com.flickseat.cinema;

import java.util.ArrayList;
import java.util.List;
import java.util.Locale;
import java.util.regex.Pattern;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * Deterministically materializes physical seats into {@code auditorium_seats} for any auditorium
 * geometry, matching FlickSeat's auditorium tiers (CLASSIC, PREMIUM, ROYAL) and accessible seats.
 * Uses PostgreSQL {@code ON CONFLICT DO NOTHING} so existing seat identities and coordinates are
 * never overwritten across repeated runs or concurrent startups.
 */
@Service
public class PhysicalSeatInitializationService {

    private static final Pattern NON_ALPHANUMERIC = Pattern.compile("[^a-z0-9]+");

    private final AuditoriumRepository auditoriumRepository;
    private final AuditoriumSeatRepository auditoriumSeatRepository;
    private final JdbcTemplate jdbcTemplate;

    public PhysicalSeatInitializationService(
        AuditoriumRepository auditoriumRepository,
        AuditoriumSeatRepository auditoriumSeatRepository,
        JdbcTemplate jdbcTemplate
    ) {
        this.auditoriumRepository = auditoriumRepository;
        this.auditoriumSeatRepository = auditoriumSeatRepository;
        this.jdbcTemplate = jdbcTemplate;
    }

    @Transactional
    public int ensurePhysicalSeatsForAllAuditoriums() {
        List<AuditoriumEntity> auditoriums = auditoriumRepository.findAllWithCinemaOrderByCinemaAndCode();
        int totalInserted = 0;
        for (AuditoriumEntity auditorium : auditoriums) {
            totalInserted += ensurePhysicalSeatsForAuditorium(auditorium);
        }
        return totalInserted;
    }

    @Transactional
    public int ensurePhysicalSeatsForAuditorium(Long auditoriumId) {
        AuditoriumEntity auditorium = auditoriumRepository.findById(auditoriumId)
            .orElseThrow(() -> new IllegalArgumentException("Auditorium id %d not found.".formatted(auditoriumId)));
        // Initialize lazy cinema association within transaction
        auditorium.getCinema().getPublicId();
        return ensurePhysicalSeatsForAuditorium(auditorium);
    }

    @Transactional
    public int ensurePhysicalSeatsForAuditorium(AuditoriumEntity auditorium) {
        int totalRows = auditorium.getTotalRows();
        int seatsPerRow = auditorium.getSeatsPerRow();
        if (totalRows <= 0 || seatsPerRow <= 0) {
            throw new IllegalStateException(
                "Invalid auditorium dimensions %dx%d for %s".formatted(totalRows, seatsPerRow, auditorium.getCode())
            );
        }

        CinemaEntity cinema = auditorium.getCinema();
        String cinemaKey = cinema.getShortCode() != null && !cinema.getShortCode().isBlank()
            ? cinema.getShortCode()
            : cinema.getPublicId();
        String cinemaToken = sanitizeToken(cinemaKey);
        String auditoriumToken = sanitizeToken(auditorium.getCode());

        CategoryBands bands = resolveCategoryBands(totalRows);
        List<SeatSeedRow> rowsToInsert = new ArrayList<>(totalRows * seatsPerRow);

        for (int rowIndex = 0; rowIndex < totalRows; rowIndex++) {
            String rowLabel = resolveRowLabel(rowIndex);
            SeatCategory category = resolveRowCategory(rowIndex, bands);
            int surchargeInr = category.getDefaultSurchargeInr();

            for (int seatNumber = 1; seatNumber <= seatsPerRow; seatNumber++) {
                String seatCode = rowLabel + seatNumber;
                boolean accessible = isAccessibleSpot(rowIndex, seatNumber, seatsPerRow);
                String publicId = buildPublicSeatId(cinemaToken, auditoriumToken, seatCode);
                rowsToInsert.add(new SeatSeedRow(
                    publicId,
                    auditorium.getId(),
                    seatCode,
                    rowLabel,
                    rowIndex,
                    seatNumber,
                    category.name(),
                    surchargeInr,
                    accessible
                ));
            }
        }

        int inserted = batchInsertIgnoreConflicts(rowsToInsert);
        long activeCount = auditoriumSeatRepository.countByAuditoriumIdAndActiveTrue(auditorium.getId());
        long expectedCount = (long) totalRows * seatsPerRow;
        if (activeCount != expectedCount) {
            throw new IllegalStateException(
                "Physical seat count mismatch for auditorium %s: expected %d active seats, found %d."
                    .formatted(auditorium.getCode(), expectedCount, activeCount)
            );
        }
        return inserted;
    }

    private int batchInsertIgnoreConflicts(List<SeatSeedRow> rows) {
        String sql = """
            INSERT INTO auditorium_seats (
                public_id, auditorium_id, seat_code, row_label, row_index, seat_number,
                category, price_surcharge_inr, is_accessible, is_active
            )
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, TRUE)
            ON CONFLICT (auditorium_id, row_label, seat_number) DO NOTHING
            """;

        int[][] counts = jdbcTemplate.batchUpdate(sql, rows, 150, (ps, row) -> {
            ps.setString(1, row.publicId());
            ps.setLong(2, row.auditoriumId());
            ps.setString(3, row.seatCode());
            ps.setString(4, row.rowLabel());
            ps.setInt(5, row.rowIndex());
            ps.setInt(6, row.seatNumber());
            ps.setString(7, row.category());
            ps.setInt(8, row.surchargeInr());
            ps.setBoolean(9, row.accessible());
        });

        int inserted = 0;
        for (int[] batch : counts) {
            for (int affected : batch) {
                if (affected > 0) {
                    inserted += affected;
                }
            }
        }
        return inserted;
    }

    private CategoryBands resolveCategoryBands(int totalRows) {
        // Preserve exact physical tier distributions from FlickSeat's approved cinema geometries
        return switch (totalRows) {
            case 8 -> new CategoryBands(3, 3); // A-C Classic, D-F Premium, G-H Royal (Grand Lumiere)
            case 9 -> new CategoryBands(3, 4); // A-C Classic, D-G Premium, H-I Royal (Metro Picture House)
            case 7 -> new CategoryBands(2, 3); // A-B Classic, C-E Premium, F-G Royal (Arcade Screening Room)
            default -> {
                if (totalRows == 1) {
                    yield new CategoryBands(1, 0);
                }
                if (totalRows == 2) {
                    yield new CategoryBands(1, 1);
                }
                int classic = Math.max(1, (int) Math.floor(totalRows * 0.35));
                int premium = Math.max(1, (int) Math.ceil((totalRows - classic) / 2.0));
                if (classic + premium >= totalRows) {
                    premium = Math.max(0, totalRows - classic - 1);
                }
                yield new CategoryBands(classic, premium);
            }
        };
    }

    private SeatCategory resolveRowCategory(int rowIndex, CategoryBands bands) {
        if (rowIndex < bands.classicRows()) {
            return SeatCategory.CLASSIC;
        }
        if (rowIndex < bands.classicRows() + bands.premiumRows()) {
            return SeatCategory.PREMIUM;
        }
        return SeatCategory.ROYAL;
    }

    private boolean isAccessibleSpot(int rowIndex, int seatNumber, int seatsPerRow) {
        if (rowIndex != 0) {
            return false;
        }
        return seatNumber == 1 || (seatsPerRow > 1 && seatNumber == seatsPerRow);
    }

    private String resolveRowLabel(int rowIndex) {
        if (rowIndex >= 0 && rowIndex < 26) {
            return String.valueOf((char) ('A' + rowIndex));
        }
        return "R" + (rowIndex + 1);
    }

    private String sanitizeToken(String raw) {
        String lowered = raw.trim().toLowerCase(Locale.ROOT);
        String collapsed = NON_ALPHANUMERIC.matcher(lowered).replaceAll("-");
        String trimmed = collapsed.replaceAll("^-+|-+$", "");
        return trimmed.isEmpty() ? "hall" : trimmed;
    }

    private String buildPublicSeatId(String cinemaToken, String auditoriumToken, String seatCode) {
        String candidate = "seat-%s-%s-%s".formatted(
            cinemaToken,
            auditoriumToken,
            seatCode.toLowerCase(Locale.ROOT)
        );
        return candidate.length() <= 80 ? candidate : candidate.substring(0, 80);
    }

    private record CategoryBands(int classicRows, int premiumRows) {
    }

    private record SeatSeedRow(
        String publicId,
        Long auditoriumId,
        String seatCode,
        String rowLabel,
        int rowIndex,
        int seatNumber,
        String category,
        int surchargeInr,
        boolean accessible
    ) {
    }
}
