import { api } from "./client";

export async function fetchNotifications() {
  const { data } = await api.get("/api/v1/notifications");
  return data;
}

export async function fetchUnreadNotificationCount() {
  const { data } = await api.get(
    "/api/v1/notifications/unread-count"
  );
  return data.count;
}

export async function markNotificationRead(notificationId) {
  const { data } = await api.patch(
    `/api/v1/notifications/${notificationId}/read`
  );
  return data;
}

export async function markAllNotificationsRead() {
  await api.patch("/api/v1/notifications/read-all");
}