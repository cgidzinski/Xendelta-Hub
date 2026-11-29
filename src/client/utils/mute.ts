/** Whether something is still muted: a timed mute can run out before the list is next fetched. */
export const stillMuted = (muted: boolean, until: string | null | undefined, now = Date.now()) =>
  muted && (!until || new Date(until).getTime() > now);

/** "3:40 PM" today, "Tue 3:40 PM" on another day. */
export function muteEndLabel(until: string, now = new Date()): string {
  const end = new Date(until);
  return end.toLocaleString(undefined, {
    hour: "numeric",
    minute: "2-digit",
    ...(end.toDateString() === now.toDateString() ? {} : { weekday: "short" }),
  });
}
