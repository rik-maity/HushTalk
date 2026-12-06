
import {
  LogOut,
  Plus,
  Search,
  UserPlus,
  UserRound,
  ShieldCheck,
} from "lucide-react";

import NotificationCenter from "./NotificationCenter";
import Avatar from "../ui/Avatar";
import { formatLastSeen } from "../../utils/presence";

export default function ConversationSidebar({
  conversations = [],
  selectedId,
  onSelect,
  onCreate,
  onFindFriends,
  onLogout,
  search = "",
  onSearch,
  currentUserId,
  onAccountSecurity,
  notifications,
  onOpenNotification,
  presenceByConversation = {}
}) {
  // =====================================================
  // 1. SEARCH
  // =====================================================

  const normalizedSearch = String(search || "").trim().toLowerCase();

  const filtered = conversations.filter((conversation) => {
    const searchableText = [
      conversation.name,
      conversation.id
    ]
      .filter(Boolean)
      .join(" ")
      .toLowerCase();

    return searchableText.includes(normalizedSearch);
  });

  // =====================================================
  // 2. MESSAGE PREVIEW
  // =====================================================

  const getMessagePreview = (conversation) => {
    const lastMessage = conversation.lastMessage;

    if (!lastMessage) {
      return `Conversation #${conversation.id}`;
    }

    const isOwnMessage =
      Number(lastMessage.senderId) === Number(currentUserId);

    const content = String(lastMessage.content || "").trim();

    let messageContent = content;

    if (!messageContent) {
      messageContent =
  lastMessage.hasAttachments ||
  lastMessage.attachments?.length > 0 ||
  lastMessage.media
    ? "Media attachment"
    : "Message";
    }

    return `${isOwnMessage ? "You: " : ""}${messageContent}`;
  };

  // =====================================================
  // 3. PRESENCE
  // =====================================================

  const getPresenceDetails = (conversation) => {
    const presence =
      presenceByConversation[Number(conversation.id)];

    const members = (presence?.members || []).filter(
      (member) =>
        Number(member.id) !== Number(currentUserId)
    );

    const statuses = members.map(
      (member) => presence?.statuses?.[Number(member.id)]
    );

    const knownStatuses = statuses.filter(Boolean);

    const isPresenceLoaded =
      members.length > 0 &&
      knownStatuses.length === members.length;

    const onlineCount = statuses.filter(
      (status) => status?.online === true
    ).length;

    if (!isPresenceLoaded) {
      return {
        loaded: false,
        online: false,
        label: null
      };
    }

    if (members.length === 1) {
      const status = statuses[0];

      return {
        loaded: true,
        online: status.online === true,
        label: status.online
          ? "Online"
          : formatLastSeen(status.lastSeen)
      };
    }

    return {
      loaded: true,
      online: onlineCount > 0,
      label: `${onlineCount} of ${members.length} online`
    };
  };

  // =====================================================
  // 4. UI
  // =====================================================

  return (
    <aside className="flex w-full shrink-0 flex-col border-r border-slate-100 md:w-[330px] lg:w-[360px]">

      {/* HEADER */}

      <div className="flex items-center justify-between px-5 pb-4 pt-6">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.18em] text-brand">
            HushTalk
          </p>

          <h1 className="mt-1 text-2xl font-bold">
            Messages
          </h1>
        </div>

        <div className="flex items-center gap-2">
          <NotificationCenter
            manager={notifications}
            onOpenNotification={onOpenNotification}
          />

          <button
            type="button"
            onClick={onFindFriends}
            title="Find friends"
            aria-label="Find friends"
            className="grid h-10 w-10 place-items-center rounded-xl bg-indigo-50 text-indigo-600 transition hover:bg-indigo-100"
          >
            <UserPlus size={19} />
          </button>

          <button
            type="button"
            onClick={onCreate}
            title="Create group"
            aria-label="Create group"
            className="grid h-10 w-10 place-items-center rounded-xl bg-brand text-white transition hover:bg-indigo-600"
          >
            <Plus size={19} />
          </button>
        </div>
      </div>

      {/* SEARCH */}

      <div className="px-4 pb-4">
        <div className="flex items-center gap-2 rounded-xl bg-slate-100 px-3 py-2.5 text-slate-400">
          <Search size={17} />

          <input
            type="search"
            value={search}
            onChange={(event) => onSearch(event.target.value)}
            placeholder="Search conversations"
            aria-label="Search conversations"
            className="w-full bg-transparent text-sm text-ink outline-none placeholder:text-slate-400"
          />
        </div>
      </div>

      {/* CONVERSATIONS */}

      <div className="flex-1 overflow-y-auto px-3">
        <div className="mb-2 px-2 text-[11px] font-bold uppercase tracking-[0.16em] text-slate-400">
          Your conversations
        </div>

        {filtered.map((conversation) => {
          const lastMessage = conversation.lastMessage;

          const preview = getMessagePreview(conversation);

          const unreadCount = Math.max(
            0,
            Number(conversation.unreadCount || 0)
          );

          const presence = getPresenceDetails(conversation);

          const isSelected =
            Number(selectedId) === Number(conversation.id);

          const isReadOnly = conversation.canSend === false;

          return (
            <button
              key={conversation.id}
              type="button"
              onClick={() => onSelect(conversation)}
              aria-pressed={isSelected}
              aria-label={`${conversation.name || "Conversation"}${
                unreadCount > 0
                  ? `, ${unreadCount} unread messages`
                  : ""
              }${isReadOnly ? ", read only" : ""}`}
              className={`mb-1 flex w-full items-center gap-3 rounded-2xl p-3 text-left transition ${
                isSelected
                  ? "bg-brand-soft"
                  : "hover:bg-slate-50"
              }`}
            >
              {/* AVATAR + PRESENCE DOT */}

              <div className="relative shrink-0">
                <Avatar label={conversation.name} />

                {presence.loaded && (
                  <span
                    className={`absolute bottom-0 right-0 h-3 w-3 rounded-full border-2 border-white ${
                      presence.online
                        ? "bg-emerald-500"
                        : "bg-slate-400"
                    }`}
                  />
                )}
              </div>

              {/* CONVERSATION DETAILS */}

              <div className="min-w-0 flex-1">
                {/* NAME + STATUS */}

                <div className="flex items-center justify-between gap-2">
                  <div className="flex min-w-0 items-center gap-1.5">
                    <span className="truncate text-sm font-semibold text-ink">
                      {conversation.name || `Conversation #${conversation.id}`}
                    </span>
                  </div>

                  {presence.loaded && presence.online && (
                    <span className="shrink-0 text-[10px] font-medium text-emerald-600">
                      Online
                    </span>
                  )}
                </div>

                {/* PRESENCE */}

                {presence.loaded && (
                  <div
                    className={`mt-1 truncate text-[11px] ${
                      presence.online
                        ? "text-emerald-600"
                        : "text-slate-400"
                    }`}
                  >
                    {presence.label}
                  </div>
                )}

                {/* LAST MESSAGE */}

                <div className="mt-1 truncate text-xs text-slate-400">
                  {preview}
                </div>
              </div>

              {/* UNREAD COUNT */}

              {unreadCount > 0 ? (
                <span className="grid h-5 min-w-5 shrink-0 place-items-center rounded-full bg-brand px-1.5 text-[10px] font-bold text-white">
                  {unreadCount > 99 ? "99+" : unreadCount}
                </span>
              ) : null}
            </button>
          );
        })}

        {!filtered.length && (
          <div className="px-3 py-8 text-center text-sm text-slate-400">
            {normalizedSearch
              ? "No conversations found."
              : "No conversations yet."}
          </div>
        )}
      </div>

      {/* PROFILE / LOGOUT */}

      <div className="border-t border-slate-100 p-4">
        <div className="flex items-center gap-3">
          <div className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-slate-100 text-slate-500">
            <UserRound size={17} />
          </div>

          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-semibold">
              Signed in
            </p>

            <p className="text-xs text-slate-400">
              User ID: {currentUserId ?? "—"}
            </p>
          </div>

          <button
            type="button"
            onClick={onAccountSecurity}
            title="Account security"
            aria-label="Account security"
            className="rounded-lg p-2 text-slate-400 transition hover:bg-slate-100 hover:text-brand"
          >
            <ShieldCheck size={17} />
          </button>

          <button
            type="button"
            onClick={onLogout}
            title="Sign out"
            aria-label="Sign out"
            className="rounded-lg p-2 text-slate-400 transition hover:bg-slate-100 hover:text-rose-600"
          >
            <LogOut size={17} />
          </button>
        </div>
      </div>
    </aside>
  );
}
