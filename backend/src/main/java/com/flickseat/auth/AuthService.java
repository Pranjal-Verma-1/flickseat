package com.flickseat.auth;

import java.util.Locale;
import java.util.UUID;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.security.authentication.AuthenticationManager;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.AuthenticationException;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
public class AuthService {

    private static final Logger log = LoggerFactory.getLogger(AuthService.class);

    private final UserRepository userRepository;
    private final PasswordEncoder passwordEncoder;
    private final AuthenticationManager authenticationManager;

    public AuthService(
        UserRepository userRepository,
        PasswordEncoder passwordEncoder,
        AuthenticationManager authenticationManager
    ) {
        this.userRepository = userRepository;
        this.passwordEncoder = passwordEncoder;
        this.authenticationManager = authenticationManager;
    }

    public static String normalizeEmail(String rawEmail) {
        return rawEmail == null ? "" : rawEmail.trim().toLowerCase(Locale.ROOT);
    }

    @Transactional
    public AuthUserResponse registerCustomer(RegisterRequest request) {
        String normalizedEmail = normalizeEmail(request.email());

        if (userRepository.existsByEmail(normalizedEmail)) {
            throw new DuplicateEmailException();
        }

        // Public signup always enforces CUSTOMER regardless of client payload fields
        UserEntity user = new UserEntity(
            UUID.randomUUID().toString(),
            normalizedEmail,
            passwordEncoder.encode(request.password()),
            UserRole.CUSTOMER
        );

        try {
            UserEntity saved = userRepository.saveAndFlush(user);
            log.info("Registered customer account {}", saved.getPublicId());
            return AuthUserResponse.from(saved);
        } catch (DataIntegrityViolationException ex) {
            throw new DuplicateEmailException();
        }
    }

    public Authentication authenticate(LoginRequest request) {
        String normalizedEmail = normalizeEmail(request.email());
        try {
            Authentication auth = authenticationManager.authenticate(
                UsernamePasswordAuthenticationToken.unauthenticated(normalizedEmail, request.password())
            );
            if (auth.getPrincipal() instanceof FlickSeatUserPrincipal principal) {
                log.info("Authenticated session for account {}", principal.getPublicId());
            }
            return auth;
        } catch (AuthenticationException ex) {
            throw new InvalidCredentialsException();
        }
    }

    @Transactional(readOnly = true)
    public AuthUserResponse getCurrentUser(String publicId) {
        return userRepository.findByPublicId(publicId)
            .map(AuthUserResponse::from)
            .orElseThrow(InvalidCredentialsException::new);
    }
}
