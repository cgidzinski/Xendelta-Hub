import { Box, Button, Stack, Typography } from "@mui/material";
import { CHAT_ENABLED } from "@shared/features";
import BlockIcon from "@mui/icons-material/Block";
import SectionCard from "../../../components/ui/SectionCard";
import EmptyState from "../../../components/ui/EmptyState";
import ListSkeleton from "../../../components/ui/ListSkeleton";
import PersonLink from "../../../components/user/PersonLink";
import UserAvatar from "../../../components/user/UserAvatar";
import { useBlockedPeople, useToggleBlock } from "../../../hooks/people/useBlocks";

/** Who you blocked, and a way to unblock them. */
export default function PrivacyTab() {
  const { data: people, isLoading } = useBlockedPeople();
  const { toggle, busy } = useToggleBlock();

  return (
    <Stack spacing={2}>
      <SectionCard
        title="Blocked people"
        description={
          CHAT_ENABLED
            ? "People you blocked can't message you or invite you, and you can't message them. Their messages are folded away in chats you share. They aren't told."
            : "People you blocked can't invite you to things. They aren't told."
        }
      >
        {isLoading ? (
          <ListSkeleton rows={2} height={48} gap={1} />
        ) : !people || people.length === 0 ? (
          <EmptyState
            icon={<BlockIcon />}
            title="Nobody blocked"
            description={
              CHAT_ENABLED
                ? "Block someone from their profile, a member list or the top of a chat with them."
                : "Block someone from their profile."
            }
            sx={{ py: 2 }}
          />
        ) : (
          <Box>
            {people.map((person) => (
              <Box key={person._id} sx={{ display: "flex", alignItems: "center", gap: 1.5, py: 0.75 }}>
                <UserAvatar user={person} sx={{ width: 36, height: 36 }}>
                  {person.username[0]?.toUpperCase()}
                </UserAvatar>
                <Typography noWrap sx={{ flex: 1, minWidth: 0 }}>
                  <PersonLink user={person} />
                </Typography>
                <Button
                  size="small"
                  variant="outlined"
                  disabled={busy}
                  onClick={() => void toggle(person, true)}
                  aria-label={`Unblock ${person.username}`}
                >
                  Unblock
                </Button>
              </Box>
            ))}
          </Box>
        )}
      </SectionCard>
    </Stack>
  );
}
