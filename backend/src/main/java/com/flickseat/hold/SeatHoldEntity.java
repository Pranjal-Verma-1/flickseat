package com.flickseat.hold;

import com.flickseat.auth.UserEntity;
import com.flickseat.showtime.ShowtimeEntity;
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
    name = "seat_holds",
    uniqueConstraints = {
        @UniqueConstraint(
            name = "uq_seat_holds_public_id",
            columnNames = "public_id"
        )
    }
)
public class SeatHoldEntity {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(name = "public_id", nullable = false, updatable = false, length = 64)
    private String publicId;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "user_id", nullable = false)
    private UserEntity user;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "showtime_id", nullable = false)
    private ShowtimeEntity showtime;

    @Enumerated(EnumType.STRING)
    @Column(name = "status", nullable = false, length = 24)
    private HoldStatus status = HoldStatus.ACTIVE;

    @Column(name = "ticket_subtotal_inr", nullable = false)
    private Integer ticketSubtotalInr;

    @Column(name = "created_at", nullable = false, updatable = false, columnDefinition = "timestamptz")
    private Instant createdAt;

    @Column(name = "expires_at", nullable = false, updatable = false, columnDefinition = "timestamptz")
    private Instant expiresAt;

    @Column(name = "released_at", columnDefinition = "timestamptz")
    private Instant releasedAt;

    @Column(name = "confirmed_at", columnDefinition = "timestamptz")
    private Instant confirmedAt;

    @Column(name = "updated_at", nullable = false, columnDefinition = "timestamptz")
    private Instant updatedAt;

    protected SeatHoldEntity() {
    }

    public SeatHoldEntity(
        String publicId,
        UserEntity user,
        ShowtimeEntity showtime,
        HoldStatus status,
        Integer ticketSubtotalInr,
        Instant createdAt,
        Instant expiresAt
    ) {
        this.publicId = publicId;
        this.user = user;
        this.showtime = showtime;
        this.status = status;
        this.ticketSubtotalInr = ticketSubtotalInr;
        this.createdAt = createdAt;
        this.expiresAt = expiresAt;
        this.updatedAt = createdAt;
    }

    @PrePersist
    void onCreate() {
        Instant fallbackNow = Instant.now();
        if (this.createdAt == null) {
            this.createdAt = fallbackNow;
        }
        if (this.updatedAt == null) {
            this.updatedAt = this.createdAt;
        }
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

    public UserEntity getUser() {
        return user;
    }

    public ShowtimeEntity getShowtime() {
        return showtime;
    }

    public HoldStatus getStatus() {
        return status;
    }

    public Integer getTicketSubtotalInr() {
        return ticketSubtotalInr;
    }

    public Instant getCreatedAt() {
        return createdAt;
    }

    public Instant getExpiresAt() {
        return expiresAt;
    }

    public Instant getReleasedAt() {
        return releasedAt;
    }

    public Instant getConfirmedAt() {
        return confirmedAt;
    }

    public Instant getUpdatedAt() {
        return updatedAt;
    }

    public void markReleased(Instant releasedAt) {
        this.status = HoldStatus.RELEASED;
        this.releasedAt = releasedAt;
        this.updatedAt = releasedAt;
    }

    public void markExpired(Instant expiredAt) {
        this.status = HoldStatus.EXPIRED;
        this.updatedAt = expiredAt;
    }

    public void markConfirmed(Instant confirmedAt) {
        this.status = HoldStatus.CONFIRMED;
        this.confirmedAt = confirmedAt;
        this.updatedAt = confirmedAt;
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
        SeatHoldEntity other = (SeatHoldEntity) o;
        return getId() != null && getId().equals(other.getId());
    }

    @Override
    public final int hashCode() {
        return this instanceof HibernateProxy proxy
            ? proxy.getHibernateLazyInitializer().getPersistentClass().hashCode()
            : getClass().hashCode();
    }
}
