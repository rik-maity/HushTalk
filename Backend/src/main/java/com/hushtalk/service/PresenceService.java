
package com.hushtalk.service;

import com.hushtalk.dto.PresenceEvent;
import com.hushtalk.dto.PresenceStatusResponse;
import com.hushtalk.repository.ConversationMembershipRepository;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.DisposableBean;
import org.springframework.beans.factory.annotation.Qualifier;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.messaging.simp.SimpMessagingTemplate;
import org.springframework.scheduling.TaskScheduler;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.stereotype.Service;
import java.time.Instant;
import java.util.List;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.ConcurrentMap;
import java.util.concurrent.ScheduledFuture;
import java.util.UUID;


@Service
public class PresenceService implements DisposableBean {

    private static final Logger logger =
            LoggerFactory.getLogger(PresenceService.class);


    private final WebSocketSessionTracker sessionTracker;

    private final ConversationMembershipRepository membershipRepository;

    private final SimpMessagingTemplate messagingTemplate;

    private final TaskScheduler taskScheduler;

    private final long disconnectGracePeriodMs;

    private final RedisPresenceStore redisPresenceStore;

    private final long sessionRefreshIntervalMs;
    private final RedisPresencePublisher redisPresencePublisher;

    private final ConcurrentMap<String, ScheduledFuture<?>> sessionRefreshTasks =
            new ConcurrentHashMap<>();


    /*
     * Stores presence state for each user.
     *
     * userId -> PresenceState
     *
     * Each user has an independent lock so that
     * one user's operations don't block another user.
     */

    private final ConcurrentMap<Long, PresenceState> presenceStates =
            new ConcurrentHashMap<>();


    // =====================================================
    // PRESENCE STATE
    // =====================================================

    private static class PresenceState {

        private final Object lock = new Object();

        private ScheduledFuture<?> pendingOfflineTask;

        private long disconnectGeneration;

        private Instant lastSeen;
    }


    // =====================================================
    // CONSTRUCTOR
    // =====================================================
    public PresenceService(

            WebSocketSessionTracker sessionTracker,

            ConversationMembershipRepository membershipRepository,

            SimpMessagingTemplate messagingTemplate,

            @Qualifier("webSocketTaskScheduler")
            TaskScheduler taskScheduler,

            @Value("${app.presence.disconnect-grace-period-ms:8000}")
            long disconnectGracePeriodMs,

            RedisPresenceStore redisPresenceStore,

            @Value("${app.presence.redis-session-refresh-ms:15000}")
            long sessionRefreshIntervalMs,
            RedisPresencePublisher redisPresencePublisher

    ) {

        this.sessionTracker = sessionTracker;

        this.membershipRepository = membershipRepository;

        this.messagingTemplate = messagingTemplate;

        this.taskScheduler = taskScheduler;
        this.redisPresencePublisher = redisPresencePublisher;

        if (disconnectGracePeriodMs < 0) {
            throw new IllegalArgumentException(
                    "Disconnect grace period cannot be negative"
            );
        }

        this.disconnectGracePeriodMs = disconnectGracePeriodMs;

        this.redisPresenceStore = redisPresenceStore;
        this.sessionRefreshIntervalMs = sessionRefreshIntervalMs;

        if (sessionRefreshIntervalMs <= 0) {
            throw new IllegalArgumentException(
                    "Session refresh interval must be greater than zero"
            );
        }
    }


    // =====================================================
    // 1. USER CONNECTED
    // =====================================================

    public void onUserConnected(Long userId, String sessionId) {

        if (userId == null || sessionId == null) {
            return;
        }

        PresenceState state = presenceStates.computeIfAbsent(
                userId,
                id -> new PresenceState()
        );

        synchronized (state.lock) {

            boolean wasOnline =
                    redisPresenceStore.registerSession(userId, sessionId);

            if (state.pendingOfflineTask != null) {
                state.pendingOfflineTask.cancel(false);
                state.pendingOfflineTask = null;
            }

            sessionTracker.registerSession(userId, sessionId);

            startSessionRefresh(userId, sessionId);

            if (!wasOnline) {
                logger.info("User became ONLINE | User ID: {}", userId);

                publishPresenceSafely(userId, true, null);
            }
        }
    }

    // =====================================================
    // 2. USER DISCONNECTED
    // =====================================================

