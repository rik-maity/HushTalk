package com.hushtalk.service;

import com.hushtalk.dto.call.CallInitiateRequest;
import com.hushtalk.dto.call.CallSignalEvent;
import com.hushtalk.dto.call.IceCandidateRequest;
import com.hushtalk.entity.Conversation;
import com.hushtalk.entity.ConversationType;
import com.hushtalk.repository.ConversationMembershipRepository;
import com.hushtalk.repository.ConversationRepository;
import com.hushtalk.repository.FriendshipRepository;

import jakarta.annotation.PreDestroy;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;

import org.springframework.beans.factory.annotation.Qualifier;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.messaging.simp.SimpMessagingTemplate;
import org.springframework.scheduling.TaskScheduler;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.stereotype.Service;

import java.time.Instant;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.UUID;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.ScheduledFuture;

@Service
public class CallSignalingService {

    private static final Logger logger =
            LoggerFactory.getLogger(CallSignalingService.class);

    private static final String USER_CALL_QUEUE = "/queue/calls";

    private final ConversationMembershipRepository membershipRepository;
    private final SimpMessagingTemplate messagingTemplate;
    private final ConversationRepository conversationRepository;
    private final FriendshipRepository friendshipRepository;
    private final TaskScheduler taskScheduler;
    private final long ringTimeoutMillis;
    private final long disconnectGraceMillis;

    // Pending disconnect grace-period tasks, keyed by user ID.
    private final Map<Long, ScheduledFuture<?>> disconnectGraceTasks =
            new ConcurrentHashMap<>();

    // Tokens prevent a cancelled/stale scheduled task from ending a reconnected call.
    private final Map<Long, UUID> disconnectGraceTokens =
            new ConcurrentHashMap<>();

    // Ephemeral call signaling state for the current backend instance.
    private final Map<UUID, CallSession> calls =
            new ConcurrentHashMap<>();

    private final Map<Long, UUID> activeCallByUser =
            new ConcurrentHashMap<>();

    public CallSignalingService(
            ConversationMembershipRepository membershipRepository,
            SimpMessagingTemplate messagingTemplate,
            ConversationRepository conversationRepository,
            FriendshipRepository friendshipRepository,
            @Qualifier("webSocketTaskScheduler")
            TaskScheduler taskScheduler,
            @Value("${app.calls.ring-timeout-ms:45000}")
            long ringTimeoutMillis,
            @Value("${app.calls.disconnect-grace-ms:15000}")
            long disconnectGraceMillis
    ) {
        this.membershipRepository = membershipRepository;
        this.messagingTemplate = messagingTemplate;
        this.conversationRepository = conversationRepository;
        this.friendshipRepository = friendshipRepository;
        this.taskScheduler = taskScheduler;

        if (ringTimeoutMillis <= 0) {
            throw new IllegalArgumentException(
                    "Call ring timeout must be greater than zero"
            );
        }

        this.ringTimeoutMillis = ringTimeoutMillis;

        if (disconnectGraceMillis <= 0) {
            throw new IllegalArgumentException(
                    "Call disconnect grace period must be greater than zero"
            );
        }

        this.disconnectGraceMillis = disconnectGraceMillis;
    }

    // =====================================================
    // 1. INITIATE
    // =====================================================

