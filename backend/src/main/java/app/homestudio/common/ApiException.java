package app.homestudio.common;

import org.springframework.http.HttpStatus;

import java.util.List;

public class ApiException extends RuntimeException {
    private final HttpStatus status;
    private final List<ValidationIssue> issues;
    private final Integer currentRevision;

    public ApiException(HttpStatus status, String message) {
        this(status, message, null, null);
    }

    public ApiException(HttpStatus status, String message, List<ValidationIssue> issues) {
        this(status, message, issues, null);
    }

    public ApiException(HttpStatus status, String message, List<ValidationIssue> issues, Integer currentRevision) {
        super(message);
        this.status = status;
        this.issues = issues;
        this.currentRevision = currentRevision;
    }

    public HttpStatus getStatus() {
        return status;
    }

    public List<ValidationIssue> getIssues() {
        return issues;
    }

    public Integer getCurrentRevision() {
        return currentRevision;
    }

    public record ValidationIssue(String path, String message) {}
}
