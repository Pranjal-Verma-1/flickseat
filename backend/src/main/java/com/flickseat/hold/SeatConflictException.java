package com.flickseat.hold;

import java.util.List;

public class SeatConflictException extends RuntimeException {

    private final List<HoldDtos.ConflictingSeatDetail> conflictingSeats;

    public SeatConflictException(
        String message,
        List<HoldDtos.ConflictingSeatDetail> conflictingSeats
    ) {
        super(message);
        this.conflictingSeats = List.copyOf(conflictingSeats);
    }

    public List<HoldDtos.ConflictingSeatDetail> getConflictingSeats() {
        return conflictingSeats;
    }
}
