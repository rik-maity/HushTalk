
package com.hushtalk.dto;

import jakarta.validation.constraints.NotNull;

public class FriendRequestCreateRequest {

    @NotNull(message = "Recipient ID is required")
    private Long recipientId;

    public Long getRecipientId() {
        return recipientId;
    }

    public void setRecipientId(Long recipientId) {
        this.recipientId = recipientId;
    }
}
