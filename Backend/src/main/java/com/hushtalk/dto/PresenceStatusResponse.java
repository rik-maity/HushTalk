
package com.hushtalk.dto;

import java.time.Instant;

public record PresenceStatusResponse(

        Long userId,

        boolean online,

        Instant lastSeen

) {
}
