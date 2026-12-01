import { useState } from "react";

import {
  Reply,
  FileText,
  Download,
  Trash2,
  LoaderCircle
} from "lucide-react";

const QUICK_REACTIONS = [
  "👍",
  "❤️",
  "😂",
  "😮",
  "😢",
  "🔥"
];

function getReceiptLabel(receipts = []) {
  if (!receipts.length) return "Sent";

  const allRead = receipts.every(
    (receipt) => receipt.status === "READ"
  );

  if (allRead) return "Read";

  const allDelivered = receipts.every(
    (receipt) =>
      receipt.status === "DELIVERED" ||
      receipt.status === "READ"
  );

  return allDelivered ? "Delivered" : "Sent";
}

function groupReactions(reactions = []) {
  const groups = new Map();

  reactions.forEach((reaction) => {
    const existing = groups.get(reaction.type) || {
      type: reaction.type,
      count: 0,
      userIds: []
    };

    existing.count += 1;
    existing.userIds.push(reaction.userId);

    groups.set(reaction.type, existing);
  });

  return [...groups.values()];
}

function formatFileSize(bytes) {
  if (!bytes) return "";

  if (bytes < 1024) return `${bytes} B`;

  if (bytes < 1024 * 1024) {
    return `${(bytes / 1024).toFixed(1)} KB`;
  }

  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function MediaAttachment({
  attachment,
  mine,
  messageId,
  onDeleteMedia
}) {
  const [deleting, setDeleting] = useState(false);

  const {
    id,
    fileName,
    contentType = "",
    fileSize,
    url
  } = attachment;

  const isImage = contentType.startsWith("image/");
  const isVideo = contentType.startsWith("video/");
  const isAudio = contentType.startsWith("audio/");

  async function handleDelete() {
    if (deleting) return;

    const confirmed = window.confirm(
      `Delete "${fileName}"?`
    );

    if (!confirmed) return;

    setDeleting(true);

    try {
      await onDeleteMedia(id, messageId);
    } finally {
      setDeleting(false);
    }
  }

  if (!url) {
    return (
      <div className="rounded-xl border border-slate-200 p-3 text-xs text-slate-500">
        Media URL unavailable
      </div>
    );
  }

  return (
    <div className="relative min-w-0 overflow-hidden rounded-xl border border-black/5 bg-black/5">
      {isImage && (
        <a
          href={url}
          target="_blank"
          rel="noreferrer"
          className="block"
        >
          <img
            src={url}
            alt={fileName}
            loading="lazy"
            className="max-h-80 max-w-full rounded-lg object-contain"
          />
        </a>
      )}

      {isVideo && (
        <video
          src={url}
          controls
          preload="metadata"
          className="max-h-80 w-full rounded-lg"
        >
          Your browser does not support video playback.
        </video>
      )}

      {isAudio && (
        <div className="flex min-w-[220px] items-center gap-3 p-3">
          <div className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-indigo-100 text-brand">
            <span className="text-lg">♫</span>
          </div>

          <div className="min-w-0 flex-1">
            <p className="mb-2 truncate text-xs font-medium text-slate-700">
              {fileName}
            </p>

            <audio
              src={url}
              controls
              preload="metadata"
              className="h-9 w-full"
            />
          </div>
        </div>
      )}

      {!isImage && !isVideo && !isAudio && (
        <a
          href={url}
          target="_blank"
          rel="noreferrer"
          className="flex min-w-[220px] items-center gap-3 p-3 hover:bg-black/5"
        >
          <div className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-indigo-100 text-brand">
            <FileText size={21} />
          </div>

          <div className="min-w-0 flex-1">
            <p className="truncate text-xs font-semibold text-slate-700">
              {fileName}
            </p>

            <p className="text-[10px] text-slate-500">
              {formatFileSize(fileSize)}
            </p>
          </div>

          <Download
            size={17}
            className="shrink-0 text-slate-500"
          />
        </a>
      )}

      {mine && (
        <button
          type="button"
          onClick={handleDelete}
          disabled={deleting}
          className="absolute right-2 top-2 grid h-8 w-8 place-items-center rounded-lg bg-white/90 text-red-500 shadow-sm hover:bg-white disabled:opacity-50"
          title="Delete attachment"
        >
          {deleting ? (
            <LoaderCircle
              size={15}
              className="animate-spin"
            />
          ) : (
            <Trash2 size={15} />
          )}
        </button>
      )}
    </div>
  );
}

export default function MessageBubble({
  message,
  mine,
  senderName,
  currentUserId,
  onReply,
  onToggleReaction,
  onDeleteMedia
}) {
  const groupedReactions = groupReactions(
    message.reactions || []
  );

  const attachments = message.attachments || [];

  return (
    <div
      className={`mb-5 flex ${
        mine ? "justify-end" : "justify-start"
      }`}
    >
      <div
        className={`flex max-w-[85%] flex-col md:max-w-[68%] ${
          mine ? "items-end" : "items-start"
        }`}
      >
        {!mine && (
          <span className="mb-1 ml-1 text-[11px] font-semibold text-slate-400">
            {senderName(message.senderId)}
          </span>
        )}

        {/* REPLY PREVIEW */}

        {message.replyToMessageId && (
          <div
            className={`mb-1 max-w-full rounded-xl border-l-4 border-indigo-400 px-3 py-2 text-xs ${
              mine
                ? "bg-indigo-50 text-slate-600"
                : "bg-slate-100 text-slate-600"
            }`}
          >
            <p className="font-semibold">
              Replying to{" "}
              {message.replyToSenderId
                ? senderName(message.replyToSenderId)
                : "a message"}
            </p>

            <p className="mt-1 truncate">
              {message.replyToMessageContent ||
                "Original message"}
            </p>
          </div>
        )}

        {/* TEXT CONTENT */}

        {message.content?.trim() && (
          <div
            className={`rounded-2xl px-4 py-3 text-sm leading-relaxed shadow-sm ${
              mine
                ? "rounded-br-md bg-brand text-white"
                : "rounded-bl-md border border-slate-100 bg-white text-slate-700"
            }`}
          >
            <p className="whitespace-pre-wrap break-words">
              {message.content}
            </p>
          </div>
        )}

        {/* MEDIA ATTACHMENTS */}

        {attachments.length > 0 && (
          <div className="mt-2 flex w-full flex-col gap-2">
            {attachments.map((attachment) => (
              <MediaAttachment
                key={attachment.id}
                attachment={attachment}
                mine={mine}
                messageId={message.id}
                onDeleteMedia={onDeleteMedia}
              />
            ))}
          </div>
        )}

        {/* TIME AND RECEIPTS */}

        <div className="mt-1 flex items-center gap-2 px-1 text-[10px] text-slate-400">
          <span>
            {message.createdAt
              ? new Date(
                  message.createdAt
                ).toLocaleTimeString([], {
                  hour: "2-digit",
                  minute: "2-digit"
                })
              : ""}
          </span>

          {mine && (
            <span className="font-medium text-indigo-500">
              {getReceiptLabel(message.receipts)}
            </span>
          )}
        </div>

        {/* REACTIONS */}

        {groupedReactions.length > 0 && (
          <div className="mt-2 flex flex-wrap gap-1">
            {groupedReactions.map((reaction) => {
              const selectedByMe =
                reaction.userIds.includes(currentUserId);

              return (
                <button
                  key={reaction.type}
                  onClick={() =>
                    onToggleReaction(
                      message,
                      reaction.type
                    )
                  }
                  className={`rounded-full border px-2 py-1 text-xs ${
                    selectedByMe
                      ? "border-indigo-300 bg-indigo-50"
                      : "border-slate-200 bg-white"
                  }`}
                  title={`${reaction.count} reaction(s)`}
                >
                  {reaction.type} {reaction.count}
                </button>
              );
            })}
          </div>
        )}

        {/* MESSAGE ACTIONS */}

        <div className="mt-2 flex items-center gap-1 opacity-80 transition hover:opacity-100">
          <button
            onClick={() => onReply(message)}
            className="flex items-center gap-1 rounded-lg px-2 py-1 text-[11px] text-slate-400 hover:bg-slate-100 hover:text-brand"
          >
            <Reply size={13} />
            Reply
          </button>

          {QUICK_REACTIONS.map((emoji) => (
            <button
              key={emoji}
              onClick={() =>
                onToggleReaction(message, emoji)
              }
              className="rounded-md px-1 py-1 text-sm hover:bg-slate-100"
              title={`React ${emoji}`}
            >
              {emoji}
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}