package com.flickseat.config;

import org.springframework.stereotype.Controller;
import org.springframework.web.bind.annotation.GetMapping;

/**
 * Forwards React Router deep-link requests to the bundled SPA shell ({@code index.html})
 * in single-origin deployments. Never intercepts {@code /api/**} or {@code /actuator/**}.
 */
@Controller
public class SpaForwardController {

    @GetMapping({
        "/",
        "/movies",
        "/movies/{slug:[^\\.]+}",
        "/cinemas",
        "/cinemas/{slug:[^\\.]+}",
        "/how-it-works",
        "/booking/{showId:[^\\.]+}",
        "/booking/{showId:[^\\.]+}/review",
        "/booking/{showId:[^\\.]+}/confirmation/{bookingId:[^\\.]+}",
        "/login",
        "/register",
        "/my-bookings",
        "/admin",
        "/admin/movies",
        "/admin/movies/new",
        "/admin/movies/{movieId:[^\\.]+}/edit",
        "/admin/cinemas",
        "/admin/cinemas/new",
        "/admin/cinemas/{cinemaId:[^\\.]+}/edit",
        "/admin/cinemas/{cinemaId:[^\\.]+}/auditoriums",
        "/admin/cinemas/{cinemaId:[^\\.]+}/auditoriums/new",
        "/admin/cinemas/{cinemaId:[^\\.]+}/auditoriums/{code:[^\\.]+}/edit",
        "/admin/showtimes",
        "/admin/showtimes/new",
        "/admin/showtimes/{showtimeId:[^\\.]+}/edit",
        "/admin/bookings",
        "/admin/bookings/{bookingId:[^\\.]+}"
    })
    public String forwardToSpaIndex() {
        return "forward:/index.html";
    }
}
