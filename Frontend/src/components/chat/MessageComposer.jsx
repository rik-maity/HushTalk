import {
  useEffect,
  useRef,
  useState
} from "react";

import {
  Send,
  X,
  CornerUpLeft,
  Paperclip,
  Image as ImageIcon,
  FileText,
  Video,
  Mic,
  Square,
  Trash2
} from "lucide-react";

function getFileIcon(file) {
  if (file.type.startsWith("image/")) {
    return ImageIcon;
  }

  if (file.type.startsWith("video/")) {
    return Video;
  }

  if (file.type.startsWith("audio/")) {
    return Mic;
  }

  return FileText;
}

function formatFileSize(bytes) {
  if (bytes < 1024) return `${bytes} B`;

  if (bytes < 1024 * 1024) {
    return `${(bytes / 1024).toFixed(1)} KB`;
  }

  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export default function MessageComposer({
  value,
  onChange,
  onSend,
  connected,
  replyingTo,
  getSenderName,
  onCancelReply,
  onTypingChange,
  canSend = true,
  uploading = false,
  uploadProgress = 0
}) {
  const typingTimerRef = useRef(null);

  const fileInputRef = useRef(null);

  const recorderRef = useRef(null);
  const streamRef = useRef(null);
  const chunksRef = useRef([]);
  const [attachments, setAttachments] = useState([]);
  const [recording, setRecording] = useState(false);
  const [recordingError, setRecordingError] = useState("");
const attachmentsRef = useRef([]);

useEffect(() => {
  attachmentsRef.current = attachments;
}, [attachments]);

  // --------------------------------------------------
  // TYPING
  // --------------------------------------------------

  function clearTypingTimer() {
    if (typingTimerRef.current) {
      clearTimeout(typingTimerRef.current);
      typingTimerRef.current = null;
    }
  }

  function handleChange(event) {
    const nextValue = event.target.value;

    onChange(nextValue);

    clearTypingTimer();

    if (nextValue.trim()) {
      onTypingChange(true);

      typingTimerRef.current = setTimeout(() => {
        onTypingChange(false);
        typingTimerRef.current = null;
      }, 1000);
    } else {
      onTypingChange(false);
    }
  }

  function handleBlur() {
    clearTypingTimer();
    onTypingChange(false);
  }

  function handleKeyDown(event) {
    if (
      event.key === "Enter" &&
      !event.shiftKey
    ) {
      event.preventDefault();
      event.currentTarget.form?.requestSubmit();
    }
  }

  // --------------------------------------------------
  // FILE SELECTION
  // --------------------------------------------------

  function handleFilesSelected(event) {
    const selectedFiles = Array.from(
      event.target.files || []
    );

    if (!selectedFiles.length) return;

    const newAttachments = selectedFiles.map(
      (file) => ({
        id: crypto.randomUUID(),
        file,
        previewUrl: file.type.startsWith("image/")
          ? URL.createObjectURL(file)
          : null
      })
    );

    setAttachments((current) => [
      ...current,
      ...newAttachments
    ]);

    event.target.value = "";
  }

  function removeAttachment(id) {
    setAttachments((current) => {
      const attachment = current.find(
        (item) => item.id === id
      );

      if (attachment?.previewUrl) {
        URL.revokeObjectURL(attachment.previewUrl);
      }

      return current.filter(
        (item) => item.id !== id
      );
    });
  }

  // --------------------------------------------------
  // VOICE RECORDING
  // --------------------------------------------------

  async function startRecording() {
    setRecordingError("");

    if (!navigator.mediaDevices?.getUserMedia) {
      setRecordingError(
        "Your browser does not support audio recording."
      );
      return;
    }

    if (typeof MediaRecorder === "undefined") {
      setRecordingError(
        "Audio recording is not supported by this browser."
      );
      return;
    }

    try {
      const stream =
        await navigator.mediaDevices.getUserMedia({
          audio: true
        });

      streamRef.current = stream;
      chunksRef.current = [];

      const recorder = new MediaRecorder(stream);

      recorderRef.current = recorder;

      recorder.ondataavailable = (event) => {
        if (event.data.size > 0) {
          chunksRef.current.push(event.data);
        }
      };

      recorder.onstop = () => {
        const mimeType =
          recorder.mimeType || "audio/webm";

        const blob = new Blob(
          chunksRef.current,
          { type: mimeType }
        );

        const extension = mimeType.includes("mp4")
          ? "m4a"
          : mimeType.includes("ogg")
            ? "ogg"
            : "webm";

        const file = new File(
          [blob],
          `voice-note-${Date.now()}.${extension}`,
          { type: mimeType }
        );

        const attachment = {
          id: crypto.randomUUID(),
          file,
          previewUrl: null
        };

        setAttachments((current) => [
          ...current,
          attachment
        ]);

        stream.getTracks().forEach((track) => {
          track.stop();
        });

        streamRef.current = null;
        recorderRef.current = null;
        chunksRef.current = [];

        setRecording(false);
      };

      recorder.start();

      setRecording(true);
    } catch (error) {
      setRecordingError(
        error?.message ||
        "Could not access your microphone."
      );

      streamRef.current?.getTracks().forEach(
        (track) => track.stop()
      );

      streamRef.current = null;
    }
  }

  function stopRecording() {
    const recorder = recorderRef.current;

    if (
      recorder &&
      recorder.state !== "inactive"
    ) {
      recorder.stop();
    }
  }

  // --------------------------------------------------
  // SUBMIT
  // --------------------------------------------------

  async function handleSubmit(event) {
    event.preventDefault();

    clearTypingTimer();
    onTypingChange(false);

    if (
      uploading ||
      (!value.trim() && attachments.length === 0)
    ) {
      return;
    }

    const files = attachments.map(
      (attachment) => attachment.file
    );

    const success = await onSend(event, files);

    if (success) {
      attachmentsRef.current.forEach((attachment) => {
        if (attachment.previewUrl) {
          URL.revokeObjectURL(
            attachment.previewUrl
          );
        }
      });

      setAttachments([]);
    }
  }

  // --------------------------------------------------
  // CLEANUP
  // --------------------------------------------------

  useEffect(() => {
  return () => {
    clearTypingTimer();

    // Clean up attachment preview URLs
    attachmentsRef.current.forEach((attachment) => {
      if (attachment.previewUrl) {
        URL.revokeObjectURL(attachment.previewUrl);
      }
    });

    // Stop active recording
    if (
      recorderRef.current &&
      recorderRef.current.state !== "inactive"
    ) {
      recorderRef.current.stop();
    }

    // Release microphone
    streamRef.current?.getTracks().forEach(
      (track) => track.stop()
    );
  };
}, []);

  const canSubmit =
    canSend &&
    !uploading &&
    (
      attachments.length > 0 ||
      (connected && Boolean(value.trim()))
    );

  return (
    <form
      onSubmit={handleSubmit}
      className="border-t border-slate-100 bg-white p-4 md:px-7 md:py-5"
    >
      {!canSend && (
        <p className="mb-3 rounded-xl bg-amber-50 px-4 py-3 text-center text-sm text-amber-800">
          You are no longer friends. This conversation is available as read-only history.
        </p>
      )}

      {!connected && attachments.length === 0 && (
        <p className="mb-2 text-xs text-amber-600">
          Waiting for the real-time connection.
          You can send once connected.
        </p>
      )}

      {replyingTo && (
        <div className="mx-auto mb-3 flex max-w-4xl items-center gap-3 rounded-xl border border-indigo-100 bg-indigo-50 px-3 py-2">
          <CornerUpLeft
            size={17}
            className="shrink-0 text-brand"
          />

          <div className="min-w-0 flex-1">
            <p className="text-xs font-semibold text-brand">
              Replying to{" "}
              {getSenderName(replyingTo.senderId)}
            </p>

            <p className="truncate text-xs text-slate-500">
              {replyingTo.content || "Media message"}
            </p>
          </div>

          <button
            type="button"
            onClick={onCancelReply}
            className="rounded-lg p-1 text-slate-400 hover:bg-white hover:text-slate-700"
            title="Cancel reply"
          >
            <X size={16} />
          </button>
        </div>
      )}

      {/* ATTACHMENT PREVIEWS */}

      {attachments.length > 0 && (
        <div className="mx-auto mb-3 grid max-w-4xl grid-cols-2 gap-2 sm:grid-cols-3 md:grid-cols-4">
          {attachments.map((attachment) => {
            const file = attachment.file;
            const Icon = getFileIcon(file);

            return (
              <div
                key={attachment.id}
                className="relative min-w-0 overflow-hidden rounded-xl border border-slate-200 bg-slate-50"
              >
                {attachment.previewUrl ? (
                  <img
                    src={attachment.previewUrl}
                    alt={file.name}
                    className="h-24 w-full object-cover"
                  />
                ) : (
                  <div className="flex h-24 flex-col items-center justify-center gap-2 px-2">
                    <Icon
                      size={25}
                      className="text-brand"
                    />

                    <span className="max-w-full truncate text-xs text-slate-600">
                      {file.name}
                    </span>
                  </div>
                )}

                <div className="flex items-center justify-between gap-2 px-2 py-1.5">
                  <span className="min-w-0 truncate text-[10px] text-slate-500">
                    {formatFileSize(file.size)}
                  </span>

                  <button
                    type="button"
                    disabled={uploading}
                    onClick={() =>
                      removeAttachment(attachment.id)
                    }
                    className="rounded-md p-1 text-slate-400 hover:bg-red-50 hover:text-red-500 disabled:opacity-40"
                    title="Remove attachment"
                  >
                    <X size={14} />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* UPLOAD PROGRESS */}

      {uploading && (
        <div className="mx-auto mb-3 max-w-4xl">
          <div className="mb-1 flex justify-between text-xs text-slate-500">
            <span>Uploading attachments...</span>
            <span>{uploadProgress}%</span>
          </div>

          <div className="h-2 overflow-hidden rounded-full bg-slate-100">
            <div
              className="h-full rounded-full bg-brand transition-all"
              style={{
                width: `${uploadProgress}%`
              }}
            />
          </div>
        </div>
      )}

      {recordingError && (
        <p className="mx-auto mb-2 max-w-4xl text-xs text-red-500">
          {recordingError}
        </p>
      )}

      {/* COMPOSER */}

      <div className="mx-auto flex max-w-4xl items-end gap-2 rounded-2xl border border-slate-200 bg-slate-50 p-2 focus-within:border-indigo-300 focus-within:bg-white">
        <input
          ref={fileInputRef}
          type="file"
          multiple
          accept="image/*,video/*,audio/*,.pdf,.doc,.docx,.xls,.xlsx,.ppt,.pptx,.txt,.csv"
          onChange={handleFilesSelected}
          className="hidden"
          disabled={!canSend || uploading}
        />

        <button
          type="button"
          disabled={!canSend || uploading}
          onClick={() => fileInputRef.current?.click()}
          className="grid h-10 w-10 shrink-0 place-items-center rounded-xl text-slate-500 hover:bg-indigo-50 hover:text-brand disabled:opacity-40"
          title="Attach files"
        >
          <Paperclip size={19} />
        </button>

        <button
          type="button"
          disabled={(!canSend && !recording) || uploading}
          onClick={
            recording
              ? stopRecording
              : startRecording
          }
          className={`grid h-10 w-10 shrink-0 place-items-center rounded-xl disabled:opacity-40 ${
            recording
              ? "bg-red-100 text-red-600"
              : "text-slate-500 hover:bg-indigo-50 hover:text-brand"
          }`}
          title={
            recording
              ? "Stop recording"
              : "Record voice note"
          }
        >
          {recording ? (
            <Square size={17} />
          ) : (
            <Mic size={19} />
          )}
        </button>

        <textarea
          value={value}
          onChange={handleChange}
          onKeyDown={handleKeyDown}
          onBlur={handleBlur}
          disabled={!canSend || uploading}
          rows={1}
          placeholder={
            canSend
              ? "Write a message…"
              : "This conversation is read-only"
          }
          className="max-h-32 min-h-[42px] flex-1 resize-y bg-transparent px-3 py-2.5 text-sm outline-none placeholder:text-slate-400 disabled:cursor-not-allowed disabled:opacity-50"
        />

        <button
          type="submit"
          disabled={!canSubmit}
          className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-brand text-white hover:bg-indigo-600 disabled:cursor-not-allowed disabled:opacity-40"
          title="Send message"
        >
          <Send size={17} />
        </button>
      </div>

      {recording && (
        <p className="mx-auto mt-2 max-w-4xl text-xs font-medium text-red-500">
          Recording voice note… Press the microphone button to stop.
        </p>
      )}

      <p className="mt-2 text-center text-[10px] text-slate-400">
        Enter to send · Shift + Enter for a new line
      </p>
    </form>
  );
}