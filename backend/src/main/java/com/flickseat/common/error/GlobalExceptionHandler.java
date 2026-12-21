package com.flickseat.common.error;

import com.flickseat.admin.AdminCinemaExceptions.AuditoriumFormatInUseException;
import com.flickseat.admin.AdminCinemaExceptions.DuplicateAuditoriumCodeException;
import com.flickseat.admin.AdminCinemaExceptions.DuplicateCinemaShortCodeException;
import com.flickseat.admin.AdminCinemaExceptions.DuplicateCinemaSlugException;
import com.flickseat.admin.AdminMovieExceptions.DuplicateMovieSlugException;
import com.flickseat.admin.AdminMovieExceptions.MovieStatusTransitionException;
import com.flickseat.admin.AdminShowtimeExceptions.ShowtimeScheduleConflictException;
import com.flickseat.auth.DuplicateEmailException;
import com.flickseat.auth.InvalidCredentialsException;
import com.flickseat.hold.ActiveHoldExistsException;
import com.flickseat.hold.HoldAlreadyConfirmedException;
import com.flickseat.hold.HoldExpiredException;
import com.flickseat.hold.HoldNotActiveException;
import com.flickseat.hold.HoldStateInconsistentException;
import com.flickseat.hold.IdempotencyKeyReusedException;
import com.flickseat.hold.InvalidIdempotencyKeyException;
import com.flickseat.hold.InvalidSeatSelectionException;
import com.flickseat.hold.ReservationContentionException;
import com.flickseat.hold.ScreeningNotBookableException;
import com.flickseat.hold.SeatConflictException;
import com.flickseat.inventory.SeatInventoryInitializationException;
import com.flickseat.inventory.SeatInventoryUnavailableException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.validation.ConstraintViolationException;
import java.util.LinkedHashMap;
import java.util.Map;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.http.HttpStatusCode;
import org.springframework.http.ProblemDetail;
import org.springframework.http.ResponseEntity;
import org.springframework.http.converter.HttpMessageNotReadableException;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.security.core.AuthenticationException;
import org.springframework.validation.FieldError;
import org.springframework.web.HttpRequestMethodNotSupportedException;
import org.springframework.web.bind.MethodArgumentNotValidException;
import org.springframework.web.bind.MissingRequestHeaderException;
import org.springframework.web.bind.ServletRequestBindingException;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.RestControllerAdvice;
import org.springframework.web.context.request.ServletWebRequest;
import org.springframework.web.context.request.WebRequest;
import org.springframework.web.method.annotation.MethodArgumentTypeMismatchException;
import org.springframework.web.servlet.NoHandlerFoundException;
import org.springframework.web.servlet.mvc.method.annotation.ResponseEntityExceptionHandler;
import org.springframework.web.servlet.resource.NoResourceFoundException;

@RestControllerAdvice
public class GlobalExceptionHandler extends ResponseEntityExceptionHandler {

    private static final Logger log = LoggerFactory.getLogger(GlobalExceptionHandler.class);

    @Override
    protected ResponseEntity<Object> handleMethodArgumentNotValid(
        MethodArgumentNotValidException ex,
        HttpHeaders headers,
        HttpStatusCode status,
        WebRequest request
    ) {
        Map<String, String> fieldErrors = new LinkedHashMap<>();
        for (FieldError fieldError : ex.getBindingResult().getFieldErrors()) {
            fieldErrors.putIfAbsent(fieldError.getField(), fieldError.getDefaultMessage());
        }

        ProblemDetail problem = ProblemDetailFactory.create(
            HttpStatus.BAD_REQUEST,
            "VALIDATION_FAILED",
            "Validation failed",
            "One or more request fields failed validation.",
            extractPath(request),
            fieldErrors
        );
        return ResponseEntity.status(HttpStatus.BAD_REQUEST).headers(headers).body(problem);
    }

