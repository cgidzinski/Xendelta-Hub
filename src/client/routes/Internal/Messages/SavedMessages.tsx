import { Box, Button, Card, IconButton, Tooltip, Typography } from "@mui/material";
import { alpha } from "@mui/material/styles";
import BookmarksOutlinedIcon from "@mui/icons-material/BookmarksOutlined";
import BookmarkRemoveOutlinedIcon from "@mui/icons-material/BookmarkRemoveOutlined";
import { useLocation, useNavigate } from "react-router-dom";
import { useSnackbar } from "notistack";
import { chatTitle } from "@shared/chat";
import { plainMessageText } from "@shared/messageText";
import PageContainer from "../../../components/ui/PageContainer";
import PageHeader from "../../../components/ui/PageHeader";
import EmptyState from "../../../components/ui/EmptyState";
import ListSkeleton from "../../../components/ui/ListSkeleton";
import { cardSx } from "../../../components/ui/surfaceStyles";
import UserAvatar from "../../../components/user/UserAvatar";
import { useAuth } from "../../../contexts/AuthContext";
import { useTitle } from "../../../hooks/useTitle";
import { useConversations } from "../../../hooks/chat/useChat";
import { useSaveMessage, useSavedMessages, type SavedEntry } from "../../../hooks/chat/useSavedMessages";
import { clock, dayLabel } from "./chatUi";
import { messagePath } from "../../../utils/chatJump";

/** My saved messages, newest saved first. Pressing one opens its chat at the message. */
export default function SavedMessages() {
  useTitle("Saved messages");
  const { user } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  // Back to where you opened it from (Messages or a community); straight to Messages when this is the first page.
  const goBack = () => (location.key !== "default" ? navigate(-1) : navigate("/internal/messages"));
  const { enqueueSnackbar } = useSnackbar();
  const conversations = useConversations();
  const { saved, people, isLoading, isError, hasNextPage, fetchNextPage, isFetchingNextPage } = useSavedMessages();
  const unsave = useSaveMessage();

  const whereOf = (entry: SavedEntry) => {
    if (entry.channelName) return `#${entry.channelName}`;
    const chat = conversations.conversations.find((c) => c._id === entry.message.conversationId);
    return chat ? chatTitle(chat, user.id) : "A chat";
  };
  const remove = (entry: SavedEntry) =>
    unsave.mutate(
      { conversationId: entry.message.conversationId, seq: entry.message.seq, on: false },
      {
        onError: (e: any) =>
          enqueueSnackbar(e?.response?.data?.message || "Couldn't remove it from saved messages", { variant: "error" }),
      },
    );

  return (
    <PageContainer width="narrow">
      <PageHeader
        title="Saved messages"
        subtitle="Messages you saved for later. Only you can see this list."
        onBack={goBack}
      />

      {isLoading ? (
        <ListSkeleton rows={5} height={84} gap={1} />
      ) : isError ? (
        <EmptyState title="Couldn't load your saved messages" description="Try again in a moment." />
      ) : saved.length === 0 ? (
        <EmptyState
          icon={<BookmarksOutlinedIcon />}
          title="Nothing saved yet"
          description="Open the menu on any message and choose Save message to keep it here."
          action={<Button onClick={() => navigate("/internal/messages")}>Go to messages</Button>}
        />
      ) : (
        <Card variant="outlined" sx={{ ...cardSx, p: 0 }}>
          {saved.map((entry, i) => {
            const m = entry.message;
            const who = m.from ? people.get(m.from) : undefined;
            const body =
              m.kind === "poll"
                ? `Poll: ${m.poll?.question ?? m.body}`
                : plainMessageText(m.body) || (m.gif ? "GIF" : m.voice ? "Voice message" : "Attachment");
            return (
              <Box
                key={entry.savedId}
                sx={{
                  display: "flex",
                  alignItems: "flex-start",
                  borderTop: i === 0 ? 0 : 1,
                  borderColor: "divider",
                }}
              >
                <Box
                  component="button"
                  type="button"
                  onClick={() =>
                    navigate(messagePath(entry.communityId, entry.message.conversationId, entry.message.seq))
                  }
                  aria-label={`Open message from ${who?.username ?? "a former member"} in ${whereOf(entry)}`}
                  sx={{
                    display: "flex",
                    gap: 1.5,
                    flex: 1,
                    minWidth: 0,
                    textAlign: "left",
                    font: "inherit",
                    color: "inherit",
                    bgcolor: "transparent",
                    border: 0,
                    px: 2,
                    py: 1.5,
                    cursor: "pointer",
                    "&:hover, &:focus-visible": { bgcolor: (t) => alpha(t.palette.primary.main, 0.08) },
                  }}
                >
                  <UserAvatar user={who} sx={{ width: 36, height: 36, fontSize: 14 }}>
                    {who?.username[0]?.toUpperCase()}
                  </UserAvatar>
                  <Box sx={{ flex: 1, minWidth: 0 }}>
                    <Typography variant="caption" color="text.secondary" sx={{ display: "block" }} noWrap>
                      <b>{who?.username ?? "Former member"}</b> · {whereOf(entry)} · {dayLabel(m.createdAt)},{" "}
                      {clock(m.createdAt)}
                    </Typography>
                    <Typography
                      variant="body2"
                      sx={{
                        display: "-webkit-box",
                        WebkitLineClamp: 3,
                        WebkitBoxOrient: "vertical",
                        overflow: "hidden",
                        wordBreak: "break-word",
                      }}
                    >
                      {body}
                    </Typography>
                  </Box>
                </Box>
                <Tooltip title="Remove from saved">
                  <IconButton
                    onClick={() => remove(entry)}
                    aria-label="Remove from saved"
                    disabled={unsave.isPending}
                    sx={{ m: 1 }}
                  >
                    <BookmarkRemoveOutlinedIcon fontSize="small" />
                  </IconButton>
                </Tooltip>
              </Box>
            );
          })}
        </Card>
      )}
      {hasNextPage && (
        <Box sx={{ display: "flex", justifyContent: "center", pt: 2 }}>
          <Button onClick={() => fetchNextPage()} disabled={isFetchingNextPage}>
            Show more
          </Button>
        </Box>
      )}
    </PageContainer>
  );
}
