import type { LocalMessage } from "./chatCache";

/**
 * Seconds until I may post again, judged from my newest message that went through. The server has the final say (it also
 * counts thread replies); this only saves a refused send.
 */
export function slowmodeWait(seconds: number, messages: LocalMessage[], meId: string, now = Date.now()): number {
  if (seconds <= 0) return 0;
  const mine = messages.filter((m) => m.from === meId && m.kind !== "system" && !m.status);
  if (mine.length === 0) return 0;
  const last = Math.max(...mine.map((m) => Date.parse(m.createdAt)));
  // Never longer than the whole wait, even if this device's clock is behind the server's.
  return Math.max(0, Math.min(seconds, Math.ceil((last + seconds * 1000 - now) / 1000)));
}