    @Override
    protected ResponseEntity<Object> handleHttpMessageNotReadable(
        HttpMessageNotReadableException ex,
        HttpHeaders headers,
        HttpStatusCode status,
        WebRequest request
    ) {
        ProblemDetail problem = ProblemDetailFactory.create(
            HttpStatus.BAD_REQUEST,
            "MALFORMED_REQUEST_BODY",
            "Malformed request body",
            "Request body could not be parsed as valid JSON.",
            extractPath(request)
        );
        return ResponseEntity.status(HttpStatus.BAD_REQUEST).headers(headers).body(problem);
    }

    @Override
    protected ResponseEntity<Object> handleHttpRequestMethodNotSupported(
        HttpRequestMethodNotSupportedException ex,
        HttpHeaders headers,
        HttpStatusCode status,
        WebRequest request
    ) {
        ProblemDetail problem = ProblemDetailFactory.create(
            HttpStatus.METHOD_NOT_ALLOWED,
            "METHOD_NOT_ALLOWED",
            "Method not allowed",
            "HTTP method '%s' is not supported for this endpoint.".formatted(ex.getMethod()),
            extractPath(request)
        );
        return ResponseEntity.status(HttpStatus.METHOD_NOT_ALLOWED).headers(headers).body(problem);
    }

    @Override
    protected ResponseEntity<Object> handleNoHandlerFoundException(
        NoHandlerFoundException ex,
        HttpHeaders headers,
        HttpStatusCode status,
        WebRequest request
    ) {
        ProblemDetail problem = ProblemDetailFactory.create(
            HttpStatus.NOT_FOUND,
            "ENDPOINT_NOT_FOUND",
            "Endpoint not found",
            "No route exists for %s %s.".formatted(ex.getHttpMethod(), ex.getRequestURL()),
            extractPath(request)
        );
        return ResponseEntity.status(HttpStatus.NOT_FOUND).headers(headers).body(problem);
    }

    @Override
    protected ResponseEntity<Object> handleNoResourceFoundException(
        NoResourceFoundException ex,
        HttpHeaders headers,
        HttpStatusCode status,
        WebRequest request
    ) {
        ProblemDetail problem = ProblemDetailFactory.create(
            HttpStatus.NOT_FOUND,
            "ENDPOINT_NOT_FOUND",
            "Endpoint not found",
            "The requested resource was not found.",
            extractPath(request)
        );
        return ResponseEntity.status(HttpStatus.NOT_FOUND).headers(headers).body(problem);
    }

    @Override
    protected ResponseEntity<Object> handleServletRequestBindingException(
        ServletRequestBindingException ex,
        HttpHeaders headers,
        HttpStatusCode status,
        WebRequest request
    ) {
        if (ex instanceof MissingRequestHeaderException headerEx
            && "Idempotency-Key".equalsIgnoreCase(headerEx.getHeaderName())) {
            ProblemDetail problem = ProblemDetailFactory.create(
                HttpStatus.BAD_REQUEST,
                "INVALID_IDEMPOTENCY_KEY",
                "Missing Idempotency-Key header",
                "A non-blank Idempotency-Key header is required.",
                extractPath(request)
            );
            return ResponseEntity.status(HttpStatus.BAD_REQUEST).headers(headers).body(problem);
        }

        ProblemDetail problem = ProblemDetailFactory.create(
            HttpStatus.BAD_REQUEST,
            "VALIDATION_FAILED",
            "Missing or invalid request binding",
            ex.getMessage(),
            extractPath(request)
        );
        return ResponseEntity.status(HttpStatus.BAD_REQUEST).headers(headers).body(problem);
    }

    @ExceptionHandler(InvalidQueryParameterException.class)
    public ResponseEntity<ProblemDetail> handleInvalidQueryParameter(
        InvalidQueryParameterException ex,
        HttpServletRequest request
    ) {
        Map<String, String> fieldErrors = ex.getParameterName() != null
            ? Map.of(ex.getParameterName(), ex.getMessage())
            : Map.of();

        ProblemDetail problem = ProblemDetailFactory.create(
            HttpStatus.BAD_REQUEST,
            "INVALID_QUERY_PARAMETER",
            "Invalid query parameter",
            ex.getMessage(),
            request.getRequestURI(),
            fieldErrors
        );
        return ResponseEntity.status(HttpStatus.BAD_REQUEST).body(problem);
    }

