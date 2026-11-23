
package com.hushtalk.config;

import com.hushtalk.security.JwtStompInterceptor;

import org.springframework.beans.factory.annotation.Qualifier;
import org.springframework.beans.factory.annotation.Value;

import org.springframework.context.annotation.Configuration;

import org.springframework.messaging.simp.config.ChannelRegistration;
import org.springframework.messaging.simp.config.MessageBrokerRegistry;

import org.springframework.scheduling.TaskScheduler;

import org.springframework.web.socket.config.annotation.EnableWebSocketMessageBroker;
import org.springframework.web.socket.config.annotation.StompEndpointRegistry;
import org.springframework.web.socket.config.annotation.WebSocketMessageBrokerConfigurer;

@Configuration
@EnableWebSocketMessageBroker
public class WebSocketConfig
        implements WebSocketMessageBrokerConfigurer {

    private final String[] allowedOrigins;

    private final JwtStompInterceptor jwtStompInterceptor;

    private final TaskScheduler taskScheduler;

    private final long heartbeatIntervalMs;


    public WebSocketConfig(

            @Value("${app.cors.allowed-origins}")
            String[] allowedOrigins,

            JwtStompInterceptor jwtStompInterceptor,

            @Qualifier("webSocketTaskScheduler")
            TaskScheduler taskScheduler,

            @Value("${app.websocket.heartbeat-interval-ms:10000}")
            long heartbeatIntervalMs

    ) {

        this.allowedOrigins = allowedOrigins;

        this.jwtStompInterceptor = jwtStompInterceptor;

        this.taskScheduler = taskScheduler;

        this.heartbeatIntervalMs = heartbeatIntervalMs;
    }


    // =====================================================
    // 1. INBOUND CHANNEL INTERCEPTOR
    // =====================================================

    @Override
    public void configureClientInboundChannel(
            ChannelRegistration registration
    ) {

        registration.interceptors(jwtStompInterceptor);
    }


    // =====================================================
    // 2. STOMP ENDPOINT
    // =====================================================

    @Override
    public void registerStompEndpoints(
            StompEndpointRegistry registry
    ) {

        registry.addEndpoint("/ws")
                .setAllowedOrigins(allowedOrigins);
    }


    // =====================================================
    // 3. MESSAGE BROKER + HEARTBEAT
    // =====================================================

    @Override
    public void configureMessageBroker(
            MessageBrokerRegistry registry
    ) {

        registry.setApplicationDestinationPrefixes("/app");

        registry.setUserDestinationPrefix("/user");

        registry.enableSimpleBroker("/topic", "/queue")
                .setHeartbeatValue(new long[]{
                        heartbeatIntervalMs,
                        heartbeatIntervalMs
                })
                .setTaskScheduler(taskScheduler);
    }

}
