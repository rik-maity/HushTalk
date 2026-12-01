import { LogOut, Plus, Search,UserPlus ,UserRound,ShieldCheck } from "lucide-react";
import NotificationCenter from "./NotificationCenter";

import Avatar from "../ui/Avatar";

import { formatLastSeen } from "../../utils/presence";


export default function ConversationSidebar({

  conversations,

  selectedId,

  onSelect,

  onCreate,
  onFindFriends,

  onLogout,

  search,

  onSearch,

  currentUserId,
  onAccountSecurity,
  notifications,
  onOpenNotification,

  presenceByConversation = {}

}) {


  const filtered = conversations.filter((item) =>

    `${item.name} ${item.id}`
      .toLowerCase()
      .includes(search.toLowerCase())

  );


  return (

    <aside className="flex w-full shrink-0 flex-col border-r border-slate-100 md:w-[330px] lg:w-[360px]">


      {/* HEADER */}

      <div className="flex items-center justify-between px-5 pb-4 pt-6">

        <div>

          <p className="text-xs font-semibold uppercase tracking-[0.18em] text-brand">
            HushTalk
          </p>

          <h1 className="mt-1 text-2xl font-bold">
            Messages
          </h1>

        </div>


        <div className="flex items-center gap-2">

          <NotificationCenter
  manager={notifications}
  onOpenNotification={onOpenNotification}
/>

  <button
    onClick={onFindFriends}
    title="Find Friends"
    className="grid h-10 w-10 place-items-center rounded-xl bg-indigo-50 text-indigo-600 hover:bg-indigo-100"
  >
    <UserPlus size={19} />
  </button>

  <button
    onClick={onCreate}
    title="Create group"
    className="grid h-10 w-10 place-items-center rounded-xl bg-brand text-white hover:bg-indigo-600"
  >
    <Plus size={19} />
  </button>

</div>

      </div>


      {/* SEARCH */}

      <div className="px-4 pb-4">

        <div className="flex items-center gap-2 rounded-xl bg-slate-100 px-3 py-2.5 text-slate-400">

          <Search size={17} />

          <input

            value={search}

            onChange={(event) => onSearch(event.target.value)}

            placeholder="Search conversations"

            className="w-full bg-transparent text-sm text-ink outline-none placeholder:text-slate-400"

          />

        </div>

      </div>


      {/* CONVERSATIONS */}

      <div className="flex-1 overflow-y-auto px-3">

        <div className="mb-2 px-2 text-[11px] font-bold uppercase tracking-[0.16em] text-slate-400">

          Your conversations

        </div>


        {filtered.map((conversation) => {

          const lastMessage = conversation.lastMessage;


          const isOwnLastMessage =

            lastMessage &&

            Number(lastMessage.senderId) === Number(currentUserId);


          const preview = lastMessage

            ? `${isOwnLastMessage ? "You: " : ""}${lastMessage.content || "Message"}`

            : `Conversation #${conversation.id}`;


          const unreadCount = Number(
            conversation.unreadCount || 0
          );


          const presence =
            presenceByConversation[Number(conversation.id)];


          const members = (presence?.members || [])
            .filter(
              (member) =>
                Number(member.id) !== Number(currentUserId)
            );


          const statuses = members.map((member) =>

            presence?.statuses?.[Number(member.id)]

          );


          const onlineCount = statuses.filter(
            (status) => status?.online === true
          ).length;


          const knownStatuses = statuses.filter(Boolean);


          const isPresenceLoaded =
            members.length > 0 &&
            knownStatuses.length === members.length;


          const isOnline = onlineCount > 0;


          let presenceLabel = "Loading presence…";


          if (isPresenceLoaded) {

            if (members.length === 1) {

              const status = statuses[0];

              presenceLabel = status.online
                ? "Online"
                : formatLastSeen(status.lastSeen);

            } else {

              presenceLabel =
                `${onlineCount} of ${members.length} online`;

            }

          }


          return (

            <button

              key={conversation.id}

              onClick={() => onSelect(conversation)}

              className={`mb-1 flex w-full items-center gap-3 rounded-2xl p-3 text-left transition ${
                selectedId === conversation.id
                  ? "bg-brand-soft"
                  : "hover:bg-slate-50"
              }`}

            >


              {/* AVATAR + PRESENCE DOT */}

              <div className="relative shrink-0">

                <Avatar label={conversation.name} />

                {isPresenceLoaded && (

                  <span

                    className={`absolute bottom-0 right-0 h-3 w-3 rounded-full border-2 border-white ${
                      isOnline
                        ? "bg-emerald-500"
                        : "bg-slate-400"
                    }`}

                  />

                )}

              </div>


              {/* CONVERSATION DETAILS */}

              <div className="min-w-0 flex-1">

                <div className="flex items-center justify-between gap-2">

                  <div className="truncate text-sm font-semibold text-ink">

                    {conversation.name}

                  </div>

                  {isPresenceLoaded && (

                    <span

                      className={`shrink-0 text-[10px] font-medium ${
                        isOnline
                          ? "text-emerald-600"
                          : "text-slate-400"
                      }`}

                    >

                      {isOnline && members.length === 1
                        ? "Online"
                        : null}

                    </span>

                  )}

                </div>


                <div className="mt-1 truncate text-xs text-slate-400">

                  {isPresenceLoaded
                    ? presenceLabel
                    : preview}

                </div>

                {isPresenceLoaded && (

                  <div className="mt-0.5 truncate text-[11px] text-slate-400">

                    {preview}

                  </div>

                )}

              </div>


              {/* UNREAD COUNT */}

              {unreadCount > 0 ? (

                <span className="grid h-5 min-w-5 shrink-0 place-items-center rounded-full bg-brand px-1.5 text-[10px] font-bold text-white">

                  {unreadCount > 99 ? "99+" : unreadCount}

                </span>

              ) : selectedId === conversation.id ? (

                <span className="h-2 w-2 shrink-0 rounded-full bg-brand" />

              ) : null}


            </button>

          );

        })}


        {!filtered.length && (

          <div className="px-3 py-8 text-center text-sm text-slate-400">

            No conversations found.

          </div>

        )}

      </div>


      {/* PROFILE / LOGOUT */}

      <div className="border-t border-slate-100 p-4">

        <div className="flex items-center gap-3">

          <div className="grid h-9 w-9 place-items-center rounded-full bg-slate-100 text-slate-500">

            <UserRound size={17} />

          </div>


          <div className="min-w-0 flex-1">

            <p className="truncate text-sm font-semibold">
              Signed in
            </p>

            <p className="text-xs text-slate-400">

              User ID: {currentUserId ?? "—"}

            </p>

          </div>


          <button

            onClick={onLogout}

            title="Sign out"

            className="rounded-lg p-2 text-slate-400 hover:bg-slate-100 hover:text-rose-600"

          >

            <LogOut size={17} />

          </button>

          <button type="button" onClick={onAccountSecurity} title="Account security" aria-label="Account security" className="rounded-lg p-2 text-slate-400 hover:bg-slate-100 hover:text-brand">
            <ShieldCheck size={17} />
          </button>

        </div>

      </div>


    </aside>

  );

}
