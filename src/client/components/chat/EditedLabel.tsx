import { useState, type ReactNode } from "react";
import { useQuery } from "@tanstack/react-query";
import { Box, Link, Typography } from "@mui/material";
import type { ChatMessageVersion } from "@shared/chat";
import { api } from "../../config/api";
import { chatKeys } from "../../hooks/chat/keys";
import type { LocalMessage } from "../../utils/chatCache";
import ResponsiveDialog from "../ui/ResponsiveDialog";
import ListSkeleton from "../ui/ListSkeleton";
import { MessageMarkdown } from "./MessageMarkdown";
import type { CustomEmoji } from "@shared/emoji";

interface Props {
  message: LocalMessage;
  customById: Map<string, CustomEmoji>;
  children: ReactNode;
}

const when = (iso: string) => new Date(iso).toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" });

/** The "edited" mark on a message: press it to see what the message said before. */
export default function EditedLabel({ message, customById, children }: Props) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Link
        component="button"
        type="button"
        color="inherit"
        underline="hover"
        aria-label="Edited. See earlier versions"
        onClick={(e) => {
          e.stopPropagation();
          setOpen(true);
        }}
        sx={{ font: "inherit", verticalAlign: "baseline" }}
      >
        {children}
      </Link>
      {open && <History message={message} customById={customById} onClose={() => setOpen(false)} />}
    </>
  );
}

function History({ message, customById, onClose }: Omit<Props, "children"> & { onClose: () => void }) {
  const editedAt = message.editedAt ?? "";
  const history = useQuery({
    queryKey: chatKeys.history(message.conversationId, message.seq, editedAt),
    queryFn: async () =>
      (
        await api.get<{ versions: ChatMessageVersion[] }>(
          `/api/chat/conversations/${message.conversationId}/messages/${message.seq}/history`,
        )
      ).versions,
  });
  const earlier = history.data ?? [];
  const versions = [{ body: message.body, at: editedAt }, ...[...earlier].reverse()];

  return (
    <ResponsiveDialog open onClose={onClose} title="Edit history">
      {history.isLoading ? (
        <ListSkeleton />
      ) : history.isError ? (
        <Typography color="error">Couldn&apos;t load the earlier versions.</Typography>
      ) : (
        <Box sx={{ display: "flex", flexDirection: "column", gap: 2 }}>
          {versions.map((version, i) => (
            <Box key={version.at + i}>
              <Typography variant="caption" color="text.secondary">
                {i === 0 ? "Now, edited " : ""}
                {when(version.at)}
              </Typography>
              <Typography component="div" variant="body2">
                <MessageMarkdown body={version.body} byId={customById} />
              </Typography>
            </Box>
          ))}
          {earlier.length === 0 && (
            <Typography variant="body2" color="text.secondary">
              No earlier versions were kept for this message.
            </Typography>
          )}
        </Box>
      )}
    </ResponsiveDialog>
  );
}
