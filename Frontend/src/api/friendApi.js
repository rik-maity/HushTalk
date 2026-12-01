
import { api } from "./client";

// User discovery

export async function searchUsers(username) {
  const { data } = await api.get("/api/v1/users/search", {
    params: { username }
  });

  return data;
}

export async function fetchPublicProfile(userId) {
  const { data } = await api.get(`/api/v1/users/${userId}`);
  return data;
}

// Friend requests

export async function sendFriendRequest(recipientId) {
  const { data } = await api.post(
    "/api/v1/friend-requests",
    { recipientId: Number(recipientId) }
  );

  return data;
}

export async function fetchIncomingRequests() {
  const { data } = await api.get(
    "/api/v1/friend-requests/incoming"
  );

  return data;
}

export async function fetchOutgoingRequests() {
  const { data } = await api.get(
    "/api/v1/friend-requests/outgoing"
  );

  return data;
}

export async function acceptFriendRequest(requestId) {
  const { data } = await api.post(
    `/api/v1/friend-requests/${requestId}/accept`
  );

  return data;
}

export async function declineFriendRequest(requestId) {
  const { data } = await api.post(
    `/api/v1/friend-requests/${requestId}/decline`
  );

  return data;
}

export async function cancelFriendRequest(requestId) {
  await api.delete(
    `/api/v1/friend-requests/${requestId}`
  );
}

// Friendships

export async function fetchFriends() {
  const { data } = await api.get("/api/v1/friends");
  return data;
}

export async function removeFriend(userId) {
  await api.delete(`/api/v1/friends/${userId}`);
}
