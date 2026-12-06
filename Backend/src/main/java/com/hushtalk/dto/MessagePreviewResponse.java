
package com.hushtalk.dto;

import java.time.LocalDateTime;

public class MessagePreviewResponse {

    private final Long id;
    private final Long senderId;
    private final String content;
    private final LocalDateTime createdAt;
    private final boolean hasAttachments;

    public MessagePreviewResponse(
            Long id,
            Long senderId,
            String content,
            LocalDateTime createdAt,
            boolean hasAttachments
    ) {
        this.id = id;
        this.senderId = senderId;
        this.content = content;
        this.createdAt = createdAt;
        this.hasAttachments = hasAttachments;
    }

    public Long getId() {
        return id;
    }

    public Long getSenderId() {
        return senderId;
    }

    public String getContent() {
        return content;
    }

    public LocalDateTime getCreatedAt() {
        return createdAt;
    }

    public boolean isHasAttachments() {
        return hasAttachments;
    }
}
