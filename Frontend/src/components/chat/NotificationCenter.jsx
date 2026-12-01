import { useState } from "react";
import { Bell, CheckCheck } from "lucide-react";

export default function NotificationCenter({
  manager,
  onOpenNotification
}) {
  const [open, setOpen] = useState(false);

  const {
    notifications,
    loading,
    unreadCount,
    markRead,
    markAllRead
  } = manager;

  async function handleNotificationClick(notification) {
    if (!notification.read) {
      await markRead(notification.id);
    }

    onOpenNotification?.(notification);
    setOpen(false);
  }

  return (
    <div className="relative">
      <button
        type="button"
        title="Notifications"
        onClick={() => setOpen((value) => !value)}
        className="relative grid h-10 w-10 place-items-center rounded-xl bg-slate-100 text-slate-600 hover:bg-slate-200"
      >
        <Bell size={19} />

        {unreadCount > 0 && (
          <span className="absolute -right-1 -top-1 grid h-5 min-w-5 place-items-center rounded-full bg-rose-500 px-1 text-[10px] font-bold text-white">
            {unreadCount > 99 ? "99+" : unreadCount}
          </span>
        )}
      </button>

      {open && (
        <div className="absolute right-0 top-12 z-50 w-[min(360px,calc(100vw-32px))] overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xl">

          <div className="flex items-center justify-between border-b border-slate-100 px-4 py-3">
            <div>
              <h3 className="text-sm font-bold text-slate-900">
                Notifications
              </h3>
              <p className="text-xs text-slate-400">
                {unreadCount} unread
              </p>
            </div>

            {unreadCount > 0 && (
              <button
                type="button"
                onClick={markAllRead}
                className="flex items-center gap-1 text-xs font-semibold text-indigo-600 hover:text-indigo-800"
              >
                <CheckCheck size={14} />
                Mark all read
              </button>
            )}
          </div>

          <div className="max-h-[420px] overflow-y-auto">

            {loading && (
              <p className="p-6 text-center text-sm text-slate-400">
                Loading notifications...
              </p>
            )}

            {!loading && notifications.length === 0 && (
              <p className="p-8 text-center text-sm text-slate-400">
                You're all caught up.
              </p>
            )}

            {notifications.map((notification) => (
              <button
                key={notification.id}
                type="button"
                onClick={() =>
                  void handleNotificationClick(notification)
                }
                className={`block w-full border-b border-slate-100 px-4 py-3 text-left transition hover:bg-slate-50 ${
                  notification.read ? "bg-white" : "bg-indigo-50/60"
                }`}
              >
                <div className="flex items-start gap-3">
                  <span
                    className={`mt-1 h-2 w-2 shrink-0 rounded-full ${
                      notification.read
                        ? "bg-transparent"
                        : "bg-indigo-600"
                    }`}
                  />

                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-semibold text-slate-800">
                      {notification.title}
                    </p>

                    <p className="mt-1 text-xs leading-5 text-slate-500">
                      {notification.body}
                    </p>

                    <p className="mt-1 text-[10px] text-slate-400">
                      {new Date(
                        notification.createdAt
                      ).toLocaleString()}
                    </p>
                  </div>
                </div>
              </button>
            ))}

          </div>
        </div>
      )}
    </div>
  );
}