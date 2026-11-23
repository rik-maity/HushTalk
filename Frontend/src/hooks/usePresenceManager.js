
import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState
} from "react";

import {
  fetchConversationMembers,
  fetchConversationPresence
} from "../api/chatApi";

import { getErrorMessage } from "../api/client";


export default function usePresenceManager({
  accessToken,
  conversations,
  setPageError
}) {

  const [presenceByConversation, setPresenceByConversation] =
    useState({});

  const eventRevisionRef = useRef({});


  // =====================================================
  // 1. GET CONVERSATION IDS
  // =====================================================

  const conversationIds = useMemo(() => {

    return conversations
      .map((conversation) => Number(conversation.id))
      .filter((id) => Number.isFinite(id));

  }, [conversations]);


  const conversationIdsKey = conversationIds.join(",");


  // =====================================================
  // 2. REFRESH INITIAL PRESENCE
  // =====================================================

  const refreshAll = useCallback(async () => {

    if (!accessToken || !conversationIdsKey) {
      return;
    }

    const ids = conversationIdsKey
      .split(",")
      .map(Number);

    const results = await Promise.allSettled(

      ids.map(async (conversationId) => {

        const revisionAtStart =
          eventRevisionRef.current[conversationId] || 0;

        const [members, statuses] = await Promise.all([

          fetchConversationMembers(conversationId),

          fetchConversationPresence(conversationId)

        ]);

        return {
          conversationId,
          members,
          statuses,
          revisionAtStart
        };

      })

    );


    const successfulResults = results
      .filter((result) => result.status === "fulfilled")
      .map((result) => result.value);


    setPresenceByConversation((previous) => {

      const updated = { ...previous };

      successfulResults.forEach((result) => {

        const {
          conversationId,
          members,
          statuses,
          revisionAtStart
        } = result;

        const current = previous[conversationId];

        const currentRevision =
          eventRevisionRef.current[conversationId] || 0;

        const snapshotStatuses = Object.fromEntries(

          statuses.map((status) => [
            Number(status.userId),
            status
          ])

        );


        /*
         * If a WebSocket event arrived while the REST
         * request was running, preserve its newer status.
         */

        const mergedStatuses =
          currentRevision !== revisionAtStart
            ? {
                ...snapshotStatuses,
                ...(current?.statuses || {})
              }
            : snapshotStatuses;


        updated[conversationId] = {
          members,
          statuses: mergedStatuses
        };

      });

      return updated;

    });


    const failedResults = results.filter(
      (result) => result.status === "rejected"
    );

    if (failedResults.length > 0) {

      console.error(
        "Some conversation presence requests failed:",
        failedResults
      );

      setPageError(
        "Could not load presence information for some conversations."
      );
    }

  }, [
    accessToken,
    conversationIdsKey,
    setPageError
  ]);


  // =====================================================
  // 3. INITIAL PRESENCE FETCH
  // =====================================================

  useEffect(() => {

    if (!accessToken || !conversationIdsKey) {
      setPresenceByConversation({});
      return;
    }

    void refreshAll().catch((error) => {

      console.error("Presence loading failed:", error);

      setPageError(getErrorMessage(error));

    });

  }, [
    accessToken,
    conversationIdsKey,
    refreshAll,
    setPageError
  ]);


  // =====================================================
  // 4. HANDLE REAL-TIME PRESENCE EVENT
  // =====================================================

  
const handlePresenceEvent = useCallback((event) => {

  if (
    !event ||
    event.userId == null ||
    event.conversationId == null ||
    typeof event.online !== "boolean"
  ) {
    return;
  }

  const userId = Number(event.userId);
  const conversationId = Number(event.conversationId);

  if (
    !Number.isFinite(userId) ||
    !conversationIds.includes(conversationId)
  ) {
    return;
  }

  eventRevisionRef.current[conversationId] =
    (eventRevisionRef.current[conversationId] || 0) + 1;


  setPresenceByConversation((previous) => {

    const current = previous[conversationId] || {
      members: [],
      statuses: {}
    };

    return {
      ...previous,

      [conversationId]: {

        ...current,

        statuses: {

          ...current.statuses,

          [userId]: {

            userId,

            online: event.online,

            lastSeen: event.online
              ? null
              : event.lastSeen

          }

        }

      }

    };

  });

}, [conversationIds]);



  // =====================================================
  // 5. RETURN PRESENCE DATA
  // =====================================================

  return {

    conversationIds,

    presenceByConversation,

    handlePresenceEvent,

    refreshAll

  };

}
