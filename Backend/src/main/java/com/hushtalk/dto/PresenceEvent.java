
package com.hushtalk.dto;

import java.time.Instant;

public record PresenceEvent(

        Long userId,

        boolean online,

        Instant lastSeen,

        Instant changedAt

) {
}
