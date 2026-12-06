
import {
  useCallback,
  useEffect,
  useRef,
  useState
} from "react";

import { Client } from "@stomp/stompjs";

import {
  WS_URL,
  refreshAccessToken
} from "../api/client";

export default function useConversationSocket({
  accessToken,
  conversationId,
  onMessage,
  onTyping,
  onReceipt,
  onReaction,
  onConnected
}) {

  const clientRef = useRef(null);
  const handlersRef = useRef({});
  const refreshAttemptRef = useRef(null);

  const [connected, setConnected] = useState(false);

  useEffect(() => {
    handlersRef.current = {
      onMessage,
      onTyping,
      onReceipt,
      onReaction,
      onConnected
    };
  }, [
    onMessage,
    onTyping,
    onReceipt,
    onReaction,
    onConnected
  ]);

  useEffect(() => {

    if (!accessToken || !conversationId) {
      setConnected(false);
      return undefined;
    }

    let active = true;

    const client = new Client({

      brokerURL: WS_URL,

      connectHeaders: {
        Authorization: `Bearer ${accessToken}`
      },

      reconnectDelay: 3000,
      heartbeatIncoming: 10000,
      heartbeatOutgoing: 10000,

      onConnect: () => {

        if (!active) return;

        setConnected(true);
        refreshAttemptRef.current = null;

        client.subscribe(
          `/topic/conversations/${conversationId}`,
          (frame) => {
            try {
              handlersRef.current.onMessage?.(
                JSON.parse(frame.body)
              );
            } catch (error) {
              console.warn("Invalid incoming message event.");
            }
          }
        );

        client.subscribe(
          `/topic/conversations/${conversationId}/typing`,
          (frame) => {
            try {
              handlersRef.current.onTyping?.(
                JSON.parse(frame.body)
              );
            } catch {
              console.warn("Invalid typing event.");
            }
          }
        );

        client.subscribe(
          `/topic/conversations/${conversationId}/receipts`,
          (frame) => {
            try {
              handlersRef.current.onReceipt?.(
                JSON.parse(frame.body)
              );
            } catch {
              console.warn("Invalid receipt event.");
            }
          }
        );

        client.subscribe(
          `/topic/conversations/${conversationId}/reactions`,
          (frame) => {
            try {
              handlersRef.current.onReaction?.(
                JSON.parse(frame.body)
              );
            } catch {
              console.warn("Invalid reaction event.");
            }
          }
        );

        // Initial connection and every successful reconnect
        // reconcile the currently open conversation.
        handlersRef.current.onConnected?.();

      },

      onDisconnect: () => {
        if (active) {
          setConnected(false);
        }
      },

      onWebSocketClose: () => {
        if (active) {
          setConnected(false);
        }
      },

      onStompError: (frame) => {

        if (!active) return;

        setConnected(false);

        const description =
          frame.headers?.message ||
          frame.body ||
          "";

        if (
          /jwt|token|expired|unauthorized|authentication/i.test(
            description
          ) &&
          refreshAttemptRef.current !== accessToken
        ) {
          refreshAttemptRef.current = accessToken;

          refreshAccessToken().catch(() => {
            // AuthContext handles session expiration.
          });
        }
      },

      onWebSocketError: () => {
        if (active) {
          setConnected(false);
        }
      }
    });

    clientRef.current = client;

    client.activate();

    return () => {

      active = false;

      clientRef.current = null;

      setConnected(false);

      void client.deactivate();

    };

  }, [accessToken, conversationId]);

  const publish = useCallback(
    (destination, payload) => {

      if (!clientRef.current?.connected) {
        throw new Error(
          "The real-time connection is not ready."
        );
      }

      clientRef.current.publish({
        destination,
        headers: {
          "content-type": "application/json"
        },
        body: JSON.stringify(payload)
      });
    },
    []
  );

  const publishMessage = useCallback(
    (conversationId, payload) => {
      publish(
        `/app/conversations/${conversationId}/messages`,
        payload
      );
    },
    [publish]
  );

  const publishTyping = useCallback(
    (conversationId, typing) => {
      publish(
        `/app/conversations/${conversationId}/typing`,
        { typing }
      );
    },
    [publish]
  );

  return {
    connected,
    publishMessage,
    publishTyping
  };
}
