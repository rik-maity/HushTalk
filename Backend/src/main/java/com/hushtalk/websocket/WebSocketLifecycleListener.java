package com.hushtalk.websocket;

import com.hushtalk.service.CallSignalingService;
import com.hushtalk.service.PresenceService;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;

import org.springframework.context.event.EventListener;
import org.springframework.messaging.simp.stomp.StompHeaderAccessor;
import org.springframework.stereotype.Component;

import org.springframework.web.socket.messaging.SessionConnectedEvent;
import org.springframework.web.socket.messaging.SessionDisconnectEvent;

import java.security.Principal;

@Component
public class WebSocketLifecycleListener {

    private static final Logger logger =
            LoggerFactory.getLogger(WebSocketLifecycleListener.class);

    private final PresenceService presenceService;
    private final CallSignalingService callSignalingService;

    public WebSocketLifecycleListener(
            PresenceService presenceService,
            CallSignalingService callSignalingService
    ) {
        this.presenceService = presenceService;
        this.callSignalingService = callSignalingService;
    }

    @EventListener
    public void handleSessionConnected(SessionConnectedEvent event) {

        Principal principal = event.getUser();

        if (principal == null) {
            logger.warn(
                    "WebSocket connected without authenticated principal"
            );
            return;
        }

        String sessionId = StompHeaderAccessor
                .wrap(event.getMessage())
                .getSessionId();

        if (sessionId == null) {
            logger.warn(
                    "WebSocket connected without session ID"
            );
            return;
        }

        try {
            Long userId = Long.parseLong(principal.getName());

            presenceService.onUserConnected(
                    userId,
                    sessionId
            );
            callSignalingService.onUserConnected(userId);

            logger.debug(
                    "WebSocket session established | User: {} | Session: {}",
                    userId,
                    sessionId
            );

        } catch (NumberFormatException exception) {
            logger.error(
                    "Invalid WebSocket principal: {}",
                    principal.getName()
            );
        }
    }

    @EventListener
    public void handleSessionDisconnect(SessionDisconnectEvent event) {

        Principal principal = event.getUser();

        if (principal == null || event.getSessionId() == null) {
            return;
        }

        Long userId;

        try {
            userId = Long.parseLong(principal.getName());
        } catch (NumberFormatException exception) {
            logger.error(
                    "Invalid WebSocket principal during disconnect: {}",
                    principal.getName()
            );
            return;
        }

        presenceService.onUserDisconnected(
                userId,
                event.getSessionId()
        );

        // One tab disconnecting must not end a call if another
        // tab/device still has an active Redis session.
        try {
            if (presenceService.getRedisActiveSessionCount(userId) == 0) {
                callSignalingService.endForDisconnectedUser(userId);
            }
        } catch (RuntimeException exception) {
            // Redis being unavailable does not prove that the user is offline.
            logger.warn(
                    "Could not verify remaining sessions after disconnect; "
                            + "leaving call state unchanged for user {}",
                    userId,
                    exception
            );
        }

        logger.debug(
                "WebSocket session closed | User: {} | Session: {}",
                userId,
                event.getSessionId()
        );
    }
}