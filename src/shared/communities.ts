// Community wire types and limits, shared by the server and the client.
//
// A community is a place for a group, like a Discord server: it owns channels (conversations that belong to it), roles that
// say what people may do, and its own members. A DM or group chat is not in a community and keeps working as before.
import type { ChatPerson } from "./chat";

export const COMMUNITY_NAME_MAX = 60;
export const COMMUNITY_ROLE_NAME_MAX = 32;
/** The longest name a member can go by in one community (empty means their own name). */
export const COMMUNITY_NICKNAME_MAX = 32;
export const COMMUNITY_MAX_ROLES = 25;
export const COMMUNITY_MAX_MEMBERS = 500;
/** People one person can invite to communities in an hour, so invites can't be used to spam. */
export const COMMUNITY_INVITES_PER_HOUR = 30;
export const COMMUNITY_MAX_INVITES_AT_ONCE = 20;
/** How long an invite stays open. */
export const COMMUNITY_INVITE_DAYS = 30;
export const COMMUNITY_MAX_COMMUNITIES_PER_USER = 50;
export const COMMUNITY_CHANNEL_NAME_MAX = 50;
export const COMMUNITY_CHANNEL_TOPIC_MAX = 200;
export const COMMUNITY_CATEGORY_MAX = 40;
export const COMMUNITY_MAX_CHANNELS = 100;
/** The channel every new community starts with. */
export const DEFAULT_CHANNEL_NAME = "general";

/** What a person can be allowed to do in a community. A role is a list of these. */
export const COMMUNITY_PERMISSIONS = [
  "readMessages",
  "sendMessages",
  "manageMessages",
  "pinMessages",
  "mentionEveryone",
  "invite",
  "kickMembers",
  "banMembers",
  "timeoutMembers",
  "manageEmoji",
  "manageNicknames",
  "manageChannels",
  "manageRoles",
  "manageCommunity",
  /** Every permission at once, in every channel: channel overrides don't apply to it. */
  "administrator",
] as const;
export type CommunityPermission = (typeof COMMUNITY_PERMISSIONS)[number];

/** Permissions that belong to the community as a whole: a channel can never allow or deny them. */
const COMMUNITY_WIDE: readonly CommunityPermission[] = [
  "manageCommunity",
  "manageRoles",
  "manageChannels",
  "manageNicknames",
  "administrator",
  "banMembers",
  "timeoutMembers",
];

/** The permissions a channel can allow or deny for a role. Running the community itself is never a channel matter. */
export const CHANNEL_PERMISSIONS: readonly CommunityPermission[] = COMMUNITY_PERMISSIONS.filter(
  (p) => !COMMUNITY_WIDE.includes(p),
);

/** The colours offered for a role. They read on a light page; the dark theme lightens them (see roleTextColor). */
export const ROLE_COLORS = ["#0f766e", "#7e22ce", "#b45309", "#1565c0", "#c62828", "#ad1457"] as const;

/** What every member gets before any other role is added. */
export const DEFAULT_EVERYONE_PERMISSIONS: readonly CommunityPermission[] = ["readMessages", "sendMessages", "invite"];

/** What people see as the name of the role everyone has. */
export const EVERYONE_ROLE_NAME = "everyone";

export type CommunityRole = "owner" | "member";

export interface CommunityRoleInfo {
  _id: string;
  name: string;
  /** A CSS hex colour such as "#5b8def", or empty for the default text colour. */
  color: string;
  /** Higher sits above lower. The everyone role is always at the bottom. */
  position: number;
  permissions: CommunityPermission[];
  /** True for the role every member has; it can be edited but never deleted. */
  everyone: boolean;
}

export interface CommunityMember {
  user_id: string;
  role: CommunityRole;
  /** The ids of the extra roles this person has (not the everyone role, which all members have). */
  roleIds: string[];
  joinedAt: string;
  /** What they go by in this community, if they set a name of their own here. */
  nickname?: string;
  /** While set and in the future, the person is timed out: they can read but not post, react or talk in voice. */
  timeoutUntil?: string | null;
}

/** A channel's allow/deny list for one role: the way a channel is made private or read-only. */
export interface ChannelOverride {
  roleId: string;
  allow: CommunityPermission[];
  deny: CommunityPermission[];
}

export interface Community {
  _id: string;
  name: string;
  /** The XenDrive file used as the icon, if any. */
  icon: string | null;
  ownerId: string;
  members: CommunityMember[];
  /** Public info for the current members. */
  people: ChatPerson[];
  roles: CommunityRoleInfo[];
  /** What the person asking may do across the community (channels can change this for them). */
  permissions: CommunityPermission[];
  /** How many of its channels have something the person hasn't read (muted ones don't count). */
  unreadChannels: number;
  /** How many unread messages in it mention the person (or everyone). */
  unreadMentions: number;
  createdAt: string;
}

