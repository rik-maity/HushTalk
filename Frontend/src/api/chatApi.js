
import { api } from "./client";

export async function fetchConversations() {
  const { data } = await api.get("/api/v1/conversations");
  return data;
}

export async function fetchUsers() {
  const { data } = await api.get("/api/v1/users");
  return data;
}

export async function createConversation(name) {
  const { data } = await api.post(
    "/api/v1/conversations",
    { name }
  );

  return data;
}

export async function addConversationMember(
  conversationId,
  userId
) {
  await api.post(
    `/api/v1/conversations/${conversationId}/members`,
    { userId: Number(userId) }
  );
}

export async function fetchMessageHistory(conversationId) {
  const { data } = await api.get(
    `/api/v1/conversations/${conversationId}/messages/cursor`,
    {
      params: { limit: 50 }
    }
  );

  return data.messages || [];
}

// --------------------
// Delivery / read receipts
// --------------------

export async function markMessageDelivered(
  conversationId,
  messageId
) {
  const { data } = await api.post(
    `/api/v1/conversations/${conversationId}/messages/${messageId}/delivered`
  );

  return data;
}

export async function markMessageRead(
  conversationId,
  messageId
) {
  const { data } = await api.post(
    `/api/v1/conversations/${conversationId}/messages/${messageId}/read`
  );

  return data;
}

export async function fetchMessageReceipts(
  conversationId,
  messageId
) {
  const { data } = await api.get(
    `/api/v1/conversations/${conversationId}/messages/${messageId}/receipts`
  );

  return data;
}

// --------------------
// Reactions
// --------------------

export async function fetchMessageReactions(
  conversationId,
  messageId
) {
  const { data } = await api.get(
    `/api/v1/conversations/${conversationId}/messages/${messageId}/reactions`
  );

  return data;
}

export async function addMessageReaction(
  conversationId,
  messageId,
  type
) {
  const { data } = await api.post(
    `/api/v1/conversations/${conversationId}/messages/${messageId}/reactions`,
    { type }
  );

  return data;
}

export async function removeMessageReaction(
  conversationId,
  messageId,
  type
) {
  await api.delete(
    `/api/v1/conversations/${conversationId}/messages/${messageId}/reactions`,
    {
      data: { type }
    }
  );
}

export async function fetchConversationMembers(conversationId) {
  const { data } = await api.get(
    `/api/v1/conversations/${conversationId}/members`
  );

  return data;
}


export async function fetchConversationPresence(conversationId) {
  const { data } = await api.get(
    `/api/v1/presence/conversations/${conversationId}`
  );

  return data;
}

export async function createOrGetDirectConversation(friendId) {
  const { data } = await api.post(
    `/api/v1/conversations/direct/${Number(friendId)}`
  );

  return data;
}

export async function createGroupConversation(name, memberIds) {
  const { data } = await api.post(
    "/api/v1/conversations/groups",
    {
      name,
      memberIds: memberIds.map(Number)
    }
  );

  return data;
}

// --------------------
// Media sharing
// --------------------


export async function uploadMediaMessage(
  conversationId,
  {
    content,
    replyToMessageId,
    clientMessageId,
    files
  },
  onUploadProgress
) {
  const formData = new FormData();

  formData.append("content", content ?? "");

  if (replyToMessageId != null) {
    formData.append(
      "replyToMessageId",
      String(replyToMessageId)
    );
  }

  if (clientMessageId) {
    formData.append("clientMessageId", clientMessageId);
  }

  files.forEach((file) => {
    formData.append("files", file);
  });

  const { data } = await api.post(
    `/api/v1/conversations/${conversationId}/messages/media`,
    formData,
    {
      headers: {
        "Content-Type": null
      },
      onUploadProgress: (event) => {
        if (!event.total) return;

        const percentage = Math.round(
          (event.loaded * 100) / event.total
        );

        onUploadProgress?.(percentage);
      }
    }
  );

  return data;
}


export async function deleteMedia(mediaId) {
  const { data } = await api.delete(
    `/api/v1/media/${mediaId}`
  );

  return data;
}