
export function formatLastSeen(lastSeen) {
  if (!lastSeen) {
    return "Offline";
  }

  const timestamp = new Date(lastSeen).getTime();

  if (Number.isNaN(timestamp)) {
    return "Offline";
  }

  const difference = Math.max(0, Date.now() - timestamp);

  const seconds = Math.floor(difference / 1000);
  const minutes = Math.floor(difference / 60000);
  const hours = Math.floor(difference / 3600000);
  const days = Math.floor(difference / 86400000);

  if (seconds < 60) {
    return "Last seen just now";
  }

  if (minutes < 60) {
    return `Last seen ${minutes} min ago`;
  }

  if (hours < 24) {
    return `Last seen ${hours} hr ago`;
  }

  if (days < 7) {
    return `Last seen ${days} days ago`;
  }

  return `Last seen ${new Date(timestamp).toLocaleDateString(
    undefined,
    {
      day: "numeric",
      month: "short"
    }
  )}`;
}
