import { useEffect, useState } from "react";
import type { LocalMessage } from "../../utils/chatCache";
import { slowmodeWait } from "../../utils/slowmode";

/** The seconds left before I may post here again, counting down. */
export function useSlowmodeWait(seconds: number, messages: LocalMessage[], meId: string): number {
  const [, tick] = useState(0);
  const left = slowmodeWait(seconds, messages, meId);
  useEffect(() => {
    if (left <= 0) return;
    const timer = setTimeout(() => tick((n) => n + 1), 1000);
    return () => clearTimeout(timer);
  });
  return left;
}
