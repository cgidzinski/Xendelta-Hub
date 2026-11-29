// Chat wire types and limits, shared by the server and the client.
//
// Everything is a conversation. A conversation with two members is what people call a DM; there is no separate kind.
// Messages are numbered 1, 2, 3... per conversation (`seq`), which is what paging, replies and "read up to here" use.
import type { Cosmetics } from "./cosmetics";
import type { ChatGif } from "./gif";

export const CHAT_BODY_MAX = 10_000;
export const CHAT_NAME_MAX = 100;
export const CHAT_MAX_MEMBERS = 100;
export const CHAT_MAX_ATTACHMENTS = 10;
export const CHAT_PAGE_SIZE = 50;
export const CHAT_REACTIONS_PER_MESSAGE = 20;
export const CHAT_PREVIEW_MAX = 140;

export type ChatRole = "owner" | "member";
export type ChatMessageKind = "text" | "system" | "call" | "poll";

/** What other people may see of a person (the same fields every app shows). */
export interface ChatPerson {
  _id: string;
  username: string;
  avatar: string;
  cosmetics?: Cosmetics;
}

export interface ChatMember {
  user_id: string;
  role: ChatRole;
  joinedAt: string;
  /** The highest message number this person has read. */
  lastReadSeq: number;
}

export interface ChatAttachment {
  /** The XenDrive file. */
  fileId: string;
  name: string;
  mimeType: string;
  size: number;
  /** True when the file was deleted in XenDrive after it was sent. */
  removed?: boolean;
}

export interface ChatReaction {
  emoji: string;
  userIds: string[];
}

/**
 * A line in the history that explains what happened to the chat itself. In a system message `userIds[0]` is who did
 * it and the rest are who it happened to (the people added or removed).
 */
export type ChatSystemEvent =
  "created" | "added" | "removed" | "left" | "renamed" | "owner" | "pinned" | "call_ended" | "call_missed";

/** How many messages a chat can have pinned at once. */
export const CHAT_MAX_PINS = 50;
/** How many messages one person can keep in their saved list. */
export const CHAT_MAX_SAVED = 1000;
/** The most messages a moderator can delete at once (picked, or the last ones from one person). */
export const CHAT_BULK_DELETE_MAX = 100;
/** The most chats one message may be forwarded to at once. */
export const CHAT_MAX_FORWARD_TARGETS = 5;

export const POLL_QUESTION_MAX = 300;
export const POLL_OPTION_MAX = 100;
export const POLL_MIN_OPTIONS = 2;
export const POLL_MAX_OPTIONS = 10;
/** The furthest ahead a poll may be set to end. */
export const POLL_MAX_DAYS = 30;

export interface ChatPollOption {
  /** "0", "1", ... in the order written. */
  id: string;
  text: string;
  /** Who chose it: voting is open, so the people behind each count can be shown. */
  userIds: string[];
}

/** A poll message: its question is the message's body, and this is the rest. */
export interface ChatPoll {
  question: string;
  options: ChatPollOption[];
  /** More than one option may be chosen. */
  multiple: boolean;
  /** ISO time the poll closes by itself, or null. */
  endsAt: string | null;
  /** ISO time the creator (or a moderator) closed it early, or null. */
  closedAt: string | null;
}

/** Whether voting has ended, by the clock or because it was closed. */
export const isPollClosed = (poll: Pick<ChatPoll, "endsAt" | "closedAt">, now = Date.now()): boolean =>
  !!poll.closedAt || (!!poll.endsAt && new Date(poll.endsAt).getTime() <= now);
/** The longest voice message, in seconds, and how many bars its waveform has. */
export const VOICE_MAX_SECONDS = 300;
export const VOICE_WAVEFORM_BARS = 48;

/** What a voice message carries besides its audio file (the one attachment): how long it is, and its shape. */
export interface ChatVoice {
  /** Seconds. */
  duration: number;
  /** Loudness 0 to 255 for each of VOICE_WAVEFORM_BARS slices. */
  waveform: number[];
}
export const CHAT_THREAD_PAGE = 100;
/** A thread with no reply for this long is shown as archived (a new reply brings it back). */
export const CHAT_THREAD_ARCHIVE_DAYS = 7;
export const CHAT_SEARCH_PAGE = 25;
export const CHAT_SEARCH_MAX_QUERY = 100;
/** What a search can ask a message to have. */
export const CHAT_SEARCH_HAS = ["attachment", "link"] as const;
export type ChatSearchHas = (typeof CHAT_SEARCH_HAS)[number];

