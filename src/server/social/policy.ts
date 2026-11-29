import type { Response } from "express";
import { Types } from "mongoose";
import { User } from "../models/user";

// The one place a rule about people lives. The hub is open: anyone may message anyone and add anyone to a space,
// unless one of them has blocked the other. A block works both ways: neither can start a chat with the other, write in
// a one-to-one chat with them, invite them to a community or add them to a space. The routes that ask do not decide.
export type SocialAction = "message" | "addToSpace";

/** How many people one person can block. */
export const MAX_BLOCKED = 1000;

/**
 * The first of `targets` that `actor` may not reach because one of them blocked the other, or null if none. One query
 * however many people are asked about.
 */
export async function firstBlocked(actor: string, targets: Iterable<string>): Promise<string | null> {
  const others = [...new Set(targets)].filter((id) => id !== actor && Types.ObjectId.isValid(id));
  if (others.length === 0 || !Types.ObjectId.isValid(actor)) return null;
  const users = await User.find({ _id: { $in: [actor, ...others] } }, "blockedUserIds")
    .lean()
    .exec();
  const byId = new Map(users.map((u) => [String(u._id), new Set(u.blockedUserIds ?? [])]));
  const mine = byId.get(actor) ?? new Set<string>();
  return others.find((id) => mine.has(id) || !!byId.get(id)?.has(actor)) ?? null;
}

/** Whether either of the two has blocked the other. */
export const isBlockedBetween = async (a: string, b: string) => (await firstBlocked(a, [b])) !== null;

export async function can(actor: string, target: string, _action: SocialAction): Promise<boolean> {
  return !(await isBlockedBetween(actor, target));
}

/** Of `userIds`, the people who have blocked `actor`: they don't want to hear from them. */
export async function blockersOf(actor: string, userIds: Iterable<string>): Promise<Set<string>> {
  const ids = [...new Set(userIds)].filter((id) => id !== actor && Types.ObjectId.isValid(id));
  if (ids.length === 0) return new Set();
  const users = await User.find({ _id: { $in: ids }, blockedUserIds: actor }, "_id")
    .lean()
    .exec();
  return new Set(users.map((u) => String(u._id)));
}

/**
 * Answers 403 and returns true when `actor` may not add every one of `targets` to a space; the route then just
 * returns. Written as a response, not a throw, because several member routes wrap their body in a try/catch that
 * would turn a thrown error into a 500.
 */
export async function addRefused(res: Response, actor: string, targets: Iterable<string>): Promise<boolean> {
  if ((await firstBlocked(actor, targets)) !== null) {
    res.status(403).json({ status: false, message: "You can't add that person" });
    return true;
  }
  return false;
}
