import mongoose, { Schema, type HydratedDocument, type InferSchemaType } from "mongoose";

// Someone banned from a community: they were taken out of it and can't be invited back or rejoin until a moderator lifts
// the ban. Kept apart from the community document so a long ban list never grows it (COMMUNITY_MAX_BANS caps the list).
const communityBanSchema = new Schema(
  {
    communityId: { type: String, required: true },
    // The person banned, and the member who banned them.
    userId: { type: String, required: true },
    bannedBy: { type: String, required: true },
    reason: { type: String, default: "" },
  },
  { timestamps: { createdAt: true, updatedAt: false } },
);

// One ban per person per community; also the "is this person banned?" check on every invite and join.
communityBanSchema.index({ communityId: 1, userId: 1 }, { unique: true });
// The community's ban list, newest first.
communityBanSchema.index({ communityId: 1, createdAt: -1 });

export type CommunityBanAttrs = InferSchemaType<typeof communityBanSchema>;
export type CommunityBanDocument = HydratedDocument<CommunityBanAttrs>;

export const CommunityBan = mongoose.model("CommunityBan", communityBanSchema);
