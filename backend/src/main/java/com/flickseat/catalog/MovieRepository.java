package com.flickseat.catalog;

import java.util.Optional;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.JpaSpecificationExecutor;

public interface MovieRepository extends JpaRepository<MovieEntity, Long>, JpaSpecificationExecutor<MovieEntity> {
    Optional<MovieEntity> findBySlug(String slug);

    Optional<MovieEntity> findByPublicId(String publicId);

    boolean existsBySlugIgnoreCase(String slug);
}
