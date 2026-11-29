
package com.hushtalk.service;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.data.redis.core.StringRedisTemplate;
import org.springframework.data.redis.core.script.DefaultRedisScript;
import org.springframework.stereotype.Service;

import java.time.Instant;
import java.util.List;
import java.util.Set;

@Service
public class RedisPresenceStore {

    private static final String KEY_PREFIX =
            "hushtalk:presence:user:";

    private static final String SESSIONS_SUFFIX = ":sessions";
    private static final String LAST_SEEN_SUFFIX = ":last-seen";
    private static final String PENDING_SUFFIX = ":pending-offline";

    private static final DefaultRedisScript<Long> REGISTER_SCRIPT =
            new DefaultRedisScript<>("""
                    redis.call('ZREMRANGEBYSCORE', KEYS[1], '-inf', ARGV[3])

                    local wasOnline =
                        redis.call('ZCARD', KEYS[1]) > 0
                        or redis.call('EXISTS', KEYS[3]) == 1

                    redis.call('ZADD', KEYS[1], ARGV[2], ARGV[1])
                    redis.call('DEL', KEYS[2], KEYS[3])

                    if wasOnline then
                        return 1
                    end

                    return 0
                    """, Long.class);

    private static final DefaultRedisScript<Long> BEGIN_DISCONNECT_SCRIPT =
            new DefaultRedisScript<>("""
                    redis.call('ZREMRANGEBYSCORE', KEYS[1], '-inf', ARGV[3])

                    local removed = redis.call('ZREM', KEYS[1], ARGV[1])

                    if removed == 0 then
                        return 0
                    end

                    if redis.call('ZCARD', KEYS[1]) == 0 then
                        redis.call(
                            'SET',
                            KEYS[2],
                            ARGV[2],
                            'PX',
                            ARGV[4]
                        )
                        return 1
                    end

                    return 0
                    """, Long.class);

    private static final DefaultRedisScript<Long> COMPLETE_OFFLINE_SCRIPT =
            new DefaultRedisScript<>("""
                    redis.call('ZREMRANGEBYSCORE', KEYS[1], '-inf', ARGV[3])

                    local pending = redis.call('GET', KEYS[2])

                    if pending ~= ARGV[1] then
                        return 0
                    end

                    if redis.call('ZCARD', KEYS[1]) > 0 then
                        redis.call('DEL', KEYS[2])
                        return 0
                    end

                    redis.call('DEL', KEYS[2])
                    redis.call('SET', KEYS[3], ARGV[2])

                    return 1
                    """, Long.class);

    private static final DefaultRedisScript<Long> ONLINE_SCRIPT =
            new DefaultRedisScript<>("""
                    redis.call('ZREMRANGEBYSCORE', KEYS[1], '-inf', ARGV[1])

                    if redis.call('ZCARD', KEYS[1]) > 0
                        or redis.call('EXISTS', KEYS[2]) == 1 then
                        return 1
                    end

                    return 0
                    """, Long.class);

    private static final DefaultRedisScript<Long> SESSION_COUNT_SCRIPT =
            new DefaultRedisScript<>("""
                    redis.call('ZREMRANGEBYSCORE', KEYS[1], '-inf', ARGV[1])
                    return redis.call('ZCARD', KEYS[1])
                    """, Long.class);

    private static final DefaultRedisScript<Long> SESSION_LIST_SCRIPT =
            new DefaultRedisScript<>("""
                    redis.call('ZREMRANGEBYSCORE', KEYS[1], '-inf', ARGV[1])
                    return 1
                    """, Long.class);

    private final StringRedisTemplate redisTemplate;
    private final long sessionTtlMillis;

    public RedisPresenceStore(
            StringRedisTemplate redisTemplate,
            @Value("${app.presence.redis-session-ttl-ms:45000}")
            long sessionTtlMillis
    ) {
        if (sessionTtlMillis <= 0) {
            throw new IllegalArgumentException(
                    "Redis session TTL must be greater than zero"
            );
        }

        this.redisTemplate = redisTemplate;
        this.sessionTtlMillis = sessionTtlMillis;
    }

    // Returns true if the user was already online.
    public boolean registerSession(Long userId, String sessionId) {

        validate(userId, sessionId);

        Long result = redisTemplate.execute(
                REGISTER_SCRIPT,
                List.of(
                        sessionsKey(userId),
                        lastSeenKey(userId),
                        pendingKey(userId)
                ),
                sessionId,
                String.valueOf(expiresAtMillis()),
                String.valueOf(System.currentTimeMillis())
        );

        return result != null && result == 1;
    }

