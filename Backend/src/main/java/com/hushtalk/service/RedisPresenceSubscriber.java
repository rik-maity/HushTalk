
package com.hushtalk.service;

import com.hushtalk.dto.PresenceEvent;
import com.hushtalk.repository.ConversationMembershipRepository;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;

import org.springframework.data.redis.connection.Message;
import org.springframework.data.redis.connection.MessageListener;

import org.springframework.messaging.simp.SimpMessagingTemplate;
import org.springframework.stereotype.Service;

import java.nio.charset.StandardCharsets;
import java.time.Instant;
import java.util.List;

@Service
public class RedisPresenceSubscriber implements MessageListener {

    private static final Logger logger =
            LoggerFactory.getLogger(RedisPresenceSubscriber.class);

    private final ConversationMembershipRepository membershipRepository;

    private final SimpMessagingTemplate messagingTemplate;

    public RedisPresenceSubscriber(
            ConversationMembershipRepository membershipRepository,
            SimpMessagingTemplate messagingTemplate
    ) {
        this.membershipRepository = membershipRepository;
        this.messagingTemplate = messagingTemplate;
    }

    @Override
    public void onMessage(Message message, byte[] pattern) {

        try {

            String payload = new String(
                    message.getBody(),
                    StandardCharsets.UTF_8
            );

            String[] parts = payload.split("\\|", -1);

            if (parts.length != 4) {
                logger.warn("Invalid Redis presence event received");
                return;
            }

            Long userId = Long.parseLong(parts[0]);

            boolean online = Boolean.parseBoolean(parts[1]);

            Instant lastSeen = parts[2].isBlank()
                    ? null
                    : Instant.parse(parts[2]);

            Instant changedAt = Instant.parse(parts[3]);

            PresenceEvent event = new PresenceEvent(
                    userId,
                    online,
                    lastSeen,
                    changedAt
            );

            broadcastToConversations(event);

        } catch (RuntimeException exception) {

            logger.error(
                    "Failed to process Redis presence event",
                    exception
            );
        }
    }

    private void broadcastToConversations(PresenceEvent event) {

        List<Long> conversationIds =
                membershipRepository.findConversationIdsByUserId(
                        event.userId()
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
    }
}
