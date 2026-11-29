import { useEffect, useState } from "react";
import {
  Box,
  Button,
  Divider,
  Drawer,
  IconButton,
  Menu,
  MenuItem,
  Tooltip,
  Typography,
  useMediaQuery,
} from "@mui/material";
import { useNavigate } from "react-router-dom";
import MoreVertIcon from "@mui/icons-material/MoreVert";
import BlockIcon from "@mui/icons-material/Block";
import PersonOutlineIcon from "@mui/icons-material/PersonOutline";
import { useToggleBlock } from "../../../hooks/people/useBlocks";
import { useTheme } from "@mui/material/styles";
import ArrowBackIcon from "@mui/icons-material/ArrowBack";
import InfoOutlinedIcon from "@mui/icons-material/InfoOutlined";
import { chatTitle } from "@shared/chat";
import { useAuth } from "../../../contexts/AuthContext";
import { CallButtons } from "../../../components/calls/CallButtons";
import { useConversation } from "../../../hooks/chat/useChat";
import EmptyState from "../../../components/ui/EmptyState";
import ChatAvatar from "./components/ChatAvatar";
import DetailsPanel from "./components/DetailsPanel";
import AddPeopleDialog from "./components/AddPeopleDialog";
import ChatPane from "./components/ChatPane";

interface ThreadProps {
  conversationId: string;
  /** Goes back to the list (a phone shows one pane at a time). */
  onBack: () => void;
}

