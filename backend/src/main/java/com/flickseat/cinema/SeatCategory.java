package com.flickseat.cinema;

public enum SeatCategory {
    CLASSIC("Classic", 0),
    PREMIUM("Premium", 70),
    ROYAL("Royal", 150);

    private final String displayLabel;
    private final int defaultSurchargeInr;

    SeatCategory(String displayLabel, int defaultSurchargeInr) {
        this.displayLabel = displayLabel;
        this.defaultSurchargeInr = defaultSurchargeInr;
    }

    public String getDisplayLabel() {
        return displayLabel;
    }

    public int getDefaultSurchargeInr() {
        return defaultSurchargeInr;
    }
}
