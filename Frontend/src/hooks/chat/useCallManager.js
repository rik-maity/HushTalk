
import {
  useCallback,
  useEffect,
  useRef,
  useState
} from "react";

import { fetchConversationMembers } from "../../api/chatApi";
import { getErrorMessage } from "../../api/client";

import { useCallSocket } from "../useCallSocket";
import useWebRTC from "../useWebRTC";

const OUTGOING_CALL_TIMEOUT_MS = 45000;

export default function useCallManager({
  accessToken,
  selected,
  currentUserId
}) {
  const [conversationPeer, setConversationPeer] = useState(null);
  const [membersLoading, setMembersLoading] = useState(false);

  const [activeCall, setActiveCall] = useState(null);
  const [callStarting, setCallStarting] = useState(false);

  const [callError, setCallError] = useState("");
  const [callNotice, setCallNotice] = useState("");

  const webRTCRef = useRef(null);
  const activeCallRef = useRef(activeCall);

  activeCallRef.current = activeCall;

  const clearActiveCall = useCallback(() => {
    activeCallRef.current = null;
    setActiveCall(null);
    setCallStarting(false);
  }, []);

  const handleCallEvent = useCallback((event) => {
    if (!event?.eventType || !event.callId) return;

    const currentCall = activeCallRef.current;
    const eventCallId = String(event.callId);

    const matchesCurrentCall =
      currentCall?.callId != null &&
      String(currentCall.callId) === eventCallId;

    switch (event.eventType) {
      case "INCOMING_CALL": {
        if (
          currentCall &&
          !matchesCurrentCall
        ) {
          return;
        }

        const incomingCall = {
          ...event,
          direction: "INCOMING",
          connectionState: event.connectionState || "RINGING"
        };

        setCallError("");
        setCallStarting(false);
        setCallNotice("");

        activeCallRef.current = incomingCall;
        setActiveCall(incomingCall);
        break;
      }

      case "CALL_RINGING": {
        if (
          currentCall &&
          !matchesCurrentCall
        ) {
          return;
        }

        const outgoingCall = {
          ...event,
          direction: "OUTGOING",
          connectionState: event.connectionState || "RINGING"
        };

        setCallError("");
        setCallStarting(false);
        setCallNotice("");

        activeCallRef.current = outgoingCall;
        setActiveCall(outgoingCall);
        break;
      }

      case "CALL_ACCEPTED": {
        if (!matchesCurrentCall) return;

        const updatedCall = {
          ...currentCall,
          status: "ACCEPTED",
          connectionState:
            event.connectionState || "CONNECTING"
        };

        setCallError("");
        setCallStarting(false);

        activeCallRef.current = updatedCall;
        setActiveCall(updatedCall);
        break;
      }

      case "CALL_STATE_CHANGED":
      case "CALL_STATE_SYNC": {
        // A sync response is only useful when the browser still
        // has the corresponding call in local state.
        if (!matchesCurrentCall) return;

        const updatedCall = {
          ...currentCall,
          status: event.status || currentCall.status,
          connectionState:
            event.connectionState ||
            currentCall.connectionState
        };

        setCallError("");
        setCallStarting(false);

        activeCallRef.current = updatedCall;
        setActiveCall(updatedCall);
        break;
      }

      case "CALL_REJECTED": {
        if (!matchesCurrentCall) return;

        clearActiveCall();
        setCallNotice("The other participant declined the call.");
        break;
      }

      case "CALL_MISSED": {
        if (!matchesCurrentCall) return;

        const notice =
          currentCall.direction === "OUTGOING"
            ? "There was no answer to your call."
            : "You missed an incoming call.";

        clearActiveCall();
        setCallNotice(notice);
        break;
      }

      case "CALL_ENDED": {
        if (!matchesCurrentCall) return;

        clearActiveCall();
        setCallNotice("The call has ended.");
        break;
      }

      case "WEBRTC_OFFER":
      case "WEBRTC_ANSWER":
      case "ICE_CANDIDATE": {
        if (!matchesCurrentCall) return;

        Promise.resolve(
          webRTCRef.current?.handleSignalEvent(event)
        ).catch((error) => {
          setCallError(getErrorMessage(error));
        });

        break;
      }

      default:
        console.warn(
          "Unknown call signaling event:",
          event.eventType
        );
    }
  }, [clearActiveCall]);

  const {
    connected: callConnected,
    socketError: callSocketError,
    initiateCall,
    syncCall,
    acceptCall,
    rejectCall,
    endCall,
    sendOffer,
    sendAnswer,
    sendIceCandidate,
    updateCallState
  } = useCallSocket({
    accessToken,
    onCallEvent: handleCallEvent,
    onConnected: () => {
      const call = activeCallRef.current;

      if (!call?.callId) return;

      try {
        syncCall(call.callId);
      } catch (error) {
        setCallError(getErrorMessage(error));
      }
    }
  });

  const webRTC = useWebRTC({
    call: activeCall,
    sendOffer,
    sendAnswer,
    sendIceCandidate,
    updateCallState
  });

  webRTCRef.current = webRTC;

  // Prevent the outgoing UI from remaining in "starting"
  // indefinitely if no CALL_RINGING event arrives.
  useEffect(() => {
    if (!callStarting || activeCall) {
      return undefined;
    }

    const timeout = setTimeout(() => {
      if (!activeCallRef.current) {
        setCallStarting(false);
        setCallNotice(
          "Call setup timed out. Check your connection and try again."
        );
      }
    }, OUTGOING_CALL_TIMEOUT_MS);

    return () => clearTimeout(timeout);
  }, [callStarting, activeCall]);

  // Load the other participant in the selected conversation.
  useEffect(() => {
    let active = true;

    setConversationPeer(null);
    setMembersLoading(false);

    if (!selected?.id) {
      return undefined;
    }

    setMembersLoading(true);

    async function loadConversationPeer() {
      try {
        const members = await fetchConversationMembers(selected.id);

        if (!active) return;

        if (!Array.isArray(members) || members.length !== 2) {
          setConversationPeer(null);
          return;
        }

        const peer = members.find((member) => {
          const id =
            member.id ??
            member.userId ??
            member.user?.id;

          return Number(id) !== Number(currentUserId);
        });

        if (!peer) {
          setConversationPeer(null);
          return;
        }

        const peerId =
          peer.id ??
          peer.userId ??
          peer.user?.id;

        setConversationPeer({
          ...peer,
          id: peerId,
          username:
            peer.username ??
            peer.user?.username ??
            `User ${peerId}`
        });
      } catch (error) {
        if (active) {
          setConversationPeer(null);
          setCallError(
            `Could not load conversation members: ${getErrorMessage(error)}`
          );
        }
      } finally {
        if (active) {
          setMembersLoading(false);
        }
      }
    }

    void loadConversationPeer();

    return () => {
      active = false;
    };
  }, [selected?.id, currentUserId]);

  const handleStartCall = useCallback(
    (callType) => {
      if (
        !selected?.id ||
        !conversationPeer ||
        !callConnected ||
        activeCallRef.current ||
        callStarting
      ) {
        return;
      }

      const normalizedCallType = String(callType).toUpperCase();

      if (!["AUDIO", "VIDEO"].includes(normalizedCallType)) {
        setCallError("Unsupported call type.");
        return;
      }

      setCallError("");
      setCallNotice("");
      setCallStarting(true);

      try {
        initiateCall(
          selected.id,
          conversationPeer.id,
          normalizedCallType
        );
      } catch (error) {
        setCallStarting(false);
        setCallError(getErrorMessage(error));
      }
    },
    [
      selected?.id,
      conversationPeer,
      callConnected,
      callStarting,
      initiateCall
    ]
  );

  const handleAcceptCall = useCallback(() => {
    const call = activeCallRef.current;

    if (!call?.callId) return;

    setCallError("");

    try {
      acceptCall(call.callId);
    } catch (error) {
      setCallError(getErrorMessage(error));
    }
  }, [acceptCall]);

  const handleRejectCall = useCallback(() => {
    const call = activeCallRef.current;

    if (!call?.callId) return;

    setCallError("");

    try {
      rejectCall(call.callId);
      clearActiveCall();
      setCallNotice("Call declined.");
    } catch (error) {
      setCallError(getErrorMessage(error));
    }
  }, [rejectCall, clearActiveCall]);

  const handleEndCall = useCallback(() => {
    const call = activeCallRef.current;

    if (!call?.callId) return;

    setCallError("");

    try {
      endCall(call.callId);
      clearActiveCall();
      setCallNotice("Call ended.");
    } catch (error) {
      setCallError(getErrorMessage(error));
    }
  }, [endCall, clearActiveCall]);

  const canCall = Boolean(
    selected &&
    selected.type === "DIRECT" &&
    selected.canCall !== false &&
    conversationPeer &&
    callConnected &&
    !activeCall &&
    !callStarting
  );

  const callDisabledReason =
    selected?.type !== "DIRECT"
      ? "Calling is only available in direct conversations"
      : selected?.canCall === false
        ? "You must be friends to call"
        : membersLoading
          ? "Loading conversation members"
          : !conversationPeer
            ? "Calls currently support one-to-one conversations only"
            : !callConnected
              ? "Call signaling is disconnected"
              : activeCall || callStarting
                ? "You already have an active call"
                : "Start a call";

  return {
    conversationPeer,
    membersLoading,
    activeCall,
    callStarting,
    callError,
    callNotice,
    callConnected,
    callSocketError,
    webRTC,
    canCall,
    callDisabledReason,
    handleStartCall,
    handleAcceptCall,
    handleRejectCall,
    handleEndCall
  };
}
