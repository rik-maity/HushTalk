package com.hushtalk.exception;

import java.util.LinkedHashMap;
import java.util.Map;

import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.RestControllerAdvice;
import org.springframework.web.server.ResponseStatusException;

@RestControllerAdvice
public class ApiExceptionHandler {

    @ExceptionHandler(ResponseStatusException.class)
    public ResponseEntity<Map<String, Object>> handleResponseStatusException(
            ResponseStatusException exception) {

        Map<String, Object> body = new LinkedHashMap<>();

        body.put("status", exception.getStatusCode().value());

        if ("USERNAME_REQUIRED".equals(exception.getReason())) {
            body.put("code", "USERNAME_REQUIRED");
        } else {
            body.put(
                    "message",
                    exception.getReason() != null
                            ? exception.getReason()
                            : "Request failed."
            );
        }

        return ResponseEntity
                .status(exception.getStatusCode())
                .body(body);
    }
}