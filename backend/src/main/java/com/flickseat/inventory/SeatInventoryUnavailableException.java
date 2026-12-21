package com.flickseat.inventory;

public class SeatInventoryUnavailableException extends RuntimeException {

    public SeatInventoryUnavailableException(String message) {
        super(message);
    }
}
