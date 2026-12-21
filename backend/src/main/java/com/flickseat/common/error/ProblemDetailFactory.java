package com.flickseat.common.error;

import java.net.URI;
import java.time.Instant;
import java.util.Map;
import org.springframework.http.HttpStatus;
import org.springframework.http.ProblemDetail;

public final class ProblemDetailFactory {

    private ProblemDetailFactory() {
    }

    public static ProblemDetail create(
        HttpStatus status,
        String errorCode,
        String title,
        String detail,
        String path
    ) {
        ProblemDetail problem = ProblemDetail.forStatusAndDetail(status, detail);
        problem.setTitle(title);
        problem.setType(URI.create("https://flickseat.local/errors/" + errorCode.toLowerCase()));
        if (path != null && !path.isBlank()) {
            problem.setInstance(URI.create(path));
        }
        problem.setProperty("errorCode", errorCode);
        problem.setProperty("timestamp", Instant.now());
        return problem;
    }

    public static ProblemDetail create(
        HttpStatus status,
        String errorCode,
        String title,
        String detail,
        String path,
        Map<String, String> fieldErrors
    ) {
        ProblemDetail problem = create(status, errorCode, title, detail, path);
        problem.setProperty("errors", fieldErrors);
        return problem;
    }
}
