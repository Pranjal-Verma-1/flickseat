package com.flickseat.showtime;

import java.util.List;
import java.util.Optional;
import org.springframework.data.domain.Sort;
import org.springframework.data.jpa.domain.Specification;
import org.springframework.data.jpa.repository.EntityGraph;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.JpaSpecificationExecutor;

public interface ShowtimeRepository
    extends JpaRepository<ShowtimeEntity, Long>, JpaSpecificationExecutor<ShowtimeEntity> {

    boolean existsByPublicId(String publicId);

    Optional<ShowtimeEntity> findByPublicId(String publicId);

    @EntityGraph(attributePaths = {"movie", "cinema", "auditorium"})
    Optional<ShowtimeEntity> findDetailedByPublicId(String publicId);

    @EntityGraph(attributePaths = {"movie", "cinema", "auditorium"})
    List<ShowtimeEntity> findDetailedByIdIn(List<Long> ids);

    @Override
    @EntityGraph(attributePaths = {"movie", "cinema", "auditorium"})
    List<ShowtimeEntity> findAll(Specification<ShowtimeEntity> spec, Sort sort);
}