    @ExceptionHandler(MethodArgumentTypeMismatchException.class)
    public ResponseEntity<ProblemDetail> handleTypeMismatch(
        MethodArgumentTypeMismatchException ex,
        HttpServletRequest request
    ) {
        String paramName = ex.getName();
        String message = "Invalid value for query parameter '%s'.".formatted(paramName);
        ProblemDetail problem = ProblemDetailFactory.create(
            HttpStatus.BAD_REQUEST,
            "INVALID_QUERY_PARAMETER",
            "Invalid query parameter",
            message,
            request.getRequestURI(),
            Map.of(paramName, message)
        );
        return ResponseEntity.status(HttpStatus.BAD_REQUEST).body(problem);
    }

    @ExceptionHandler(ConstraintViolationException.class)
    public ResponseEntity<ProblemDetail> handleConstraintViolation(
        ConstraintViolationException ex,
        HttpServletRequest request
    ) {
        Map<String, String> violations = new LinkedHashMap<>();
        ex.getConstraintViolations().forEach(v ->
            violations.putIfAbsent(v.getPropertyPath().toString(), v.getMessage())
        );

        ProblemDetail problem = ProblemDetailFactory.create(
            HttpStatus.BAD_REQUEST,
            "VALIDATION_FAILED",
            "Validation failed",
            "Request parameters failed validation.",
            request.getRequestURI(),
            violations
        );
        return ResponseEntity.status(HttpStatus.BAD_REQUEST).body(problem);
    }

    @ExceptionHandler(DuplicateEmailException.class)
    public ResponseEntity<ProblemDetail> handleDuplicateEmail(
        DuplicateEmailException ex,
        HttpServletRequest request
    ) {
        ProblemDetail problem = ProblemDetailFactory.create(
            HttpStatus.CONFLICT,
            "EMAIL_ALREADY_REGISTERED",
            "Email already registered",
            ex.getMessage(),
            request.getRequestURI()
        );
        return ResponseEntity.status(HttpStatus.CONFLICT).body(problem);
    }

    @ExceptionHandler(DuplicateMovieSlugException.class)
    public ResponseEntity<ProblemDetail> handleDuplicateMovieSlug(
        DuplicateMovieSlugException ex,
        HttpServletRequest request
    ) {
        ProblemDetail problem = ProblemDetailFactory.create(
            HttpStatus.CONFLICT,
            "DUPLICATE_MOVIE_SLUG",
            "Duplicate movie slug",
            ex.getMessage(),
            request.getRequestURI()
        );
        return ResponseEntity.status(HttpStatus.CONFLICT).body(problem);
    }

    @ExceptionHandler(MovieStatusTransitionException.class)
    public ResponseEntity<ProblemDetail> handleMovieStatusTransition(
        MovieStatusTransitionException ex,
        HttpServletRequest request
    ) {
        ProblemDetail problem = ProblemDetailFactory.create(
            HttpStatus.CONFLICT,
            "MOVIE_STATUS_CONFLICT",
            "Movie status transition blocked",
            ex.getMessage(),
            request.getRequestURI()
        );
        return ResponseEntity.status(HttpStatus.CONFLICT).body(problem);
    }

    @ExceptionHandler(DuplicateCinemaSlugException.class)
    public ResponseEntity<ProblemDetail> handleDuplicateCinemaSlug(
        DuplicateCinemaSlugException ex,
        HttpServletRequest request
    ) {
        return ResponseEntity.status(HttpStatus.CONFLICT).body(
            ProblemDetailFactory.create(
                HttpStatus.CONFLICT,
                "DUPLICATE_CINEMA_SLUG",
                "Duplicate cinema slug",
                ex.getMessage(),
                request.getRequestURI()
            )
        );
    }

    @ExceptionHandler(DuplicateCinemaShortCodeException.class)
    public ResponseEntity<ProblemDetail> handleDuplicateCinemaShortCode(
        DuplicateCinemaShortCodeException ex,
        HttpServletRequest request
    ) {
        return ResponseEntity.status(HttpStatus.CONFLICT).body(
            ProblemDetailFactory.create(
                HttpStatus.CONFLICT,
                "DUPLICATE_CINEMA_SHORT_CODE",
                "Duplicate cinema short code",
                ex.getMessage(),
                request.getRequestURI()
            )
        );
    }

