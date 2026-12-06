export function mergeMessages(history, current) {
  const messagesById = new Map();

  [...history, ...current].forEach((message) => {
    const existing = messagesById.get(message.id);

    messagesById.set(message.id, {
      ...existing,
      ...message,

      reactions:
        message.reactions ?? existing?.reactions ?? [],

      receipts:
        message.receipts ?? existing?.receipts ?? []
    });
  });

  return [...messagesById.values()].sort((a, b) => {

    const timeDifference =
      new Date(a.createdAt).getTime() -
      new Date(b.createdAt).getTime();

    if (timeDifference !== 0) {
      return timeDifference;
    }

    return Number(a.id) - Number(b.id);
  });
}