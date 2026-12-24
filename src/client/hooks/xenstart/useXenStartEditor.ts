import { useCallback, useEffect, useState, useSyncExternalStore } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useSnackbar } from "notistack";
import type { XenStartConfig } from "@shared/xenstart";
import { api, apiClient } from "../../config/api";
import { useAuth } from "../../contexts/AuthContext";
import { feedKeys } from "../feed/keys";
import { useSocketInvalidate } from "../useSocketEvent";
import { EditQueue, withEdits, type ApplyEdit, type EditOptions } from "./editQueue";
import { xenstartKeys } from "./keys";

const path = "/api/xenstart";

export type EditXenStart = (apply: ApplyEdit, options?: EditOptions) => void;

/** The person's start page, and `edit` to change it. A change shows at once and saves itself (see EditQueue). */
export function useXenStartEditor() {
  const { user } = useAuth();
  const client = useQueryClient();
  const { enqueueSnackbar } = useSnackbar();
  const key = xenstartKeys.config(user.id);
  const query = useQuery({ queryKey: key, queryFn: () => api.get<XenStartConfig>(path), staleTime: 0 });
  useSocketInvalidate("xenstart:update", [key, feedKeys.usage()]);

  const [queue] = useState(
    () =>
      new EditQueue({
        latest: () => client.getQueryData<XenStartConfig>(key),
        reload: () => client.invalidateQueries({ queryKey: key }, { throwOnError: true }),
        onError: (message) => enqueueSnackbar(message, { variant: "error" }),
        save: async (config, background) => {
          let body: XenStartConfig | FormData = config;
          if (background) {
            body = new FormData();
            body.append("config", JSON.stringify(config));
            body.append("background", background);
          }
          const saved = await api.put<XenStartConfig>(path, body);
          // The uploaded file is the image just saved: show it on without downloading it again.
          if (background && saved.background.imageId)
            client.setQueryData<Blob>(xenstartKeys.background(user.id, saved.background.imageId), background);
          client.setQueryData<XenStartConfig>(key, (current) =>
            current && current.revision > saved.revision ? current : saved,
          );
          void client.invalidateQueries({ queryKey: feedKeys.usage() });
          return saved;
        },
      }),
  );
  const edits = useSyncExternalStore(queue.subscribe, queue.getEdits);
  const config = query.data && withEdits(query.data, edits);
  const waiting = edits.filter(({ savedAs }) => savedAs === undefined);

  // Don't lose the last change to a closed tab or another page.
  useEffect(() => {
    const flush = () => void queue.flush();
    document.addEventListener("visibilitychange", flush);
    return () => {
      document.removeEventListener("visibilitychange", flush);
      flush();
    };
  }, [queue]);

  const imageId = query.data?.background.imageId;
  const image = useQuery({
    queryKey: xenstartKeys.background(user.id, imageId),
    enabled: !!imageId,
    staleTime: Infinity,
    queryFn: async ({ signal }) =>
      (await apiClient.get<Blob>(`${path}/background/${imageId}`, { responseType: "blob", signal })).data,
  });

  const edit = useCallback<EditXenStart>((apply, options) => queue.push(apply, options), [queue]);
  // Changes of image share a key, so an upload that was removed again isn't shown.
  const uploading = waiting.findLast(({ key }) => key === "background")?.background;
  return {
    query,
    config,
    edit,
    saving: waiting.length > 0,
    /** The uploaded background to show, including one still on its way to the server. */
    image: config?.background.url ? undefined : (uploading ?? (config?.background.imageId ? image.data : undefined)),
  };
}