    @ExceptionHandler(DuplicateAuditoriumCodeException.class)
    public ResponseEntity<ProblemDetail> handleDuplicateAuditoriumCode(
        DuplicateAuditoriumCodeException ex,
        HttpServletRequest request
    ) {
        return ResponseEntity.status(HttpStatus.CONFLICT).body(
            ProblemDetailFactory.create(
                HttpStatus.CONFLICT,
                "DUPLICATE_AUDITORIUM_CODE",
                "Duplicate auditorium code",
                ex.getMessage(),
                request.getRequestURI()
            )
        );
    }

    @ExceptionHandler(AuditoriumFormatInUseException.class)
    public ResponseEntity<ProblemDetail> handleAuditoriumFormatInUse(
        AuditoriumFormatInUseException ex,
        HttpServletRequest request
    ) {
        return ResponseEntity.status(HttpStatus.CONFLICT).body(
            ProblemDetailFactory.create(
                HttpStatus.CONFLICT,
                "AUDITORIUM_FORMAT_IN_USE",
                "Auditorium format in use",
                ex.getMessage(),
                request.getRequestURI()
            )
        );
    }

    @ExceptionHandler(ShowtimeScheduleConflictException.class)
    public ResponseEntity<ProblemDetail> handleShowtimeScheduleConflict(
        ShowtimeScheduleConflictException ex,
        HttpServletRequest request
    ) {
        return ResponseEntity.status(HttpStatus.CONFLICT).body(
            ProblemDetailFactory.create(
                HttpStatus.CONFLICT,
                "SHOWTIME_SCHEDULE_CONFLICT",
                "Showtime schedule conflict",
                ex.getMessage(),
                request.getRequestURI()
            )
        );
    }

    @ExceptionHandler({InvalidCredentialsException.class, AuthenticationException.class})
    public ResponseEntity<ProblemDetail> handleInvalidCredentials(
        RuntimeException ex,
        HttpServletRequest request
    ) {
        ProblemDetail problem = ProblemDetailFactory.create(
            HttpStatus.UNAUTHORIZED,
            "INVALID_CREDENTIALS",
            "Invalid credentials",
            "Invalid email or password.",
            request.getRequestURI()
        );
        return ResponseEntity.status(HttpStatus.UNAUTHORIZED).body(problem);
    }

    @ExceptionHandler(AccessDeniedException.class)
    public ResponseEntity<ProblemDetail> handleAccessDenied(
        AccessDeniedException ex,
        HttpServletRequest request
    ) {
        ProblemDetail problem = ProblemDetailFactory.create(
            HttpStatus.FORBIDDEN,
            "ACCESS_DENIED",
            "Access denied",
            "You do not have permission to perform this action.",
            request.getRequestURI()
        );
        return ResponseEntity.status(HttpStatus.FORBIDDEN).body(problem);
    }

    @ExceptionHandler(ResourceNotFoundException.class)
    public ResponseEntity<ProblemDetail> handleResourceNotFound(
        ResourceNotFoundException ex,
        HttpServletRequest request
    ) {
        ProblemDetail problem = ProblemDetailFactory.create(
            HttpStatus.NOT_FOUND,
            "RESOURCE_NOT_FOUND",
            "Resource not found",
            ex.getMessage(),
            request.getRequestURI()
        );
        return ResponseEntity.status(HttpStatus.NOT_FOUND).body(problem);
    }

    @ExceptionHandler(SeatInventoryUnavailableException.class)
    public ResponseEntity<ProblemDetail> handleSeatInventoryUnavailable(
        SeatInventoryUnavailableException ex,
        HttpServletRequest request
    ) {
        ProblemDetail problem = ProblemDetailFactory.create(
            HttpStatus.CONFLICT,
            "SEAT_INVENTORY_UNAVAILABLE",
            "Seat inventory unavailable",
            ex.getMessage(),
            request.getRequestURI()
        );
        return ResponseEntity.status(HttpStatus.CONFLICT).body(problem);
    }