    // Refresh only an existing session.
    public void refreshSession(Long userId, String sessionId) {

        validate(userId, sessionId);

        String script = """
                return redis.call(
                    'ZADD',
                    KEYS[1],
                    'XX',
                    ARGV[1],
                    ARGV[2]
                )
                """;

        redisTemplate.execute(
                new DefaultRedisScript<>(script, Long.class),
                List.of(sessionsKey(userId)),
                String.valueOf(expiresAtMillis()),
                sessionId
        );
    }

    // Returns true when this was the final active session.
    public boolean beginDisconnect(
            Long userId,
            String sessionId,
            String token,
            long gracePeriodMillis
    ) {

        validate(userId, sessionId);

        if (token == null || token.isBlank()) {
            throw new IllegalArgumentException(
                    "Disconnect token cannot be blank"
            );
        }

        if (gracePeriodMillis < 0) {
            throw new IllegalArgumentException(
                    "Grace period cannot be negative"
            );
        }

        long pendingTtlMillis = gracePeriodMillis + 60_000L;

        Long result = redisTemplate.execute(
                BEGIN_DISCONNECT_SCRIPT,
                List.of(
                        sessionsKey(userId),
                        pendingKey(userId)
                ),
                sessionId,
                token,
                String.valueOf(System.currentTimeMillis()),
                String.valueOf(pendingTtlMillis)
        );

        return result != null && result == 1;
    }

    // Returns true only if this token is still valid
    // and the user has no active sessions.
    public boolean completeOffline(
            Long userId,
            String token,
            Instant lastSeen
    ) {

        validateUserId(userId);

        if (token == null || token.isBlank() || lastSeen == null) {
            throw new IllegalArgumentException(
                    "Invalid offline transition data"
            );
        }

        Long result = redisTemplate.execute(
                COMPLETE_OFFLINE_SCRIPT,
                List.of(
                        sessionsKey(userId),
                        pendingKey(userId),
                        lastSeenKey(userId)
                ),
                token,
                lastSeen.toString(),
                String.valueOf(System.currentTimeMillis())
        );

        return result != null && result == 1;
    }

    public boolean isUserOnline(Long userId) {

        validateUserId(userId);

        Long result = redisTemplate.execute(
                ONLINE_SCRIPT,
                List.of(
                        sessionsKey(userId),
                        pendingKey(userId)
                ),
                String.valueOf(System.currentTimeMillis())
        );

        return result != null && result == 1;
    }

    public long getActiveSessionCount(Long userId) {

        validateUserId(userId);

        Long count = redisTemplate.execute(
                SESSION_COUNT_SCRIPT,
                List.of(sessionsKey(userId)),
                String.valueOf(System.currentTimeMillis())
        );

        return count == null ? 0 : count;
    }

    public Set<String> getActiveSessions(Long userId) {

        validateUserId(userId);

        redisTemplate.execute(
                SESSION_LIST_SCRIPT,
                List.of(sessionsKey(userId)),
                String.valueOf(System.currentTimeMillis())
        );

        Set<String> sessions = redisTemplate.opsForZSet()
                .range(sessionsKey(userId), 0, -1);

        return sessions == null ? Set.of() : Set.copyOf(sessions);
    }

    public Instant getLastSeen(Long userId) {

        validateUserId(userId);

        String value = redisTemplate.opsForValue()
                .get(lastSeenKey(userId));

        return value == null ? null : Instant.parse(value);
    }

    private double expiresAtMillis() {
        return System.currentTimeMillis() + sessionTtlMillis;
    }

    private String sessionsKey(Long userId) {
        return KEY_PREFIX + userId + SESSIONS_SUFFIX;
    }

    private String lastSeenKey(Long userId) {
        return KEY_PREFIX + userId + LAST_SEEN_SUFFIX;
    }

    private String pendingKey(Long userId) {
        return KEY_PREFIX + userId + PENDING_SUFFIX;
    }

    private void validate(Long userId, String sessionId) {

        validateUserId(userId);

        if (sessionId == null || sessionId.isBlank()) {
            throw new IllegalArgumentException(
                    "Session ID cannot be blank"
            );
        }
    }

    private void validateUserId(Long userId) {

        if (userId == null) {
            throw new IllegalArgumentException(
                    "User ID cannot be null"
            );
        }
    }
}
