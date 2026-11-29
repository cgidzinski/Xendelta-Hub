import { useQueryClient, type QueryClient } from "@tanstack/react-query";
import { useRealtime } from "../useRealtime";
import { communityKeys } from "./keys";
import { billingKeys } from "../billing/keys";
import { callKeys } from "../calls/keys";
import type { CallState } from "@shared/calls";

/**
 * Someone's nickname may have changed, so a voice channel's call shows the new name at once. A call's people are
 * otherwise only fetched when someone new joins. Every voice call we hold is refetched: only the ones on screen
 * actually refetch (the rest are marked stale), and a call's cache doesn't say which community it is in.
 */
export function refreshVoiceCallNames(queryClient: QueryClient) {
  void queryClient.invalidateQueries({
    queryKey: [...callKeys.all, "chat"],
    predicate: (q) => (q.state.data as { call?: CallState | null } | undefined)?.call?.kind === "voice",
  });
}

/**
 * Keeps the community caches current from what the server pushes. Mounted once while signed in, beside the chat's own
 * realtime (see useNavBarSocket). The server tells people that something changed and they refetch it.
 */
export function useCommunityRealtime() {
  const queryClient = useQueryClient();

  // Renamed, people or roles changed, or you are out of it (the server sends `removed`).
  useRealtime("community:updated", ({ communityId, removed }) => {
    if (removed) {
      queryClient.removeQueries({ queryKey: communityKeys.detail(communityId) });
      queryClient.removeQueries({ queryKey: communityKeys.channels(communityId) });
    } else {
      queryClient.invalidateQueries({ queryKey: communityKeys.detail(communityId) });
      refreshVoiceCallNames(queryClient);
    }
    queryClient.invalidateQueries({ queryKey: communityKeys.list() });
  });

  // A channel was added, changed, reordered or deleted, or a role changed what someone can see.
  useRealtime("community:channels", ({ communityId }) => {
    queryClient.invalidateQueries({ queryKey: communityKeys.channels(communityId) });
  });

  // A donation or a bill payment moved the community's fund.
  useRealtime("community:fund", ({ communityId }) => {
    queryClient.invalidateQueries({ queryKey: billingKeys.community(communityId) });
    queryClient.invalidateQueries({ queryKey: billingKeys.fund(communityId) });
  });

  // You were invited, or an invite to you was taken back.
  useRealtime("community:invite", () => {
    queryClient.invalidateQueries({ queryKey: communityKeys.invites() });
  });

  // A message in a channel moves that channel's unread count, and reading one clears it.
  useRealtime("chat:message", () => {
    queryClient.invalidateQueries({ queryKey: communityKeys.allChannels() });
    queryClient.invalidateQueries({ queryKey: communityKeys.list() }); // the rail's unread dots and mention counts
  });
  useRealtime("chat:read", () => {
    queryClient.invalidateQueries({ queryKey: communityKeys.allChannels() });
    queryClient.invalidateQueries({ queryKey: communityKeys.list() });
  });
}
