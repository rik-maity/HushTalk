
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

export default function useInboxSocket({
  accessToken,
  onInboxMessage,
  onPresence,
  onConnected,
  onNotification,
  onFriendshipChange,
  conversationIds = []
}) {

  const clientRef = useRef(null);
  const handlerRef = useRef({});
  const refreshAttemptRef = useRef(null);

  const conversationIdsRef = useRef(conversationIds);
  const presenceSubscriptionsRef = useRef(new Map());

  const [connected, setConnected] = useState(false);

  useEffect(() => {

    handlerRef.current = {
      onInboxMessage,
      onPresence,
      onConnected,
      onNotification,
      onFriendshipChange
    };

  }, [
    onInboxMessage,
    onPresence,
    onConnected,
    onNotification,
    onFriendshipChange
  ]);

  conversationIdsRef.current = conversationIds;

  const syncPresenceSubscriptions = useCallback((client) => {

    if (!client?.connected) return;

    const desiredIds = new Set(
      conversationIdsRef.current.map(Number)
    );

    for (const [
      conversationId,
      subscription
    ] of presenceSubscriptionsRef.current.entries()) {

      if (!desiredIds.has(conversationId)) {
        subscription.unsubscribe();

        presenceSubscriptionsRef.current.delete(
          conversationId
        );
      }
    }

    for (const conversationId of desiredIds) {

      if (
        !Number.isFinite(conversationId) ||
        presenceSubscriptionsRef.current.has(conversationId)
      ) {
        continue;
      }

      const destination =
        `/topic/conversations/${conversationId}/presence`;

      const subscription = client.subscribe(
        destination,
        (frame) => {
          try {

            const event = JSON.parse(frame.body);

            handlerRef.current.onPresence?.({
              ...event,
              conversationId
            });

          } catch {
            console.warn("Invalid presence event.");
          }
        }
      );

      presenceSubscriptionsRef.current.set(
        conversationId,
        subscription
      );
    }

  }, []);

  const conversationIdsKey = conversationIds
    .map(Number)
    .sort((a, b) => a - b)
    .join(",");

  useEffect(() => {

    const client = clientRef.current;

    if (client?.connected) {
      syncPresenceSubscriptions(client);
    }

  }, [
    conversationIdsKey,
    syncPresenceSubscriptions
  ]);

  useEffect(() => {

    if (!accessToken) {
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
          "/user/queue/inbox",
          (frame) => {
            try {
              handlerRef.current.onInboxMessage?.(
                JSON.parse(frame.body)
              );
            } catch {
              console.warn("Invalid inbox event.");
            }
          }
        );

        client.subscribe(
          "/user/queue/notifications",
          (frame) => {
            try {
              handlerRef.current.onNotification?.(
                JSON.parse(frame.body)
              );
            } catch {
              console.warn("Invalid notification event.");
            }
          }
        );

        client.subscribe(
          "/user/queue/friendships",
          (frame) => {
            try {
              handlerRef.current.onFriendshipChange?.(
                JSON.parse(frame.body)
              );
            } catch {
              console.warn("Invalid friendship event.");
            }
          }
        );

        // Old subscriptions belong to the previous connection.
        presenceSubscriptionsRef.current.clear();

        syncPresenceSubscriptions(client);

        // Refresh server snapshots after every connection,
        // including reconnections.
        handlerRef.current.onConnected?.();

      },

      onDisconnect: () => {
        if (active) {
          setConnected(false);
          presenceSubscriptionsRef.current.clear();
        }
      },

      onWebSocketClose: () => {
        if (active) {
          setConnected(false);
          presenceSubscriptionsRef.current.clear();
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

      presenceSubscriptionsRef.current.clear();

      setConnected(false);

      void client.deactivate();

    };

  }, [
    accessToken,
    syncPresenceSubscriptions
  ]);

  return {
    connected
  };
}
