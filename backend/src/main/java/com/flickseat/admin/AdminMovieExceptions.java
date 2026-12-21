package com.flickseat.admin;

public final class AdminMovieExceptions {

    private AdminMovieExceptions() {
    }

    public static class DuplicateMovieSlugException extends RuntimeException {
        public DuplicateMovieSlugException(String slug) {
            super("A movie with slug '%s' already exists.".formatted(slug));
        }
    }

    public static class MovieStatusTransitionException extends RuntimeException {
        public MovieStatusTransitionException(String message) {
            super(message);
        }
    }
}
