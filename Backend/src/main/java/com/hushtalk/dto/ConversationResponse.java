
package com.hushtalk.dto;

import java.util.List;

public class ConversationResponse {

    private final Long id;
    private final String name;
    private final Long createdBy;
    private final String type;
    private final List<ConversationMemberResponse> members;

    private final boolean canSend;
    private final boolean canCall;

    private final MessagePreviewResponse lastMessage;
    private final long unreadCount;

    public ConversationResponse(
            Long id,
            String name,
            Long createdBy,
            String type,
            List<ConversationMemberResponse> members,
            boolean canSend,
            boolean canCall,
            MessagePreviewResponse lastMessage,
            long unreadCount
    ) {
        this.id = id;
        this.name = name;
        this.createdBy = createdBy;
        this.type = type;
        this.members = members;
        this.canSend = canSend;
        this.canCall = canCall;
        this.lastMessage = lastMessage;
        this.unreadCount = unreadCount;
    }

    public Long getId() {
        return id;
    }

    public String getName() {
        return name;
    }

    public Long getCreatedBy() {
        return createdBy;
    }

    public String getType() {
        return type;
    }

    public List<ConversationMemberResponse> getMembers() {
        return members;
    }

    public boolean isCanSend() {
        return canSend;
    }

    public boolean isCanCall() {
        return canCall;
    }

    public MessagePreviewResponse getLastMessage() {
        return lastMessage;
    }

    public long getUnreadCount() {
        return unreadCount;
    }
}
