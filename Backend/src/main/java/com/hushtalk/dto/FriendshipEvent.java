
package com.hushtalk.dto;

import java.time.Instant;

public record FriendshipEvent(
        Long userId,
        Long friendId,
        String action,
        Instant changedAt
) {
}
