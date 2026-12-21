package com.flickseat.catalog;

import com.flickseat.common.error.InvalidQueryParameterException;
import java.util.Comparator;
import java.util.Locale;

public enum MovieSort {
    TITLE_ASC("title-asc"),
    TITLE_DESC("title-desc"),
    RUNTIME_ASC("runtime-asc"),
    RUNTIME_DESC("runtime-desc");

    private final String paramValue;

    MovieSort(String paramValue) {
        this.paramValue = paramValue;
    }

    public String getParamValue() {
        return paramValue;
    }

    public static MovieSort fromParam(String raw) {
        if (raw == null || raw.isBlank()) {
            return TITLE_ASC;
        }
        String normalized = raw.trim().toLowerCase(Locale.ROOT).replace('_', '-');
        for (MovieSort value : values()) {
            if (value.paramValue.equals(normalized)) {
                return value;
            }
        }
        throw new InvalidQueryParameterException(
            "sort",
            "Unsupported movie sort '%s'. Expected one of: title-asc, title-desc, runtime-asc, runtime-desc."
                .formatted(raw)
        );
    }

    public Comparator<MovieEntity> comparator() {
        Comparator<MovieEntity> byTitleAsc = Comparator
            .comparing((MovieEntity m) -> m.getTitle().toLowerCase(Locale.ROOT))
            .thenComparing(MovieEntity::getTitle)
            .thenComparing(MovieEntity::getPublicId);

        return switch (this) {
            case TITLE_ASC -> byTitleAsc;
            case TITLE_DESC -> Comparator
                .comparing((MovieEntity m) -> m.getTitle().toLowerCase(Locale.ROOT), Comparator.reverseOrder())
                .thenComparing(MovieEntity::getTitle, Comparator.reverseOrder())
                .thenComparing(MovieEntity::getPublicId);
            case RUNTIME_ASC -> Comparator
                .comparing(MovieEntity::getDurationMinutes)
                .thenComparing(byTitleAsc);
            case RUNTIME_DESC -> Comparator
                .comparing(MovieEntity::getDurationMinutes, Comparator.reverseOrder())
                .thenComparing(byTitleAsc);
        };
    }
}
