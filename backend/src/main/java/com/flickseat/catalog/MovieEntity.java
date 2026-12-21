package com.flickseat.catalog;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.PrePersist;
import jakarta.persistence.PreUpdate;
import jakarta.persistence.Table;
import jakarta.persistence.UniqueConstraint;
import java.time.Instant;
import org.hibernate.proxy.HibernateProxy;

@Entity
@Table(
    name = "movies",
    uniqueConstraints = {
        @UniqueConstraint(name = "uq_movies_public_id", columnNames = "public_id"),
        @UniqueConstraint(name = "uq_movies_slug", columnNames = "slug")
    }
)
public class MovieEntity {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(name = "public_id", nullable = false, length = 64)
    private String publicId;

    @Column(name = "slug", nullable = false, length = 120)
    private String slug;

    @Column(name = "title", nullable = false, length = 200)
    private String title;

    @Column(name = "tagline", length = 240)
    private String tagline;

    @Column(name = "synopsis", nullable = false, columnDefinition = "text")
    private String synopsis;

    @Column(name = "expanded_synopsis", columnDefinition = "text")
    private String expandedSynopsis;

    @Column(name = "genre", nullable = false, length = 100)
    private String genre;

    @Column(name = "duration_minutes", nullable = false)
    private Integer durationMinutes;

    @Column(name = "language", nullable = false, length = 100)
    private String language;

    @Column(name = "age_rating", nullable = false, length = 20)
    private String ageRating;

    @Column(name = "director", length = 160)
    private String director;

    @Column(name = "release_window", length = 120)
    private String releaseWindow;

    @Column(name = "release_label", length = 80)
    private String releaseLabel;

    @Enumerated(EnumType.STRING)
    @Column(name = "release_status", nullable = false, length = 32)
    private ReleaseStatus releaseStatus;

    @Column(name = "poster_path", nullable = false, length = 255)
    private String posterPath;

    @Column(name = "poster_alt", columnDefinition = "text")
    private String posterAlt;

    @Column(name = "supported_formats", nullable = false, length = 120)
    private String supportedFormats;

    @Column(name = "cast_members", nullable = false, length = 500)
    private String castMembers = "";

    @Column(name = "created_at", nullable = false, updatable = false, columnDefinition = "timestamptz")
    private Instant createdAt;

    @Column(name = "updated_at", nullable = false, columnDefinition = "timestamptz")
    private Instant updatedAt;

    protected MovieEntity() {
    }

    public MovieEntity(
        String publicId,
        String slug,
        String title,
        String synopsis,
        String genre,
        Integer durationMinutes,
        String language,
        String ageRating,
        ReleaseStatus releaseStatus,
        String posterPath,
        String supportedFormats
    ) {
        this.publicId = publicId;
        this.slug = slug;
        this.title = title;
        this.synopsis = synopsis;
        this.genre = genre;
        this.durationMinutes = durationMinutes;
        this.language = language;
        this.ageRating = ageRating;
        this.releaseStatus = releaseStatus;
        this.posterPath = posterPath;
        this.supportedFormats = supportedFormats;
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

    public String getSlug() {
        return slug;
    }

    public String getTitle() {
        return title;
    }

    public void setTitle(String title) {
        this.title = title;
    }

    public String getTagline() {
        return tagline;
    }

    public void setTagline(String tagline) {
        this.tagline = tagline;
    }

    public String getSynopsis() {
        return synopsis;
    }

    public void setSynopsis(String synopsis) {
        this.synopsis = synopsis;
    }

    public String getExpandedSynopsis() {
        return expandedSynopsis;
    }

    public void setExpandedSynopsis(String expandedSynopsis) {
        this.expandedSynopsis = expandedSynopsis;
    }

    public String getGenre() {
        return genre;
    }

    public void setGenre(String genre) {
        this.genre = genre;
    }

    public Integer getDurationMinutes() {
        return durationMinutes;
    }

    public void setDurationMinutes(Integer durationMinutes) {
        this.durationMinutes = durationMinutes;
    }

    public String getLanguage() {
        return language;
    }

    public void setLanguage(String language) {
        this.language = language;
    }

    public String getAgeRating() {
        return ageRating;
    }

    public void setAgeRating(String ageRating) {
        this.ageRating = ageRating;
    }

    public String getDirector() {
        return director;
    }

    public void setDirector(String director) {
        this.director = director;
    }

    public String getReleaseWindow() {
        return releaseWindow;
    }

    public void setReleaseWindow(String releaseWindow) {
        this.releaseWindow = releaseWindow;
    }

    public String getReleaseLabel() {
        return releaseLabel;
    }

    public void setReleaseLabel(String releaseLabel) {
        this.releaseLabel = releaseLabel;
    }

    public ReleaseStatus getReleaseStatus() {
        return releaseStatus;
    }

    public void setReleaseStatus(ReleaseStatus releaseStatus) {
        this.releaseStatus = releaseStatus;
    }

    public String getPosterPath() {
        return posterPath;
    }

    public void setPosterPath(String posterPath) {
        this.posterPath = posterPath;
    }

    public String getPosterAlt() {
        return posterAlt;
    }

    public void setPosterAlt(String posterAlt) {
        this.posterAlt = posterAlt;
    }

    public String getSupportedFormats() {
        return supportedFormats;
    }

    public void setSupportedFormats(String supportedFormats) {
        this.supportedFormats = supportedFormats;
    }

    public String getCastMembers() {
        return castMembers;
    }

    public void setCastMembers(String castMembers) {
        this.castMembers = castMembers != null ? castMembers : "";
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
        MovieEntity other = (MovieEntity) o;
        return getId() != null && getId().equals(other.getId());
    }

    @Override
    public final int hashCode() {
        return this instanceof HibernateProxy proxy
            ? proxy.getHibernateLazyInitializer().getPersistentClass().hashCode()
            : getClass().hashCode();
    }
}
