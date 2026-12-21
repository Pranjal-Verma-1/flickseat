package com.flickseat.auth;

public enum UserRole {
    CUSTOMER,
    ADMIN;

    public String asAuthority() {
        return "ROLE_" + name();
    }
}
