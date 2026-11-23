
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


@Service
public class PresenceService implements DisposableBean {

    private static final Logger logger =
            LoggerFactory.getLogger(PresenceService.class);


    private final WebSocketSessionTracker sessionTracker;

    private final ConversationMembershipRepository membershipRepository;

    private final SimpMessagingTemplate messagingTemplate;

    private final TaskScheduler taskScheduler;

    private final long disconnectGracePeriodMs;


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
            long disconnectGracePeriodMs

    ) {

        this.sessionTracker = sessionTracker;

        this.membershipRepository = membershipRepository;

        this.messagingTemplate = messagingTemplate;

        this.taskScheduler = taskScheduler;

        if (disconnectGracePeriodMs < 0) {
            throw new IllegalArgumentException(
                    "Disconnect grace period cannot be negative"
            );
        }

        this.disconnectGracePeriodMs = disconnectGracePeriodMs;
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

            /*
             * User is considered online if:
             *
             * 1. At least one active session exists.
             * 2. A final disconnect is waiting for grace-period expiry.
             */

            boolean wasOnline =
                    sessionTracker.isUserConnected(userId)
                            || state.pendingOfflineTask != null;


            // Cancel a previously scheduled offline transition.
            if (state.pendingOfflineTask != null) {

                state.pendingOfflineTask.cancel(false);

                state.pendingOfflineTask = null;
            }


            // Invalidate any older scheduled disconnect callback.
            state.disconnectGeneration++;


            boolean becameOnline =
                    sessionTracker.registerSession(
                            userId,
                            sessionId
                    );


            /*
             * Publish ONLINE only for a genuine OFFLINE -> ONLINE
             * transition.
             *
             * If the user reconnects during the grace period,
             * they were already logically ONLINE.
             */

            if (becameOnline && !wasOnline) {

                state.lastSeen = null;

                logger.info(
                        "User became ONLINE | User ID: {}",
                        userId
                );

                publishPresenceSafely(
                        userId,
                        true,
                        null
                );
            }

        }
    }


    // =====================================================
    // 2. USER DISCONNECTED
    // =====================================================

    public void onUserDisconnected(
            Long userId,
            String sessionId
    ) {

        if (userId == null || sessionId == null) {
            return;
        }

        PresenceState state = presenceStates.computeIfAbsent(
                userId,
                id -> new PresenceState()
        );

        synchronized (state.lock) {

            boolean becameOffline =
                    sessionTracker.removeSession(
                            userId,
                            sessionId
                    );


            // Ignore duplicate or non-final disconnections.
            if (!becameOffline) {
                return;
            }


            if (state.pendingOfflineTask != null) {

                state.pendingOfflineTask.cancel(false);

                state.pendingOfflineTask = null;
            }


            long generation = ++state.disconnectGeneration;


            logger.info(
                    "Final session disconnected | User: {} | Grace period: {} ms",
                    userId,
                    disconnectGracePeriodMs
            );


            /*
             * Do not publish OFFLINE immediately.
             *
             * Wait for the grace period to allow reconnection.
             */

            try {

                ScheduledFuture<?> task = taskScheduler.schedule(

                        () -> completeOfflineTransition(
                                userId,
                                state,
                                generation
                        ),

                        Instant.now().plusMillis(
                                disconnectGracePeriodMs
                        )
                );


                if (task == null) {

                    state.pendingOfflineTask = null;

                    completeOfflineTransitionLocked(
                            userId,
                            state,
                            generation
                    );

                } else {

                    state.pendingOfflineTask = task;
                }

            } catch (RuntimeException exception) {

                logger.error(
                        "Could not schedule offline transition for user {}",
                        userId,
                        exception
                );

                state.pendingOfflineTask = null;

                completeOfflineTransitionLocked(
                        userId,
                        state,
                        generation
                );
            }

        }
    }


    // =====================================================
    // 3. COMPLETE OFFLINE TRANSITION
    // =====================================================

    private void completeOfflineTransition(
            Long userId,
            PresenceState state,
            long generation
    ) {

        synchronized (state.lock) {

            completeOfflineTransitionLocked(
                    userId,
                    state,
                    generation
            );
        }
    }


    private void completeOfflineTransitionLocked(
            Long userId,
            PresenceState state,
            long generation
    ) {

        /*
         * Ignore an outdated scheduled task.
         *
         * A newer connection/disconnection operation
         * will have incremented the generation.
         */

        if (generation != state.disconnectGeneration) {
            return;
        }


        state.pendingOfflineTask = null;


        // A connection may have been established meanwhile.
        if (sessionTracker.isUserConnected(userId)) {

            logger.info(
                    "Offline transition cancelled | User: {}",
                    userId
            );

            return;
        }


        Instant lastSeen = Instant.now();

        state.lastSeen = lastSeen;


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

            List<Long> conversationIds =
                    membershipRepository.findConversationIdsByUserId(
                            userId
                    );


            PresenceEvent event = new PresenceEvent(

                    userId,

                    online,

                    lastSeen,

                    Instant.now()
            );


            for (Long conversationId : conversationIds) {

                String destination =
                        "/topic/conversations/"
                                + conversationId
                                + "/presence";


                messagingTemplate.convertAndSend(
                        destination,
                        event
                );
            }

        } catch (RuntimeException exception) {

            logger.error(
                    "Failed to publish presence event | User: {} | Online: {}",
                    userId,
                    online,
                    exception
            );
        }
    }


    // =====================================================
    // 5. GET USER PRESENCE
    // =====================================================

    public PresenceStatusResponse getUserPresence(Long userId) {

        PresenceState state = presenceStates.get(userId);

        if (state == null) {

            return new PresenceStatusResponse(
                    userId,
                    sessionTracker.isUserConnected(userId),
                    null
            );
        }


        synchronized (state.lock) {

            boolean online =
                    sessionTracker.isUserConnected(userId)
                            || state.pendingOfflineTask != null;


            Instant lastSeen = online
                    ? null
                    : state.lastSeen;


            return new PresenceStatusResponse(
                    userId,
                    online,
                    lastSeen
            );
        }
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

    }

}
