
package com.hushtalk.websocket;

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


    public WebSocketLifecycleListener(
            PresenceService presenceService
    ) {
        this.presenceService = presenceService;
    }


    // =====================================================
    // 1. SUCCESSFUL CONNECTION
    // =====================================================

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

        Long userId;

        try {

            userId = Long.parseLong(principal.getName());

        } catch (NumberFormatException exception) {

            logger.error(
                    "Invalid WebSocket principal: {}",
                    principal.getName()
            );

            return;
        }

        presenceService.onUserConnected(
                userId,
                sessionId
        );

        logger.info(
                "WebSocket session established | User: {} | Session: {}",
                userId,
                sessionId
        );
    }


    // =====================================================
    // 2. DISCONNECTION
    // =====================================================

    @EventListener
    public void handleSessionDisconnect(SessionDisconnectEvent event) {

        Principal principal = event.getUser();

        if (principal == null) {

            logger.warn(
                    "WebSocket disconnected without authenticated principal | Session: {}",
                    event.getSessionId()
            );

            return;
        }

        String sessionId = event.getSessionId();

        if (sessionId == null) {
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
                sessionId
        );

        logger.info(
                "WebSocket session closed | User: {} | Session: {}",
                userId,
                sessionId
        );
    }

}
