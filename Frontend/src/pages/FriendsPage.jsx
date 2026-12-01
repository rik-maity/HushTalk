
import { useCallback, useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { createOrGetDirectConversation } from "../api/chatApi";
import {
  ArrowLeft,
  Search,
  UserPlus,
  Users,
  Bell,
  Check,
  X,
  Clock,
  LoaderCircle,
  UserRound,
  UserCheck
} from "lucide-react";

import {
  searchUsers,
  fetchPublicProfile,
  sendFriendRequest,
  fetchIncomingRequests,
  fetchOutgoingRequests,
  acceptFriendRequest,
  declineFriendRequest,
  cancelFriendRequest,
  fetchFriends,
  removeFriend
} from "../api/friendApi";

import { getErrorMessage } from "../api/client";

import Avatar from "../components/ui/Avatar";


export default function FriendsPage() {

  const navigate = useNavigate();

  const [activeTab, setActiveTab] = useState("discover");

  const [query, setQuery] = useState("");

  const [searchResults, setSearchResults] = useState([]);

  const [incoming, setIncoming] = useState([]);

  const [outgoing, setOutgoing] = useState([]);

  const [friends, setFriends] = useState([]);

  const [selectedProfile, setSelectedProfile] = useState(null);

  const [loading, setLoading] = useState(true);

  const [searching, setSearching] = useState(false);

  const [busyId, setBusyId] = useState(null);

  const [error, setError] = useState("");

  const [success, setSuccess] = useState("");


  // =========================================
  // LOAD FRIENDSHIP DATA
  // =========================================

  const loadData = useCallback(async () => {

    try {

      const [
        incomingData,
        outgoingData,
        friendsData
      ] = await Promise.all([

        fetchIncomingRequests(),

        fetchOutgoingRequests(),

        fetchFriends()

      ]);

      setIncoming(incomingData);

      setOutgoing(outgoingData);

      setFriends(friendsData);

    } catch (err) {

      setError(getErrorMessage(err));

    } finally {

      setLoading(false);

    }

  }, []);


  useEffect(() => {

    void loadData();

  }, [loadData]);


  // =========================================
  // USER SEARCH
  // =========================================

  async function handleSearch(event) {

    event.preventDefault();

    if (query.trim().length < 2) {

      setError("Enter at least 2 characters.");

      return;

    }

    setSearching(true);

    setError("");

    setSuccess("");

    try {

      const results = await searchUsers(query.trim());

      setSearchResults(results);

    } catch (err) {

      setError(getErrorMessage(err));

      setSearchResults([]);

    } finally {

      setSearching(false);

    }

  }


  // =========================================
  // OPEN PROFILE
  // =========================================

  async function openProfile(userId) {

    setError("");

    try {

      const profile = await fetchPublicProfile(userId);

      setSelectedProfile(profile);

    } catch (err) {

      setError(getErrorMessage(err));

    }

  }

  async function handleOpenMessage(friendId) {
  setBusyId(friendId);
  setError("");

  try {
    const conversation =
      await createOrGetDirectConversation(friendId);

    navigate("/", {
      state: {
        openConversation: conversation
      }
    });
  } catch (err) {
    setError(getErrorMessage(err));
  } finally {
    setBusyId(null);
  }
}


  // =========================================
  // SEND REQUEST
  // =========================================

  async function handleSendRequest(userId) {

    setBusyId(userId);

    setError("");

    setSuccess("");

    try {

      await sendFriendRequest(userId);

      setSuccess("Friend request sent successfully.");

      await loadData();

    } catch (err) {

      setError(getErrorMessage(err));

    } finally {

      setBusyId(null);

    }

  }


  // =========================================
  // ACCEPT REQUEST
  // =========================================

  async function handleAccept(requestId) {

    setBusyId(requestId);

    setError("");

    setSuccess("");

    try {

      await acceptFriendRequest(requestId);

      setSuccess("Friend request accepted.");

      await loadData();

    } catch (err) {

      setError(getErrorMessage(err));

    } finally {

      setBusyId(null);

    }

  }


  // =========================================
  // DECLINE REQUEST
  // =========================================

  async function handleDecline(requestId) {

    setBusyId(requestId);

    setError("");

    try {

      await declineFriendRequest(requestId);

      setSuccess("Friend request declined.");

      await loadData();

    } catch (err) {

      setError(getErrorMessage(err));

    } finally {

      setBusyId(null);

    }

  }


  // =========================================
  // CANCEL REQUEST
  // =========================================

  async function handleCancel(requestId) {

    setBusyId(requestId);

    setError("");

    try {

      await cancelFriendRequest(requestId);

      setSuccess("Friend request cancelled.");

      await loadData();

    } catch (err) {

      setError(getErrorMessage(err));

    } finally {

      setBusyId(null);

    }

  }


  // =========================================
  // REMOVE FRIEND
  // =========================================

  async function handleRemoveFriend(userId) {

    const confirmed = window.confirm(
      "Are you sure you want to remove this friend?"
    );

    if (!confirmed) return;

    setBusyId(userId);

    setError("");

    try {

      await removeFriend(userId);

      setSuccess("Friend removed successfully.");

      await loadData();

    } catch (err) {

      setError(getErrorMessage(err));

    } finally {

      setBusyId(null);

    }

  }


  // =========================================
  // SEARCH RESULT STATUS
  // =========================================

  function getUserStatus(userId) {

    const isFriend = friends.some(
      item => Number(item.friend.id) === Number(userId)
    );

    if (isFriend) return "FRIEND";

    const sent = outgoing.find(
      item => Number(item.recipient.id) === Number(userId)
    );

    if (sent) return "SENT";

    const received = incoming.find(
      item => Number(item.requester.id) === Number(userId)
    );

    if (received) return "RECEIVED";

    return "NONE";

  }


  const tabs = [

    {
      id: "discover",
      label: "Find People",
      icon: Search
    },

    {
      id: "requests",
      label: "Requests",
      icon: Bell,
      count: incoming.length
    },

    {
      id: "friends",
      label: "My Friends",
      icon: Users,
      count: friends.length
    }

  ];


  return (

    <div className="min-h-screen bg-slate-100 p-0 md:p-6">

      <div className="mx-auto min-h-screen max-w-6xl overflow-hidden bg-white shadow-panel md:min-h-[850px] md:rounded-3xl md:border md:border-slate-200">

        {/* HEADER */}

        <header className="flex items-center justify-between border-b border-slate-100 px-5 py-5 md:px-8">

          <div className="flex items-center gap-3">

            <button
              onClick={() => navigate("/")}
              className="rounded-xl p-2 text-slate-500 hover:bg-slate-100"
            >
              <ArrowLeft size={20} />
            </button>

            <div>

              <p className="text-xs font-semibold uppercase tracking-widest text-indigo-600">
                HushTalk
              </p>

              <h1 className="text-xl font-bold text-slate-900">
                Friends
              </h1>

            </div>

          </div>

          <div className="flex items-center gap-2 rounded-full bg-indigo-50 px-3 py-2 text-xs font-semibold text-indigo-600">

            <Users size={15} />

            {friends.length} Friends

          </div>

        </header>


        {/* TABS */}

        <div className="flex gap-2 overflow-x-auto border-b border-slate-100 px-5 py-4 md:px-8">

          {tabs.map(tab => {

            const Icon = tab.icon;

            return (

              <button
                key={tab.id}
                onClick={() => {
                  setActiveTab(tab.id);
                  setError("");
                  setSuccess("");
                }}
                className={`flex shrink-0 items-center gap-2 rounded-xl px-4 py-2.5 text-sm font-semibold transition ${
                  activeTab === tab.id
                    ? "bg-indigo-600 text-white"
                    : "bg-slate-50 text-slate-500 hover:bg-slate-100"
                }`}
              >

                <Icon size={16} />

                {tab.label}

                {tab.count > 0 && (

                  <span className={`rounded-full px-2 py-0.5 text-xs ${
                    activeTab === tab.id
                      ? "bg-white/20 text-white"
                      : "bg-indigo-100 text-indigo-700"
                  }`}>
                    {tab.count}
                  </span>

                )}

              </button>

            );

          })}

        </div>


        {/* CONTENT */}

        <main className="p-5 md:p-8">

          {/* ALERTS */}

          {error && (

            <div className="mb-5 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-600">

              {error}

            </div>

          )}

          {success && (

            <div className="mb-5 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-700">

              {success}

            </div>

          )}


          {loading ? (

            <div className="grid min-h-64 place-items-center">

              <LoaderCircle className="animate-spin text-indigo-600" size={30} />

            </div>

          ) : (

            <>

              {/* ================================= */}
              {/* FIND PEOPLE */}
              {/* ================================= */}

              {activeTab === "discover" && (

                <section>

                  <h2 className="text-lg font-bold text-slate-900">
                    Find your people
                  </h2>

                  <p className="mt-1 text-sm text-slate-400">
                    Search HushTalk users using their username.
                  </p>


                  <form
                    onSubmit={handleSearch}
                    className="mt-6 flex gap-2"
                  >

                    <div className="flex flex-1 items-center gap-3 rounded-xl border border-slate-200 px-4 py-3 focus-within:border-indigo-500">

                      <Search size={18} className="text-slate-400" />

                      <input
                        value={query}
                        onChange={e => setQuery(e.target.value)}
                        placeholder="Search username..."
                        className="w-full bg-transparent text-sm outline-none"
                        minLength={2}
                      />

                    </div>

                    <button
                      disabled={searching}
                      className="rounded-xl bg-indigo-600 px-5 py-3 text-sm font-semibold text-white hover:bg-indigo-700 disabled:opacity-50"
                    >

                      {searching ? (
                        <LoaderCircle size={18} className="animate-spin" />
                      ) : "Search"}

                    </button>

                  </form>


                  <div className="mt-7 space-y-3">

                    {searchResults.map(user => {

                      const status = getUserStatus(user.id);

                      return (

                        <div
                          key={user.id}
                          className="flex items-center gap-3 rounded-2xl border border-slate-100 p-4 transition hover:border-indigo-100"
                        >

                          <Avatar label={user.username} />

                          <button
                            onClick={() => openProfile(user.id)}
                            className="min-w-0 flex-1 text-left"
                          >

                            <p className="truncate text-sm font-semibold text-slate-900">
                              {user.username}
                            </p>

                            <p className="mt-1 text-xs text-slate-400">
                              @{user.username}
                            </p>

                          </button>


                          {status === "NONE" && (

                            <button
                              disabled={busyId === user.id}
                              onClick={() => handleSendRequest(user.id)}
                              className="flex items-center gap-2 rounded-xl bg-indigo-600 px-3 py-2 text-xs font-semibold text-white hover:bg-indigo-700 disabled:opacity-50"
                            >

                              <UserPlus size={15} />

                              Add Friend

                            </button>

                          )}

                          {status === "SENT" && (

                            <span className="flex items-center gap-2 rounded-xl bg-amber-50 px-3 py-2 text-xs font-semibold text-amber-700">

                              <Clock size={14} />

                              Request Sent

                            </span>

                          )}

                          {status === "RECEIVED" && (

                            <button
                              onClick={() => setActiveTab("requests")}
                              className="rounded-xl bg-emerald-50 px-3 py-2 text-xs font-semibold text-emerald-700"
                            >

                              Respond

                            </button>

                          )}

                          {status === "FRIEND" && (

                            <span className="flex items-center gap-2 rounded-xl bg-emerald-50 px-3 py-2 text-xs font-semibold text-emerald-700">

                              <Check size={14} />

                              Friends

                            </span>

                          )}

                        </div>

                      );

                    })}


                    {searchResults.length === 0 && (

                      <div className="py-12 text-center">

                        <UserRound size={35} className="mx-auto text-slate-300" />

                        <p className="mt-3 text-sm text-slate-400">
                          Search for a username to discover people.
                        </p>

                      </div>

                    )}

                  </div>

                </section>

              )}


              {/* ================================= */}
              {/* REQUESTS */}
              {/* ================================= */}

              {activeTab === "requests" && (

                <section>

                  <h2 className="text-lg font-bold text-slate-900">
                    Friend requests
                  </h2>

                  <p className="mt-1 text-sm text-slate-400">
                    Manage your incoming and outgoing requests.
                  </p>


                  {/* INCOMING */}

                  <div className="mt-7">

                    <h3 className="mb-3 text-sm font-bold text-slate-700">
                      Incoming ({incoming.length})
                    </h3>

                    <div className="space-y-3">

                      {incoming.map(request => (

                        <div
                          key={request.id}
                          className="flex items-center gap-3 rounded-2xl border border-slate-100 p-4"
                        >

                          <Avatar label={request.requester.username} />

                          <div className="min-w-0 flex-1">

                            <p className="truncate text-sm font-semibold">
                              {request.requester.username}
                            </p>

                            <p className="text-xs text-slate-400">
                              Wants to connect with you
                            </p>

                          </div>


                          <button
                            disabled={busyId === request.id}
                            onClick={() => handleAccept(request.id)}
                            className="rounded-xl bg-indigo-600 p-2.5 text-white hover:bg-indigo-700 disabled:opacity-50"
                            title="Accept"
                          >
                            <Check size={17} />
                          </button>

                          <button
                            disabled={busyId === request.id}
                            onClick={() => handleDecline(request.id)}
                            className="rounded-xl bg-rose-50 p-2.5 text-rose-600 hover:bg-rose-100 disabled:opacity-50"
                            title="Decline"
                          >
                            <X size={17} />
                          </button>

                        </div>

                      ))}


                      {incoming.length === 0 && (

                        <p className="rounded-xl bg-slate-50 px-4 py-8 text-center text-sm text-slate-400">
                          No incoming requests.
                        </p>

                      )}

                    </div>

                  </div>


                  {/* OUTGOING */}

                  <div className="mt-9">

                    <h3 className="mb-3 text-sm font-bold text-slate-700">
                      Sent requests ({outgoing.length})
                    </h3>

                    <div className="space-y-3">

                      {outgoing.map(request => (

                        <div
                          key={request.id}
                          className="flex items-center gap-3 rounded-2xl border border-slate-100 p-4"
                        >

                          <Avatar label={request.recipient.username} />

                          <div className="min-w-0 flex-1">

                            <p className="truncate text-sm font-semibold">
                              {request.recipient.username}
                            </p>

                            <p className="text-xs text-amber-600">
                              Waiting for response
                            </p>

                          </div>

                          <button
                            disabled={busyId === request.id}
                            onClick={() => handleCancel(request.id)}
                            className="rounded-xl bg-slate-100 px-3 py-2 text-xs font-semibold text-slate-600 hover:bg-rose-50 hover:text-rose-600 disabled:opacity-50"
                          >

                            Cancel

                          </button>

                        </div>

                      ))}


                      {outgoing.length === 0 && (

                        <p className="rounded-xl bg-slate-50 px-4 py-8 text-center text-sm text-slate-400">
                          No outgoing requests.
                        </p>

                      )}

                    </div>

                  </div>

                </section>

              )}


              {/* ================================= */}
              {/* FRIENDS */}
              {/* ================================= */}

              {activeTab === "friends" && (

                <section>

                  <h2 className="text-lg font-bold text-slate-900">
                    My Friends
                  </h2>

                  <p className="mt-1 text-sm text-slate-400">
                    People you have connected with on HushTalk.
                  </p>


                  <div className="mt-7 space-y-3">

                    {friends.map(item => {

                      const friend = item.friend;

                      return (

                        <div
                          key={item.id}
                          className="flex items-center gap-3 rounded-2xl border border-slate-100 p-4"
                        >

                          <Avatar label={friend.username} />

                          <button
                            onClick={() => openProfile(friend.id)}
                            className="min-w-0 flex-1 text-left"
                          >

                            <p className="truncate text-sm font-semibold">
                              {friend.username}
                            </p>

                            <p className="mt-1 text-xs text-slate-400">
                              @{friend.username}
                            </p>

                          </button>

                          <button
  disabled={busyId === friend.id}
  onClick={() => handleOpenMessage(friend.id)}
  className="rounded-xl bg-indigo-600 px-3 py-2 text-xs font-semibold text-white hover:bg-indigo-700 disabled:opacity-50"
>
  Message
</button>


                          <button
                            disabled={busyId === friend.id}
                            onClick={() => handleRemoveFriend(friend.id)}
                            className="rounded-xl bg-slate-100 px-3 py-2 text-xs font-semibold text-slate-600 hover:bg-rose-50 hover:text-rose-600 disabled:opacity-50"
                          >

                            Remove

                          </button>

                        </div>

                      );

                    })}


                    {friends.length === 0 && (

                      <div className="py-12 text-center">

                        <Users size={35} className="mx-auto text-slate-300" />

                        <p className="mt-3 text-sm text-slate-400">
                          You haven't added any friends yet.
                        </p>

                        <button
                          onClick={() => setActiveTab("discover")}
                          className="mt-4 rounded-xl bg-indigo-600 px-4 py-2 text-sm font-semibold text-white"
                        >

                          Find People

                        </button>

                      </div>

                    )}

                  </div>

                </section>

              )}

            </>

          )}

        </main>

      </div>


      {/* ================================= */}
      {/* PROFILE MODAL */}
      {/* ================================= */}

      {selectedProfile && (

        <div className="fixed inset-0 z-50 grid place-items-center bg-slate-950/40 p-4 backdrop-blur-sm">

          <div className="w-full max-w-sm rounded-3xl bg-white p-7 shadow-2xl">

            <div className="flex justify-end">

              <button
                onClick={() => setSelectedProfile(null)}
                className="rounded-lg p-2 text-slate-400 hover:bg-slate-100"
              >
                <X size={19} />
              </button>

            </div>

            <div className="text-center">

              <div className="flex justify-center">

                <Avatar
                  label={selectedProfile.username}
                  size="lg"
                />

              </div>

              <h2 className="mt-4 text-xl font-bold text-slate-900">
                {selectedProfile.username}
              </h2>

              <p className="mt-1 text-sm text-slate-400">
                @{selectedProfile.username}
              </p>

              <div className="mt-5 rounded-xl bg-slate-50 p-3 text-xs text-slate-500">

                HushTalk User ID: {selectedProfile.id}
                {getUserStatus(selectedProfile.id) === "FRIEND" && (
  <button
    type="button"
    onClick={() => handleOpenMessage(selectedProfile.id)}
    className="mt-5 w-full rounded-xl bg-indigo-600 px-4 py-3 text-sm font-semibold text-white hover:bg-indigo-700"
  >
    Message
  </button>
)}

              </div>

            </div>

          </div>

        </div>

      )}

    </div>

  );

}
