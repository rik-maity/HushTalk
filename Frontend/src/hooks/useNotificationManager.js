import {
  useCallback,
  useEffect,
  useState
} from "react";

import {
  fetchNotifications,
  markNotificationRead,
  markAllNotificationsRead
} from "../api/notificationApi";

export default function useNotificationManager() {
  const [notifications, setNotifications] = useState([]);
  const [loading, setLoading] = useState(true);

  const loadNotifications = useCallback(async () => {
    try {
      const data = await fetchNotifications();
      setNotifications(data);
    } catch (error) {
      console.error("Could not load notifications:", error);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadNotifications();
  }, [loadNotifications]);

  const handleIncomingNotification = useCallback((incoming) => {
    if (!incoming?.id) return;

    setNotifications((current) => {
      const alreadyExists = current.some(
        (item) => Number(item.id) === Number(incoming.id)
      );

      if (alreadyExists) return current;

      return [incoming, ...current];
    });
  }, []);

  const markRead = useCallback(async (notificationId) => {
    const id = Number(notificationId);

    setNotifications((current) =>
      current.map((item) =>
        Number(item.id) === id
          ? { ...item, read: true }
          : item
      )
    );

    try {
      const updated = await markNotificationRead(id);

      setNotifications((current) =>
        current.map((item) =>
          Number(item.id) === id ? updated : item
        )
      );
    } catch (error) {
      console.error("Could not mark notification as read:", error);
      void loadNotifications();
    }
  }, [loadNotifications]);

  const markAllRead = useCallback(async () => {
    setNotifications((current) =>
      current.map((item) => ({ ...item, read: true }))
    );

    try {
      await markAllNotificationsRead();
    } catch (error) {
      console.error("Could not mark all notifications as read:", error);
      void loadNotifications();
    }
  }, [loadNotifications]);

  const unreadCount = notifications.filter(
    (item) => !item.read
  ).length;

  return {
    notifications,
    loading,
    unreadCount,
    loadNotifications,
    handleIncomingNotification,
    markRead,
    markAllRead
  };
}