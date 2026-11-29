
package com.hushtalk.service;

import com.hushtalk.dto.PresenceEvent;

import org.springframework.data.redis.core.StringRedisTemplate;
import org.springframework.data.redis.listener.ChannelTopic;
import org.springframework.stereotype.Service;

@Service
public class RedisPresencePublisher {

    private final StringRedisTemplate redisTemplate;

    private final ChannelTopic presenceTopic;

    public RedisPresencePublisher(
            StringRedisTemplate redisTemplate,
            ChannelTopic presenceTopic
    ) {
        this.redisTemplate = redisTemplate;
        this.presenceTopic = presenceTopic;
    }

    public void publish(PresenceEvent event) {

        String lastSeen = event.lastSeen() == null
                ? ""
                : event.lastSeen().toString();

        String payload = String.join(
                "|",
                event.userId().toString(),
                Boolean.toString(event.online()),
                lastSeen,
                event.changedAt().toString()
        );

        redisTemplate.convertAndSend(
                presenceTopic.getTopic(),
                payload
        );
    }
}