    public synchronized void initiate(
            CallInitiateRequest request,
            Long callerId
    ) {
        if (request == null
                || request.conversationId() == null
                || request.targetUserId() == null
                || request.callType() == null) {
            throw new IllegalArgumentException(
                    "Invalid call request"
            );
        }

        Long conversationId = request.conversationId();
        Long calleeId = request.targetUserId();

        if (callerId.equals(calleeId)) {
            throw new IllegalArgumentException(
                    "You cannot call yourself"
            );
        }

        String callType = request.callType()
                .trim()
                .toUpperCase();

        if (!List.of("AUDIO", "VIDEO").contains(callType)) {
            throw new IllegalArgumentException(
                    "Unsupported call type"
            );
        }

        Conversation conversation =
                conversationRepository.findById(conversationId)
                        .orElseThrow(() ->
                                new IllegalArgumentException(
                                        "Conversation not found"
                                )
                        );

        if (conversation.getType() != ConversationType.DIRECT) {
            throw new IllegalArgumentException(
                    "Calls are only available in direct conversations"
            );
        }

        Long lowId = Math.min(callerId, calleeId);
        Long highId = Math.max(callerId, calleeId);

        if (!friendshipRepository
                .existsByUserLow_IdAndUserHigh_Id(lowId, highId)) {
            throw new AccessDeniedException(
                    "You can only call friends"
            );
        }

        if (!Objects.equals(
                conversation.getDirectUserLow().getId(),
                lowId
        ) || !Objects.equals(
                conversation.getDirectUserHigh().getId(),
                highId
        )) {
            throw new AccessDeniedException(
                    "The conversation does not belong to these users"
            );
        }

        List<Long> memberIds = membershipRepository
                .findByConversationId(conversationId)
                .stream()
                .map(membership ->
                        membership.getUser().getId()
                )
                .toList();

        if (memberIds.size() != 2
                || !memberIds.contains(callerId)
                || !memberIds.contains(calleeId)) {
            throw new IllegalArgumentException(
                    "Both users must belong to the same one-to-one conversation"
            );
        }

        if (activeCallByUser.containsKey(callerId)
                || activeCallByUser.containsKey(calleeId)) {
            throw new IllegalStateException(
                    "One of the users is already in an active call"
            );
        }

        UUID callId = UUID.randomUUID();

        CallSession session = new CallSession(
                callId,
                conversationId,
                callerId,
                calleeId,
                callType
        );

        calls.put(callId, session);

        activeCallByUser.put(callerId, callId);
        activeCallByUser.put(calleeId, callId);

        session.ringTimeoutTask = taskScheduler.schedule(
                () -> expireRingingCall(callId),
                Instant.now().plusMillis(ringTimeoutMillis)
        );

        send(calleeId, event(
                "INCOMING_CALL",
                session,
                callerId,
                calleeId,
                null,
                null,
                null,
                null
        ));

        send(callerId, event(
                "CALL_RINGING",
                session,
                callerId,
                calleeId,
                null,
                null,
                null,
                null
        ));
    }

    // =====================================================
    // 2. ACCEPT
    // =====================================================

    public synchronized void accept(
            UUID callId,
            Long userId
    ) {
        CallSession session = requireCall(callId);

        requireParticipant(session, userId);
        requireCallee(session, userId);
        requireStatus(session, CallStatus.RINGING);
        requireCurrentFriendship(session);

        cancelRingTimeout(session);

        session.status = CallStatus.ACCEPTED;
        session.connectionState = "CONNECTING";
        session.lastActivityAt = Instant.now();

        CallSignalEvent accepted = event(
                "CALL_ACCEPTED",
                session,
                userId,
                null,
                null,
                null,
                null,
                null
        );

        send(session.callerId, accepted);
        send(session.calleeId, accepted);
    }

    // =====================================================
    // 3. REJECT
    // =====================================================

    public synchronized void reject(
            UUID callId,
            Long userId
    ) {
        CallSession session = requireCall(callId);

        requireParticipant(session, userId);
        requireCallee(session, userId);
        requireStatus(session, CallStatus.RINGING);

        session.status = CallStatus.REJECTED;
        session.connectionState = "REJECTED";

        CallSignalEvent rejected = event(
                "CALL_REJECTED",
                session,
                userId,
                session.callerId,
                null,
                null,
                null,
                null
        );

        send(session.callerId, rejected);
        send(session.calleeId, rejected);

        removeSession(session);
    }

    // =====================================================
    // 4. END
    // =====================================================

    public synchronized void end(
            UUID callId,
            Long userId
    ) {
        CallSession session = requireCall(callId);

        requireParticipant(session, userId);

        terminate(session, "CALL_ENDED", userId);
    }

    // =====================================================
    // 5. CONNECTION STATE
    // =====================================================

