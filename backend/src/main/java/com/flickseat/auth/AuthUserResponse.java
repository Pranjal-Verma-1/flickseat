package com.flickseat.auth;

import java.time.Instant;

public record AuthUserResponse(
    String id,
    String email,
    UserRole role,
    Instant createdAt
) {
    public static AuthUserResponse from(UserEntity user) {
        return new AuthUserResponse(
            user.getPublicId(),
            user.getEmail(),
            user.getRole(),
            user.getCreatedAt()
        );
    }
}
