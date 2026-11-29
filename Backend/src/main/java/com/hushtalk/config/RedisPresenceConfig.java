
package com.hushtalk.config;

import com.hushtalk.service.RedisPresenceSubscriber;

import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;

import org.springframework.data.redis.connection.RedisConnectionFactory;
import org.springframework.data.redis.listener.ChannelTopic;
import org.springframework.data.redis.listener.RedisMessageListenerContainer;

@Configuration
public class RedisPresenceConfig {

    @Bean
    public ChannelTopic presenceTopic() {
        return new ChannelTopic("hushtalk:presence:events");
    }

    @Bean
    public RedisMessageListenerContainer redisMessageListenerContainer(
            RedisConnectionFactory connectionFactory,
            RedisPresenceSubscriber subscriber,
            ChannelTopic presenceTopic
    ) {

        RedisMessageListenerContainer container =
                new RedisMessageListenerContainer();

        container.setConnectionFactory(connectionFactory);

        container.addMessageListener(
                subscriber,
                presenceTopic
        );

        return container;
    }
}
