
import {
  useCallback,
  useEffect,
  useState
} from "react";

import {
  createGroupConversation,
  fetchConversations
} from "../../api/chatApi";

import { fetchFriends } from "../../api/friendApi";
import { getErrorMessage } from "../../api/client";

function normalizeConversation(conversation) {
  return {
    ...conversation,
    unreadCount: Number(conversation.unreadCount || 0)
  };
}

export default function useConversationManager({ setPageError }) {

  const [conversations, setConversations] = useState([]);
  const [friends, setFriends] = useState([]);
  const [users, setUsers] = useState([]);

  const [selected, setSelected] = useState(null);

  const [search, setSearch] = useState("");
  const [loading, setLoading] = useState(true);

  const [modalOpen, setModalOpen] = useState(false);
  const [groupName, setGroupName] = useState("");
  const [selectedFriendIds, setSelectedFriendIds] = useState([]);
  const [creating, setCreating] = useState(false);

  const refreshFriends = useCallback(async () => {
    const data = await fetchFriends();

    setFriends(data);
    setUsers(data.map((item) => item.friend));

    return data;
  }, []);

  useEffect(() => {
    let active = true;

    async function loadInitialData() {
      try {
        const [conversationData, friendData] = await Promise.all([
          fetchConversations(),
          fetchFriends()
        ]);

        if (!active) return;

        setConversations(
          conversationData.map(normalizeConversation)
        );

        setFriends(friendData);
        setUsers(friendData.map((item) => item.friend));

      } catch (error) {
        if (active) {
          setPageError(getErrorMessage(error));
        }
      } finally {
        if (active) {
          setLoading(false);
        }
      }
    }

    void loadInitialData();

    return () => {
      active = false;
    };
  }, [setPageError]);

  const handleSelectConversation = useCallback((conversation) => {
    const selectedConversation = {
      ...conversation,
      unreadCount: 0
    };

    setSelected(selectedConversation);

    setConversations((current) =>
      current.map((item) =>
        Number(item.id) === Number(conversation.id)
          ? { ...item, unreadCount: 0 }
          : item
      )
    );
  }, []);

  const refreshConversations = useCallback(
    async (preferredId) => {

      const data = await fetchConversations();

      const normalized = data.map(normalizeConversation);

      setConversations(normalized);

      setSelected((current) => {

        const targetId = preferredId ?? current?.id;

        if (targetId == null) {
          return current;
        }

        const updated = normalized.find(
          (conversation) =>
            Number(conversation.id) === Number(targetId)
        );

        return updated || current;
      });

      return normalized;
    },
    []
  );

  const handleFriendshipRemoved = useCallback((friendId) => {

    const id = Number(friendId);

    setFriends((current) =>
      current.filter(
        (item) => Number(item.friend?.id) !== id
      )
    );

    setUsers((current) =>
      current.filter(
        (item) => Number(item.id) !== id
      )
    );

    const makeReadOnly = (conversation) => {

      if (
        conversation.type !== "DIRECT" ||
        !(conversation.members || []).some(
          (member) => Number(member.id) === id
        )
      ) {
        return conversation;
      }

      return {
        ...conversation,
        canSend: false,
        canCall: false
      };
    };

    setConversations((current) =>
      current.map(makeReadOnly)
    );

    setSelected((current) =>
      current ? makeReadOnly(current) : current
    );

  }, []);

  const toggleSelectedFriend = useCallback((friendId) => {

    const id = Number(friendId);

    setSelectedFriendIds((current) =>
      current.includes(id)
        ? current.filter((item) => item !== id)
        : [...current, id]
    );

  }, []);

  const handleCreateGroup = useCallback(
    async (event) => {

      event.preventDefault();

      if (
        !groupName.trim() ||
        selectedFriendIds.length === 0
      ) {
        return;
      }

      setCreating(true);
      setPageError("");

      try {

        const created = await createGroupConversation(
          groupName.trim(),
          selectedFriendIds
        );

        setGroupName("");
        setSelectedFriendIds([]);
        setModalOpen(false);

        await refreshConversations(created.id);

      } catch (error) {
        setPageError(getErrorMessage(error));
      } finally {
        setCreating(false);
      }
    },
    [
      groupName,
      selectedFriendIds,
      refreshConversations,
      setPageError
    ]
  );

  return {
    conversations,
    setConversations,

    friends,
    users,

    selected,
    setSelected,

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
    refreshFriends,
    handleFriendshipRemoved,
    handleCreateGroup
  };
}
