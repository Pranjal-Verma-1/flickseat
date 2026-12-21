package com.flickseat.common.time;

import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneId;
import java.time.ZonedDateTime;

public final class CinemaTime {

    public static final ZoneId BUSINESS_ZONE = ZoneId.of("Asia/Kolkata");

    private CinemaTime() {
    }

    public static LocalDate toBusinessDate(Instant utcInstant, ZoneId businessZone) {
        return ZonedDateTime.ofInstant(utcInstant, businessZone).toLocalDate();
    }

    public static ZonedDateTime toBusinessDateTime(Instant utcInstant, ZoneId businessZone) {
        return ZonedDateTime.ofInstant(utcInstant, businessZone);
    }
}
