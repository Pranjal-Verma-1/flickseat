package com.flickseat.hold;

public class HoldNotActiveException extends RuntimeException {

    private final HoldStatus currentStatus;

    public HoldNotActiveException(String message, HoldStatus currentStatus) {
        super(message);
        this.currentStatus = currentStatus;
    }

    public HoldStatus getCurrentStatus() {
        return currentStatus;
    }
}
