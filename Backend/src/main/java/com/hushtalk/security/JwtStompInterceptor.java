package com.hushtalk.security;

import com.hushtalk.entity.Conversation;
import com.hushtalk.entity.ConversationType;
import com.hushtalk.repository.ConversationMembershipRepository;
import com.hushtalk.repository.ConversationRepository;
import com.hushtalk.repository.FriendshipRepository;

import io.jsonwebtoken.JwtException;

import org.springframework.messaging.Message;
import org.springframework.messaging.MessageChannel;
import org.springframework.messaging.MessageDeliveryException;
import org.springframework.messaging.simp.stomp.StompCommand;
import org.springframework.messaging.simp.stomp.StompHeaderAccessor;
import org.springframework.messaging.support.ChannelInterceptor;
import org.springframework.messaging.support.MessageHeaderAccessor;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.stereotype.Component;

import java.security.Principal;
import java.util.List;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

@Component
public class JwtStompInterceptor implements ChannelInterceptor {

    private final JwtService jwtService;
    private final ConversationMembershipRepository membershipRepository;
    private final ConversationRepository conversationRepository;
    private final FriendshipRepository friendshipRepository;

    private static final Pattern CONVERSATION_SEND_DESTINATION =
            Pattern.compile(
                    "^/app/conversations/(\\d+)/(messages|typing)$"
            );

    private static final Pattern CONVERSATION_SUBSCRIBE_DESTINATION =
            Pattern.compile(
                    "^/topic/conversations/(\\d+)(?:/(typing|receipts|reactions|presence))?$"
            );

    private static final Pattern CALL_SEND_DESTINATION =
            Pattern.compile(
                    "^/app/calls/(?:initiate|[0-9a-fA-F-]{36}/(?:accept|reject|end|offer|answer|ice|state|sync))$"
            );

    public JwtStompInterceptor(
            JwtService jwtService,
            ConversationMembershipRepository membershipRepository,
            ConversationRepository conversationRepository,
            FriendshipRepository friendshipRepository
    ) {
        this.jwtService = jwtService;
        this.membershipRepository = membershipRepository;
        this.conversationRepository = conversationRepository;
        this.friendshipRepository = friendshipRepository;
    }

    @Override
    public Message<?> preSend(
            Message<?> message,
            MessageChannel channel
    ) {
        StompHeaderAccessor accessor =
                MessageHeaderAccessor.getAccessor(
                        message,
                        StompHeaderAccessor.class
                );

        if (accessor == null) {
            return message;
        }

        StompCommand command = accessor.getCommand();

        // Authenticate the WebSocket connection.
        if (StompCommand.CONNECT.equals(command)) {
            String authorizationHeader =
                    accessor.getFirstNativeHeader("Authorization");

            if (authorizationHeader == null ||
                    !authorizationHeader.startsWith("Bearer ")) {
                throw new MessageDeliveryException(
                        message,
                        "Missing or invalid Authorization header"
                );
            }

            String token = authorizationHeader.substring(7);

            try {
                Long userId = jwtService.extractUserId(token);

                UsernamePasswordAuthenticationToken authentication =
                        new UsernamePasswordAuthenticationToken(
                                userId,
                                null,
                                List.of()
                        );

                accessor.setUser(authentication);

            } catch (JwtException | IllegalArgumentException exception) {
                throw new MessageDeliveryException(
                        message,
                        "Invalid or expired JWT token"
                );
            }

            return message;
        }

        if (!StompCommand.SEND.equals(command) &&
                !StompCommand.SUBSCRIBE.equals(command)) {
            return message;
        }

        Principal principal = accessor.getUser();

        if (!(principal instanceof
                UsernamePasswordAuthenticationToken authentication)
                || !authentication.isAuthenticated()
                || !(authentication.getPrincipal() instanceof Long userId)) {
            throw new MessageDeliveryException(
                    message,
                    "Unauthenticated STOMP operation"
            );
        }

        String destination = accessor.getDestination();

        if (destination == null) {
            throw new MessageDeliveryException(
                    message,
                    "Missing STOMP destination"
            );
        }

        // Private queues are resolved by Spring using the authenticated user.
        if (StompCommand.SUBSCRIBE.equals(command)) {
            if ("/user/queue/inbox".equals(destination)
                    || "/user/queue/notifications".equals(destination)
                    || "/user/queue/calls".equals(destination)
                    || "/user/queue/friendships".equals(destination)
            ) {
                return message;
            }
        }

        if (StompCommand.SEND.equals(command)) {

            if (CALL_SEND_DESTINATION.matcher(destination).matches()) {
                // Call participant, friendship and state checks live in
                // CallSignalingService.
                return message;
            }

            Matcher matcher =
                    CONVERSATION_SEND_DESTINATION.matcher(destination);

            if (!matcher.matches()) {
                throw new MessageDeliveryException(
                        message,
                        "Unauthorized STOMP destination"
                );
            }

            Long conversationId =
                    Long.parseLong(matcher.group(1));

            validateConversationAccess(
                    message,
                    conversationId,
                    userId,
                    true
            );

            return message;
        }

        if (StompCommand.SUBSCRIBE.equals(command)) {

            Matcher matcher =
                    CONVERSATION_SUBSCRIBE_DESTINATION.matcher(destination);

            if (!matcher.matches()) {
                throw new MessageDeliveryException(
                        message,
                        "Unauthorized STOMP destination"
                );
            }

            Long conversationId =
                    Long.parseLong(matcher.group(1));

            validateConversationAccess(
                    message,
                    conversationId,
                    userId,
                    false
            );
        }

        return message;
    }


    private void validateConversationAccess(
            Message<?> message,
            Long conversationId,
            Long userId,
            boolean requireActiveFriendship
    ) {
        boolean isMember =
                membershipRepository.existsByConversationIdAndUserId(
                        conversationId,
                        userId
                );

        if (!isMember) {
            throw new MessageDeliveryException(
                    message,
                    "You are not a member of this conversation"
            );
        }

        if (!requireActiveFriendship) {
            // Existing members can continue subscribing to their
            // conversation even after a friendship is removed.
            // This allows read-only history and presence updates.
            return;
        }

        Conversation conversation =
                conversationRepository.findById(conversationId)
                        .orElseThrow(() ->
                                new MessageDeliveryException(
                                        message,
                                        "Conversation not found"
                                )
                        );

        if (conversation.getType() == ConversationType.DIRECT) {

            Long lowId = conversation.getDirectUserLow().getId();
            Long highId = conversation.getDirectUserHigh().getId();

            boolean friends =
                    friendshipRepository
                            .existsByUserLow_IdAndUserHigh_Id(
                                    lowId,
                                    highId
                            );

            if (!friends) {
                throw new MessageDeliveryException(
                        message,
                        "Direct conversation access requires an active friendship"
                );
            }
        }
    }
}