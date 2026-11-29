import { z } from "zod";
import { objectIdSchema } from "./core";
import {
  COMMUNITY_MAX_INVITES_AT_ONCE,
  CHANNEL_PERMISSIONS,
  COMMUNITY_PERMISSIONS,
  COMMUNITY_MAX_ROLES,
  COMMUNITY_ROLE_NAME_MAX,
  COMMUNITY_CATEGORY_MAX,
  COMMUNITY_CHANNEL_NAME_MAX,
  COMMUNITY_CHANNEL_TOPIC_MAX,
  COMMUNITY_MAX_CHANNELS,
  COMMUNITY_NAME_MAX,
  COMMUNITY_NICKNAME_MAX,
  SLOWMODE_OPTIONS,
  COMMUNITY_BAN_REASON_MAX,
  COMMUNITY_TIMEOUT_MAX_SECONDS,
  COMMUNITY_TIMEOUT_MIN_SECONDS,
} from "../../../shared/communities";
import { CALL_MAX_PARTICIPANTS, VOICE_BITRATE_OPTIONS } from "../../../shared/calls";

export const communityParamSchema = z.object({ communityId: objectIdSchema });
export const communityMemberParamSchema = z.object({ communityId: objectIdSchema, userId: objectIdSchema });

const communityName = z.string().trim().min(1, "Give the community a name").max(COMMUNITY_NAME_MAX);

export const createCommunitySchema = z.object({ name: communityName });
export const renameCommunitySchema = z.object({ name: communityName });
/** The name someone goes by in the community. Empty clears it, so their own name shows again. */
export const communityNicknameSchema = z.object({
  nickname: z
    .string()
    .trim()
    .max(COMMUNITY_NICKNAME_MAX, `A nickname can be at most ${COMMUNITY_NICKNAME_MAX} characters`),
});
/** Hand the community to another member. */
export const communityOwnerSchema = z.object({ userId: objectIdSchema });

export const communityChannelParamSchema = z.object({ communityId: objectIdSchema, channelId: objectIdSchema });

const channelName = z.string().trim().min(1, "Give the channel a name").max(COMMUNITY_CHANNEL_NAME_MAX);
const channelTopic = z.string().trim().max(COMMUNITY_CHANNEL_TOPIC_MAX);
const channelCategory = z.string().trim().max(COMMUNITY_CATEGORY_MAX);

export const createChannelSchema = z.object({
  name: channelName,
  kind: z.enum(["text", "voice"]).optional(),
  topic: channelTopic.optional(),
  category: channelCategory.optional(),
});
export const updateChannelSchema = z
  .object({
    name: channelName.optional(),
    topic: channelTopic.optional(),
    category: channelCategory.optional(),
    slowmodeSeconds: z
      .number()
      .refine((n) => SLOWMODE_OPTIONS.some((o) => o.seconds === n), { message: "That isn't one of the slowmode waits" })
      .optional(),
    // Voice channels only. 0 is no limit of its own; one person alone isn't a limit worth having.
    userLimit: z
      .number()
      .int()
      .min(0)
      .max(CALL_MAX_PARTICIPANTS, { message: `A voice channel can hold at most ${CALL_MAX_PARTICIPANTS} people` })
      .refine((n) => n !== 1, { message: "A limit lets in at least two people" })
      .optional(),
    audioBitrate: z
      .number()
      .refine((n) => VOICE_BITRATE_OPTIONS.some((o) => o.bps === n), {
        message: "That isn't one of the sound qualities",
      })
      .optional(),
  })
  .refine((v) => Object.values(v).some((value) => value !== undefined), {
    message: "Nothing to change",
  });
/** Every channel of the community, top to bottom, each with the category it now sits under. */
export const reorderChannelsSchema = z.object({
  channels: z
    .array(z.object({ id: objectIdSchema, category: channelCategory }))
    .min(1)
    .max(COMMUNITY_MAX_CHANNELS),
});

export const communityRoleParamSchema = z.object({ communityId: objectIdSchema, roleId: objectIdSchema });

const permission = z.enum(COMMUNITY_PERMISSIONS);
const permissions = z
  .array(permission)
  .max(COMMUNITY_PERMISSIONS.length)
  .transform((list) => [...new Set(list)]);
// A hex colour like "#5b8def", or empty for the default text colour.
const roleColor = z.union([z.literal(""), z.string().regex(/^#[0-9a-fA-F]{6}$/, "Use a colour like #5b8def")]);
const roleName = z.string().trim().min(1, "Give the role a name").max(COMMUNITY_ROLE_NAME_MAX);

export const createRoleSchema = z.object({
  name: roleName,
  color: roleColor.default(""),
  permissions: permissions.default([]),
});
export const updateRoleSchema = z
  .object({ name: roleName.optional(), color: roleColor.optional(), permissions: permissions.optional() })
  .refine((v) => v.name !== undefined || v.color !== undefined || v.permissions !== undefined, {
    message: "Nothing to change",
  });
/** Every role except everyone, highest first. */
export const reorderRolesSchema = z.object({ ids: z.array(objectIdSchema).max(COMMUNITY_MAX_ROLES) });
/** The roles a member should have now (not counting everyone). */
export const memberRolesSchema = z.object({
  roleIds: z
    .array(objectIdSchema)
    .max(COMMUNITY_MAX_ROLES)
    .transform((list) => [...new Set(list)]),
});

const channelPermission = z.enum(CHANNEL_PERMISSIONS as [string, ...string[]]);
/** Replaces all of a channel's overrides. A role missing from the list has none. */
export const channelOverridesSchema = z.object({
  overrides: z
    .array(
      z
        .object({
          roleId: objectIdSchema,
          allow: z.array(channelPermission).transform((l) => [...new Set(l)]),
          deny: z.array(channelPermission).transform((l) => [...new Set(l)]),
        })
        .refine((o) => !o.allow.some((p) => o.deny.includes(p)), {
          message: "A permission can't be both allowed and denied",
        }),
    )
    .max(COMMUNITY_MAX_ROLES)
    .refine((list) => new Set(list.map((o) => o.roleId)).size === list.length, { message: "One entry per role" }),
});

export const inviteCommunitySchema = z.object({
  userIds: z
    .array(objectIdSchema)
    .min(1, "Pick at least one person")
    .max(COMMUNITY_MAX_INVITES_AT_ONCE)
    .transform((list) => [...new Set(list)]),
});
/** Ban someone, with a reason the community's moderators see in the ban list. */
export const communityBanSchema = z.object({
  reason: z.string().trim().max(COMMUNITY_BAN_REASON_MAX).default(""),
});

/** Time someone out for this many seconds, from a minute to a week. */
export const communityTimeoutSchema = z.object({
  seconds: z
    .number()
    .int()
    .min(COMMUNITY_TIMEOUT_MIN_SECONDS, "A timeout is at least a minute")
    .max(COMMUNITY_TIMEOUT_MAX_SECONDS, "A timeout is at most a week"),
});

/** Answer an invite: join (true) or turn it down (false). */
export const respondInviteSchema = z.object({ accept: z.boolean() });

// Donating gems to a community's fund (billing). `requestId` comes from the client so a retried request can't donate twice.
export const donateToFundSchema = z.object({
  gems: z.number().int("Donate whole gems").min(1, "Donate at least 1 gem").max(1_000_000),
  requestId: z.string().regex(/^[A-Za-z0-9-]{8,64}$/, "Invalid request id"),
});
