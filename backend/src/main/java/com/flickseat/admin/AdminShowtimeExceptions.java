package com.flickseat.admin;

public final class AdminShowtimeExceptions {

    private AdminShowtimeExceptions() {
    }

    public static class ShowtimeScheduleConflictException extends RuntimeException {
        public ShowtimeScheduleConflictException(String message) {
            super(message);
        }
    }
}