    @ExceptionHandler(SeatInventoryInitializationException.class)
    public ResponseEntity<ProblemDetail> handleSeatInventoryInitialization(
        SeatInventoryInitializationException ex,
        HttpServletRequest request
    ) {
        ProblemDetail problem = ProblemDetailFactory.create(
            HttpStatus.CONFLICT,
            "SEAT_INVENTORY_INITIALIZATION_FAILED",
            "Seat inventory initialization failed",
            ex.getMessage(),
            request.getRequestURI()
        );
        return ResponseEntity.status(HttpStatus.CONFLICT).body(problem);
    }

    @ExceptionHandler(InvalidIdempotencyKeyException.class)
    public ResponseEntity<ProblemDetail> handleInvalidIdempotencyKey(
        InvalidIdempotencyKeyException ex,
        HttpServletRequest request
    ) {
        ProblemDetail problem = ProblemDetailFactory.create(
            HttpStatus.BAD_REQUEST,
            "INVALID_IDEMPOTENCY_KEY",
            "Invalid Idempotency-Key header",
            ex.getMessage(),
            request.getRequestURI()
        );
        return ResponseEntity.status(HttpStatus.BAD_REQUEST).body(problem);
    }

    @ExceptionHandler(InvalidSeatSelectionException.class)
    public ResponseEntity<ProblemDetail> handleInvalidSeatSelection(
        InvalidSeatSelectionException ex,
        HttpServletRequest request
    ) {
        ProblemDetail problem = ProblemDetailFactory.create(
            HttpStatus.BAD_REQUEST,
            "INVALID_SEAT_SELECTION",
            "Invalid seat selection",
            ex.getMessage(),
            request.getRequestURI()
        );
        return ResponseEntity.status(HttpStatus.BAD_REQUEST).body(problem);
    }

    @ExceptionHandler(ScreeningNotBookableException.class)
    public ResponseEntity<ProblemDetail> handleScreeningNotBookable(
        ScreeningNotBookableException ex,
        HttpServletRequest request
    ) {
        ProblemDetail problem = ProblemDetailFactory.create(
            HttpStatus.CONFLICT,
            "SCREENING_NOT_BOOKABLE",
            "Screening not bookable",
            ex.getMessage(),
            request.getRequestURI()
        );
        return ResponseEntity.status(HttpStatus.CONFLICT).body(problem);
    }

    @ExceptionHandler(SeatConflictException.class)
    public ResponseEntity<ProblemDetail> handleSeatConflict(
        SeatConflictException ex,
        HttpServletRequest request
    ) {
        ProblemDetail problem = ProblemDetailFactory.create(
            HttpStatus.CONFLICT,
            "SEAT_UNAVAILABLE",
            "Selected seats are unavailable",
            ex.getMessage(),
            request.getRequestURI()
        );
        problem.setProperty("conflictingSeats", ex.getConflictingSeats());
        return ResponseEntity.status(HttpStatus.CONFLICT).body(problem);
    }

    @ExceptionHandler(ActiveHoldExistsException.class)
    public ResponseEntity<ProblemDetail> handleActiveHoldExists(
        ActiveHoldExistsException ex,
        HttpServletRequest request
    ) {
        ProblemDetail problem = ProblemDetailFactory.create(
            HttpStatus.CONFLICT,
            "ACTIVE_HOLD_EXISTS",
            "Active hold already exists",
            ex.getMessage(),
            request.getRequestURI()
        );
        problem.setProperty("existingHold", ex.getExistingHold());
        return ResponseEntity.status(HttpStatus.CONFLICT).body(problem);
    }

    @ExceptionHandler(HoldExpiredException.class)
    public ResponseEntity<ProblemDetail> handleHoldExpired(
        HoldExpiredException ex,
        HttpServletRequest request
    ) {
        ProblemDetail problem = ProblemDetailFactory.create(
            HttpStatus.CONFLICT,
            "HOLD_EXPIRED",
            "Seat hold has expired",
            ex.getMessage(),
            request.getRequestURI()
        );
        return ResponseEntity.status(HttpStatus.CONFLICT).body(problem);
    }

