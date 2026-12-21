package com.flickseat.hold;

public class HoldAlreadyConfirmedException extends RuntimeException {

    private final String bookingId;

    public HoldAlreadyConfirmedException(String message, String bookingId) {
        super(message);
        this.bookingId = bookingId;
    }

    public String getBookingId() {
        return bookingId;
    }
}
