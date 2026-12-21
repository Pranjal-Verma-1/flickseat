package com.flickseat.auth;

import java.io.Serial;
import java.util.Collection;
import java.util.List;
import org.springframework.security.core.GrantedAuthority;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.security.core.userdetails.UserDetails;

public class FlickSeatUserPrincipal implements UserDetails {

    @Serial
    private static final long serialVersionUID = 1L;

    private final String publicId;
    private final String email;
    private final String passwordHash;
    private final UserRole role;

    public FlickSeatUserPrincipal(
        String publicId,
        String email,
        String passwordHash,
        UserRole role
    ) {
        this.publicId = publicId;
        this.email = email;
        this.passwordHash = passwordHash;
        this.role = role;
    }

    public static FlickSeatUserPrincipal from(UserEntity user) {
        return new FlickSeatUserPrincipal(
            user.getPublicId(),
            user.getEmail(),
            user.getPasswordHash(),
            user.getRole()
        );
    }

    public String getPublicId() {
        return publicId;
    }

    public String getEmail() {
        return email;
    }

    public UserRole getRole() {
        return role;
    }

    @Override
    public Collection<? extends GrantedAuthority> getAuthorities() {
        return List.of(new SimpleGrantedAuthority(role.asAuthority()));
    }

    @Override
    public String getPassword() {
        return passwordHash;
    }

    @Override
    public String getUsername() {
        return email;
    }

    @Override
    public String toString() {
        return "FlickSeatUserPrincipal{publicId='" + publicId + "', role=" + role + "}";
    }
}
