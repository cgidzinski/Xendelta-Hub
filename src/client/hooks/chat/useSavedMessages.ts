import { useMemo } from "react";
import { useInfiniteQuery, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type { ChatPerson, ChatSavedMessage } from "@shared/chat";
import { api } from "../../config/api";
import { useAuth } from "../../contexts/AuthContext";
import { chatKeys } from "./keys";

export type SavedEntry = ChatSavedMessage & { savedId: string };
interface SavedPage {
  saved: SavedEntry[];
  people: ChatPerson[];
  nextCursor: string | null;
}

/** My saved messages, the most recently saved first, a page at a time. */
export function useSavedMessages() {
  const { isAuthenticated } = useAuth();
  const query = useInfiniteQuery({
    queryKey: chatKeys.saved(),
    initialPageParam: undefined as string | undefined,
    queryFn: ({ pageParam }) =>
      api.get<SavedPage>("/api/chat/saved", { params: pageParam ? { cursor: pageParam } : undefined }),
    getNextPageParam: (last) => last.nextCursor ?? undefined,
    enabled: isAuthenticated,
  });
  const saved = useMemo(() => query.data?.pages.flatMap((p) => p.saved) ?? [], [query.data]);
  const people = useMemo(
    () => new Map((query.data?.pages.flatMap((p) => p.people) ?? []).map((p) => [p._id, p])),
    [query.data],
  );
  return {
    saved,
    people,
    isLoading: query.isLoading,
    isError: query.isError,
    hasNextPage: query.hasNextPage,
    fetchNextPage: query.fetchNextPage,
    isFetchingNextPage: query.isFetchingNextPage,
  };
}

/** The numbers of the messages I saved in one chat, so its menus can say Save or Remove from saved. */
export function useSavedSeqs(conversationId: string): ReadonlySet<number> {
  const { isAuthenticated } = useAuth();
  const { data } = useQuery({
    queryKey: chatKeys.savedIn(conversationId),
    queryFn: async () => (await api.get<{ seqs: number[] }>(`/api/chat/conversations/${conversationId}/saved`)).seqs,
    enabled: isAuthenticated && !!conversationId,
    staleTime: 60_000,
  });
  return useMemo(() => new Set(data ?? []), [data]);
}

/** Save a message, or take it off the list. The chat's menus change at once; the list refreshes after. */
export function useSaveMessage() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ conversationId, seq, on }: { conversationId: string; seq: number; on: boolean }) =>
      on
        ? api.put(`/api/chat/conversations/${conversationId}/messages/${seq}/save`)
        : api.delete(`/api/chat/conversations/${conversationId}/messages/${seq}/save`),
    onMutate: ({ conversationId, seq, on }) => {
      const key = chatKeys.savedIn(conversationId);
      const before = queryClient.getQueryData<number[]>(key);
      queryClient.setQueryData<number[]>(key, (seqs = []) =>
        on ? [...new Set([...seqs, seq])] : seqs.filter((s) => s !== seq),
      );
      return { before };
    },
    onError: (_e, { conversationId }, context) => {
      queryClient.setQueryData(chatKeys.savedIn(conversationId), context?.before);
    },
    onSettled: (_d, _e, { conversationId }) => {
      void queryClient.invalidateQueries({ queryKey: chatKeys.saved() });
      void queryClient.invalidateQueries({ queryKey: chatKeys.savedIn(conversationId) });
    },
  });
}