    public void onUserDisconnected(Long userId, String sessionId) {

        if (userId == null || sessionId == null) {
            return;
        }

        PresenceState state = presenceStates.computeIfAbsent(
                userId,
                id -> new PresenceState()
        );

        synchronized (state.lock) {

            ScheduledFuture<?> refreshTask =
                    sessionRefreshTasks.remove(sessionId);

            if (refreshTask != null) {
                refreshTask.cancel(false);
            }

            sessionTracker.removeSession(userId, sessionId);

            String token = UUID.randomUUID().toString();

            boolean finalSession =
                    redisPresenceStore.beginDisconnect(
                            userId,
                            sessionId,
                            token,
                            disconnectGracePeriodMs
                    );

            if (!finalSession) {
                return;
            }

            if (state.pendingOfflineTask != null) {
                state.pendingOfflineTask.cancel(false);
            }

            logger.debug(
                    "Final session disconnected | User: {} | Grace period: {} ms",
                    userId,
                    disconnectGracePeriodMs
            );

            try {

                ScheduledFuture<?> task = taskScheduler.schedule(
                        () -> completeOfflineTransition(userId, token),
                        Instant.now().plusMillis(disconnectGracePeriodMs)
                );

                if (task == null) {
                    completeOfflineTransition(userId, token);
                } else {
                    state.pendingOfflineTask = task;
                }

            } catch (RuntimeException exception) {

                logger.error(
                        "Could not schedule offline transition | User: {}",
                        userId,
                        exception
                );

                completeOfflineTransition(userId, token);
            }
        }
    }


    // =====================================================
    // 3. COMPLETE OFFLINE TRANSITION
    // =====================================================

    private void completeOfflineTransition(Long userId, String token) {

        Instant lastSeen = Instant.now();

        try {

            boolean completed = redisPresenceStore.completeOffline(
                    userId,
                    token,
                    lastSeen
            );

            if (!completed) {
                logger.debug(
                        "Offline transition cancelled or superseded | User: {}",
                        userId
                );

                return;
            }

            logger.info(
                    "User became OFFLINE | User: {} | Last Seen: {}",
                    userId,
                    lastSeen
            );

            publishPresenceSafely(
                    userId,
                    false,
                    lastSeen
            );

        } catch (RuntimeException exception) {

            logger.error(
                    "Failed to complete offline transition | User: {}",
                    userId,
                    exception
            );
        }
    }


    // =====================================================
    // 4. PUBLISH PRESENCE EVENT
    // =====================================================

    private void publishPresenceSafely(
            Long userId,
            boolean online,
            Instant lastSeen
    ) {

        try {

            PresenceEvent event = new PresenceEvent(
                    userId,
                    online,
                    lastSeen,
                    Instant.now()
            );

            redisPresencePublisher.publish(event);

        } catch (RuntimeException exception) {

            logger.error(
                    "Failed to publish presence event | User: {} | Online: {}",
                    userId,
                    online,
                    exception
            );
        }
    }

    private void startSessionRefresh(Long userId, String sessionId) {

        ScheduledFuture<?> task = taskScheduler.scheduleAtFixedRate(

                () -> {
                    try {
                        redisPresenceStore.refreshSession(userId, sessionId);
                    } catch (RuntimeException exception) {
                        logger.error(
                                "Failed to refresh Redis session | User: {}",
                                userId,
                                exception
                        );
                    }
                },

                java.time.Duration.ofMillis(sessionRefreshIntervalMs)
        );

        ScheduledFuture<?> previous =
                sessionRefreshTasks.put(sessionId, task);

        if (previous != null) {
            previous.cancel(false);
        }
    }


    // =====================================================
    // 5. GET USER PRESENCE
    // =====================================================

    public PresenceStatusResponse getUserPresence(Long userId) {

        boolean online = redisPresenceStore.isUserOnline(userId);

        Instant lastSeen = online
                ? null
                : redisPresenceStore.getLastSeen(userId);

        return new PresenceStatusResponse(
                userId,
                online,
                lastSeen
        );
    }


    // =====================================================
    // 6. GET PRESENCE FOR CONVERSATION
    // =====================================================

    public List<PresenceStatusResponse> getConversationPresence(

            Long conversationId,

            Long requestingUserId

    ) {

        boolean isMember =
                membershipRepository.existsByConversationIdAndUserId(
                        conversationId,
                        requestingUserId
                );


        if (!isMember) {

            throw new AccessDeniedException(
                    "You are not a member of this conversation"
            );
        }


        List<Long> userIds =
                membershipRepository.findUserIdsByConversationId(
                        conversationId
                );


        return userIds.stream()
                .map(this::getUserPresence)
                .toList();
    }


    // =====================================================
    // 7. CONNECTION STATISTICS
    // =====================================================

    public int getActiveSessionCount(Long userId) {

        return sessionTracker.getActiveSessionCount(userId);
    }


    public int getConnectedUserCount() {

        return sessionTracker.getConnectedUserCount();
    }


    public int getTotalActiveSessionCount() {

        return sessionTracker.getTotalActiveSessionCount();
    }

    public long getRedisActiveSessionCount(Long userId) {
        return redisPresenceStore.getActiveSessionCount(userId);
    }


    // =====================================================
    // 8. APPLICATION SHUTDOWN CLEANUP
    // =====================================================

    @Override
    public void destroy() {

        logger.info(
                "Cleaning up pending presence tasks"
        );


        presenceStates.values().forEach(state -> {

            synchronized (state.lock) {

                if (state.pendingOfflineTask != null) {

                    state.pendingOfflineTask.cancel(false);

                    state.pendingOfflineTask = null;
                }

                state.disconnectGeneration++;
            }

        });

        sessionRefreshTasks.values().forEach(task -> task.cancel(false));
        sessionRefreshTasks.clear();

    }

}
