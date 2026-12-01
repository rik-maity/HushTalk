import { LoaderCircle, Users, X } from "lucide-react";

export default function CreateGroupModal({
  open,
  onClose,
  name,
  onNameChange,
  friends,
  selectedFriendIds,
  onToggleFriend,
  busy,
  onSubmit
}) {
  if (!open) return null;

  return (
    <div className="fixed inset-0 z-30 grid place-items-center bg-slate-950/40 p-4 backdrop-blur-sm">
      <div className="max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-3xl bg-white p-6 shadow-2xl">

        <div className="flex items-start justify-between">
          <div>
            <h2 className="text-lg font-bold text-slate-900">
              Create a group
            </h2>
            <p className="mt-1 text-sm text-slate-400">
              Choose friends and give your group a name.
            </p>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-2 text-slate-400 hover:bg-slate-100"
          >
            <X size={18} />
          </button>
        </div>

        <form onSubmit={onSubmit} className="mt-6 space-y-5">

          <label className="block">
            <span className="mb-2 block text-sm font-semibold text-slate-700">
              Group name
            </span>

            <input
              value={name}
              onChange={(event) => onNameChange(event.target.value)}
              maxLength={100}
              required
              placeholder="e.g. Project Team"
              className="w-full rounded-xl border border-slate-200 px-4 py-3 text-sm outline-none focus:border-indigo-400"
            />
          </label>

          <div>
            <div className="mb-3 flex items-center justify-between">
              <span className="text-sm font-semibold text-slate-700">
                Select friends
              </span>

              <span className="text-xs text-indigo-600">
                {selectedFriendIds.length} selected
              </span>
            </div>

            <div className="max-h-64 space-y-2 overflow-y-auto rounded-xl border border-slate-100 p-3">

              {friends.map((item) => {
                const friend = item.friend;
                const selected = selectedFriendIds.includes(
                  Number(friend.id)
                );

                return (
                  <label
                    key={friend.id}
                    className={`flex cursor-pointer items-center gap-3 rounded-xl border p-3 transition ${
                      selected
                        ? "border-indigo-200 bg-indigo-50"
                        : "border-transparent hover:bg-slate-50"
                    }`}
                  >
                    <input
                      type="checkbox"
                      checked={selected}
                      onChange={() => onToggleFriend(friend.id)}
                      className="h-4 w-4 accent-indigo-600"
                    />

                    <div className="grid h-9 w-9 place-items-center rounded-full bg-indigo-100 text-sm font-bold text-indigo-700">
                      {friend.username?.charAt(0)?.toUpperCase() || "U"}
                    </div>

                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-semibold text-slate-800">
                        {friend.username}
                      </p>
                      <p className="text-xs text-slate-400">
                        @{friend.username}
                      </p>
                    </div>
                  </label>
                );
              })}

              {friends.length === 0 && (
                <div className="py-8 text-center">
                  <Users className="mx-auto text-slate-300" size={28} />
                  <p className="mt-2 text-sm text-slate-400">
                    Add friends before creating a group.
                  </p>
                </div>
              )}

            </div>
          </div>

          <button
            type="submit"
            disabled={
              busy ||
              !name.trim() ||
              selectedFriendIds.length === 0
            }
            className="flex w-full items-center justify-center gap-2 rounded-xl bg-indigo-600 px-4 py-3 text-sm font-semibold text-white hover:bg-indigo-700 disabled:cursor-not-allowed disabled:opacity-50"
          >
            {busy && (
              <LoaderCircle size={16} className="animate-spin" />
            )}
            Create group
          </button>

        </form>
      </div>
    </div>
  );
}