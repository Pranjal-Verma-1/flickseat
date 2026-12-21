package com.flickseat.showtime;

import com.flickseat.catalog.MovieEntity;
import com.flickseat.cinema.AuditoriumEntity;
import com.flickseat.cinema.CinemaEntity;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.FetchType;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.JoinColumn;
import jakarta.persistence.ManyToOne;
import jakarta.persistence.PrePersist;
import jakarta.persistence.PreUpdate;
import jakarta.persistence.Table;
import jakarta.persistence.UniqueConstraint;
import java.time.Instant;
import org.hibernate.proxy.HibernateProxy;

@Entity
@Table(
    name = "showtimes",
    uniqueConstraints = {
        @UniqueConstraint(name = "uq_showtimes_public_id", columnNames = "public_id")
    }
)
public class ShowtimeEntity {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(name = "public_id", nullable = false, length = 120)
    private String publicId;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "movie_id", nullable = false)
    private MovieEntity movie;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "cinema_id", nullable = false)
    private CinemaEntity cinema;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "auditorium_id", nullable = false)
    private AuditoriumEntity auditorium;

    @Column(name = "starts_at", nullable = false, columnDefinition = "timestamptz")
    private Instant startsAt;

    @Column(name = "ends_at", nullable = false, columnDefinition = "timestamptz")
    private Instant endsAt;

    @Enumerated(EnumType.STRING)
    @Column(name = "format", nullable = false, length = 24)
    private ScreeningFormat format;

    @Column(name = "language", nullable = false, length = 100)
    private String language;

    @Column(name = "base_price_inr", nullable = false)
    private Integer basePriceInr;

    @Enumerated(EnumType.STRING)
    @Column(name = "availability_status", nullable = false, length = 24)
    private ShowtimeAvailability availabilityStatus;

    @Column(name = "created_at", nullable = false, updatable = false, columnDefinition = "timestamptz")
    private Instant createdAt;

    @Column(name = "updated_at", nullable = false, columnDefinition = "timestamptz")
    private Instant updatedAt;

    protected ShowtimeEntity() {
    }

    public ShowtimeEntity(
        String publicId,
        MovieEntity movie,
        CinemaEntity cinema,
        AuditoriumEntity auditorium,
        Instant startsAt,
        Instant endsAt,
        ScreeningFormat format,
        String language,
        Integer basePriceInr,
        ShowtimeAvailability availabilityStatus
    ) {
        this.publicId = publicId;
        this.movie = movie;
        this.cinema = cinema;
        this.auditorium = auditorium;
        this.startsAt = startsAt;
        this.endsAt = endsAt;
        this.format = format;
        this.language = language;
        this.basePriceInr = basePriceInr;
        this.availabilityStatus = availabilityStatus;
    }

    @PrePersist
    void onCreate() {
        Instant now = Instant.now();
        if (this.createdAt == null) {
            this.createdAt = now;
        }
        this.updatedAt = now;
    }

    @PreUpdate
    void onUpdate() {
        this.updatedAt = Instant.now();
    }

    public Long getId() {
        return id;
    }

    public String getPublicId() {
        return publicId;
    }

    public MovieEntity getMovie() {
        return movie;
    }

    public CinemaEntity getCinema() {
        return cinema;
    }

    public AuditoriumEntity getAuditorium() {
        return auditorium;
    }

    public Instant getStartsAt() {
        return startsAt;
    }

    public Instant getEndsAt() {
        return endsAt;
    }

    public ScreeningFormat getFormat() {
        return format;
    }

    public String getLanguage() {
        return language;
    }

    public void setLanguage(String language) {
        this.language = language;
    }

    public Integer getBasePriceInr() {
        return basePriceInr;
    }

    public ShowtimeAvailability getAvailabilityStatus() {
        return availabilityStatus;
    }

    public Instant getCreatedAt() {
        return createdAt;
    }

    public Instant getUpdatedAt() {
        return updatedAt;
    }

    @Override
    public final boolean equals(Object o) {
        if (this == o) return true;
        if (o == null) return false;
        Class<?> oEffectiveClass = o instanceof HibernateProxy proxy
            ? proxy.getHibernateLazyInitializer().getPersistentClass()
            : o.getClass();
        Class<?> thisEffectiveClass = this instanceof HibernateProxy proxy
            ? proxy.getHibernateLazyInitializer().getPersistentClass()
            : this.getClass();
        if (thisEffectiveClass != oEffectiveClass) return false;
        ShowtimeEntity other = (ShowtimeEntity) o;
        return getId() != null && getId().equals(other.getId());
    }

    @Override
    public final int hashCode() {
        return this instanceof HibernateProxy proxy
            ? proxy.getHibernateLazyInitializer().getPersistentClass().hashCode()
            : getClass().hashCode();
    }
}