/** One conversation: its header, history, composer and details. */
export default function Thread({ conversationId, onBack }: ThreadProps) {
  const theme = useTheme();
  const wide = useMediaQuery(theme.breakpoints.up("lg"));
  const phone = useMediaQuery(theme.breakpoints.down("md"));
  const { user } = useAuth();

  const conversationQuery = useConversation(conversationId);
  const [detailsOpen, setDetailsOpen] = useState(false);
  const [addOpen, setAddOpen] = useState(false);
  const [moreAnchor, setMoreAnchor] = useState<HTMLElement | null>(null);
  const blocking = useToggleBlock();
  const navigate = useNavigate();
  const conversation = conversationQuery.data;

  // Switching chats closes the details.
  useEffect(() => {
    setDetailsOpen(false);
  }, [conversationId]);

  if (conversationQuery.isError) {
    return (
      <Box
        sx={{
          display: "flex",
          flexDirection: "column",
          alignItems: "center",
          justifyContent: "center",
          height: "100%",
          gap: 2,
        }}
      >
        <EmptyState
          title="This chat isn't available"
          description="It may have been deleted, or you may no longer be in it."
        />
        <Button variant="contained" onClick={onBack}>
          Back to messages
        </Button>
      </Box>
    );
  }
  if (!conversation) {
    return <Box sx={{ p: 3 }} aria-busy />;
  }

  const title = chatTitle(conversation, user.id);
  const others = conversation.people.filter((p) => p._id !== user.id);
  // A chat with one other person can be blocked from its header, and is read-only while they are.
  const partner = conversation.members.length === 2 ? others[0] : undefined;
  const partnerBlocked = !!partner && blocking.isBlocked(partner._id);
  const subtitleFor = (typingNames: string[]) =>
    typingNames.length > 0
      ? `${typingNames.join(", ")} typing…`
      : conversation.members.length > 2
        ? `${conversation.members.length} members`
        : others[0]
          ? ""
          : "Just you";

  const details = (
    <DetailsPanel
      conversation={conversation}
      meId={user.id}
      onAddPeople={() => setAddOpen(true)}
      onLeft={() => {
        setDetailsOpen(false);
        onBack();
      }}
    />
  );

  const header = ({ typingNames, search }: { typingNames: string[]; search: React.ReactNode }) => {
    const subtitle = subtitleFor(typingNames);
    return (
      <Box
        sx={{
          display: "flex",
          alignItems: "center",
          gap: 1.5,
          px: { xs: 1, md: 2.5 },
          // The chat covers the whole screen on a phone, so its header clears the status bar in an installed app.
          pt: "env(safe-area-inset-top)",
          minHeight: 68,
          flexShrink: 0,
          borderBottom: 1,
          borderColor: "divider",
        }}
      >
        {phone && (
          <IconButton onClick={onBack} aria-label="Back to chats" edge="start">
            <ArrowBackIcon />
          </IconButton>
        )}
        <ChatAvatar conversation={conversation} meId={user.id} size={40} />
        <Box sx={{ flex: 1, minWidth: 0 }}>
          <Typography noWrap sx={{ fontWeight: 600 }}>
            {title}
          </Typography>
          {subtitle && (
            <Typography variant="caption" color="text.secondary" noWrap sx={{ display: "block" }}>
              {subtitle}
            </Typography>
          )}
        </Box>
        <CallButtons conversationId={conversation._id} />
        {search}
        <Tooltip title="Chat details">
          <IconButton
            onClick={() => setDetailsOpen((v) => !v)}
            aria-label="Chat details"
            color={detailsOpen ? "primary" : "default"}
          >
            <InfoOutlinedIcon />
          </IconButton>
        </Tooltip>
        {partner && (
          <>
            <IconButton
              onClick={(e) => setMoreAnchor(e.currentTarget)}
              aria-label={`More for ${partner.username}`}
              aria-haspopup="menu"
            >
              <MoreVertIcon />
            </IconButton>
            <Menu anchorEl={moreAnchor} open={!!moreAnchor} onClose={() => setMoreAnchor(null)}>
              <MenuItem
                onClick={() => {
                  setMoreAnchor(null);
                  navigate(`/internal/people/${partner._id}`);
                }}
              >
                <PersonOutlineIcon fontSize="small" sx={{ mr: 1.5 }} /> View profile
              </MenuItem>
              <MenuItem
                sx={partnerBlocked ? undefined : { color: "error.main" }}
                onClick={() => {
                  setMoreAnchor(null);
                  void blocking.toggle(partner);
                }}
              >
                <BlockIcon fontSize="small" sx={{ mr: 1.5 }} /> {partnerBlocked ? "Unblock" : "Block"}{" "}
                {partner.username}
              </MenuItem>
            </Menu>
          </>
        )}
      </Box>
    );
  };

  return (
    <Box sx={{ display: "flex", height: "100%", minHeight: 0 }}>
      <ChatPane
        conversationId={conversationId}
        conversation={conversation}
        title={title}
        header={header}
        // A DM or group chat is a straight conversation: no reply threads to lose track of, and nothing to pin.
        // Adding people lives in the details panel, not as another header button.
        threads={false}
        pinning={false}
        canPingAll={conversation.members.length > 2}
        canPost={!partnerBlocked}
        readOnlyNote={
          partner && (
            <Box sx={{ display: "flex", alignItems: "center", gap: 1.5, flexWrap: "wrap" }}>
              <Typography variant="body2" color="text.secondary" sx={{ flex: 1 }}>
                You blocked {partner.username}. Unblock them to send a message.
              </Typography>
              <Button size="small" variant="outlined" onClick={() => void blocking.toggle(partner, true)}>
                Unblock
              </Button>
            </Box>
          )
        }
        emojiScope={{ type: "chat", id: conversationId }}
        emptyDescription={`Say hello to ${title}.`}
      />

      {detailsOpen && wide && (
        <>
          <Divider orientation="vertical" flexItem />
          <Box sx={{ width: 320, flexShrink: 0 }}>{details}</Box>
        </>
      )}
      {detailsOpen && !wide && (
        <Drawer
          anchor="right"
          open
          onClose={() => setDetailsOpen(false)}
          slotProps={{ paper: { sx: { width: { xs: "100%", sm: 360 } } } }}
        >
          <Box sx={{ display: "flex", justifyContent: "flex-start", p: 1 }}>
            <IconButton onClick={() => setDetailsOpen(false)} aria-label="Close details">
              <ArrowBackIcon />
            </IconButton>
          </Box>
          {details}
        </Drawer>
      )}

      <AddPeopleDialog open={addOpen} onClose={() => setAddOpen(false)} conversation={conversation} />
    </Box>
  );
}
