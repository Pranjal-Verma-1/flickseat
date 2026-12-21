package com.flickseat.cinema;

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
import java.util.UUID;
import org.hibernate.proxy.HibernateProxy;

@Entity
@Table(
    name = "auditorium_seats",
    uniqueConstraints = {
        @UniqueConstraint(
            name = "uq_auditorium_seats_public_id",
            columnNames = "public_id"
        ),
        @UniqueConstraint(
            name = "uq_auditorium_seats_coords",
            columnNames = {"auditorium_id", "row_label", "seat_number"}
        ),
        @UniqueConstraint(
            name = "uq_auditorium_seats_code",
            columnNames = {"auditorium_id", "seat_code"}
        )
    }
)
public class AuditoriumSeatEntity {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(name = "public_id", nullable = false, updatable = false, length = 80)
    private String publicId;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "auditorium_id", nullable = false)
    private AuditoriumEntity auditorium;

    @Column(name = "seat_code", nullable = false, length = 16)
    private String seatCode;

    @Column(name = "row_label", nullable = false, length = 8)
    private String rowLabel;

    @Column(name = "row_index", nullable = false)
    private Integer rowIndex;

    @Column(name = "seat_number", nullable = false)
    private Integer seatNumber;

    @Enumerated(EnumType.STRING)
    @Column(name = "category", nullable = false, length = 24)
    private SeatCategory category;

    @Column(name = "price_surcharge_inr", nullable = false)
    private Integer priceSurchargeInr = 0;

    @Column(name = "is_accessible", nullable = false)
    private boolean accessible = false;

    @Column(name = "is_active", nullable = false)
    private boolean active = true;

    protected AuditoriumSeatEntity() {
    }

    public AuditoriumSeatEntity(
        AuditoriumEntity auditorium,
        String seatCode,
        String rowLabel,
        Integer rowIndex,
        Integer seatNumber,
        SeatCategory category,
        Integer priceSurchargeInr,
        boolean accessible
    ) {
        this(null, auditorium, seatCode, rowLabel, rowIndex, seatNumber, category, priceSurchargeInr, accessible);
    }

    public AuditoriumSeatEntity(
        String publicId,
        AuditoriumEntity auditorium,
        String seatCode,
        String rowLabel,
        Integer rowIndex,
        Integer seatNumber,
        SeatCategory category,
        Integer priceSurchargeInr,
        boolean accessible
    ) {
        this.publicId = publicId;
        this.auditorium = auditorium;
        this.seatCode = seatCode;
        this.rowLabel = rowLabel;
        this.rowIndex = rowIndex;
        this.seatNumber = seatNumber;
        this.category = category;
        this.priceSurchargeInr = priceSurchargeInr;
        this.accessible = accessible;
    }

    @PrePersist
    void ensurePublicId() {
        if (this.publicId == null || this.publicId.isBlank()) {
            this.publicId = "seat-" + UUID.randomUUID();
        }
    }

    public Long getId() {
        return id;
    }

    public String getPublicId() {
        return publicId;
    }

    public AuditoriumEntity getAuditorium() {
        return auditorium;
    }

    public String getSeatCode() {
        return seatCode;
    }

    public String getRowLabel() {
        return rowLabel;
    }

    public Integer getRowIndex() {
        return rowIndex;
    }

    public Integer getSeatNumber() {
        return seatNumber;
    }

    public SeatCategory getCategory() {
        return category;
    }

    public Integer getPriceSurchargeInr() {
        return priceSurchargeInr;
    }

    public boolean isAccessible() {
        return accessible;
    }

    public boolean isActive() {
        return active;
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
        AuditoriumSeatEntity other = (AuditoriumSeatEntity) o;
        return getId() != null && getId().equals(other.getId());
    }

    @Override
    public final int hashCode() {
        return this instanceof HibernateProxy proxy
            ? proxy.getHibernateLazyInitializer().getPersistentClass().hashCode()
            : getClass().hashCode();
    }
}
