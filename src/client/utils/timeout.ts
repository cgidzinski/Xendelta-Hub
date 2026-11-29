import type { Community } from "@shared/communities";

/** When my timeout in this community ends, if I'm timed out at `now`; null otherwise. */
export function activeTimeout(
  community: Pick<Community, "members" | "permissions">,
  userId: string,
  now = Date.now(),
): Date | null {
  // The owner and administrators are never timed out (the server ignores a leftover one).
  if (community.permissions.includes("administrator")) return null;
  const until = community.members.find((m) => m.user_id === userId)?.timeoutUntil;
  if (!until) return null;
  const end = new Date(until);
  return end.getTime() > now ? end : null;
}

/** "3:45 PM", or "Tue 3:45 PM" when it isn't today: when a timeout ends, in the viewer's own time. */
export function timeoutEndText(end: Date, now = new Date()): string {
  const time = end.toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" });
  if (end.toDateString() === now.toDateString()) return time;
  const day = end.toLocaleDateString(undefined, { weekday: "short", month: "short", day: "numeric" });
  return `${day}, ${time}`;
}