    public synchronized void updateConnectionState(
            UUID callId,
            Long userId,
            String requestedState
    ) {
        CallSession session = requireCall(callId);

        requireParticipant(session, userId);
        requireStatus(session, CallStatus.ACCEPTED);
        requireCurrentFriendship(session);

        if (requestedState == null || requestedState.isBlank()) {
            throw new IllegalArgumentException(
                    "Connection state cannot be empty"
            );
        }

        String nextState = requestedState
                .trim()
                .toUpperCase();

        String currentState = session.connectionState;

        if (currentState.equals(nextState)) {
            session.lastActivityAt = Instant.now();
            return;
        }

        boolean valid = switch (nextState) {
            case "CONNECTED" ->
                    currentState.equals("CONNECTING")
                            || currentState.equals("RECONNECTING");

            case "RECONNECTING" ->
                    currentState.equals("CONNECTING")
                            || currentState.equals("CONNECTED");

            default -> false;
        };

        if (!valid) {
            throw new IllegalStateException(
                    "Invalid call state transition: "
                            + currentState + " -> " + nextState
            );
        }

        session.connectionState = nextState;
        session.lastActivityAt = Instant.now();

        CallSignalEvent changed = event(
                "CALL_STATE_CHANGED",
                session,
                userId,
                null,
                null,
                null,
                null,
                null
        );

        send(session.callerId, changed);
        send(session.calleeId, changed);
    }

    // =====================================================
    // 6. WEBRTC OFFER
    // =====================================================

    public synchronized void sendOffer(
            UUID callId,
            Long userId,
            String sdp
    ) {
        CallSession session = requireCall(callId);

        requireParticipant(session, userId);
        requireStatus(session, CallStatus.ACCEPTED);
        requireCurrentFriendship(session);

        if (!session.callerId.equals(userId)) {
            throw new IllegalStateException(
                    "Only the caller may send the initial offer"
            );
        }

        session.lastActivityAt = Instant.now();

        send(session.calleeId, event(
                "WEBRTC_OFFER",
                session,
                userId,
                session.calleeId,
                sdp,
                null,
                null,
                null
        ));
    }

    // =====================================================
    // 7. WEBRTC ANSWER
    // =====================================================

    public synchronized void sendAnswer(
            UUID callId,
            Long userId,
            String sdp
    ) {
        CallSession session = requireCall(callId);

        requireParticipant(session, userId);
        requireStatus(session, CallStatus.ACCEPTED);
        requireCurrentFriendship(session);

        if (!session.calleeId.equals(userId)) {
            throw new IllegalStateException(
                    "Only the callee may send the answer"
            );
        }

        session.lastActivityAt = Instant.now();

        send(session.callerId, event(
                "WEBRTC_ANSWER",
                session,
                userId,
                session.callerId,
                sdp,
                null,
                null,
                null
        ));
    }

    // =====================================================
    // 8. ICE CANDIDATES
    // =====================================================

    public synchronized void sendIceCandidate(
            UUID callId,
            Long userId,
            IceCandidateRequest request
    ) {
        CallSession session = requireCall(callId);

        requireParticipant(session, userId);
        requireStatus(session, CallStatus.ACCEPTED);
        requireCurrentFriendship(session);

        if (request == null
                || request.candidate() == null
                || request.candidate().isBlank()) {
            throw new IllegalArgumentException(
                    "Invalid ICE candidate"
            );
        }

        session.lastActivityAt = Instant.now();

        Long otherUserId = session.otherParticipant(userId);

        send(otherUserId, event(
                "ICE_CANDIDATE",
                session,
                userId,
                otherUserId,
                null,
                request.candidate(),
                request.sdpMid(),
                request.sdpMLineIndex()
        ));
    }

    // =====================================================
    // 9. RECONNECT SYNCHRONIZATION
    // =====================================================

    public synchronized void syncCall(
            UUID callId,
            Long userId
    ) {
        CallSession session = calls.get(callId);

        // The backend may have restarted while the browser
        // retained its previous active-call state.
        if (session == null) {
            send(userId, new CallSignalEvent(
                    "CALL_ENDED",
                    callId.toString(),
                    null,
                    null,
                    userId,
                    null,
                    "ENDED",
                    "ENDED",
                    null,
                    null,
                    null,
                    null,
                    Instant.now()
            ));

            return;
        }

        requireParticipant(session, userId);

        send(userId, event(
                "CALL_STATE_SYNC",
                session,
                null,
                userId,
                null,
                null,
                null,
                null
        ));
    }

    // =====================================================
    // 10. FRIENDSHIP REMOVAL
    // =====================================================

    public synchronized void endForFriendshipRemoval(
            Long firstUserId,
            Long secondUserId
    ) {
        for (CallSession session :
                new ArrayList<>(calls.values())) {

            boolean samePair =
                    (session.callerId.equals(firstUserId)
                            && session.calleeId.equals(secondUserId))
                            || (session.callerId.equals(secondUserId)
                            && session.calleeId.equals(firstUserId));

            if (samePair) {
                terminate(session, "CALL_ENDED", null);
            }
        }
    }

