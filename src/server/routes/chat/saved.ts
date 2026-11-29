import type { Application, Request, Response } from "express";
import { Types } from "mongoose";
import { Message } from "../../models/message";
import { SavedMessage } from "../../models/savedMessage";
import { authenticateToken } from "../../middleware/auth";
import { loadChatContext, loadPeople, serializeMessages } from "../../chat/service";
import { readableChats } from "../../chat/search";
import { AppError, callerId } from "../../utils/http";
import {
  validateParams,
  validateQuery,
  chatConversationParamSchema,
  chatMessageParamSchema,
  chatSavedQuerySchema,
} from "../../utils/validation";
import { CHAT_MAX_SAVED, type ChatSavedMessage } from "@shared/chat";

// Saved messages: a personal list of bookmarks. Saving needs read access to the chat; the list only ever shows messages
// the person can still read (a chat they left or a channel closed to them drops out) and never a deleted one.
export function registerSavedRoutes(app: Application) {
  // My saved messages, the most recently saved first. Ask for more with ?cursor=<the last savedId you have>.
  app.get(
    "/api/chat/saved",
    authenticateToken,
    validateQuery(chatSavedQuerySchema),
    async (req: Request, res: Response) => {
      const me = callerId(req);
      const { cursor, limit = 20 } = chatSavedQuerySchema.parse(req.query);
      const chats = await readableChats(me);
      const where = new Map(chats.map((c) => [c.id, c]));
      const rows = await SavedMessage.find({
        userId: me,
        conversationId: { $in: [...where.keys()] },
        ...(cursor ? { _id: { $lt: new Types.ObjectId(cursor) } } : {}),
      })
        .sort({ _id: -1 })
        .limit(limit + 1)
        .lean()
        .exec();
      const hasMore = rows.length > limit;
      const page = rows.slice(0, limit);

      const messages = await Message.find({ _id: { $in: page.map((r) => r.messageId) } }).exec();
      const live = new Map(messages.filter((m) => !m.deletedAt).map((m) => [String(m._id), m]));
      // A message deleted some other way (its chat cleared, say) is tidied away here.
      const gone = page.filter((r) => !live.has(String(r.messageId)));
      if (gone.length > 0) await SavedMessage.deleteMany({ _id: { $in: gone.map((r) => r._id) } }).exec();

      const kept = page.filter((r) => live.has(String(r.messageId)));
      const wire = await serializeMessages(kept.map((r) => live.get(String(r.messageId))!));
      const saved: Array<ChatSavedMessage & { savedId: string }> = kept.map((r, i) => ({
        savedId: String(r._id),
        savedAt: r.savedAt.toISOString(),
        message: wire[i],
        communityId: where.get(r.conversationId)?.communityId ?? null,
        channelName: where.get(r.conversationId)?.channelName ?? null,
      }));
      const people = await loadPeople(wire.map((m) => m.from).filter((id): id is string => !!id));
      const last = page[page.length - 1];
      res.json({
        status: true,
        message: "",
        data: { saved, people: [...people.values()], nextCursor: hasMore && last ? String(last._id) : null },
      });
    },
  );

  // Which messages of this chat I saved (their numbers), so its menus can say Save or Remove from saved.
  app.get(
    "/api/chat/conversations/:conversationId/saved",
    authenticateToken,
    validateParams(chatConversationParamSchema),
    async (req: Request, res: Response) => {
      const me = callerId(req);
      const { chat } = await loadChatContext(req.params.conversationId as string, me);
      const rows = await SavedMessage.find({ userId: me, conversationId: String(chat._id) }, "messageId")
        .lean()
        .exec();
      const messages = rows.length
        ? await Message.find({ _id: { $in: rows.map((r) => r.messageId) }, deletedAt: { $exists: false } }, "seq")
            .lean()
            .exec()
        : [];
      res.json({ status: true, message: "", data: { seqs: messages.map((m) => m.seq).sort((a, b) => a - b) } });
    },
  );

  // Save a message. Saving one already saved is harmless.
  app.put(
    "/api/chat/conversations/:conversationId/messages/:seq/save",
    authenticateToken,
    validateParams(chatMessageParamSchema),
    async (req: Request, res: Response) => {
      const me = callerId(req);
      const { chat } = await loadChatContext(req.params.conversationId as string, me);
      const message = await Message.findOne({ conversationId: chat._id, seq: Number(req.params.seq) }).exec();
      if (!message) throw new AppError(404, "Message not found");
      if ((message.kind !== "text" && message.kind !== "poll") || message.deletedAt) {
        throw new AppError(400, "You can't save that message");
      }
      if (typeof message.threadRoot === "number") throw new AppError(400, "Save the message the thread is under");
      if (await SavedMessage.exists({ userId: me, messageId: message._id })) {
        return res.json({ status: true, message: "", data: { saved: true } });
      }
      if ((await SavedMessage.countDocuments({ userId: me }).exec()) >= CHAT_MAX_SAVED) {
        throw new AppError(400, `You can keep at most ${CHAT_MAX_SAVED} saved messages`);
      }
      await SavedMessage.updateOne(
        { userId: me, messageId: message._id },
        { $setOnInsert: { conversationId: String(chat._id) } },
        { upsert: true },
      ).exec();
      res.json({ status: true, message: "", data: { saved: true } });
    },
  );

  // Take a message off my saved list. Works even if I can no longer read the chat, so the list can always be tidied.
  app.delete(
    "/api/chat/conversations/:conversationId/messages/:seq/save",
    authenticateToken,
    validateParams(chatMessageParamSchema),
    async (req: Request, res: Response) => {
      const me = callerId(req);
      const message = await Message.findOne(
        { conversationId: req.params.conversationId as string, seq: Number(req.params.seq) },
        "_id",
      )
        .lean()
        .exec();
      if (message) await SavedMessage.deleteOne({ userId: me, messageId: message._id }).exec();
      res.json({ status: true, message: "", data: { saved: false } });
    },
  );
}
