package com.flickseat.catalog;

import com.flickseat.common.error.InvalidQueryParameterException;
import java.util.Locale;

public enum ReleaseStatus {
    NOW_SHOWING("now-showing"),
    COMING_SOON("coming-soon");

    private final String apiValue;

    ReleaseStatus(String apiValue) {
        this.apiValue = apiValue;
    }

    public String getApiValue() {
        return apiValue;
    }

    public static ReleaseStatus fromParam(String raw) {
        String normalized = raw.trim().toUpperCase(Locale.ROOT).replace('-', '_');
        for (ReleaseStatus status : values()) {
            if (status.name().equals(normalized)) {
                return status;
            }
        }
        throw new InvalidQueryParameterException(
            "status",
            "Unsupported release status '%s'. Expected one of: now-showing, coming-soon, NOW_SHOWING, COMING_SOON."
                .formatted(raw)
        );
    }
}
