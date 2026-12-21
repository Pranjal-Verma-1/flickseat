package com.flickseat.admin;

import java.time.Instant;

public final class AdminDtos {

    private AdminDtos() {
    }

    public record AdminOverviewResponse(
        long totalMovies,
        long nowShowingMovies,
        long comingSoonMovies,
        long totalCinemas,
        long totalAuditoriums,
        long upcomingScreenings,
        long totalConfirmedDemoBookings,
        long totalBookedSeats,
        long totalDemoTicketSubtotalInr,
        String currency,
        String checkoutMode,
        boolean paymentCollected,
        String revenueDisclaimer,
        Instant generatedAt,
        String timezone
    ) {
    }
}