/** One hit of a message search: the message, and where it was said. */
export interface ChatSearchResult {
  message: ChatMessage;
  /** The community the message was said in; null for a DM or group chat. */
  communityId: string | null;
  /** A community channel's name. A DM or group chat is named by the client from its own list. */
  channelName: string | null;
}

/** A message in my saved list: where it was said, as a search result says, and when I saved it. */
export interface ChatSavedMessage extends ChatSearchResult {
  savedAt: string;
}

/** A preview of a web page a message links to: what the page says about itself. No picture (that would tell the site who reads it). */
export interface LinkEmbed {
  /** Where the link ended up, after redirects. */
  url: string;
  title: string;
  description: string;
  siteName: string;
}

export const CHAT_MAX_EMBEDS = 3;

export interface ChatMessage {
  _id: string;
  conversationId: string;
  seq: number;
  /** The sender's user id; null for system messages. */
  from: string | null;
  kind: ChatMessageKind;
  body: string;
  system?: { event: ChatSystemEvent; userIds: string[]; name?: string };
  attachments: ChatAttachment[];
  /** The `seq` of the message this one replies to. */
  replyTo?: number | null;
  reactions: ChatReaction[];
  /** Previews of the links in the body, added a moment after sending. */
  embeds?: LinkEmbed[];
  /** A GIF sent from the picker. */
  gif?: ChatGif | null;
  /** Set on a message copied here from another chat: who said it originally. */
  forwardedFrom?: string | null;
  /** Set on a poll message (kind "poll"). */
  poll?: ChatPoll | null;
  /** Set on a voice message: its one attachment is the audio. */
  voice?: ChatVoice | null;
  /** For a reply in a thread: the number of the message the thread hangs off. Such replies are not in the main history. */
  threadRoot?: number | null;
  /** On a message that has a thread: its replies so far. */
  thread?: { count: number; lastAt: string | null; lastBy: string | null } | null;
  /** When it was pinned, and by whom; null when it isn't pinned. */
  pinnedAt?: string | null;
  pinnedBy?: string | null;
  /** The people the body mentions (who can read it), and whether it pings everyone or whoever is online. */
  mentions?: string[];
  mentionsEveryone?: boolean;
  mentionsHere?: boolean;
  createdAt: string;
  editedAt?: string | null;
  deletedAt?: string | null;
  /** Echoed back so the sender's client can match an optimistic message to the stored one. */
  clientId?: string | null;
}

export interface ChatConversation {
  _id: string;
  /** Set when the chat was given a name; otherwise the client shows the other members' names. */
  name: string | null;
  members: ChatMember[];
  /** Public info for the current members. */
  people: ChatPerson[];
  /** The number of the newest message. */
  seq: number;
  lastMessage?: { seq: number; from: string | null; preview: string; at: string } | null;
  /** Messages the caller has not read. */
  unread: number;
  muted: boolean;
  /** When a timed mute ends. Empty for one with no end (and when not muted). */
  mutedUntil?: string | null;
  createdAt: string;
}

/** The default title: the other members' names, or the chat's own name. */
export function chatTitle(conversation: Pick<ChatConversation, "name" | "people">, meId: string): string {
  if (conversation.name) return conversation.name;
  const others = conversation.people.filter((p) => p._id !== meId).map((p) => p.username);
  return others.length > 0 ? others.join(", ") : "Just you";
}

/** The members of a chat, sorted and joined, so "the chat with exactly these people" can be found by one value. */
export function rosterKeyOf(userIds: readonly string[]): string {
  return [...new Set(userIds)].sort().join(",");
}

/** How long a chat or channel can be muted for. Leaving the length out mutes it until it is unmuted. */
export const CHAT_MUTE_OPTIONS = [
  { minutes: 15, label: "For 15 minutes" },
  { minutes: 60, label: "For 1 hour" },
  { minutes: 8 * 60, label: "For 8 hours" },
  { minutes: 24 * 60, label: "For 24 hours" },
] as const;
export const CHAT_MUTE_MAX_MINUTES = 7 * 24 * 60;

/** The most earlier versions of a message that are kept; the oldest go first. */
export const CHAT_MAX_EDIT_HISTORY = 50;

/** An earlier version of an edited message: what it said, and when it started saying that. */
export interface ChatMessageVersion {
  body: string;
  at: string;
}
