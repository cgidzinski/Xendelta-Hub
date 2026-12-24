import type { AttentionCard } from "@shared/feed";

/**
 * Something that can say "this needs you". Computed live for the person asking and never stored. Each sub-app that
 * has something worth interrupting for adds one here (see feed/attention.ts). Return an empty list when all is well.
 */
export interface AttentionContext {
  today?: string;
}

export interface AttentionProvider {
  key: string;
  /** `today` is the person's calendar day ("2026-03-04") when their browser sent it. */
  fetch(userId: string, context?: AttentionContext): Promise<AttentionCard[]>;
}
