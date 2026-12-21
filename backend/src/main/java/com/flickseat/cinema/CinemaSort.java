package com.flickseat.cinema;

import com.flickseat.common.error.InvalidQueryParameterException;
import java.util.Comparator;
import java.util.Locale;

public enum CinemaSort {
    NAME_ASC("name-asc"),
    NAME_DESC("name-desc");

    private final String paramValue;

    CinemaSort(String paramValue) {
        this.paramValue = paramValue;
    }

    public String getParamValue() {
        return paramValue;
    }

    public static CinemaSort fromParam(String raw) {
        if (raw == null || raw.isBlank()) {
            return NAME_ASC;
        }
        String normalized = raw.trim().toLowerCase(Locale.ROOT).replace('_', '-');
        for (CinemaSort value : values()) {
            if (value.paramValue.equals(normalized)) {
                return value;
            }
        }
        throw new InvalidQueryParameterException(
            "sort",
            "Unsupported cinema sort '%s'. Expected one of: name-asc, name-desc.".formatted(raw)
        );
    }

    public Comparator<CinemaEntity> comparator() {
        return switch (this) {
            case NAME_ASC -> Comparator
                .comparing((CinemaEntity c) -> c.getName().toLowerCase(Locale.ROOT))
                .thenComparing(CinemaEntity::getName)
                .thenComparing(CinemaEntity::getPublicId);
            case NAME_DESC -> Comparator
                .comparing((CinemaEntity c) -> c.getName().toLowerCase(Locale.ROOT), Comparator.reverseOrder())
                .thenComparing(CinemaEntity::getName, Comparator.reverseOrder())
                .thenComparing(CinemaEntity::getPublicId);
        };
    }
}
