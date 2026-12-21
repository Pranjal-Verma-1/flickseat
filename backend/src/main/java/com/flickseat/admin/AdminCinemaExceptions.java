package com.flickseat.admin;

public final class AdminCinemaExceptions {

    private AdminCinemaExceptions() {
    }

    public static class DuplicateCinemaSlugException extends RuntimeException {
        public DuplicateCinemaSlugException(String slug) {
            super("A cinema with slug '%s' already exists.".formatted(slug));
        }
    }

    public static class DuplicateCinemaShortCodeException extends RuntimeException {
        public DuplicateCinemaShortCodeException(String shortCode) {
            super("A cinema with shortCode '%s' already exists.".formatted(shortCode));
        }
    }

    public static class DuplicateAuditoriumCodeException extends RuntimeException {
        public DuplicateAuditoriumCodeException(String code) {
            super("An auditorium with code '%s' already exists in this cinema.".formatted(code));
        }
    }

    public static class AuditoriumFormatInUseException extends RuntimeException {
        public AuditoriumFormatInUseException(String message) {
            super(message);
        }
    }
}