    // =====================================================
    // 11. DISCONNECTED USER
    // =====================================================

    /**
     * Called when a user establishes a new WebSocket session.
     * A reconnect within the grace period cancels the pending call
     * termination.
     */
    public synchronized void onUserConnected(Long userId) {
        if (userId == null) {
            return;
        }

        cancelDisconnectGrace(userId);
    }

    /**
     * Schedules call termination after a short grace period instead
     * of ending the call immediately on a transient disconnect.
     */
    public synchronized void endForDisconnectedUser(Long userId) {
        if (userId == null) {
            return;
        }

        UUID callId = activeCallByUser.get(userId);

        if (callId == null || !calls.containsKey(callId)) {
            return;
        }

        // Replace any previous pending disconnect task for this user.
        cancelDisconnectGrace(userId);

        UUID taskToken = UUID.randomUUID();
        disconnectGraceTokens.put(userId, taskToken);

        ScheduledFuture<?> timeout = taskScheduler.schedule(
                () -> finishDisconnectedCall(userId, callId, taskToken),
                Instant.now().plusMillis(disconnectGraceMillis)
        );

        if (timeout == null) {
            disconnectGraceTokens.remove(userId, taskToken);
            logger.warn(
                    "Could not schedule call disconnect grace timeout for user {}",
                    userId
            );
            return;
        }

        disconnectGraceTasks.put(userId, timeout);
    }

    private synchronized void finishDisconnectedCall(
            Long userId,
            UUID expectedCallId,
            UUID expectedTaskToken
    ) {
        // If the user reconnected or a newer disconnect task replaced this
        // one, this scheduled task is stale and must do nothing.
        if (!Objects.equals(
                disconnectGraceTokens.get(userId),
                expectedTaskToken
        )) {
            return;
        }

        disconnectGraceTokens.remove(userId, expectedTaskToken);
        disconnectGraceTasks.remove(userId);

        UUID currentCallId = activeCallByUser.get(userId);

        if (!Objects.equals(currentCallId, expectedCallId)) {
            return;
        }

        CallSession session = calls.get(expectedCallId);

        if (session != null) {
            logger.info(
                    "Ending call {} after user {} did not reconnect within {} ms",
                    expectedCallId,
                    userId,
                    disconnectGraceMillis
            );

            terminate(session, "CALL_ENDED", userId);
        }
    }

    private void cancelDisconnectGrace(Long userId) {
        if (userId == null) {
            return;
        }

        disconnectGraceTokens.remove(userId);

        ScheduledFuture<?> pending =
                disconnectGraceTasks.remove(userId);

        if (pending != null) {
            pending.cancel(false);
        }
    }

    // =====================================================
    // 12. MISSED CALL TIMEOUT
    // =====================================================

    private synchronized void expireRingingCall(UUID callId) {

        CallSession session = calls.get(callId);

        if (session == null
                || session.status != CallStatus.RINGING) {
            return;
        }

        session.status = CallStatus.MISSED;
        session.connectionState = "MISSED";

        CallSignalEvent missed = event(
                "CALL_MISSED",
                session,
                session.callerId,
                session.calleeId,
                null,
                null,
                null,
                null
        );

        send(session.callerId, missed);
        send(session.calleeId, missed);

        removeSession(session);
    }

    // =====================================================
    // 13. TERMINATION / SHUTDOWN
    // =====================================================

    private void terminate(
            CallSession session,
            String eventType,
            Long initiatedBy
    ) {
        session.status = CallStatus.ENDED;
        session.connectionState = "ENDED";

        CallSignalEvent ended = event(
                eventType,
                session,
                initiatedBy,
                initiatedBy == null
                        ? null
                        : session.otherParticipant(initiatedBy),
                null,
                null,
                null,
                null
        );

        send(session.callerId, ended);
        send(session.calleeId, ended);

        removeSession(session);
    }

    @PreDestroy
    public synchronized void shutdown() {

        for (CallSession session :
                new ArrayList<>(calls.values())) {
            terminate(session, "CALL_ENDED", null);
        }

        // Defensive cleanup for any remaining scheduled disconnect tasks.
        for (ScheduledFuture<?> task : disconnectGraceTasks.values()) {
            if (task != null) {
                task.cancel(false);
            }
        }

        disconnectGraceTasks.clear();
        disconnectGraceTokens.clear();
    }

