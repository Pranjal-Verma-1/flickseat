package com.flickseat.cinema;

import java.util.Optional;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.JpaSpecificationExecutor;

public interface CinemaRepository extends JpaRepository<CinemaEntity, Long>, JpaSpecificationExecutor<CinemaEntity> {
    Optional<CinemaEntity> findBySlug(String slug);

    Optional<CinemaEntity> findByPublicId(String publicId);

    boolean existsBySlugIgnoreCase(String slug);

    boolean existsByShortCodeIgnoreCase(String shortCode);
}
