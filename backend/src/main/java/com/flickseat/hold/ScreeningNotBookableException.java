package com.flickseat.hold;

public class ScreeningNotBookableException extends RuntimeException {

    public ScreeningNotBookableException(String message) {
        super(message);
    }
}
