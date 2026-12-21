package com.flickseat.hold;

public class ActiveHoldExistsException extends RuntimeException {

    private final HoldDtos.ExistingActiveHoldSummary existingHold;

    public ActiveHoldExistsException(
        String message,
        HoldDtos.ExistingActiveHoldSummary existingHold
    ) {
        super(message);
        this.existingHold = existingHold;
    }

    public HoldDtos.ExistingActiveHoldSummary getExistingHold() {
        return existingHold;
    }
}
