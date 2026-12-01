package com.hushtalk.controller;

import com.hushtalk.dto.NotificationResponse;
import com.hushtalk.service.NotificationService;

import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;

import java.util.List;
import java.util.Map;

@RestController
@RequestMapping("/api/v1/notifications")
public class NotificationController {

    private final NotificationService notificationService;

    public NotificationController(
            NotificationService notificationService
    ) {
        this.notificationService = notificationService;
    }

    @GetMapping
    public List<NotificationResponse> getNotifications(
            @AuthenticationPrincipal Long userId
    ) {
        return notificationService.getNotifications(userId);
    }

    @GetMapping("/unread-count")
    public Map<String, Long> getUnreadCount(
            @AuthenticationPrincipal Long userId
    ) {
        return Map.of(
                "count",
                notificationService.getUnreadCount(userId)
        );
    }

    @PatchMapping("/{id}/read")
    public NotificationResponse markRead(
            @PathVariable Long id,
            @AuthenticationPrincipal Long userId
    ) {
        return notificationService.markRead(id, userId);
    }

    @PatchMapping("/read-all")
    public void markAllRead(
            @AuthenticationPrincipal Long userId
    ) {
        notificationService.markAllRead(userId);
    }
}