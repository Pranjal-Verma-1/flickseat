package com.flickseat.cinema;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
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
    name = "cinemas",
    uniqueConstraints = {
        @UniqueConstraint(name = "uq_cinemas_public_id", columnNames = "public_id"),
        @UniqueConstraint(name = "uq_cinemas_slug", columnNames = "slug")
    }
)
public class CinemaEntity {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(name = "public_id", nullable = false, length = 64)
    private String publicId;

    @Column(name = "slug", nullable = false, length = 120)
    private String slug;

    @Column(name = "name", nullable = false, length = 200)
    private String name;

    @Column(name = "area", nullable = false, length = 120)
    private String area;

    @Column(name = "location", nullable = false, length = 200)
    private String location;

    @Column(name = "address", nullable = false, length = 255)
    private String address;

    @Column(name = "short_description", nullable = false, columnDefinition = "text")
    private String shortDescription;

    @Column(name = "description", nullable = false, columnDefinition = "text")
    private String description;

    @Column(name = "screen_summary", length = 160)
    private String screenSummary;

    @Column(name = "auditorium_info", length = 240)
    private String auditoriumInfo;

    @Column(name = "illustration_path", nullable = false, length = 255)
    private String illustrationPath;

    @Column(name = "illustration_alt", columnDefinition = "text")
    private String illustrationAlt;

    @Column(name = "timezone", nullable = false, length = 64)
    private String timezone = "Asia/Kolkata";

    @Column(name = "short_code", nullable = false, length = 32)
    private String shortCode = "";

    @Column(name = "amenities", nullable = false, length = 500)
    private String amenities = "";

    @Column(name = "created_at", nullable = false, updatable = false, columnDefinition = "timestamptz")
    private Instant createdAt;

    @Column(name = "updated_at", nullable = false, columnDefinition = "timestamptz")
    private Instant updatedAt;

    protected CinemaEntity() {
    }

    public CinemaEntity(
        String publicId,
        String slug,
        String name,
        String area,
        String location,
        String address,
        String shortDescription,
        String description,
        String illustrationPath
    ) {
        this.publicId = publicId;
        this.slug = slug;
        this.name = name;
        this.area = area;
        this.location = location;
        this.address = address;
        this.shortDescription = shortDescription;
        this.description = description;
        this.illustrationPath = illustrationPath;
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

    public String getName() {
        return name;
    }

    public void setName(String name) {
        this.name = name;
    }

    public String getArea() {
        return area;
    }

    public void setArea(String area) {
        this.area = area;
    }

    public String getLocation() {
        return location;
    }

    public void setLocation(String location) {
        this.location = location;
    }

    public String getAddress() {
        return address;
    }

    public void setAddress(String address) {
        this.address = address;
    }

    public String getShortDescription() {
        return shortDescription;
    }

    public void setShortDescription(String shortDescription) {
        this.shortDescription = shortDescription;
    }

    public String getDescription() {
        return description;
    }

    public void setDescription(String description) {
        this.description = description;
    }

    public String getScreenSummary() {
        return screenSummary;
    }

    public void setScreenSummary(String screenSummary) {
        this.screenSummary = screenSummary;
    }

    public String getAuditoriumInfo() {
        return auditoriumInfo;
    }

    public void setAuditoriumInfo(String auditoriumInfo) {
        this.auditoriumInfo = auditoriumInfo;
    }

    public String getIllustrationPath() {
        return illustrationPath;
    }

    public void setIllustrationPath(String illustrationPath) {
        this.illustrationPath = illustrationPath;
    }

    public String getIllustrationAlt() {
        return illustrationAlt;
    }

    public void setIllustrationAlt(String illustrationAlt) {
        this.illustrationAlt = illustrationAlt;
    }

    public String getTimezone() {
        return timezone;
    }

    public void setTimezone(String timezone) {
        this.timezone = timezone;
    }

    public String getShortCode() {
        return shortCode;
    }

    public void setShortCode(String shortCode) {
        this.shortCode = shortCode != null ? shortCode : "";
    }

    public String getAmenities() {
        return amenities;
    }

    public void setAmenities(String amenities) {
        this.amenities = amenities != null ? amenities : "";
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
        CinemaEntity other = (CinemaEntity) o;
        return getId() != null && getId().equals(other.getId());
    }

    @Override
    public final int hashCode() {
        return this instanceof HibernateProxy proxy
            ? proxy.getHibernateLazyInitializer().getPersistentClass().hashCode()
            : getClass().hashCode();
    }
}
