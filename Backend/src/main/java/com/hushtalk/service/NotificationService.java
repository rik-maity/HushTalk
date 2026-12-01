package com.hushtalk.service;

import com.hushtalk.dto.NotificationResponse;
import com.hushtalk.entity.AppNotification;
import com.hushtalk.entity.User;
import com.hushtalk.repository.NotificationRepository;
import com.hushtalk.repository.UserRepository;

import org.springframework.http.HttpStatus;
import org.springframework.messaging.simp.SimpMessagingTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

import java.time.LocalDateTime;
import java.util.List;

@Service
public class NotificationService {

    private static final String DESTINATION =
            "/queue/notifications";

    private final NotificationRepository notificationRepository;
    private final UserRepository userRepository;
    private final SimpMessagingTemplate messagingTemplate;

    public NotificationService(
            NotificationRepository notificationRepository,
            UserRepository userRepository,
            SimpMessagingTemplate messagingTemplate
    ) {
        this.notificationRepository = notificationRepository;
        this.userRepository = userRepository;
        this.messagingTemplate = messagingTemplate;
    }

    @Transactional
    public NotificationResponse createNotification(
            Long recipientId,
            Long actorId,
            String type,
            String title,
            String body,
            Long resourceId
    ) {
        User recipient = findUser(recipientId);

        User actor = actorId == null
                ? null
                : findUser(actorId);

        AppNotification notification = new AppNotification();

        notification.setRecipient(recipient);
        notification.setActor(actor);
        notification.setType(type);
        notification.setTitle(title);
        notification.setBody(body);
        notification.setResourceId(resourceId);

        AppNotification saved =
                notificationRepository.save(notification);

        NotificationResponse response = toResponse(saved);

        // Persistent notification is saved before the real-time event.
        messagingTemplate.convertAndSendToUser(
                recipientId.toString(),
                DESTINATION,
                response
        );

        return response;
    }

    @Transactional(readOnly = true)
    public List<NotificationResponse> getNotifications(Long userId) {
        return notificationRepository.findAllForUser(userId)
                .stream()
                .map(this::toResponse)
                .toList();
    }

    @Transactional(readOnly = true)
    public long getUnreadCount(Long userId) {
        return notificationRepository
                .countByRecipient_IdAndReadAtIsNull(userId);
    }

    @Transactional
    public NotificationResponse markRead(
            Long notificationId,
            Long userId
    ) {
        AppNotification notification =
                notificationRepository
                        .findByIdAndRecipient_Id(
                                notificationId,
                                userId
                        )
                        .orElseThrow(() ->
                                new ResponseStatusException(
                                        HttpStatus.NOT_FOUND,
                                        "Notification not found"
                                )
                        );

        if (notification.getReadAt() == null) {
            notification.setReadAt(LocalDateTime.now());
        }

        return toResponse(
                notificationRepository.save(notification)
        );
    }

    @Transactional
    public void markAllRead(Long userId) {
        List<AppNotification> notifications =
                notificationRepository.findAllForUser(userId);

        LocalDateTime now = LocalDateTime.now();

        notifications.stream()
                .filter(n -> n.getReadAt() == null)
                .forEach(n -> n.setReadAt(now));

        notificationRepository.saveAll(notifications);
    }

    private User findUser(Long id) {
        return userRepository.findById(id)
                .orElseThrow(() ->
                        new ResponseStatusException(
                                HttpStatus.NOT_FOUND,
                                "User not found"
                        )
                );
    }

    private NotificationResponse toResponse(
            AppNotification notification
    ) {
        User actor = notification.getActor();

        return new NotificationResponse(
                notification.getId(),
                notification.getType(),
                notification.getTitle(),
                notification.getBody(),
                actor == null ? null : actor.getId(),
                actor == null ? null : actor.getUsername(),
                notification.getResourceId(),
                notification.getCreatedAt(),
                notification.getReadAt() != null
        );
    }
}