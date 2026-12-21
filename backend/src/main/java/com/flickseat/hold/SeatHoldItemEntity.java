package com.flickseat.hold;

import com.flickseat.cinema.SeatCategory;
import com.flickseat.inventory.ShowtimeSeatInventoryEntity;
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
import jakarta.persistence.Table;
import jakarta.persistence.UniqueConstraint;
import java.time.Instant;
import org.hibernate.proxy.HibernateProxy;

@Entity
@Table(
    name = "seat_hold_items",
    uniqueConstraints = {
        @UniqueConstraint(
            name = "uq_seat_hold_items_hold_inv",
            columnNames = {"hold_id", "showtime_seat_inventory_id"}
        )
    }
)
public class SeatHoldItemEntity {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "hold_id", nullable = false)
    private SeatHoldEntity hold;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "showtime_id", nullable = false)
    private ShowtimeEntity showtime;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "showtime_seat_inventory_id", nullable = false)
    private ShowtimeSeatInventoryEntity inventory;

    @Column(name = "seat_public_id", nullable = false, length = 80)
    private String seatPublicId;

    @Column(name = "seat_code", nullable = false, length = 16)
    private String seatCode;

    @Enumerated(EnumType.STRING)
    @Column(name = "category", nullable = false, length = 24)
    private SeatCategory category;

    @Column(name = "price_inr", nullable = false)
    private Integer priceInr;

    @Column(name = "created_at", nullable = false, updatable = false, columnDefinition = "timestamptz")
    private Instant createdAt;

    protected SeatHoldItemEntity() {
    }

    public SeatHoldItemEntity(
        SeatHoldEntity hold,
        ShowtimeEntity showtime,
        ShowtimeSeatInventoryEntity inventory,
        String seatPublicId,
        String seatCode,
        SeatCategory category,
        Integer priceInr,
        Instant createdAt
    ) {
        this.hold = hold;
        this.showtime = showtime;
        this.inventory = inventory;
        this.seatPublicId = seatPublicId;
        this.seatCode = seatCode;
        this.category = category;
        this.priceInr = priceInr;
        this.createdAt = createdAt;
    }

    @PrePersist
    void onCreate() {
        if (this.createdAt == null) {
            this.createdAt = Instant.now();
        }
    }

    public Long getId() {
        return id;
    }

    public SeatHoldEntity getHold() {
        return hold;
    }

    public ShowtimeEntity getShowtime() {
        return showtime;
    }

    public ShowtimeSeatInventoryEntity getInventory() {
        return inventory;
    }

    public String getSeatPublicId() {
        return seatPublicId;
    }

    public String getSeatCode() {
        return seatCode;
    }

    public SeatCategory getCategory() {
        return category;
    }

    public Integer getPriceInr() {
        return priceInr;
    }

    public Instant getCreatedAt() {
        return createdAt;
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
        SeatHoldItemEntity other = (SeatHoldItemEntity) o;
        return getId() != null && getId().equals(other.getId());
    }

    @Override
    public final int hashCode() {
        return this instanceof HibernateProxy proxy
            ? proxy.getHibernateLazyInitializer().getPersistentClass().hashCode()
            : getClass().hashCode();
    }
}
