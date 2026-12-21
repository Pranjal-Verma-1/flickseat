package com.flickseat.auth;

import java.util.Map;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

/**
 * Test-only controller verifying the `/api/v1/admin/**` ROLE_ADMIN authorization rule
 * without adding placeholder production admin endpoints in `src/main/java`.
 */
@RestController
@RequestMapping("/api/v1/admin")
public class AdminAuthorizationTestController {

    @GetMapping("/test-ping")
    public Map<String, String> ping(@AuthenticationPrincipal FlickSeatUserPrincipal principal) {
        return Map.of(
            "status", "ok",
            "scope", "admin",
            "userId", principal.getPublicId()
        );
    }
}
