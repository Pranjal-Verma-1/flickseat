package com.flickseat.booking;

import com.flickseat.auth.UserEntity;
import com.flickseat.hold.SeatHoldEntity;
import com.flickseat.showtime.ScreeningFormat;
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
    name = "bookings",
    uniqueConstraints = {
        @UniqueConstraint(name = "uq_bookings_public_id", columnNames = "public_id"),
        @UniqueConstraint(name = "uq_bookings_hold_id", columnNames = "hold_id")
    }
)
public class BookingEntity {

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

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "hold_id", nullable = false)
    private SeatHoldEntity hold;

    @Enumerated(EnumType.STRING)
    @Column(name = "status", nullable = false, length = 24)
    private BookingStatus status = BookingStatus.CONFIRMED;

    @Enumerated(EnumType.STRING)
    @Column(name = "checkout_mode", nullable = false, length = 24)
    private CheckoutMode checkoutMode = CheckoutMode.DEMO;

    @Column(name = "seat_count", nullable = false)
    private Integer seatCount;

    @Column(name = "ticket_subtotal_inr", nullable = false)
    private Integer ticketSubtotalInr;

    @Column(name = "movie_public_id", nullable = false, length = 64)
    private String moviePublicId;

    @Column(name = "movie_slug", nullable = false, length = 120)
    private String movieSlug;

    @Column(name = "movie_title", nullable = false, length = 200)
    private String movieTitle;

    @Column(name = "cinema_public_id", nullable = false, length = 64)
    private String cinemaPublicId;

    @Column(name = "cinema_slug", nullable = false, length = 120)
    private String cinemaSlug;

    @Column(name = "cinema_name", nullable = false, length = 200)
    private String cinemaName;

    @Column(name = "auditorium_code", nullable = false, length = 64)
    private String auditoriumCode;

    @Column(name = "auditorium_name", nullable = false, length = 120)
    private String auditoriumName;

    @Column(name = "showtime_starts_at", nullable = false, columnDefinition = "timestamptz")
    private Instant showtimeStartsAt;

    @Enumerated(EnumType.STRING)
    @Column(name = "screening_format", nullable = false, length = 24)
    private ScreeningFormat screeningFormat;

    @Column(name = "screening_language", nullable = false, length = 100)
    private String screeningLanguage;

    @Column(name = "confirmed_at", nullable = false, updatable = false, columnDefinition = "timestamptz")
    private Instant confirmedAt;

    @Column(name = "created_at", nullable = false, updatable = false, columnDefinition = "timestamptz")
    private Instant createdAt;

    @Column(name = "updated_at", nullable = false, columnDefinition = "timestamptz")
    private Instant updatedAt;

    protected BookingEntity() {
    }

    public BookingEntity(
        String publicId,
        UserEntity user,
        ShowtimeEntity showtime,
        SeatHoldEntity hold,
        BookingStatus status,
        CheckoutMode checkoutMode,
        Integer seatCount,
        Integer ticketSubtotalInr,
        String moviePublicId,
        String movieSlug,
        String movieTitle,
        String cinemaPublicId,
        String cinemaSlug,
        String cinemaName,
        String auditoriumCode,
        String auditoriumName,
        Instant showtimeStartsAt,
        ScreeningFormat screeningFormat,
        String screeningLanguage,
        Instant confirmedAt
    ) {
        this.publicId = publicId;
        this.user = user;
        this.showtime = showtime;
        this.hold = hold;
        this.status = status;
        this.checkoutMode = checkoutMode;
        this.seatCount = seatCount;
        this.ticketSubtotalInr = ticketSubtotalInr;
        this.moviePublicId = moviePublicId;
        this.movieSlug = movieSlug;
        this.movieTitle = movieTitle;
        this.cinemaPublicId = cinemaPublicId;
        this.cinemaSlug = cinemaSlug;
        this.cinemaName = cinemaName;
        this.auditoriumCode = auditoriumCode;
        this.auditoriumName = auditoriumName;
        this.showtimeStartsAt = showtimeStartsAt;
        this.screeningFormat = screeningFormat;
        this.screeningLanguage = screeningLanguage;
        this.confirmedAt = confirmedAt;
        this.createdAt = confirmedAt;
        this.updatedAt = confirmedAt;
    }

    @PrePersist
    void onCreate() {
        Instant fallbackNow = Instant.now();
        if (this.confirmedAt == null) {
            this.confirmedAt = fallbackNow;
        }
        if (this.createdAt == null) {
            this.createdAt = this.confirmedAt;
        }
        if (this.updatedAt == null) {
            this.updatedAt = this.confirmedAt;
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

    public SeatHoldEntity getHold() {
        return hold;
    }

    public BookingStatus getStatus() {
        return status;
    }

    public CheckoutMode getCheckoutMode() {
        return checkoutMode;
    }

    public Integer getSeatCount() {
        return seatCount;
    }

    public Integer getTicketSubtotalInr() {
        return ticketSubtotalInr;
    }

    public String getMoviePublicId() {
        return moviePublicId;
    }

    public String getMovieSlug() {
        return movieSlug;
    }

    public String getMovieTitle() {
        return movieTitle;
    }

    public String getCinemaPublicId() {
        return cinemaPublicId;
    }

    public String getCinemaSlug() {
        return cinemaSlug;
    }

    public String getCinemaName() {
        return cinemaName;
    }

    public String getAuditoriumCode() {
        return auditoriumCode;
    }

    public String getAuditoriumName() {
        return auditoriumName;
    }

    public Instant getShowtimeStartsAt() {
        return showtimeStartsAt;
    }

    public ScreeningFormat getScreeningFormat() {
        return screeningFormat;
    }

    public String getScreeningLanguage() {
        return screeningLanguage;
    }

    public Instant getConfirmedAt() {
        return confirmedAt;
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
        BookingEntity other = (BookingEntity) o;
        return getId() != null && getId().equals(other.getId());
    }

    @Override
    public final int hashCode() {
        return this instanceof HibernateProxy proxy
            ? proxy.getHibernateLazyInitializer().getPersistentClass().hashCode()
            : getClass().hashCode();
    }
}
