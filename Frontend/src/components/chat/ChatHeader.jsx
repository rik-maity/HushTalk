
import {
  ArrowLeft,
  Phone,
  Video,
  Users
} from "lucide-react";

import Avatar from "../ui/Avatar";

import { formatLastSeen } from "../../utils/presence";


export default function ChatHeader({

  conversation,

  connected,

  onBack,

  currentUserId,

  presence,

  canCall = false,

  callDisabledReason = "",

  onStartCall,

  callStarting = false

}) {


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


  const presenceLoaded =
    members.length > 0 &&
    statuses.filter(Boolean).length === members.length;


  const isOnline = onlineCount > 0;


  let presenceLabel = "Checking presence…";


  if (presenceLoaded) {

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

    <header className="flex items-center justify-between gap-3 border-b border-slate-100 bg-white px-4 py-4 md:px-7">


      {/* CONVERSATION INFORMATION */}

      <div className="flex min-w-0 items-center gap-3">

        <button

          type="button"

          onClick={onBack}

          className="rounded-lg p-2 text-slate-500 hover:bg-slate-100 md:hidden"

          aria-label="Back to conversations"

        >

          <ArrowLeft size={18} />

        </button>


        <div className="relative shrink-0">

          <Avatar label={conversation.name} />

          {presenceLoaded && (

            <span

              className={`absolute bottom-0 right-0 h-3 w-3 rounded-full border-2 border-white ${
                isOnline
                  ? "bg-emerald-500"
                  : "bg-slate-400"
              }`}

            />

          )}

        </div>


        <div className="min-w-0">

          <h2 className="truncate font-semibold">

            {conversation.name}

          </h2>


          {/* USER PRESENCE */}

          <div className="mt-0.5 flex items-center gap-1.5 text-xs">

            <span

              className={`h-1.5 w-1.5 rounded-full ${
                isOnline
                  ? "bg-emerald-500"
                  : presenceLoaded
                    ? "bg-slate-400"
                    : "bg-amber-400"
              }`}

            />


            <span

              className={`truncate ${
                isOnline
                  ? "font-medium text-emerald-600"
                  : "text-slate-400"
              }`}

            >

              {presenceLabel}

            </span>

          </div>


          {/* CURRENT CLIENT CONNECTION */}

          <div className="mt-1 flex items-center gap-1.5 text-[10px] text-slate-400">

            <span

              className={`h-1.5 w-1.5 rounded-full ${
                connected
                  ? "bg-emerald-500"
                  : "bg-amber-400"
              }`}

            />

            {connected
              ? "Messaging connected"
              : "Reconnecting…"}

          </div>

        </div>

      </div>


      {/* CALL ACTIONS */}

      <div className="flex shrink-0 items-center gap-2">


        <button

          type="button"

          onClick={() => onStartCall?.("AUDIO")}

          disabled={!canCall || callStarting}

          title={
            canCall
              ? "Start audio call"
              : callDisabledReason
          }

          aria-label="Start audio call"

          className="grid h-10 w-10 place-items-center rounded-xl border border-slate-200 text-slate-600 transition hover:border-brand hover:bg-brand-soft hover:text-brand disabled:cursor-not-allowed disabled:opacity-40"

        >

          <Phone size={18} />

        </button>


        <button

          type="button"

          onClick={() => onStartCall?.("VIDEO")}

          disabled={!canCall || callStarting}

          title={
            canCall
              ? "Start video call"
              : callDisabledReason
          }

          aria-label="Start video call"

          className="grid h-10 w-10 place-items-center rounded-xl border border-slate-200 text-slate-600 transition hover:border-brand hover:bg-brand-soft hover:text-brand disabled:cursor-not-allowed disabled:opacity-40"

        >

          <Video size={18} />

        </button>


        <div className="hidden items-center gap-2 rounded-full bg-slate-50 px-3 py-2 text-xs text-slate-500 sm:flex">

          <Users size={14} />

          ID {conversation.id}

        </div>


      </div>

    </header>

  );

}
