package com.flickseat.cinema;

import java.util.Collection;
import java.util.List;
import java.util.Optional;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;

public interface AuditoriumRepository extends JpaRepository<AuditoriumEntity, Long> {
    List<AuditoriumEntity> findByCinemaIdOrderByCodeAsc(Long cinemaId);

    List<AuditoriumEntity> findByCinemaIdInOrderByCinemaIdAscCodeAsc(Collection<Long> cinemaIds);

    Optional<AuditoriumEntity> findByCinemaIdAndCode(Long cinemaId, String code);

    @Query("SELECT a FROM AuditoriumEntity a JOIN FETCH a.cinema ORDER BY a.cinema.id ASC, a.code ASC")
    List<AuditoriumEntity> findAllWithCinemaOrderByCinemaAndCode();
}
