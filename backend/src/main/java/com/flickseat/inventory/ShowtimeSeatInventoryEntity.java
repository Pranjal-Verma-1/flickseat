package com.flickseat.inventory;

import com.flickseat.cinema.AuditoriumEntity;
import com.flickseat.cinema.AuditoriumSeatEntity;
import com.flickseat.hold.SeatHoldEntity;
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
import jakarta.persistence.Version;
import java.time.Instant;
import org.hibernate.proxy.HibernateProxy;

@Entity
@Table(
    name = "showtime_seat_inventory",
    uniqueConstraints = {
        @UniqueConstraint(
            name = "uq_ssi_showtime_seat",
            columnNames = {"showtime_id", "auditorium_seat_id"}
        )
    }
)
public class ShowtimeSeatInventoryEntity {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "showtime_id", nullable = false)
    private ShowtimeEntity showtime;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "auditorium_id", nullable = false)
    private AuditoriumEntity auditorium;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "auditorium_seat_id", nullable = false)
    private AuditoriumSeatEntity auditoriumSeat;

    @Enumerated(EnumType.STRING)
    @Column(name = "status", nullable = false, length = 24)
    private SeatInventoryStatus status = SeatInventoryStatus.AVAILABLE;

    @Column(name = "price_inr", nullable = false)
    private Integer priceInr;

    @Version
    @Column(name = "version", nullable = false)
    private Long version = 0L;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "active_hold_id")
    private SeatHoldEntity activeHold;

    @Column(name = "created_at", nullable = false, updatable = false, columnDefinition = "timestamptz")
    private Instant createdAt;

    @Column(name = "updated_at", nullable = false, columnDefinition = "timestamptz")
    private Instant updatedAt;

    protected ShowtimeSeatInventoryEntity() {
    }

    public ShowtimeSeatInventoryEntity(
        ShowtimeEntity showtime,
        AuditoriumEntity auditorium,
        AuditoriumSeatEntity auditoriumSeat,
        SeatInventoryStatus status,
        Integer priceInr
    ) {
        this.showtime = showtime;
        this.auditorium = auditorium;
        this.auditoriumSeat = auditoriumSeat;
        this.status = status;
        this.priceInr = priceInr;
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

    public ShowtimeEntity getShowtime() {
        return showtime;
    }

    public AuditoriumEntity getAuditorium() {
        return auditorium;
    }

    public AuditoriumSeatEntity getAuditoriumSeat() {
        return auditoriumSeat;
    }

    public SeatInventoryStatus getStatus() {
        return status;
    }

    public void setStatus(SeatInventoryStatus status) {
        this.status = status;
    }

    public SeatHoldEntity getActiveHold() {
        return activeHold;
    }

    public void setActiveHold(SeatHoldEntity activeHold) {
        this.activeHold = activeHold;
    }

    public Integer getPriceInr() {
        return priceInr;
    }

    public Long getVersion() {
        return version;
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
        ShowtimeSeatInventoryEntity other = (ShowtimeSeatInventoryEntity) o;
        return getId() != null && getId().equals(other.getId());
    }

    @Override
    public final int hashCode() {
        return this instanceof HibernateProxy proxy
            ? proxy.getHibernateLazyInitializer().getPersistentClass().hashCode()
            : getClass().hashCode();
    }
}
