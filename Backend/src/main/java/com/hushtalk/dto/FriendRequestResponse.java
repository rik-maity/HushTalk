
package com.hushtalk.dto;

import com.hushtalk.entity.FriendRequestStatus;
import java.time.LocalDateTime;

public class FriendRequestResponse {

    private Long id;
    private PublicUserResponse requester;
    private PublicUserResponse recipient;
    private FriendRequestStatus status;
    private LocalDateTime createdAt;

    public FriendRequestResponse(
            Long id,
            PublicUserResponse requester,
            PublicUserResponse recipient,
            FriendRequestStatus status,
            LocalDateTime createdAt
    ) {
        this.id = id;
        this.requester = requester;
        this.recipient = recipient;
        this.status = status;
        this.createdAt = createdAt;
    }

    public Long getId() {
        return id;
    }

    public PublicUserResponse getRequester() {
        return requester;
    }

    public PublicUserResponse getRecipient() {
        return recipient;
    }

    public FriendRequestStatus getStatus() {
        return status;
    }

    public LocalDateTime getCreatedAt() {
        return createdAt;
    }
}
