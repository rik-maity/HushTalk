import { useCallback, useEffect, useState } from "react";

import {
  createGroupConversation,
  fetchConversations
} from "../../api/chatApi";

import { fetchFriends } from "../../api/friendApi";
import { getErrorMessage } from "../../api/client";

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
          conversationData.map((conversation) => ({
            ...conversation,
            unreadCount: Number(conversation.unreadCount || 0)
          }))
        );

        setFriends(friendData);
        setUsers(friendData.map((item) => item.friend));
      } catch (error) {
        if (active) {
          setPageError(getErrorMessage(error));
        }
      } finally {
        if (active) setLoading(false);
      }
    }

    void loadInitialData();

    return () => {
      active = false;
    };
  }, [setPageError]);

  const handleSelectConversation = useCallback((conversation) => {
    setSelected(conversation);

    setConversations((current) =>
      current.map((item) =>
        Number(item.id) === Number(conversation.id)
          ? { ...item, unreadCount: 0 }
          : item
      )
    );
  }, []);

  const refreshConversations = useCallback(async (preferredId) => {
    const data = await fetchConversations();

    setConversations((current) =>
      data.map((conversation) => {
        const existing = current.find(
          (item) => Number(item.id) === Number(conversation.id)
        );

        return {
          ...conversation,
          unreadCount: Number(
            existing?.unreadCount ??
            conversation.unreadCount ??
            0
          )
        };
      })
    );

    if (preferredId) {
      const item = data.find(
        (conversation) =>
          Number(conversation.id) === Number(preferredId)
      );

      if (item) setSelected(item);
    }
  }, []);

  const toggleSelectedFriend = useCallback((friendId) => {
    const id = Number(friendId);

    setSelectedFriendIds((current) =>
      current.includes(id)
        ? current.filter((item) => item !== id)
        : [...current, id]
    );
  }, []);

  const handleCreateGroup = useCallback(async (event) => {
    event.preventDefault();

    if (!groupName.trim() || selectedFriendIds.length === 0) {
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
  }, [
    groupName,
    selectedFriendIds,
    refreshConversations,
    setPageError
  ]);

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
    handleCreateGroup
  };
}