package com.flickseat.showtime;

import com.fasterxml.jackson.annotation.JsonValue;
import com.flickseat.common.error.InvalidQueryParameterException;
import java.util.Locale;

public enum ScreeningFormat {
    FORMAT_70MM("70mm"),
    FORMAT_35MM("35mm"),
    IMAX("IMAX"),
    FORMAT_2D("2D");

    private final String displayLabel;

    ScreeningFormat(String displayLabel) {
        this.displayLabel = displayLabel;
    }

    @JsonValue
    public String getDisplayLabel() {
        return displayLabel;
    }

    public static ScreeningFormat fromParam(String raw) {
        String normalized = raw.trim().toUpperCase(Locale.ROOT);
        for (ScreeningFormat format : values()) {
            if (format.name().equals(normalized)
                || format.displayLabel.toUpperCase(Locale.ROOT).equals(normalized)) {
                return format;
            }
        }
        throw new InvalidQueryParameterException(
            "format",
            "Unsupported screening format '%s'. Expected one of: 70mm, 35mm, IMAX, 2D.".formatted(raw)
        );
    }
}
