import { ChannelState } from "../models/channelState";
import type { ConversationDocument } from "../models/conversation";
import { AppError } from "../utils/http";
import { canManageChat } from "./policy";
import type { ChatContext } from "./access";

/**
 * Take the person's turn to post in a channel with slowmode, or refuse with how long is left. The check and the mark are
 * one write, so two messages sent at once can't both get through. People who manage messages don't wait.
 */
export async function claimSlowmodeTurn(context: ChatContext, userId: string): Promise<void> {
  const chat: ConversationDocument = context.chat;
  const seconds = chat.channel?.slowmodeSeconds ?? 0;
  if (!context.community || seconds <= 0 || canManageChat(context.access, userId, "manageMessages")) return;

  const mine = { userId, conversationId: chat._id };
  const now = Date.now();
  await ChannelState.updateOne(mine, { $setOnInsert: mine }, { upsert: true }).exec();
  const claimed = await ChannelState.updateOne(
    { ...mine, $or: [{ lastSentAt: null }, { lastSentAt: { $lte: new Date(now - seconds * 1000) } }] },
    { $set: { lastSentAt: new Date(now) } },
  ).exec();
  if (claimed.modifiedCount > 0) return;
  const state = await ChannelState.findOne(mine, "lastSentAt").lean().exec();
  const left = Math.max(1, Math.ceil(((state?.lastSentAt?.getTime() ?? now) + seconds * 1000 - now) / 1000));
  throw new AppError(429, `Slowmode is on. You can post again in ${left} second${left === 1 ? "" : "s"}.`);
}