/** A text channel: a conversation that belongs to a community. Its messages are ordinary chat messages (`seq`, `ChatMessage`). */
export interface CommunityChannel {
  _id: string;
  communityId: string;
  name: string;
  /** A text channel is for messages; a voice channel is a room to talk in (voice and video, screen share). */
  kind: "text" | "voice";
  topic: string;
  /** The heading it sits under in the sidebar; empty for none. */
  category: string;
  /** Lower comes first. */
  position: number;
  /** The number of the newest message. */
  seq: number;
  lastMessage?: { seq: number; from: string | null; preview: string; at: string } | null;
  /** Messages the caller has not read. */
  unread: number;
  /** Of those, how many mention the caller (or everyone). */
  mentions: number;
  muted: boolean;
  /** When a timed mute ends. Empty for one with no end (and when not muted). */
  mutedUntil?: string | null;
  /** The wait between one person's messages, in seconds (none when 0 or left out). */
  slowmodeSeconds?: number;
  /** A voice channel: the most people in it at once (no limit of its own when 0 or left out). */
  userLimit?: number;
  /** A voice channel: its sound quality in bits per second (the standard one when 0 or left out; see shared/calls.ts). */
  audioBitrate?: number;
  /** Who this channel is closed to, or open only to. Empty means it follows the community's roles. */
  overrides: ChannelOverride[];
  /** What the person asking may do in this channel: the community's permissions changed by the overrides. */
  permissions: CommunityPermission[];
  createdAt: string;
}

/** The shortest and longest timeout, in seconds. */
export const COMMUNITY_TIMEOUT_MIN_SECONDS = 60;
export const COMMUNITY_TIMEOUT_MAX_SECONDS = 7 * 24 * 60 * 60;
/** The timeouts offered when timing someone out. */
export const TIMEOUT_OPTIONS = [
  { seconds: 60, label: "60 seconds" },
  { seconds: 5 * 60, label: "5 minutes" },
  { seconds: 10 * 60, label: "10 minutes" },
  { seconds: 60 * 60, label: "1 hour" },
  { seconds: 24 * 60 * 60, label: "1 day" },
  { seconds: 7 * 24 * 60 * 60, label: "1 week" },
] as const;

/** "5 minutes", "2 hours", "3 days": how long is left of a timeout, rounded up so it never reads as nothing. */
export function timeoutLeftText(ms: number): string {
  const unit = (n: number, word: string) => `${n} ${word}${n === 1 ? "" : "s"}`;
  const minutes = Math.max(1, Math.ceil(ms / 60_000));
  if (minutes < 60) return unit(minutes, "minute");
  const hours = Math.ceil(minutes / 60);
  if (hours < 24) return unit(hours, "hour");
  return unit(Math.ceil(hours / 24), "day");
}

/** The longest reason a ban can carry. */
export const COMMUNITY_BAN_REASON_MAX = 200;
/** How many people one community can have banned at once. */
export const COMMUNITY_MAX_BANS = 1000;

/** Someone banned from a community, as its moderators see them in its settings. */
export interface CommunityBanInfo {
  person: ChatPerson;
  reason: string;
  /** Who banned them (a user id), or empty if that person's account is gone. */
  bannedBy: string;
  createdAt: string;
}

/** An invite waiting for you to answer (what you see in your own list). */
export interface MyCommunityInvite {
  communityId: string;
  communityName: string;
  communityIcon: string | null;
  memberCount: number;
  invitedBy: ChatPerson | null;
  createdAt: string;
}

/** An invite someone in the community sent and nobody has answered yet (what the community's managers see). */
export interface PendingCommunityInvite {
  person: ChatPerson;
  invitedBy: string;
  createdAt: string;
}

/** The waits a channel can ask for between one person's messages, in seconds. 0 is off. */
export const SLOWMODE_OPTIONS = [
  { seconds: 0, label: "Off" },
  { seconds: 5, label: "5 seconds" },
  { seconds: 10, label: "10 seconds" },
  { seconds: 30, label: "30 seconds" },
  { seconds: 60, label: "1 minute" },
  { seconds: 5 * 60, label: "5 minutes" },
  { seconds: 15 * 60, label: "15 minutes" },
  { seconds: 60 * 60, label: "1 hour" },
  { seconds: 6 * 60 * 60, label: "6 hours" },
] as const;
