package com.flickseat.auth;

public record CsrfTokenResponse(
    String token,
    String headerName,
    String parameterName
) {
}