    private void cancelRingTimeout(CallSession session) {

        if (session.ringTimeoutTask != null) {
            session.ringTimeoutTask.cancel(false);
            session.ringTimeoutTask = null;
        }
    }

    private void removeSession(CallSession session) {

        cancelRingTimeout(session);

        // A normally ended/rejected/missed call must not leave
        // disconnect timers waiting in the scheduler.
        cancelDisconnectGrace(session.callerId);
        cancelDisconnectGrace(session.calleeId);

        calls.remove(session.callId);

        activeCallByUser.remove(
                session.callerId,
                session.callId
        );

        activeCallByUser.remove(
                session.calleeId,
                session.callId
        );
    }

    // =====================================================
    // 14. VALIDATION
    // =====================================================

    private CallSession requireCall(UUID callId) {

        CallSession session = calls.get(callId);

        if (session == null) {
            throw new IllegalArgumentException(
                    "Call does not exist or is no longer active"
            );
        }

        return session;
    }

    private void requireParticipant(
            CallSession session,
            Long userId
    ) {
        if (!session.isParticipant(userId)) {
            throw new AccessDeniedException(
                    "You are not a participant in this call"
            );
        }
    }

    private void requireCallee(
            CallSession session,
            Long userId
    ) {
        if (!session.calleeId.equals(userId)) {
            throw new AccessDeniedException(
                    "Only the invited user can perform this action"
            );
        }
    }

    private void requireStatus(
            CallSession session,
            CallStatus expected
    ) {
        if (session.status != expected) {
            throw new IllegalStateException(
                    "Call is not in the required state: " + expected
            );
        }
    }

    private void requireCurrentFriendship(CallSession session) {

        Long lowId = Math.min(
                session.callerId,
                session.calleeId
        );

        Long highId = Math.max(
                session.callerId,
                session.calleeId
        );

        boolean friends =
                friendshipRepository
                        .existsByUserLow_IdAndUserHigh_Id(
                                lowId,
                                highId
                        );

        if (!friends) {
            throw new AccessDeniedException(
                    "The friendship is no longer active"
            );
        }
    }

    // =====================================================
    // 15. EVENT DELIVERY
    // =====================================================

    private void send(
            Long userId,
            CallSignalEvent event
    ) {
        try {
            messagingTemplate.convertAndSendToUser(
                    userId.toString(),
                    USER_CALL_QUEUE,
                    event
            );
        } catch (RuntimeException exception) {
            logger.warn(
                    "Could not deliver call event {} to user {}",
                    event.eventType(),
                    userId,
                    exception
            );
        }
    }

    private CallSignalEvent event(
            String eventType,
            CallSession session,
            Long fromUserId,
            Long toUserId,
            String sdp,
            String candidate,
            String sdpMid,
            Integer sdpMLineIndex
    ) {
        return new CallSignalEvent(
                eventType,
                session.callId.toString(),
                session.conversationId,
                fromUserId,
                toUserId,
                session.callType,
                session.status.name(),
                session.connectionState,
                sdp,
                candidate,
                sdpMid,
                sdpMLineIndex,
                Instant.now()
        );
    }

    // =====================================================
    // 16. CALL SESSION
    // =====================================================

    private enum CallStatus {
        RINGING,
        ACCEPTED,
        REJECTED,
        MISSED,
        ENDED
    }

    private static final class CallSession {

        private final UUID callId;
        private final Long conversationId;

        private final Long callerId;
        private final Long calleeId;

        private final String callType;

        private CallStatus status = CallStatus.RINGING;

        private String connectionState = "RINGING";

        private Instant lastActivityAt = Instant.now();

        private ScheduledFuture<?> ringTimeoutTask;

        private CallSession(
                UUID callId,
                Long conversationId,
                Long callerId,
                Long calleeId,
                String callType
        ) {
            this.callId = callId;
            this.conversationId = conversationId;
            this.callerId = callerId;
            this.calleeId = calleeId;
            this.callType = callType;
        }

        private boolean isParticipant(Long userId) {
            return callerId.equals(userId)
                    || calleeId.equals(userId);
        }

        private Long otherParticipant(Long userId) {
            return callerId.equals(userId)
                    ? calleeId
                    : callerId;
        }
    }
}