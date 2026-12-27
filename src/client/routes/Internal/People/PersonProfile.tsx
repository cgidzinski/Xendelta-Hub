import { useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import {
  Box,
  Button,
  IconButton,
  Tooltip,
  List,
  ListItem,
  ListItemButton,
  ListItemIcon,
  ListItemText,
} from "@mui/material";
import ChatBubbleOutlineIcon from "@mui/icons-material/ChatBubbleOutline";
import EditOutlinedIcon from "@mui/icons-material/EditOutlined";
import PersonOffOutlinedIcon from "@mui/icons-material/PersonOffOutlined";
import GroupsOutlinedIcon from "@mui/icons-material/GroupsOutlined";
import BlockIcon from "@mui/icons-material/Block";
import { useSnackbar } from "notistack";
import { format } from "date-fns";
import { useTitle } from "../../../hooks/useTitle";
import { useProfile } from "../../../hooks/people/usePeople";
import { useChatActions } from "../../../hooks/chat/useChat";
import { useToggleBlock } from "../../../hooks/people/useBlocks";
import { CHAT_ENABLED } from "@shared/features";
import { APPS_REGISTRY } from "../../../constants/apps";
import PageContainer from "../../../components/ui/PageContainer";
import DetailHeader from "../../../components/ui/DetailHeader";
import SectionCard from "../../../components/ui/SectionCard";
import EmptyState from "../../../components/ui/EmptyState";
import DetailSkeleton from "../../../components/ui/DetailSkeleton";
import UserName from "../../../components/user/UserName";
import UserAvatar from "../../../components/user/UserAvatar";
import { GemIcon } from "../../../components/icons/GemIcon";
import GiftGemsDialog from "../../../components/billing/GiftGemsDialog";

/** Anyone's public profile: who they are, the spaces you share, and a way to message them. */
export default function PersonProfile() {
  const { userId } = useParams<{ userId: string }>();
  const navigate = useNavigate();
  const { enqueueSnackbar } = useSnackbar();
  const { startChat } = useChatActions();
  const { data, isLoading, isError } = useProfile(userId);
  const [giving, setGiving] = useState(false);
  const blocking = useToggleBlock();
  useTitle(data?.user.username ?? "Profile");

  const goBack = () => navigate("/internal/people");

  if (isLoading) {
    return (
      <PageContainer width="narrow">
        <DetailSkeleton avatar height={160} />
      </PageContainer>
    );
  }
  if (isError || !data) {
    return (
      <PageContainer width="narrow">
        <EmptyState
          icon={<PersonOffOutlinedIcon />}
          title="Person not found"
          description="They may have left, or the link is wrong."
          action={<Button onClick={goBack}>Back to people</Button>}
        />
      </PageContainer>
    );
  }

  const { user, isSelf, blocked } = data;
  const sharedSpaces = data.sharedSpaces.filter((space) => CHAT_ENABLED || space.app !== "community");

  // One person and no name opens the chat you already have with them, or starts it.
  const message = async () => {
    try {
      const { conversation } = await startChat.mutateAsync({ userIds: [user._id] });
      navigate(`/internal/messages/${conversation._id}`);
    } catch (e: any) {
      enqueueSnackbar(e?.response?.data?.message || e?.message || "Couldn't open the chat", { variant: "error" });
    }
  };

  return (
    <PageContainer width="narrow">
      <DetailHeader
        onBack={goBack}
        backLabel="Back to people"
        leading={
          <UserAvatar user={user} sx={{ width: 56, height: 56, mr: 0.5 }}>
            {user.username[0]?.toUpperCase()}
          </UserAvatar>
        }
        title={<UserName user={user} />}
        subtitle={
          <Box component="span" sx={{ color: "text.secondary", typography: "body2" }}>
            Joined {format(new Date(user.joinedAt), "MMMM yyyy")}
          </Box>
        }
        actions={
          isSelf ? (
            <Button
              variant="outlined"
              startIcon={<EditOutlinedIcon />}
              onClick={() => navigate("/internal/settings/account")}
            >
              Edit profile
            </Button>
          ) : blocked ? (
            <Button
              variant="outlined"
              startIcon={<BlockIcon />}
              onClick={() => void blocking.toggle(user, true)}
              disabled={blocking.busy}
            >
              Unblock
            </Button>
          ) : (
            <>
              <Tooltip title={`Block ${user.username}`}>
                <span>
                  <IconButton
                    onClick={() => void blocking.toggle(user, false)}
                    disabled={blocking.busy}
                    aria-label={`Block ${user.username}`}
                  >
                    <BlockIcon />
                  </IconButton>
                </span>
              </Tooltip>
              <Button variant="outlined" startIcon={<GemIcon />} onClick={() => setGiving(true)}>
                Give gems
              </Button>
              {CHAT_ENABLED && (
                <Button
                  variant="contained"
                  startIcon={<ChatBubbleOutlineIcon />}
                  onClick={message}
                  disabled={startChat.isPending}
                >
                  Message
                </Button>
              )}
            </>
          )
        }
      />

      {!isSelf && (
        <SectionCard title="Spaces you share">
          {sharedSpaces.length === 0 ? (
            <EmptyState
              icon={<GroupsOutlinedIcon />}
              title="Nothing shared yet"
              description="Add them to a group, book or notebook and it shows up here."
            />
          ) : (
            <List disablePadding>
              {sharedSpaces.map((space) => {
                const Icon = APPS_REGISTRY.find((app) => app.key === space.app)?.icon ?? GroupsOutlinedIcon;
                return (
                  <ListItem key={`${space.app}:${space.id}`} disablePadding>
                    <ListItemButton onClick={() => navigate(space.link)}>
                      <ListItemIcon sx={{ minWidth: 40 }}>
                        <Icon />
                      </ListItemIcon>
                      <ListItemText primary={space.name} secondary={space.label} />
                    </ListItemButton>
                  </ListItem>
                );
              })}
            </List>
          )}
        </SectionCard>
      )}
      {!isSelf && <GiftGemsDialog open={giving} onClose={() => setGiving(false)} person={user} />}
    </PageContainer>
  );
}
