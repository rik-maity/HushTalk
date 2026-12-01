
package com.hushtalk.dto;

import java.time.LocalDateTime;

public class FriendshipResponse {

    private Long id;
    private PublicUserResponse friend;
    private LocalDateTime createdAt;

    public FriendshipResponse(
            Long id,
            PublicUserResponse friend,
            LocalDateTime createdAt
    ) {
        this.id = id;
        this.friend = friend;
        this.createdAt = createdAt;
    }

    public Long getId() {
        return id;
    }

    public PublicUserResponse getFriend() {
        return friend;
    }

    public LocalDateTime getCreatedAt() {
        return createdAt;
    }
}
