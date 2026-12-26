import mongoose, { Schema, type HydratedDocument, type InferSchemaType } from "mongoose";

// A message someone bookmarked for themselves (routes/chat/saved.ts). Only a pointer: the message itself stays in
// models/message.ts, so an edit shows in the saved list and a deleted message drops out of it. Nobody else sees this.
const savedMessageSchema = new Schema(
  {
    userId: { type: String, required: true },
    messageId: { type: Schema.Types.ObjectId, ref: "Message", required: true },
    // Where it was said, so the list can keep to chats the person can still read, and clean up with the chat.
    conversationId: { type: String, required: true },
  },
  { timestamps: { createdAt: "savedAt" as const, updatedAt: false } },
);

// Saving twice is one save; and "my saved list, newest first".
savedMessageSchema.index({ userId: 1, messageId: 1 }, { unique: true });
savedMessageSchema.index({ userId: 1, _id: -1 });
// Clean-up when a message or a whole chat goes.
savedMessageSchema.index({ messageId: 1 });
savedMessageSchema.index({ conversationId: 1 });

export type SavedMessageAttrs = InferSchemaType<typeof savedMessageSchema>;
export type SavedMessageDocument = HydratedDocument<SavedMessageAttrs>;

export const SavedMessage = mongoose.model("SavedMessage", savedMessageSchema);
