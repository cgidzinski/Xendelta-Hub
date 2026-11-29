import { useMemo } from "react";
import { useMutation, useQuery, useQueryClient, type QueryClient } from "@tanstack/react-query";
import { useSnackbar } from "notistack";
import { useConfirm } from "../../components/ui/ConfirmProvider";
import { api } from "../../config/api";
import { useAuth } from "../../contexts/AuthContext";
import type { PublicUser } from "../../types/user";
import { peopleKeys } from "./keys";
import { chatKeys } from "../chat/keys";
import { useRealtime } from "../useRealtime";

/** The people I blocked, most recent first. */
export function useBlockedPeople() {
  const { isAuthenticated } = useAuth();
  return useQuery({
    queryKey: peopleKeys.blocked(),
    queryFn: async () => (await api.get<{ people: PublicUser[] }>("/api/user/blocks")).people,
    enabled: isAuthenticated,
    staleTime: 60_000,
  });
}

/** The ids of the people I blocked, for folding their messages away. Empty while it loads. */
export function useBlockedIds(): ReadonlySet<string> {
  const { data } = useBlockedPeople();
  return useMemo(() => new Set((data ?? []).map((p) => p._id)), [data]);
}

/** What a block or unblock changes: the list, their profile, and the chats (a one-to-one chat locks or unlocks). */
function refreshAfterBlock(queryClient: QueryClient, userId: string) {
  void queryClient.invalidateQueries({ queryKey: peopleKeys.blocked() });
  void queryClient.invalidateQueries({ queryKey: peopleKeys.profile(userId) });
  void queryClient.invalidateQueries({ queryKey: chatKeys.conversations() });
}

/** A block or unblock made in another tab or on another device shows here at once. Mounted once (useNavBarSocket). */
export function useBlocksRealtime() {
  const queryClient = useQueryClient();
  useRealtime("people:blocks", ({ userId }) => refreshAfterBlock(queryClient, userId));
}

/** Block or unblock someone. */
export function useBlockActions() {
  const queryClient = useQueryClient();
  const settle = (userId: string) => refreshAfterBlock(queryClient, userId);
  const block = useMutation({
    mutationFn: (userId: string) => api.put(`/api/user/blocks/${userId}`),
    onSuccess: (_d, userId) => settle(userId),
  });
  const unblock = useMutation({
    mutationFn: (userId: string) => api.delete(`/api/user/blocks/${userId}`),
    onSuccess: (_d, userId) => settle(userId),
  });
  return { block, unblock };
}

/**
 * Block (after asking) or unblock one person, with a message when it is done. Used wherever you can act on someone:
 * their profile, a member list, the top of a chat with them.
 */
export function useToggleBlock() {
  const { block, unblock } = useBlockActions();
  const blockedIds = useBlockedIds();
  const confirm = useConfirm();
  const { enqueueSnackbar } = useSnackbar();
  const fail = (e: any, fallback: string) =>
    enqueueSnackbar(e?.response?.data?.message || e?.message || fallback, { variant: "error" });

  return {
    isBlocked: (userId: string) => blockedIds.has(userId),
    busy: block.isPending || unblock.isPending,
    toggle: async (person: { _id: string; username: string }, blocked = blockedIds.has(person._id)) => {
      if (blocked) {
        try {
          await unblock.mutateAsync(person._id);
          enqueueSnackbar(`Unblocked ${person.username}`, { variant: "success" });
        } catch (e) {
          fail(e, "Couldn't unblock them");
        }
        return;
      }
      const ok = await confirm({
        title: `Block ${person.username}?`,
        message:
          "Neither of you will be able to message the other or send invites, and their messages are folded away in chats you share. They aren't told.",
        confirmLabel: "Block",
        destructive: true,
      });
      if (!ok) return;
      try {
        await block.mutateAsync(person._id);
        enqueueSnackbar(`Blocked ${person.username}`, { variant: "success" });
      } catch (e) {
        fail(e, "Couldn't block them");
      }
    },
  };
}
