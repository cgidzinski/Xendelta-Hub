export const chatKeys = {
  all: ["chat"] as const,
  conversations: () => [...chatKeys.all, "conversations"] as const,
  conversation: (id: string) => [...chatKeys.all, "conversation", id] as const,
  messages: (id: string) => [...chatKeys.all, "messages", id] as const,
  /** A window of history around one message, loaded for a jump. */
  around: (id: string, seq?: number) =>
    (seq === undefined ? [...chatKeys.all, "around", id] : [...chatKeys.all, "around", id, seq]) as readonly unknown[],
  /** One thread (its first message and replies), and the list of a chat's threads. */
  thread: (id: string, seq?: number) =>
    (seq === undefined ? [...chatKeys.all, "thread", id] : [...chatKeys.all, "thread", id, seq]) as readonly unknown[],
  threads: (id: string) => [...chatKeys.all, "threads", id] as const,
  /** The messages pinned in one chat. */
  pins: (id: string) => [...chatKeys.all, "pins", id] as const,
  /** A message search: its words, filters and scope. */
  search: (params: Record<string, unknown>) => [...chatKeys.all, "search", params] as const,
  /** The earlier versions of one edited message. A new edit gets a new key. */
  history: (id: string, seq: number, editedAt: string) => [...chatKeys.all, "history", id, seq, editedAt] as const,
  unread: () => [...chatKeys.all, "unread"] as const,
  /** My saved messages, across every chat. */
  saved: () => [...chatKeys.all, "saved"] as const,
  /** Which messages of one chat I saved. */
  savedIn: (id: string) => [...chatKeys.all, "savedIn", id] as const,
};
