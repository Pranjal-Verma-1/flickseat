package com.flickseat.cinema;

import java.util.Collection;
import java.util.List;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

public interface AuditoriumSeatRepository extends JpaRepository<AuditoriumSeatEntity, Long> {

    interface AuditoriumActiveSeatCountProjection {
        Long getAuditoriumId();

        long getActiveSeatCount();
    }

    List<AuditoriumSeatEntity> findByAuditoriumIdOrderByRowIndexAscSeatNumberAsc(Long auditoriumId);

    List<AuditoriumSeatEntity> findByAuditoriumIdAndActiveTrueOrderByRowIndexAscSeatNumberAsc(Long auditoriumId);

    List<AuditoriumSeatEntity> findByAuditoriumIdAndPublicIdInAndActiveTrue(
        Long auditoriumId,
        Collection<String> publicIds
    );

    long countByAuditoriumIdAndActiveTrue(Long auditoriumId);

    @Query("""
        SELECT s.auditorium.id AS auditoriumId, COUNT(s.id) AS activeSeatCount
        FROM AuditoriumSeatEntity s
        WHERE s.auditorium.id IN :auditoriumIds
          AND s.active = TRUE
        GROUP BY s.auditorium.id
        """)
    List<AuditoriumActiveSeatCountProjection> countActiveSeatsByAuditoriumIds(
        @Param("auditoriumIds") Collection<Long> auditoriumIds
    );
}
