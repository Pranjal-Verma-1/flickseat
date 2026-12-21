package com.flickseat.hold;

import com.flickseat.auth.UserEntity;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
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
    name = "hold_idempotency_records",
    uniqueConstraints = {
        @UniqueConstraint(
            name = "uq_hold_idempotency_scope",
            columnNames = {"user_id", "operation", "idempotency_key"}
        )
    }
)
public class HoldIdempotencyRecordEntity {

    public static final String OPERATION_CREATE_HOLD = "CREATE_HOLD";

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "user_id", nullable = false)
    private UserEntity user;

    @Column(name = "operation", nullable = false, length = 32)
    private String operation;

    @Column(name = "idempotency_key", nullable = false, length = 128)
    private String idempotencyKey;

    @Column(name = "showtime_public_id", nullable = false, length = 120)
    private String showtimePublicId;

    @Column(name = "request_hash", nullable = false, length = 64)
    private String requestHash;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "hold_id", nullable = false)
    private SeatHoldEntity hold;

    @Column(name = "created_at", nullable = false, updatable = false, columnDefinition = "timestamptz")
    private Instant createdAt;

    @Column(name = "expires_at", nullable = false, updatable = false, columnDefinition = "timestamptz")
    private Instant expiresAt;

    protected HoldIdempotencyRecordEntity() {
    }

    public HoldIdempotencyRecordEntity(
        UserEntity user,
        String operation,
        String idempotencyKey,
        String showtimePublicId,
        String requestHash,
        SeatHoldEntity hold,
        Instant createdAt,
        Instant expiresAt
    ) {
        this.user = user;
        this.operation = operation;
        this.idempotencyKey = idempotencyKey;
        this.showtimePublicId = showtimePublicId;
        this.requestHash = requestHash;
        this.hold = hold;
        this.createdAt = createdAt;
        this.expiresAt = expiresAt;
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

    public UserEntity getUser() {
        return user;
    }

    public String getOperation() {
        return operation;
    }

    public String getIdempotencyKey() {
        return idempotencyKey;
    }

    public String getShowtimePublicId() {
        return showtimePublicId;
    }

    public String getRequestHash() {
        return requestHash;
    }

    public SeatHoldEntity getHold() {
        return hold;
    }

    public Instant getCreatedAt() {
        return createdAt;
    }

    public Instant getExpiresAt() {
        return expiresAt;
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
        HoldIdempotencyRecordEntity other = (HoldIdempotencyRecordEntity) o;
        return getId() != null && getId().equals(other.getId());
    }

    @Override
    public final int hashCode() {
        return this instanceof HibernateProxy proxy
            ? proxy.getHibernateLazyInitializer().getPersistentClass().hashCode()
            : getClass().hashCode();
    }
}
