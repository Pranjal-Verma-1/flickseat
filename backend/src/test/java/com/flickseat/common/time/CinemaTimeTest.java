package com.flickseat.common.time;

import static org.assertj.core.api.Assertions.assertThat;

import java.time.Instant;
import java.time.LocalDate;
import org.junit.jupiter.api.Test;

class CinemaTimeTest {

    @Test
    void derivesIstBusinessDateAcrossUtcMidnightBoundary() {
        // 2026-12-09T18:29:00Z is 2026-12-09 23:59 IST
        Instant beforeIstMidnight = Instant.parse("2026-12-09T18:29:00Z");
        assertThat(CinemaTime.toBusinessDate(beforeIstMidnight, CinemaTime.BUSINESS_ZONE))
            .isEqualTo(LocalDate.of(2026, 12, 9));

        // 2026-12-09T18:31:00Z is 2026-12-10 00:01 IST
        Instant afterIstMidnight = Instant.parse("2026-12-09T18:31:00Z");
        assertThat(CinemaTime.toBusinessDate(afterIstMidnight, CinemaTime.BUSINESS_ZONE))
            .isEqualTo(LocalDate.of(2026, 12, 10));
    }
}
