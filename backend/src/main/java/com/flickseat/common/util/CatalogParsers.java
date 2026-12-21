package com.flickseat.common.util;

import com.flickseat.showtime.ScreeningFormat;
import java.util.Arrays;
import java.util.Comparator;
import java.util.List;
import java.util.Objects;

public final class CatalogParsers {

    private static final List<ScreeningFormat> CANONICAL_FORMAT_ORDER = List.of(
        ScreeningFormat.FORMAT_70MM,
        ScreeningFormat.FORMAT_35MM,
        ScreeningFormat.IMAX,
        ScreeningFormat.FORMAT_2D
    );

    private CatalogParsers() {
    }

    public static List<String> splitPipeSeparated(String raw) {
        if (raw == null || raw.isBlank()) {
            return List.of();
        }
        return Arrays.stream(raw.split("\\|"))
            .map(String::trim)
            .filter(s -> !s.isEmpty())
            .toList();
    }

    public static List<String> splitCommaFormats(String raw) {
        if (raw == null || raw.isBlank()) {
            return List.of();
        }
        return Arrays.stream(raw.split(","))
            .map(String::trim)
            .filter(s -> !s.isEmpty())
            .map(token -> {
                try {
                    return ScreeningFormat.fromParam(token).getDisplayLabel();
                } catch (RuntimeException ex) {
                    return token;
                }
            })
            .distinct()
            .toList();
    }

    public static List<String> sortFormatLabels(Iterable<String> formatLabels) {
        List<String> list = new java.util.ArrayList<>();
        for (String label : formatLabels) {
            if (label != null && !label.isBlank() && !list.contains(label)) {
                list.add(label);
            }
        }
        list.sort(Comparator.comparingInt(CatalogParsers::formatOrderIndex).thenComparing(String::compareToIgnoreCase));
        return List.copyOf(list);
    }

    public static List<ScreeningFormat> parseFormatEnums(String raw) {
        if (raw == null || raw.isBlank()) {
            return List.of();
        }
        return Arrays.stream(raw.split(","))
            .map(String::trim)
            .filter(s -> !s.isEmpty())
            .map(token -> {
                try {
                    return ScreeningFormat.fromParam(token);
                } catch (RuntimeException ex) {
                    return null;
                }
            })
            .filter(Objects::nonNull)
            .distinct()
            .toList();
    }

    private static int formatOrderIndex(String label) {
        for (int i = 0; i < CANONICAL_FORMAT_ORDER.size(); i++) {
            if (CANONICAL_FORMAT_ORDER.get(i).getDisplayLabel().equalsIgnoreCase(label)) {
                return i;
            }
        }
        return CANONICAL_FORMAT_ORDER.size();
    }
}
