import { useEffect, useState } from "react";
import type { Community } from "@shared/communities";
import { activeTimeout } from "../../utils/timeout";

/** When my timeout in this community ends, while it runs; null once it is over (it re-renders when it ends). */
export function useMyTimeout(community: Pick<Community, "members" | "permissions">, userId: string): Date | null {
  const [, tick] = useState(0);
  const end = activeTimeout(community, userId);
  const endMs = end?.getTime() ?? null;
  useEffect(() => {
    if (endMs === null) return;
    // Timers can't wait longer than about 24 days; a timeout is at most a week.
    const timer = setTimeout(() => tick((n) => n + 1), Math.max(0, endMs - Date.now()) + 500);
    return () => clearTimeout(timer);
  }, [endMs]);
  return end;
}
