package com.flickseat.auth;

import org.springframework.security.core.userdetails.UserDetails;
import org.springframework.security.core.userdetails.UserDetailsService;
import org.springframework.security.core.userdetails.UsernameNotFoundException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
public class FlickSeatUserDetailsService implements UserDetailsService {

    private final UserRepository userRepository;

    public FlickSeatUserDetailsService(UserRepository userRepository) {
        this.userRepository = userRepository;
    }

    @Override
    @Transactional(readOnly = true)
    public UserDetails loadUserByUsername(String rawEmail) throws UsernameNotFoundException {
        String normalized = AuthService.normalizeEmail(rawEmail);
        return userRepository.findByEmail(normalized)
            .map(FlickSeatUserPrincipal::from)
            .orElseThrow(() -> new UsernameNotFoundException("User account not found."));
    }
}
