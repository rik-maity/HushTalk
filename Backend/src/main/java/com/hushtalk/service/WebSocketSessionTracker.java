
package com.hushtalk.service;

import org.springframework.stereotype.Service;

import java.util.Map;
import java.util.Set;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.atomic.AtomicBoolean;

@Service
public class WebSocketSessionTracker {

    private final Map<Long, Set<String>> userSessions =
            new ConcurrentHashMap<>();


    // =====================================================
    // 1. REGISTER SESSION
    // Returns true only when the user transitions OFFLINE -> ONLINE
    // =====================================================

    public boolean registerSession(Long userId, String sessionId) {

        if (userId == null || sessionId == null) {
            return false;
        }

        AtomicBoolean becameOnline = new AtomicBoolean(false);

        userSessions.compute(userId, (id, sessions) -> {

            if (sessions == null) {
                sessions = ConcurrentHashMap.newKeySet();
            }

            boolean wasOffline = sessions.isEmpty();

            boolean added = sessions.add(sessionId);

            if (wasOffline && added) {
                becameOnline.set(true);
            }

            return sessions;
        });

        return becameOnline.get();
    }


    // =====================================================
    // 2. REMOVE SESSION
    // Returns true only when the user transitions ONLINE -> OFFLINE
    // =====================================================

    public boolean removeSession(Long userId, String sessionId) {

        if (userId == null || sessionId == null) {
            return false;
        }

        AtomicBoolean becameOffline = new AtomicBoolean(false);

        userSessions.computeIfPresent(userId, (id, sessions) -> {

            boolean removed = sessions.remove(sessionId);

            if (removed && sessions.isEmpty()) {
                becameOffline.set(true);
                return null;
            }

            return sessions;
        });

        return becameOffline.get();
    }


    // =====================================================
    // 3. CHECK USER CONNECTION
    // =====================================================

    public boolean isUserConnected(Long userId) {

        Set<String> sessions = userSessions.get(userId);

        return sessions != null && !sessions.isEmpty();
    }


    // =====================================================
    // 4. GET ACTIVE SESSION COUNT
    // =====================================================

    public int getActiveSessionCount(Long userId) {

        Set<String> sessions = userSessions.get(userId);

        return sessions == null ? 0 : sessions.size();
    }


    // =====================================================
    // 5. GET ACTIVE SESSIONS
    // =====================================================

    public Set<String> getActiveSessions(Long userId) {

        Set<String> sessions = userSessions.get(userId);

        return sessions == null
                ? Set.of()
                : Set.copyOf(sessions);
    }


    // =====================================================
    // 6. TOTAL ACTIVE CONNECTIONS
    // =====================================================

    public int getTotalActiveSessionCount() {

        return userSessions.values()
                .stream()
                .mapToInt(Set::size)
                .sum();
    }


    // =====================================================
    // 7. TOTAL CONNECTED USERS
    // =====================================================

    public int getConnectedUserCount() {

        return userSessions.size();
    }

}