    @ExceptionHandler(HoldAlreadyConfirmedException.class)
    public ResponseEntity<ProblemDetail> handleHoldAlreadyConfirmed(
        HoldAlreadyConfirmedException ex,
        HttpServletRequest request
    ) {
        ProblemDetail problem = ProblemDetailFactory.create(
            HttpStatus.CONFLICT,
            "HOLD_ALREADY_CONFIRMED",
            "Seat hold already confirmed",
            ex.getMessage(),
            request.getRequestURI()
        );
        if (ex.getBookingId() != null) {
            problem.setProperty("bookingId", ex.getBookingId());
        }
        return ResponseEntity.status(HttpStatus.CONFLICT).body(problem);
    }

    @ExceptionHandler(HoldNotActiveException.class)
    public ResponseEntity<ProblemDetail> handleHoldNotActive(
        HoldNotActiveException ex,
        HttpServletRequest request
    ) {
        ProblemDetail problem = ProblemDetailFactory.create(
            HttpStatus.CONFLICT,
            "HOLD_NOT_ACTIVE",
            "Seat hold is no longer active",
            ex.getMessage(),
            request.getRequestURI()
        );
        if (ex.getCurrentStatus() != null) {
            problem.setProperty("holdStatus", ex.getCurrentStatus().name());
        }
        return ResponseEntity.status(HttpStatus.CONFLICT).body(problem);
    }

    @ExceptionHandler(HoldStateInconsistentException.class)
    public ResponseEntity<ProblemDetail> handleHoldStateInconsistent(
        HoldStateInconsistentException ex,
        HttpServletRequest request
    ) {
        ProblemDetail problem = ProblemDetailFactory.create(
            HttpStatus.CONFLICT,
            "HOLD_STATE_INCONSISTENT",
            "Seat hold state mismatch",
            ex.getMessage(),
            request.getRequestURI()
        );
        return ResponseEntity.status(HttpStatus.CONFLICT).body(problem);
    }

    @ExceptionHandler(IdempotencyKeyReusedException.class)
    public ResponseEntity<ProblemDetail> handleIdempotencyKeyReused(
        IdempotencyKeyReusedException ex,
        HttpServletRequest request
    ) {
        ProblemDetail problem = ProblemDetailFactory.create(
            HttpStatus.CONFLICT,
            "IDEMPOTENCY_KEY_REUSED",
            "Idempotency key reused for a different request",
            ex.getMessage(),
            request.getRequestURI()
        );
        return ResponseEntity.status(HttpStatus.CONFLICT).body(problem);
    }

    @ExceptionHandler(ReservationContentionException.class)
    public ResponseEntity<ProblemDetail> handleReservationContention(
        ReservationContentionException ex,
        HttpServletRequest request
    ) {
        ProblemDetail problem = ProblemDetailFactory.create(
            HttpStatus.SERVICE_UNAVAILABLE,
            "RESERVATION_CONTENTION",
            "Reservation service busy",
            ex.getMessage(),
            request.getRequestURI()
        );
        return ResponseEntity.status(HttpStatus.SERVICE_UNAVAILABLE).body(problem);
    }

    @ExceptionHandler(Exception.class)
    public ResponseEntity<ProblemDetail> handleUnexpectedException(
        Exception ex,
        HttpServletRequest request
    ) {
        log.error("Unhandled exception at path {}", request.getRequestURI(), ex);
        ProblemDetail problem = ProblemDetailFactory.create(
            HttpStatus.INTERNAL_SERVER_ERROR,
            "INTERNAL_ERROR",
            "Internal server error",
            "An unexpected internal error occurred.",
            request.getRequestURI()
        );
        return ResponseEntity.status(HttpStatus.INTERNAL_SERVER_ERROR).body(problem);
    }

    private String extractPath(WebRequest request) {
        if (request instanceof ServletWebRequest servletWebRequest) {
            return servletWebRequest.getRequest().getRequestURI();
        }
        return null;
    }
}
