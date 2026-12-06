
import {
  useCallback,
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
  Square
} from "lucide-react";

// =====================================================
// HELPERS
// =====================================================

function getFileIcon(file) {
  if (file.type?.startsWith("image/")) {
    return ImageIcon;
  }

  if (file.type?.startsWith("video/")) {
    return Video;
  }

  if (file.type?.startsWith("audio/")) {
    return Mic;
  }

  return FileText;
}

function formatFileSize(bytes) {
  if (bytes < 1024) {
    return `${bytes} B`;
  }

  if (bytes < 1024 * 1024) {
    return `${(bytes / 1024).toFixed(1)} KB`;
  }

  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function createAttachmentId() {
  if (typeof crypto !== "undefined" && crypto.randomUUID) {
    return crypto.randomUUID();
  }

  return `${Date.now()}-${Math.random().toString(36).slice(2)}`;
}

function revokeAttachmentPreviews(attachments) {
  attachments.forEach((attachment) => {
    if (attachment.previewUrl) {
      URL.revokeObjectURL(attachment.previewUrl);
    }
  });
}

// =====================================================
// COMPONENT
// =====================================================

export default function MessageComposer({
  value = "",
  onChange,
  onSend,
  connected,
  replyingTo,
  getSenderName,
  onCancelReply,
  onTypingChange,
  canSend = true,
  uploading = false,
  uploadProgress = 0,
  conversationId
}) {
  // =====================================================
  // 1. STATE
  // =====================================================

  const [attachments, setAttachments] = useState([]);
  const [recording, setRecording] = useState(false);
  const [recordingError, setRecordingError] = useState("");

  // =====================================================
  // 2. REFS
  // =====================================================

  const typingTimerRef = useRef(null);

  const fileInputRef = useRef(null);

  const recorderRef = useRef(null);
  const streamRef = useRef(null);
  const chunksRef = useRef([]);

  const attachmentsRef = useRef([]);

  const mountedRef = useRef(true);
  const submittingRef = useRef(false);

  const canSendRef = useRef(canSend);
  const conversationIdRef = useRef(conversationId);

  const recordingConversationIdRef = useRef(null);

  // Keep refs synchronized with current props.
  useEffect(() => {
    canSendRef.current = canSend;
  }, [canSend]);

  // =====================================================
  // 3. ATTACHMENT HELPERS
  // =====================================================

  const updateAttachments = useCallback((updater) => {
    const current = attachmentsRef.current;

    const next =
      typeof updater === "function"
        ? updater(current)
        : updater;

    attachmentsRef.current = next;
    setAttachments(next);
  }, []);

  const clearAttachments = useCallback(() => {
    const current = attachmentsRef.current;

    revokeAttachmentPreviews(current);

    attachmentsRef.current = [];
    setAttachments([]);
  }, []);

  // =====================================================
  // 4. TYPING
  // =====================================================

  const clearTypingTimer = useCallback(() => {
    if (typingTimerRef.current) {
      clearTimeout(typingTimerRef.current);
      typingTimerRef.current = null;
    }
  }, []);

  const stopTyping = useCallback(() => {
    clearTypingTimer();
    onTypingChange?.(false);
  }, [clearTypingTimer, onTypingChange]);

  function handleChange(event) {
    if (!canSend || uploading) {
      return;
    }

    const nextValue = event.target.value;

    onChange?.(nextValue);

    clearTypingTimer();

    if (nextValue.trim()) {
      onTypingChange?.(true);

      typingTimerRef.current = setTimeout(() => {
        onTypingChange?.(false);
        typingTimerRef.current = null;
      }, 1000);
    } else {
      onTypingChange?.(false);
    }
  }

  function handleBlur() {
    stopTyping();
  }

  function handleKeyDown(event) {
    if (
      event.key === "Enter" &&
      !event.shiftKey &&
      !event.nativeEvent?.isComposing
    ) {
      event.preventDefault();

      if (canSend && !uploading) {
        event.currentTarget.form?.requestSubmit();
      }
    }
  }

  // =====================================================
  // 5. FILE SELECTION
  // =====================================================

  function handleFilesSelected(event) {
    if (!canSend || uploading) {
      event.target.value = "";
      return;
    }

    const selectedFiles = Array.from(
      event.target.files || []
    );

    if (!selectedFiles.length) {
      return;
    }

    const newAttachments = selectedFiles.map((file) => ({
      id: createAttachmentId(),
      file,
      previewUrl: file.type?.startsWith("image/")
        ? URL.createObjectURL(file)
        : null
    }));

    updateAttachments((current) => [
      ...current,
      ...newAttachments
    ]);

    event.target.value = "";
  }

  function removeAttachment(id) {
    if (uploading) {
      return;
    }

    updateAttachments((current) => {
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

  // =====================================================
  // 6. VOICE RECORDING
  // =====================================================

  async function startRecording() {
    if (!canSend || uploading || recording) {
      return;
    }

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

      // The user may have switched conversations or
      // unmounted the component while permission was pending.
      if (
        !mountedRef.current ||
        !canSendRef.current
      ) {
        stream.getTracks().forEach((track) => track.stop());
        return;
      }

      streamRef.current = stream;
      chunksRef.current = [];

      const recorder = new MediaRecorder(stream);

      recorderRef.current = recorder;

      recordingConversationIdRef.current =
        conversationIdRef.current;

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

        const isMp4 = mimeType.includes("mp4");
        const isOgg = mimeType.includes("ogg");

        const extension = isMp4
          ? "m4a"
          : isOgg
            ? "ogg"
            : "webm";

        const file = new File(
          [blob],
          `voice-note-${Date.now()}.${extension}`,
          { type: mimeType }
        );

        const recordingBelongsToCurrentConversation =
          recordingConversationIdRef.current ===
          conversationIdRef.current;

        // Never attach a recording to a different
        // conversation or a read-only conversation.
        if (
          mountedRef.current &&
          canSendRef.current &&
          recordingBelongsToCurrentConversation &&
          blob.size > 0
        ) {
          const attachment = {
            id: createAttachmentId(),
            file,
            previewUrl: null
          };

          updateAttachments((current) => [
            ...current,
            attachment
          ]);
        }

        stream.getTracks().forEach((track) => {
          track.stop();
        });

        if (streamRef.current === stream) {
          streamRef.current = null;
        }

        if (recorderRef.current === recorder) {
          recorderRef.current = null;
        }

        chunksRef.current = [];
        recordingConversationIdRef.current = null;

        if (mountedRef.current) {
          setRecording(false);
        }
      };

      recorder.start();

      setRecording(true);
    } catch {
      setRecordingError(
        "Could not access your microphone. Please check your browser permissions."
      );

      streamRef.current?.getTracks().forEach(
        (track) => track.stop()
      );

      streamRef.current = null;
      recorderRef.current = null;
      chunksRef.current = [];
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

  // =====================================================
  // 7. SUBMIT
  // =====================================================

  async function handleSubmit(event) {
    event.preventDefault();

    if (
      !canSend ||
      uploading ||
      submittingRef.current
    ) {
      return;
    }

    const currentValue = String(value || "").trim();

    const submittedAttachments = [
      ...attachmentsRef.current
    ];

    if (
      !currentValue &&
      submittedAttachments.length === 0
    ) {
      return;
    }

    // Text messages require a live connection.
    // Media uploads use the existing upload API.
    if (
      currentValue &&
      submittedAttachments.length === 0 &&
      !connected
    ) {
      return;
    }

    clearTypingTimer();
    onTypingChange?.(false);

    submittingRef.current = true;

    const submittedConversationId =
      conversationIdRef.current;

    const files = submittedAttachments.map(
      (attachment) => attachment.file
    );

    try {
      const success = await onSend?.(
        event,
        files
      );

      if (!success) {
        return;
      }

      // Do not clear attachments belonging to a
      // conversation selected after this submission.
      if (
        submittedConversationId !==
        conversationIdRef.current
      ) {
        return;
      }

      const submittedIds = new Set(
        submittedAttachments.map(
          (attachment) => attachment.id
        )
      );

      updateAttachments((current) => {
        const remaining = current.filter(
          (attachment) =>
            !submittedIds.has(attachment.id)
        );

        const removed = current.filter(
          (attachment) =>
            submittedIds.has(attachment.id)
        );

        revokeAttachmentPreviews(removed);

        return remaining;
      });
    } catch {
      // Keep the attachments so the user can retry.
    } finally {
      submittingRef.current = false;
    }
  }

  // =====================================================
  // 8. CONVERSATION SWITCH
  // =====================================================

  useEffect(() => {
    const previousConversationId =
      conversationIdRef.current;

    if (
      previousConversationId === conversationId
    ) {
      return;
    }

    conversationIdRef.current = conversationId;

    stopTyping();

    // Do not carry pending attachments into another chat.
    clearAttachments();

    setRecordingError("");

    // Stop an active recording when changing conversations.
    const recorder = recorderRef.current;

    if (
      recorder &&
      recorder.state !== "inactive"
    ) {
      recorder.stop();
    }
  }, [
    conversationId,
    clearAttachments,
    stopTyping
  ]);

  // =====================================================
  // 9. READ-ONLY TRANSITION
  // =====================================================

  useEffect(() => {
    if (canSend) {
      return;
    }

    stopTyping();

    // A recording must not become an attachment if
    // the conversation becomes read-only.
    const recorder = recorderRef.current;

    if (
      recorder &&
      recorder.state !== "inactive"
    ) {
      recorder.stop();
    }
  }, [canSend, stopTyping]);

  // =====================================================
  // 10. CLEANUP
  // =====================================================

  useEffect(() => {
    mountedRef.current = true;

    return () => {
      mountedRef.current = false;

      clearTypingTimer();

      revokeAttachmentPreviews(
        attachmentsRef.current
      );

      attachmentsRef.current = [];

      const recorder = recorderRef.current;

      if (
        recorder &&
        recorder.state !== "inactive"
      ) {
        recorder.ondataavailable = null;
        recorder.onstop = null;

        try {
          recorder.stop();
        } catch {
          // Recorder may already be stopped.
        }
      }

      streamRef.current?.getTracks().forEach(
        (track) => track.stop()
      );

      streamRef.current = null;
      recorderRef.current = null;
      chunksRef.current = [];
    };
  }, [clearTypingTimer]);

  // =====================================================
  // 11. DERIVED STATE
  // =====================================================

  const safeUploadProgress = Math.min(
    100,
    Math.max(0, Number(uploadProgress) || 0)
  );

  const canSubmit =
    canSend &&
    !uploading &&
    !submittingRef.current &&
    (
      attachments.length > 0 ||
      (connected && Boolean(String(value || "").trim()))
    );

  // =====================================================
  // 12. UI
  // =====================================================

  return (
    <form
      onSubmit={handleSubmit}
      className="border-t border-slate-100 bg-white p-4 md:px-7 md:py-5"
    >

      {/* CONNECTION NOTICE */}

      {canSend && !connected && (
        <p className="mb-2 text-xs text-amber-600">
          Waiting for the real-time connection. Text messages can be
          sent once connected.
        </p>
      )}

      {/* REPLY PREVIEW */}

      {replyingTo && (
        <div className="mx-auto mb-3 flex max-w-4xl items-center gap-3 rounded-xl border border-indigo-100 bg-indigo-50 px-3 py-2">
          <CornerUpLeft
            size={17}
            className="shrink-0 text-brand"
          />

          <div className="min-w-0 flex-1">
            <p className="text-xs font-semibold text-brand">
              Replying to{" "}
              {getSenderName?.(replyingTo.senderId) || "User"}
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
            aria-label="Cancel reply"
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
                    disabled={uploading || !canSend}
                    onClick={() =>
                      removeAttachment(attachment.id)
                    }
                    className="rounded-md p-1 text-slate-400 hover:bg-red-50 hover:text-red-500 disabled:opacity-40"
                    title="Remove attachment"
                    aria-label={`Remove ${file.name}`}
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
            <span>{safeUploadProgress}%</span>
          </div>

          <div
            className="h-2 overflow-hidden rounded-full bg-slate-100"
            role="progressbar"
            aria-valuenow={safeUploadProgress}
            aria-valuemin={0}
            aria-valuemax={100}
          >
            <div
              className="h-full rounded-full bg-brand transition-all"
              style={{
                width: `${safeUploadProgress}%`
              }}
            />
          </div>
        </div>
      )}

      {/* RECORDING ERROR */}

      {recordingError && (
        <p
          role="alert"
          className="mx-auto mb-2 max-w-4xl text-xs text-red-500"
        >
          {recordingError}
        </p>
      )}

      {/* COMPOSER */}

      <div className="mx-auto flex max-w-4xl items-end gap-2 rounded-2xl border border-slate-200 bg-slate-50 p-2 focus-within:border-indigo-300 focus-within:bg-white">

        {/* FILE INPUT */}

        <input
          ref={fileInputRef}
          type="file"
          multiple
          accept="image/*,video/*,audio/*,.pdf,.doc,.docx,.xls,.xlsx,.ppt,.pptx,.txt,.csv"
          onChange={handleFilesSelected}
          className="hidden"
          disabled={!canSend || uploading}
        />

        {/* ATTACH FILE */}

        <button
          type="button"
          disabled={!canSend || uploading}
          onClick={() => fileInputRef.current?.click()}
          className="grid h-10 w-10 shrink-0 place-items-center rounded-xl text-slate-500 hover:bg-indigo-50 hover:text-brand disabled:cursor-not-allowed disabled:opacity-40"
          title="Attach files"
          aria-label="Attach files"
        >
          <Paperclip size={19} />
        </button>

        {/* VOICE RECORDING */}

        <button
          type="button"
          disabled={
            (!canSend && !recording) ||
            uploading
          }
          onClick={
            recording
              ? stopRecording
              : startRecording
          }
          className={`grid h-10 w-10 shrink-0 place-items-center rounded-xl disabled:cursor-not-allowed disabled:opacity-40 ${
            recording
              ? "bg-red-100 text-red-600"
              : "text-slate-500 hover:bg-indigo-50 hover:text-brand"
          }`}
          title={
            recording
              ? "Stop recording"
              : "Record voice note"
          }
          aria-label={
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

        {/* MESSAGE INPUT */}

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
    : "Messaging unavailable"
}
          aria-label="Write a message"
          className="max-h-32 min-h-[42px] flex-1 resize-y bg-transparent px-3 py-2.5 text-sm outline-none placeholder:text-slate-400 disabled:cursor-not-allowed disabled:opacity-50"
        />

        {/* SEND */}

        <button
          type="submit"
          disabled={!canSubmit}
          className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-brand text-white hover:bg-indigo-600 disabled:cursor-not-allowed disabled:opacity-40"
          title="Send message"
          aria-label="Send message"
        >
          <Send size={17} />
        </button>
      </div>

      {/* RECORDING STATUS */}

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
