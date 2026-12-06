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

export function useCallSocket({
  accessToken,
  onCallEvent,
  onConnected
}) {
  const clientRef = useRef(null);
  const handlerRef = useRef({});
  const refreshAttemptRef = useRef(null);

  const [connected, setConnected] = useState(false);
  const [socketError, setSocketError] = useState("");

  useEffect(() => {
    handlerRef.current = {
      onCallEvent,
      onConnected
    };
  }, [onCallEvent, onConnected]);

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

      onConnect: () => {
        if (!active) return;

        setConnected(true);
        setSocketError("");
        refreshAttemptRef.current = null;

        client.subscribe("/user/queue/calls", (frame) => {
          try {
            handlerRef.current.onCallEvent?.(
              JSON.parse(frame.body)
            );
          } catch {
            console.warn("Invalid call signaling event.");
          }
        });

        // Reconcile local call state after initial connection
        // and every successful reconnection.
        handlerRef.current.onConnected?.();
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
          "The call signaling broker rejected the connection.";

        setSocketError(description);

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
        if (!active) return;

        setConnected(false);

        setSocketError(
          "Could not connect to the call signaling server."
        );
      }
    });

    clientRef.current = client;

    client.activate();

    return () => {
      active = false;

      if (clientRef.current === client) {
        clientRef.current = null;
      }

      setConnected(false);

      void client.deactivate();
    };
  }, [accessToken]);

  const publish = useCallback((destination, payload) => {
    const client = clientRef.current;

    if (!client?.connected) {
      throw new Error(
        "Call signaling is not connected."
      );
    }

    client.publish({
      destination,
      headers: {
        "content-type": "application/json"
      },
      body: payload == null
        ? ""
        : JSON.stringify(payload)
    });
  }, []);

  const initiateCall = useCallback(
    (conversationId, targetUserId, callType) => {
      publish("/app/calls/initiate", {
        conversationId,
        targetUserId,
        callType: String(callType).toUpperCase()
      });
    },
    [publish]
  );

  const acceptCall = useCallback(
    (callId) => {
      publish(`/app/calls/${callId}/accept`);
    },
    [publish]
  );

  const rejectCall = useCallback(
    (callId) => {
      publish(`/app/calls/${callId}/reject`);
    },
    [publish]
  );

  const endCall = useCallback(
    (callId) => {
      publish(`/app/calls/${callId}/end`);
    },
    [publish]
  );

  const syncCall = useCallback(
    (callId) => {
      publish(`/app/calls/${callId}/sync`);
    },
    [publish]
  );

  const sendOffer = useCallback(
    (callId, sdp) => {
      publish(`/app/calls/${callId}/offer`, { sdp });
    },
    [publish]
  );

  const sendAnswer = useCallback(
    (callId, sdp) => {
      publish(`/app/calls/${callId}/answer`, { sdp });
    },
    [publish]
  );

  const sendIceCandidate = useCallback(
    (callId, candidate) => {
      publish(`/app/calls/${callId}/ice`, {
        candidate: candidate.candidate,
        sdpMid: candidate.sdpMid,
        sdpMLineIndex: candidate.sdpMLineIndex
      });
    },
    [publish]
  );

  const updateCallState = useCallback(
    (callId, state) => {
      publish(`/app/calls/${callId}/state`, {
        state: String(state).toUpperCase()
      });
    },
    [publish]
  );

  return {
    connected,
    socketError,
    initiateCall,
    syncCall,
    updateCallState,
    acceptCall,
    rejectCall,
    endCall,
    sendOffer,
    sendAnswer,
    sendIceCandidate
  };
}

export default useCallSocket;