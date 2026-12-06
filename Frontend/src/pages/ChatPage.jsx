import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState
} from "react";

import { MessageCircle } from "lucide-react";
import { useLocation, useNavigate } from "react-router-dom";

import { useAuth } from "../context/useAuth";
import { getUserIdFromToken } from "../api/client";

import useInboxSocket from "../hooks/useinboxSocket";
import useConversationSocket from "../hooks/useConversationSocket";

import useConversationManager from "../hooks/chat/useConversationManager";
import useMessageManager from "../hooks/chat/useMessageManager";
import useTypingManager from "../hooks/chat/useTypingManager";
import useCallManager from "../hooks/chat/useCallManager";

import usePresenceManager from "../hooks/usePresenceManager";
import useNotificationManager from "../hooks/useNotificationManager";

import ConversationSidebar from "../components/chat/ConversationSidebar";
import ChatHeader from "../components/chat/ChatHeader";
import MessageList from "../components/chat/MessageList";
import MessageComposer from "../components/chat/MessageComposer";
import CreateGroupModal from "../components/chat/CreateGroupModal";

import Alert from "../components/ui/Alert";
import CallDialog from "../components/chat/CallDialog";

export default function ChatPage() {
  const location = useLocation();
  const navigate = useNavigate();

  const { auth, logout } = useAuth();

  const [pageError, setPageError] = useState("");

  const notifications = useNotificationManager();

  // Prevent duplicate inbox events from increasing unread counts.
  const processedInboxMessageIdsRef = useRef(new Set());

  // =====================================================
  // 1. CURRENT USER
  // =====================================================

  const currentUserId = useMemo(
    () => getUserIdFromToken(auth.accessToken),
    [auth.accessToken]
  );

  // =====================================================
  // 2. CONVERSATION MANAGER
  // =====================================================

  const conversations = useConversationManager({
    setPageError
  });

  const {
    selected,
    setSelected,
    setConversations,
    users,
    friends,
    search,
    setSearch,
    loading,
    modalOpen,
    setModalOpen,
    groupName,
    setGroupName,
    selectedFriendIds,
    toggleSelectedFriend,
    creating,
    handleSelectConversation,
    refreshConversations,
    handleCreateGroup,
    handleFriendshipRemoved
  } = conversations;

  // Open a conversation passed through navigation state.
  useEffect(() => {
    const incomingConversation = location.state?.openConversation;

    if (!incomingConversation?.id) {
      return;
    }

    void refreshConversations(incomingConversation.id)
      .catch((error) => {
        setPageError(
          error?.response?.data?.message ||
          "Could not open this conversation."
        );
      });

    navigate("/", {
      replace: true,
      state: null
    });
  }, [
    location.state,
    refreshConversations,
    navigate
  ]);

  // =====================================================
  // 3. PRESENCE MANAGER
  // =====================================================

  const presence = usePresenceManager({
    accessToken: auth.accessToken,
    conversations: conversations.conversations,
    currentUserId,
    setPageError
  });

  // =====================================================
  // 4. MESSAGE READ HANDLING
  // =====================================================

  const handleConversationRead = useCallback(
    (conversationId) => {
      setConversations((current) =>
        current.map((conversation) =>
          Number(conversation.id) === Number(conversationId)
            ? {
                ...conversation,
                unreadCount: 0
              }
            : conversation
        )
      );
    },
    [setConversations]
  );

  // =====================================================
  // 5. MESSAGE MANAGER
  // =====================================================

  const messaging = useMessageManager({
    selected,
    currentUserId,
    setPageError,
    onConversationRead: handleConversationRead
  });

  // =====================================================
  // 6. TYPING MANAGER
  // =====================================================

  const typing = useTypingManager({
    currentUserId,
    conversationId: selected?.id
  });

  // =====================================================
  // 7. CALL MANAGER
  // =====================================================

  const call = useCallManager({
    accessToken: auth.accessToken,
    selected,
    currentUserId
  });

  // =====================================================
  // 8. CONVERSATION WEBSOCKET
  // =====================================================

  
const {
  connected,
  publishMessage,
  publishTyping
} = useConversationSocket({
  accessToken: auth.accessToken,
  conversationId: selected?.id,
  onMessage: messaging.handleIncomingMessage,
  onTyping: typing.handleTyping,
  onReceipt: messaging.handleReceipt,
  onReaction: messaging.handleReaction,
  onConnected: () => {
    void messaging.refreshLatestMessages({ silent: true });
  }
});


  // =====================================================
  // 9. TYPING CHANGE
  // =====================================================

  const typingActiveRef = useRef(false);

  const handleTypingChange = useCallback(
    (isTyping) => {
      if (
        !selected?.id ||
        !connected ||
        typingActiveRef.current === isTyping
      ) {
        return;
      }

      typingActiveRef.current = isTyping;

      try {
        publishTyping(selected.id, isTyping);
      } catch (error) {
        console.error("Typing event failed:", error);
      }
    },
    [
      selected?.id,
      connected,
      publishTyping
    ]
  );

  // Stop typing when leaving a conversation or unmounting.
  useEffect(() => {
    return () => {
      if (typingActiveRef.current && selected?.id) {
        try {
          publishTyping(selected.id, false);
        } catch {
          // The socket may already be disconnected.
        }
      }

      typingActiveRef.current = false;
    };
  }, [
    selected?.id,
    publishTyping
  ]);

  // =====================================================
  // 10. INBOX MESSAGE HANDLER
  // =====================================================

  const handleInboxMessage = useCallback(
    (incoming) => {
      if (
        !incoming?.id ||
        !incoming?.conversationId
      ) {
        return;
      }

      const conversationId = Number(incoming.conversationId);

      const messageKey = `${conversationId}:${incoming.id}`;

      // Ignore duplicate delivery, including reconnect redelivery.
      if (processedInboxMessageIdsRef.current.has(messageKey)) {
        return;
      }

      processedInboxMessageIdsRef.current.add(messageKey);

      // Keep the deduplication set bounded.
      if (processedInboxMessageIdsRef.current.size > 500) {
        const oldestKey =
          processedInboxMessageIdsRef.current.values().next().value;

        processedInboxMessageIdsRef.current.delete(oldestKey);
      }

      const isOwnMessage =
        Number(incoming.senderId) === Number(currentUserId);

      const isOpenAndVisible =
        Number(selected?.id) === conversationId &&
        document.visibilityState === "visible";

      setConversations((current) => {
        const existing = current.find(
          (item) => Number(item.id) === conversationId
        );

        // The conversation may not be loaded in the sidebar yet.
        if (!existing) {
          return current;
        }

        const updatedConversation = {
          ...existing,
          lastMessage: incoming,
          unreadCount:
            isOwnMessage
              ? Number(existing.unreadCount || 0)
              : isOpenAndVisible
                ? 0
                : Number(existing.unreadCount || 0) + 1
        };

        // Move the conversation with the newest message to the top.
        return [
          updatedConversation,
          ...current.filter(
            (item) => Number(item.id) !== conversationId
          )
        ];
      });

      // Messages in other conversations should be marked delivered,
      // but should not be marked read just because the inbox received them.
      if (
        !isOwnMessage &&
        Number(selected?.id) !== conversationId
      ) {
        void messaging.markIncomingMessage(
          incoming,
          conversationId,
          false
        );
      }
    },
    [
      currentUserId,
      selected?.id,
      setConversations,
      messaging.markIncomingMessage
    ]
  );

  // =====================================================
  // 11. NOTIFICATIONS
  // =====================================================

  const handleIncomingNotification = useCallback(
    (notification) => {
      notifications.handleIncomingNotification(notification);

      // A group notification can mean the user was added
      // to a conversation. Refresh the sidebar.
      if (
        notification?.type === "GROUP_ADDED" ||
        notification?.type === "GROUP_MEMBER_ADDED"
      ) {
        void refreshConversations().catch((error) => {
          console.error(
            "Could not refresh conversations:",
            error
          );
        });
      }
    },
    [
      notifications.handleIncomingNotification,
      refreshConversations
    ]
  );

  const handleOpenNotification = useCallback(
    (notification) => {
      if (
        (
          notification?.type === "GROUP_ADDED" ||
          notification?.type === "GROUP_MEMBER_ADDED"
        ) &&
        notification.resourceId
      ) {
        void refreshConversations(
          notification.resourceId
        ).catch((error) => {
          setPageError(
            error?.response?.data?.message ||
            "Could not open the group conversation."
          );
        });
      }

      if (
        notification?.type === "FRIEND_REQUEST_RECEIVED" ||
        notification?.type === "FRIEND_REQUEST_ACCEPTED"
      ) {
        navigate("/friends");
      }
    },
    [
      refreshConversations,
      setPageError,
      navigate
    ]
  );

  // =====================================================
// FRIENDSHIP CHANGE HANDLER
// =====================================================

const handleFriendshipChange = useCallback(
  (event) => {
    if (
      event?.action !== "REMOVED" ||
      currentUserId == null
    ) {
      return;
    }

    const userId = Number(event.userId);
    const friendId = Number(event.friendId);
    const currentId = Number(currentUserId);

    // The backend sends the same event to both users.
    // Determine which user was the other participant.
    let otherUserId;

    if (currentId === userId) {
      otherUserId = friendId;
    } else if (currentId === friendId) {
      otherUserId = userId;
    } else {
      return;
    }

    handleFriendshipRemoved(otherUserId);
  },
  [
    currentUserId,
    handleFriendshipRemoved
  ]
);

  // =====================================================
  // 12. GLOBAL INBOX + PRESENCE WEBSOCKET
  // =====================================================

 useInboxSocket({
  accessToken: auth.accessToken,

  onInboxMessage: handleInboxMessage,
  onNotification: handleIncomingNotification,
  onFriendshipChange: handleFriendshipChange,

  conversationIds: presence.conversationIds,

  onPresence: presence.handlePresenceEvent,
  onConnected: presence.refreshAll
});

  // =====================================================
  // 13. SENDER NAME
  // =====================================================

  const senderName = useCallback(
    (senderId) => {
      const user = users.find(
        (item) => Number(item.id) === Number(senderId)
      );

      return Number(senderId) === Number(currentUserId)
        ? "You"
        : user?.username || `User ${senderId}`;
    },
    [
      users,
      currentUserId
    ]
  );

  // =====================================================
  // 14. TYPING USERS
  // =====================================================

  const typingNames = Object.keys(typing.typingUsers)
    .map(Number)
    .map(senderName);

  // =====================================================
  // 15. CALL PARTICIPANT NAME
  // =====================================================

  const callParticipantName = call.activeCall
    ? (
        users.find(
          (user) =>
            Number(user.id) === Number(
              call.activeCall.direction === "INCOMING"
                ? call.activeCall.fromUserId
                : call.activeCall.toUserId
            )
        )?.username ||
        (
          call.activeCall.direction === "INCOMING"
            ? "HushTalk user"
            : call.conversationPeer?.username || "HushTalk user"
        )
      )
    : "";

  // =====================================================
  // 16. SELECTED CONVERSATION PRESENCE
  // =====================================================

  const selectedPresence = selected
    ? presence.presenceByConversation[Number(selected.id)]
    : null;

  // =====================================================
  // 17. UI
  // =====================================================

  return (
    <div className="min-h-screen bg-slate-100 p-0 text-ink md:p-5">
      <div className="mx-auto flex h-screen max-h-[920px] max-w-[1440px] overflow-hidden bg-white shadow-panel md:rounded-3xl md:border md:border-slate-200">

        {/* SIDEBAR */}

        <div
          className={`${
            selected ? "hidden md:flex" : "flex"
          } w-full shrink-0 md:w-[330px] lg:w-[360px]`}
        >
          <ConversationSidebar
            conversations={conversations.conversations}
            selectedId={selected?.id}
            onSelect={handleSelectConversation}
            onCreate={() => setModalOpen(true)}
            onLogout={logout}
            onAccountSecurity={() => navigate("/account/security")}
            search={search}
            onSearch={setSearch}
            currentUserId={currentUserId}
            onFindFriends={() => navigate("/friends")}
            presenceByConversation={presence.presenceByConversation}
            notifications={notifications}
            onOpenNotification={handleOpenNotification}
          />
        </div>

        {/* MAIN CHAT PANEL */}

        <main
          className={`${
            selected ? "flex" : "hidden md:flex"
          } min-w-0 flex-1 flex-col bg-[#fbfcff]`}
        >
          {pageError && (
            <div className="m-4">
              <Alert>{pageError}</Alert>
            </div>
          )}

          {selected ? (
            <>
              {/* CHAT HEADER */}

              <ChatHeader
                conversation={selected}
                currentUserId={currentUserId}
                presence={selectedPresence}
                onBack={() => setSelected(null)}
                canCall={call.canCall && selected.canCall !== false}
                callDisabledReason={call.callDisabledReason}
                onStartCall={call.handleStartCall}
                callStarting={call.callStarting}
              />

              {/* READ-ONLY CONVERSATION NOTICE */}

              {selected.canSend === false && (
  <div className="mx-5 mt-3 rounded-xl border border-amber-200 bg-amber-50 px-4 py-2.5 text-sm text-amber-800">
    You're no longer friends, so you can't send messages here.
  </div>
)}

              {/* CALL ERRORS */}

              {call.callError && (
                <div className="mx-5 mt-3">
                  <Alert>{call.callError}</Alert>
                </div>
              )}

              {call.callNotice && (
                <div className="mx-5 mt-3 rounded-xl border border-slate-200 bg-white px-4 py-2 text-sm text-slate-600">
                  {call.callNotice}
                </div>
              )}

              {/* TYPING INDICATOR */}

              {typingNames.length > 0 && (
                <div className="border-b border-slate-100 bg-white px-7 py-2 text-xs text-brand">
                  {typingNames.length === 1
                    ? `${typingNames[0]} is typing…`
                    : `${typingNames.join(", ")} are typing…`}
                </div>
              )}

              {/* MESSAGE LIST */}

              <MessageList
                messages={messaging.messages}
                currentUserId={currentUserId}
                getSenderName={senderName}
                onReply={messaging.setReplyingTo}
                onToggleReaction={messaging.handleToggleReaction}
                onDeleteMedia={messaging.handleDeleteMedia}
              />

              {/* MESSAGE COMPOSER */}

              <MessageComposer

                key={selected.id}
                conversationId={selected.id}
                value={messaging.draft}
                onChange={messaging.setDraft}
                canSend={selected.canSend !== false}
                onSend={(event, files) =>
                  messaging.handleSendMessage(
                    event,
                    publishMessage,
                    connected,
                    handleTypingChange,
                    files
                  )
                }
                connected={connected}
                replyingTo={messaging.replyingTo}
                getSenderName={senderName}
                onCancelReply={() => messaging.setReplyingTo(null)}
                onTypingChange={handleTypingChange}
                uploading={messaging.uploading}
                uploadProgress={messaging.uploadProgress}
              />
            </>
          ) : (
            /* EMPTY STATE */

            <div className="grid flex-1 place-items-center p-8 text-center">
              <div className="max-w-sm">
                <div className="mx-auto grid h-16 w-16 place-items-center rounded-3xl bg-brand-soft text-brand">
                  <MessageCircle size={28} />
                </div>

                <h2 className="mt-5 text-xl font-bold">
                  Your conversations, all in one place
                </h2>

                <p className="mt-2 text-sm leading-6 text-slate-400">
                  Choose a conversation from the left, or create one to
                  start chatting.
                </p>

                <button
                  onClick={() => setModalOpen(true)}
                  className="mt-5 rounded-xl bg-brand px-4 py-2.5 text-sm font-semibold text-white hover:bg-indigo-600"
                >
                  New conversation
                </button>
              </div>
            </div>
          )}
        </main>
      </div>

      {/* CALL DIALOG */}

      <CallDialog
        call={call.activeCall}
        participantName={callParticipantName}
        onAccept={call.handleAcceptCall}
        onReject={call.handleRejectCall}
        onEnd={call.handleEndCall}
        localStream={call.webRTC.localStream}
        remoteStream={call.webRTC.remoteStream}
        connectionState={call.webRTC.connectionState}
        mediaError={call.webRTC.mediaError}
        isMuted={call.webRTC.isMuted}
        isCameraOn={call.webRTC.isCameraOn}
        onToggleMute={call.webRTC.toggleMute}
        onToggleCamera={call.webRTC.toggleCamera}
      />

      {/* CREATE GROUP MODAL */}

      <CreateGroupModal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        name={groupName}
        onNameChange={setGroupName}
        friends={friends}
        selectedFriendIds={selectedFriendIds}
        onToggleFriend={toggleSelectedFriend}
        busy={creating}
        onSubmit={handleCreateGroup}
      />

      {/* LOADING */}

      {loading && (
        <div className="fixed bottom-4 right-4 rounded-full bg-white px-4 py-2 text-xs text-slate-500 shadow">
          Loading HushTalk…
        </div>
      )}
    </div>
  );
}
