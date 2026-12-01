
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
  conversationIds = []
}) {

  const clientRef = useRef(null);

  const handlerRef = useRef({});

  const refreshAttemptRef = useRef(null);

  const conversationIdsRef = useRef(conversationIds);

  const presenceSubscriptionsRef = useRef(new Map());

  const [connected, setConnected] = useState(false);

  const [socketError, setSocketError] = useState("");


  // =====================================================
  // 1. KEEP LATEST HANDLERS
  // =====================================================

  useEffect(() => {

    handlerRef.current = {
      onInboxMessage,
      onPresence,
      onConnected,
      onNotification
    };

  }, [
    onInboxMessage,
    onPresence,
    onConnected,
    onNotification
  ]);


  // Keep the latest conversation list available.
  conversationIdsRef.current = conversationIds;


  // =====================================================
  // 2. SYNC PRESENCE SUBSCRIPTIONS
  // =====================================================

  const syncPresenceSubscriptions = useCallback((client) => {

    if (!client?.connected) {
      return;
    }

    const desiredIds = new Set(

      conversationIdsRef.current.map(Number)

    );


    // Remove subscriptions for conversations no longer present.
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


    // Subscribe to new conversation presence destinations.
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

          } catch (error) {

            console.error(
              "Could not parse presence event:",
              error
            );

          }

        }

      );


      presenceSubscriptionsRef.current.set(
        conversationId,
        subscription
      );

    }

  }, []);


  // =====================================================
  // 3. UPDATE SUBSCRIPTIONS WHEN CONVERSATIONS CHANGE
  // =====================================================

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


  // =====================================================
  // 4. CONNECT TO WEBSOCKET
  // =====================================================

  useEffect(() => {

    if (!accessToken) {

      setConnected(false);

      setSocketError("");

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


      // -------------------------------------------------
      // CONNECTED
      // -------------------------------------------------

      onConnect: () => {

        if (!active) return;

        setConnected(true);

        setSocketError("");

        refreshAttemptRef.current = null;


        // Inbox messages.
        client.subscribe(
          "/user/queue/inbox",

          (frame) => {

            try {

              const message = JSON.parse(frame.body);

              handlerRef.current.onInboxMessage?.(
                message
              );

            } catch (error) {

              console.error(
                "Could not parse inbox message event:",
                error
              );

              setSocketError(
                "Could not read an incoming inbox message."
              );

            }

          }

        );
        client.subscribe(
  "/user/queue/notifications",
  (frame) => {
    try {
      const notification = JSON.parse(frame.body);

      handlerRef.current.onNotification?.(
        notification
      );
    } catch (error) {
      console.error(
        "Could not parse notification event:",
        error
      );
    }
  }
);


        /*
         * STOMP subscriptions from the previous
         * connection are no longer valid.
         */

        presenceSubscriptionsRef.current.clear();


        // Restore presence subscriptions.
        syncPresenceSubscriptions(client);


        // Refresh snapshot after reconnecting.
        handlerRef.current.onConnected?.();

      },


      // -------------------------------------------------
      // DISCONNECTED
      // -------------------------------------------------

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


      // -------------------------------------------------
      // STOMP ERROR
      // -------------------------------------------------

      onStompError: (frame) => {

        if (!active) return;

        setConnected(false);

        const description =
          frame.headers?.message ||
          frame.body ||
          "The inbox messaging broker rejected the connection.";


        setSocketError(description);


        if (

          /jwt|token|expired|unauthorized|authentication/i.test(
            description
          ) &&

          refreshAttemptRef.current !== accessToken

        ) {

          refreshAttemptRef.current = accessToken;

          refreshAccessToken().catch(() => {
            // AuthContext handles the expired-session flow.
          });

        }

      },


      // -------------------------------------------------
      // WEBSOCKET ERROR
      // -------------------------------------------------

      onWebSocketError: () => {

        if (!active) return;

        setConnected(false);

        setSocketError(
          "Could not connect to the HushTalk inbox server."
        );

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

    connected,

    socketError

  };

}
