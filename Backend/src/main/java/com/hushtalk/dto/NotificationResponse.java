package com.hushtalk.dto;

import java.time.LocalDateTime;

public record NotificationResponse(
        Long id,
        String type,
        String title,
        String body,
        Long actorId,
        String actorUsername,
        Long resourceId,
        LocalDateTime createdAt,
        boolean read
) {
}