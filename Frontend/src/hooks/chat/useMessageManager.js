import {
  useCallback,
  useEffect,
  useRef,
  useState
} from "react";

import {
  addMessageReaction,
  deleteMedia,
  fetchMessageHistory,
  fetchMessageReceipts,
  fetchMessageReactions,
  markMessageDelivered,
  markMessageRead,
  removeMessageReaction,
  uploadMediaMessage
} from "../../api/chatApi";

import { getErrorMessage } from "../../api/client";

import { mergeMessages } from "../../utils/chat/mergeMessages";

import {
  mapWithConcurrency
} from "../../utils/chat/mapWithConcurrency";

export default function useMessageManager({
  selected,
  currentUserId,
  setPageError,
  onConversationRead
}) {
  const [messages, setMessages] = useState([]);
  const [draft, setDraft] = useState("");
  const [replyingTo, setReplyingTo] = useState(null);

  const [uploading, setUploading] = useState(false);
  const [uploadProgress, setUploadProgress] = useState(0);

  const readMarkedRef = useRef(new Set());
  const deliveredMarkedRef = useRef(new Set());

  // --------------------------------------------------
  // RECEIPTS
  // --------------------------------------------------

  const updateReceipt = useCallback((receipt) => {
    if (!receipt?.messageId) return;

    setMessages((current) =>
      current.map((message) => {
        if (
          Number(message.id) !== Number(receipt.messageId)
        ) {
          return message;
        }

        const receipts = message.receipts || [];

        const index = receipts.findIndex(
          (item) =>
            Number(item.userId) === Number(receipt.userId)
        );

        const updated = [...receipts];

        if (index >= 0) {
          updated[index] = receipt;
        } else {
          updated.push(receipt);
        }

        return {
          ...message,
          receipts: updated
        };
      })
    );
  }, []);

  const markIncomingMessage = useCallback(
    async (message, conversationId, shouldRead) => {
      if (
        !message ||
        Number(message.senderId) === Number(currentUserId)
      ) {
        return;
      }

      const messageId = message.id;

      if (shouldRead) {
        if (readMarkedRef.current.has(messageId)) return;

        try {
          const receipt = await markMessageRead(
            conversationId,
            messageId
          );

          readMarkedRef.current.add(messageId);
          deliveredMarkedRef.current.add(messageId);

          updateReceipt(receipt);
        } catch (error) {
          console.error(
            "Could not mark message as read:",
            error
          );
        }

        return;
      }

      if (deliveredMarkedRef.current.has(messageId)) return;

      try {
        const receipt = await markMessageDelivered(
          conversationId,
          messageId
        );

        deliveredMarkedRef.current.add(messageId);

        updateReceipt(receipt);
      } catch (error) {
        console.error(
          "Could not mark message as delivered:",
          error
        );
      }
    },
    [currentUserId, updateReceipt]
  );

  // --------------------------------------------------
  // INCOMING WEBSOCKET MESSAGE
  // --------------------------------------------------

  const handleIncomingMessage = useCallback(
    (incoming) => {
      if (!incoming?.id) return;

      setMessages((current) =>
        mergeMessages(current, [incoming])
      );

      void markIncomingMessage(
        incoming,
        incoming.conversationId,
        document.visibilityState === "visible"
      );
    },
    [markIncomingMessage]
  );

  const handleReceipt = useCallback(
    (receipt) => updateReceipt(receipt),
    [updateReceipt]
  );

  // --------------------------------------------------
  // REACTIONS
  // --------------------------------------------------

  const handleReaction = useCallback((event) => {
    const reaction = event?.reaction;

    if (!reaction) return;

    setMessages((current) =>
      current.map((message) => {
        if (
          Number(message.id) !== Number(reaction.messageId)
        ) {
          return message;
        }

        const reactions = message.reactions || [];

        if (event.action === "ADDED") {
          if (
            reactions.some(
              (item) => item.id === reaction.id
            )
          ) {
            return message;
          }

          return {
            ...message,
            reactions: [...reactions, reaction]
          };
        }

        if (event.action === "REMOVED") {
          return {
            ...message,
            reactions: reactions.filter(
              (item) => item.id !== reaction.id
            )
          };
        }

        return message;
      })
    );
  }, []);

  // --------------------------------------------------
  // LOAD MESSAGE HISTORY
  // --------------------------------------------------

  useEffect(() => {
    let active = true;

    setMessages([]);
    setReplyingTo(null);
    setDraft("");

    readMarkedRef.current.clear();
    deliveredMarkedRef.current.clear();

    if (!selected?.id) return undefined;

    async function loadHistory() {
      try {
        const history = await fetchMessageHistory(
          selected.id
        );

        const orderedHistory = [...history].reverse();

        const hydrated = await mapWithConcurrency(
          orderedHistory,
          5,
          async (message) => {
            const [reactions, receipts] = await Promise.all([
              fetchMessageReactions(
                selected.id,
                message.id
              ).catch(() => []),

              Number(message.senderId) ===
              Number(currentUserId)
                ? fetchMessageReceipts(
                    selected.id,
                    message.id
                  ).catch(() => [])
                : Promise.resolve([])
            ]);

            return {
              ...message,
              reactions,
              receipts
            };
          }
        );

        if (!active) return;

        setMessages((current) =>
          mergeMessages(hydrated, current)
        );

        for (const message of orderedHistory) {
          if (
            Number(message.senderId) !==
            Number(currentUserId)
          ) {
            void markIncomingMessage(
              message,
              selected.id,
              document.visibilityState === "visible"
            );
          }
        }
      } catch (error) {
        if (active) {
          setPageError(getErrorMessage(error));
        }
      }
    }

    void loadHistory();

    return () => {
      active = false;
    };
  }, [
    selected?.id,
    currentUserId,
    markIncomingMessage,
    setPageError
  ]);

  // --------------------------------------------------
  // MARK MESSAGES READ WHEN TAB BECOMES VISIBLE
  // --------------------------------------------------

  useEffect(() => {
    if (!selected?.id) return undefined;

    const conversationId = selected.id;

    function handleVisibilityChange() {
      if (document.visibilityState !== "visible") return;

      onConversationRead?.(conversationId);

      messages.forEach((message) => {
        if (
          Number(message.senderId) !==
          Number(currentUserId)
        ) {
          void markIncomingMessage(
            message,
            conversationId,
            true
          );
        }
      });
    }

    document.addEventListener(
      "visibilitychange",
      handleVisibilityChange
    );

    return () => {
      document.removeEventListener(
        "visibilitychange",
        handleVisibilityChange
      );
    };
  }, [
    messages,
    selected?.id,
    currentUserId,
    markIncomingMessage,
    onConversationRead
  ]);

  // --------------------------------------------------
  // SEND TEXT OR MEDIA MESSAGE
  // --------------------------------------------------

  const handleSendMessage = useCallback(
    async (
      event,
      publishMessage,
      connected,
      onTypingChange,
      files = []
    ) => {
      event.preventDefault();

      const content = draft.trim();

      if (!selected?.id) return false;

      if (!content && files.length === 0) {
        return false;
      }

      // MEDIA MESSAGE
      if (files.length > 0) {
        try {
          setUploading(true);
          setUploadProgress(0);

          const savedMessage = await uploadMediaMessage(
            selected.id,
            {
              content,
              replyToMessageId: replyingTo?.id ?? null,
              files
            },
            (percentage) => {
              setUploadProgress(percentage);
            }
          );

          if (savedMessage?.id) {
            setMessages((current) =>
              mergeMessages(current, [savedMessage])
            );
          }

          setDraft("");
          setReplyingTo(null);

          onTypingChange?.(false);

          return true;
        } catch (error) {
          setPageError(getErrorMessage(error));
          return false;
        } finally {
          setUploading(false);

          setTimeout(() => {
            setUploadProgress(0);
          }, 500);
        }
      }

      // TEXT-ONLY MESSAGE
      if (!connected || !content) return false;

      try {
        publishMessage(selected.id, {
          content,
          replyToMessageId: replyingTo?.id ?? null
        });

        setDraft("");
        setReplyingTo(null);

        onTypingChange?.(false);

        return true;
      } catch (error) {
        setPageError(getErrorMessage(error));
        return false;
      }
    },
    [
      draft,
      selected?.id,
      replyingTo,
      setPageError
    ]
  );

  // --------------------------------------------------
  // DELETE MEDIA ATTACHMENT
  // --------------------------------------------------

  const handleDeleteMedia = useCallback(
    async (mediaId, messageId) => {
      try {
        await deleteMedia(mediaId);

        setMessages((current) =>
          current.map((message) => {
            if (
              Number(message.id) !== Number(messageId)
            ) {
              return message;
            }

            return {
              ...message,
              attachments: (
                message.attachments || []
              ).filter(
                (attachment) =>
                  Number(attachment.id) !== Number(mediaId)
              )
            };
          })
        );
      } catch (error) {
        setPageError(getErrorMessage(error));
      }
    },
    [setPageError]
  );

  // --------------------------------------------------
  // TOGGLE REACTION
  // --------------------------------------------------

  const handleToggleReaction = useCallback(
    async (message, type) => {
      if (!selected?.id) return;

      const existing = (
        message.reactions || []
      ).find(
        (reaction) =>
          Number(reaction.userId) ===
            Number(currentUserId) &&
          reaction.type === type
      );

      try {
        if (existing) {
          await removeMessageReaction(
            selected.id,
            message.id,
            type
          );

          setMessages((current) =>
            current.map((item) =>
              item.id !== message.id
                ? item
                : {
                    ...item,
                    reactions: (
                      item.reactions || []
                    ).filter(
                      (reaction) =>
                        reaction.id !== existing.id
                    )
                  }
            )
          );
        } else {
          const created = await addMessageReaction(
            selected.id,
            message.id,
            type
          );

          setMessages((current) =>
            current.map((item) =>
              item.id !== message.id
                ? item
                : {
                    ...item,
                    reactions: [
                      ...(item.reactions || []).filter(
                        (reaction) =>
                          !(
                            Number(reaction.userId) ===
                              Number(created.userId) &&
                            reaction.type === created.type
                          )
                      ),
                      created
                    ]
                  }
            )
          );
        }
      } catch (error) {
        setPageError(getErrorMessage(error));
      }
    },
    [selected?.id, currentUserId, setPageError]
  );

  return {
    messages,

    draft,
    setDraft,

    replyingTo,
    setReplyingTo,

    uploading,
    uploadProgress,

    handleIncomingMessage,
    handleReceipt,
    handleReaction,

    handleSendMessage,
    handleDeleteMedia,
    handleToggleReaction,

    markIncomingMessage
  };
}