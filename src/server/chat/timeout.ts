import { AppError } from "../utils/http";
import { chatTimeoutUntil, type ChatAccess } from "./policy";
import { timeoutLeftText } from "@shared/communities";

/**
 * Refuse, saying how long is left, when the person is timed out in this chat's community. `canPostChat` already says no
 * for them; routes call this first so the person is told why.
 */
export function assertNotTimedOut(access: ChatAccess, userId: string): void {
  const until = chatTimeoutUntil(access, userId);
  if (!until) return;
  throw new AppError(
    403,
    `You're timed out in this community for another ${timeoutLeftText(until.getTime() - Date.now())}.`,
  );
}
