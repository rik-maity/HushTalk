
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
import { mapWithConcurrency } from "../../utils/chat/mapWithConcurrency";

function createClientMessageId() {
  if (globalThis.crypto?.randomUUID) {
    return globalThis.crypto.randomUUID();
  }

  return "xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx".replace(
    /[xy]/g,
    (character) => {
      const random = Math.random() * 16 | 0;

      const value = character === "x"
        ? random
        : (random & 0x3 | 0x8);

      return value.toString(16);
    }
  );
}

function receiptStatusRank(receipt) {
  const status = String(
    receipt?.status ?? receipt?.receiptStatus ?? ""
  ).toUpperCase();

  if (status === "READ") return 3;
  if (status === "DELIVERED") return 2;
  if (status === "SENT") return 1;

  return 0;
}

function mergeReceipt(existing, incoming) {
  if (!existing) return incoming;
  if (!incoming) return existing;

  return receiptStatusRank(incoming) >= receiptStatusRank(existing)
    ? { ...existing, ...incoming }
    : { ...incoming, ...existing };
}

export default function useMessageManager({
  selected,
  currentUserId,
  setPageError,
  onConversationRead
}) {
  // --------------------------------------------------
  // STATE
  // --------------------------------------------------

  const [messages, setMessages] = useState([]);
  const [draft, setDraft] = useState("");
  const [replyingTo, setReplyingTo] = useState(null);

  const [uploading, setUploading] = useState(false);
  const [uploadProgress, setUploadProgress] = useState(0);

  // --------------------------------------------------
  // REFS
  // --------------------------------------------------

  const readMarkedRef = useRef(new Set());
  const deliveredMarkedRef = useRef(new Set());

  const readInFlightRef = useRef(new Set());
  const deliveredInFlightRef = useRef(new Set());

  const selectedConversationIdRef = useRef(selected?.id);
  selectedConversationIdRef.current = selected?.id;

  const draftRef = useRef(draft);
  draftRef.current = draft;

  const replyingToRef = useRef(replyingTo);
  replyingToRef.current = replyingTo;

  const historySyncRef = useRef(null);

  const processedIncomingRef = useRef(new Set());

  const pendingTextByIdRef = useRef(new Map());
  const pendingTextFingerprintRef = useRef(new Map());
  const pendingMediaFingerprintRef = useRef(new Map());

  // --------------------------------------------------
  // ACKNOWLEDGE TEXT MESSAGE
  // --------------------------------------------------

  const acknowledgeTextMessage = useCallback((message) => {
    const clientMessageId = message?.clientMessageId;

    if (!clientMessageId) return;

    const key = String(clientMessageId);

    const pending = pendingTextByIdRef.current.get(key);

    if (!pending) return;

    pendingTextByIdRef.current.delete(key);

    pendingTextFingerprintRef.current.delete(
      pending.fingerprint
    );

    if (
      Number(selectedConversationIdRef.current) !==
      Number(pending.conversationId)
    ) {
      return;
    }

    // Clear only the exact draft that was acknowledged.
    if (draftRef.current.trim() === pending.content) {
      setDraft("");
    }

    if (
      Number(replyingToRef.current?.id ?? 0) ===
      Number(pending.replyToMessageId ?? 0)
    ) {
      setReplyingTo(null);
    }
  }, []);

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
          updated[index] = mergeReceipt(
            updated[index],
            receipt
          );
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

  // --------------------------------------------------
  // MARK INCOMING MESSAGE AS DELIVERED / READ
  // --------------------------------------------------

  const markIncomingMessage = useCallback(
    async (message, conversationId, shouldRead) => {
      if (
        !message?.id ||
        !conversationId ||
        Number(message.senderId) === Number(currentUserId)
      ) {
        return;
      }

      const messageKey = String(message.id);

      if (shouldRead) {
        if (
          readMarkedRef.current.has(messageKey) ||
          readInFlightRef.current.has(messageKey)
        ) {
          return;
        }

        readInFlightRef.current.add(messageKey);

        try {
          const receipt = await markMessageRead(
            conversationId,
            message.id
          );

          readMarkedRef.current.add(messageKey);
          deliveredMarkedRef.current.add(messageKey);

          if (receipt) {
            updateReceipt(receipt);
          }
        } catch (error) {
          console.error(
            "Could not mark message as read:",
            error
          );
        } finally {
          readInFlightRef.current.delete(messageKey);
        }

        return;
      }

      if (
        deliveredMarkedRef.current.has(messageKey) ||
        readMarkedRef.current.has(messageKey) ||
        deliveredInFlightRef.current.has(messageKey) ||
        readInFlightRef.current.has(messageKey)
      ) {
        return;
      }

      deliveredInFlightRef.current.add(messageKey);

      try {
        const receipt = await markMessageDelivered(
          conversationId,
          message.id
        );

        deliveredMarkedRef.current.add(messageKey);

        if (receipt) {
          updateReceipt(receipt);
        }
      } catch (error) {
        console.error(
          "Could not mark message as delivered:",
          error
        );
      } finally {
        deliveredInFlightRef.current.delete(messageKey);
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

      // Ignore events belonging to another conversation.
      if (
        incoming.conversationId != null &&
        Number(incoming.conversationId) !==
          Number(selectedConversationIdRef.current)
      ) {
        return;
      }

      // A server echo acknowledges a pending text message.
      acknowledgeTextMessage(incoming);

      const messageKey = String(incoming.id);

      if (processedIncomingRef.current.has(messageKey)) {
        return;
      }

      processedIncomingRef.current.add(messageKey);

      // Bound the deduplication cache.
      if (processedIncomingRef.current.size > 1000) {
        const oldestKey =
          processedIncomingRef.current.values().next().value;

        processedIncomingRef.current.delete(oldestKey);
      }

      setMessages((current) =>
        mergeMessages(current, [incoming])
      );

      void markIncomingMessage(
        incoming,
        incoming.conversationId,
        document.visibilityState === "visible"
      );
    },
    [acknowledgeTextMessage, markIncomingMessage]
  );

  // --------------------------------------------------
  // RECEIPT EVENT
  // --------------------------------------------------

  const handleReceipt = useCallback(
    (receipt) => {
      updateReceipt(receipt);
    },
    [updateReceipt]
  );

  // --------------------------------------------------
  // REACTION EVENT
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
              (item) =>
                Number(item.id) === Number(reaction.id)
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
              (item) =>
                Number(item.id) !== Number(reaction.id)
            )
          };
        }

        return message;
      })
    );
  }, []);

  // --------------------------------------------------
  // REFRESH LATEST MESSAGE HISTORY
  // --------------------------------------------------

  const refreshLatestMessages = useCallback(
    async ({ silent = false } = {}) => {
      const conversationId = selected?.id;

      if (!conversationId) return;

      // Reuse an existing request for the same conversation.
      const existingSync = historySyncRef.current;

      if (
        existingSync &&
        Number(existingSync.conversationId) ===
          Number(conversationId)
      ) {
        return existingSync.promise;
      }

      // Wait for a previous conversation's synchronization.
      if (existingSync) {
        await existingSync.promise.catch(() => {});
      }

      // Check again after waiting.
      const currentSync = historySyncRef.current;

      if (
        currentSync &&
        Number(currentSync.conversationId) ===
          Number(conversationId)
      ) {
        return currentSync.promise;
      }

      const request = (async () => {
        const history = await fetchMessageHistory(
          conversationId
        );

        if (!Array.isArray(history)) {
          throw new Error(
            "Unexpected message history response."
          );
        }

        // Existing endpoint returns newest first.
        const orderedHistory = [...history].reverse();

        const hydrated = await mapWithConcurrency(
          orderedHistory,
          5,
          async (message) => {
            const [reactions, receipts] = await Promise.all([
              fetchMessageReactions(
                conversationId,
                message.id
              ).catch(() => []),

              Number(message.senderId) ===
              Number(currentUserId)
                ? fetchMessageReceipts(
                    conversationId,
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

        // Do not apply stale history to a different conversation.
        if (
          Number(selectedConversationIdRef.current) !==
          Number(conversationId)
        ) {
          return;
        }

        // History also acknowledges sends whose WebSocket echo
        // was missed while the client was disconnected.
        for (const message of orderedHistory) {
          acknowledgeTextMessage(message);
        }

        // Merge so WebSocket messages received during the fetch
        // are not overwritten.
        setMessages((current) =>
          mergeMessages(hydrated, current)
        );

        // Reconcile receipts for incoming messages.
        for (const message of orderedHistory) {
          if (
            Number(message.senderId) !==
            Number(currentUserId)
          ) {
            void markIncomingMessage(
              message,
              conversationId,
              document.visibilityState === "visible"
            );
          }
        }
      })();

      historySyncRef.current = {
        conversationId,
        promise: request
      };

      try {
        await request;
      } catch (error) {
        if (
          !silent &&
          Number(selectedConversationIdRef.current) ===
            Number(conversationId)
        ) {
          setPageError(getErrorMessage(error));
        }
      } finally {
        if (
          historySyncRef.current?.promise === request
        ) {
          historySyncRef.current = null;
        }
      }
    },
    [
      selected?.id,
      currentUserId,
      markIncomingMessage,
      acknowledgeTextMessage,
      setPageError
    ]
  );

  // --------------------------------------------------
  // LOAD MESSAGE HISTORY WHEN CONVERSATION CHANGES
  // --------------------------------------------------

  useEffect(() => {
    setMessages([]);
    setReplyingTo(null);
    setDraft("");

    readMarkedRef.current.clear();
    deliveredMarkedRef.current.clear();

    readInFlightRef.current.clear();
    deliveredInFlightRef.current.clear();

    processedIncomingRef.current.clear();

    if (!selected?.id) {
      return undefined;
    }

    void refreshLatestMessages();

    return undefined;
  }, [selected?.id, refreshLatestMessages]);

  // --------------------------------------------------
  // MARK MESSAGES READ WHEN TAB BECOMES VISIBLE
  // --------------------------------------------------

  useEffect(() => {
    if (!selected?.id) {
      return undefined;
    }

    const conversationId = selected.id;

    function handleVisibilityChange() {
      if (document.visibilityState !== "visible") {
        return;
      }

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

      // Capture the conversation and reply at submission time.
      const conversationId = Number(selected.id);

      const replyToMessageId =
        replyingTo?.id ?? null;

      // ------------------------------------------------
      // MEDIA MESSAGE
      // ------------------------------------------------

      
if (files.length > 0) {
  const mediaFingerprint = JSON.stringify({
    conversationId,
    replyToMessageId,
    content,
    files: files.map((file) => ({
      name: file.name,
      size: file.size,
      type: file.type,
      lastModified: file.lastModified
    }))
  });

  let clientMessageId =
    pendingMediaFingerprintRef.current.get(mediaFingerprint);

  // Reuse the same key when the user retries an upload.
  if (!clientMessageId) {
    clientMessageId = createClientMessageId();

    pendingMediaFingerprintRef.current.set(
      mediaFingerprint,
      clientMessageId
    );

    // Bound pending media retry memory.
    if (pendingMediaFingerprintRef.current.size > 100) {
      const oldestFingerprint =
        pendingMediaFingerprintRef.current.keys().next().value;

      pendingMediaFingerprintRef.current.delete(
        oldestFingerprint
      );
    }
  }

  try {
    setUploading(true);
    setUploadProgress(0);

    const savedMessage = await uploadMediaMessage(
      conversationId,
      {
        content,
        replyToMessageId,
        clientMessageId,
        files
      },
      (percentage) => {
        setUploadProgress(percentage);
      }
    );

    // The server has acknowledged this logical upload.
    pendingMediaFingerprintRef.current.delete(
      mediaFingerprint
    );

    if (
      Number(selectedConversationIdRef.current) ===
      conversationId
    ) {
      if (savedMessage?.id) {
        setMessages((current) =>
          mergeMessages(current, [savedMessage])
        );
      }

      if (draftRef.current.trim() === content) {
        setDraft("");
      }

      if (
        Number(replyingToRef.current?.id ?? 0) ===
        Number(replyToMessageId ?? 0)
      ) {
        setReplyingTo(null);
      }

      onTypingChange?.(false);
    }

    return true;
  } catch (error) {
    // Keep the same clientMessageId for a retry.
    setPageError(getErrorMessage(error));
    return false;
  } finally {
    setUploading(false);

    setTimeout(() => {
      setUploadProgress(0);
    }, 500);
  }
}


      // ------------------------------------------------
      // TEXT-ONLY MESSAGE
      // ------------------------------------------------

      if (!connected || !content) {
        return false;
      }

      try {
        const fingerprint = [
          conversationId,
          replyToMessageId ?? "",
          content
        ].join("|");

        let clientMessageId =
          pendingTextFingerprintRef.current.get(fingerprint);

        // Reuse the same ID for retries of the same pending send.
        if (!clientMessageId) {
          clientMessageId = createClientMessageId();

          pendingTextFingerprintRef.current.set(
            fingerprint,
            clientMessageId
          );

          pendingTextByIdRef.current.set(
            clientMessageId,
            {
              conversationId,
              content,
              replyToMessageId,
              fingerprint
            }
          );

          // Bound pending memory.
          if (pendingTextByIdRef.current.size > 100) {
            const oldestId =
              pendingTextByIdRef.current.keys().next().value;

            const oldest =
              pendingTextByIdRef.current.get(oldestId);

            pendingTextByIdRef.current.delete(oldestId);

            if (oldest) {
              pendingTextFingerprintRef.current.delete(
                oldest.fingerprint
              );
            }
          }
        }

        publishMessage(conversationId, {
          content,
          replyToMessageId,
          clientMessageId
        });

        // Keep the draft until server acknowledgement or history
        // reconciliation confirms persistence.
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
      const conversationId = selected?.id;

      if (!conversationId) return;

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
            conversationId,
            message.id,
            type
          );

          setMessages((current) =>
            current.map((item) => {
              if (
                Number(item.id) !== Number(message.id)
              ) {
                return item;
              }

              return {
                ...item,
                reactions: (
                  item.reactions || []
                ).filter(
                  (reaction) =>
                    Number(reaction.id) !==
                    Number(existing.id)
                )
              };
            })
          );
        } else {
          const created = await addMessageReaction(
            conversationId,
            message.id,
            type
          );

          setMessages((current) =>
            current.map((item) => {
              if (
                Number(item.id) !== Number(message.id)
              ) {
                return item;
              }

              return {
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
              };
            })
          );
        }
      } catch (error) {
        setPageError(getErrorMessage(error));
      }
    },
    [
      selected?.id,
      currentUserId,
      setPageError
    ]
  );

  // --------------------------------------------------
  // RETURN
  // --------------------------------------------------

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

    markIncomingMessage,
    refreshLatestMessages
  };
}
