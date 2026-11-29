import { useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  Box,
  Button,
  IconButton,
  List,
  ListItem,
  ListItemAvatar,
  ListItemText,
  MenuItem,
  Stack,
  TextField,
  Tooltip,
  Typography,
} from "@mui/material";
import CloseIcon from "@mui/icons-material/Close";
import { useSnackbar } from "notistack";
import SectionLabel from "../../../../components/ui/SectionLabel";
import UserAvatar from "../../../../components/user/UserAvatar";
import UserName from "../../../../components/user/UserName";
import { UserSelect } from "../../../../components/UserSelect";
import { useConfirm } from "../../../../components/ui/ConfirmProvider";
import { useAuth } from "../../../../contexts/AuthContext";
import type { SearchedUser } from "../../../../hooks/people/usePeople";
import {
  useAddFormMembers,
  useChangeFormMemberRole,
  useRemoveFormMember,
  type MemberRole,
  type XenFormDetail,
} from "../../../../hooks/xenforms/useXenForms";

export const ROLE_LABELS: Record<MemberRole, string> = {
  owner: "Owner",
  editor: "Can edit",
  viewer: "Can see answers",
};

/** Who can edit the form or see its answers. The owner adds, changes and removes people; anyone else may leave. */
export default function PeopleSection({ form, onGone }: { form: XenFormDetail; onGone: () => void }) {
  const { user } = useAuth();
  const navigate = useNavigate();
  const { enqueueSnackbar } = useSnackbar();
  const confirm = useConfirm();
  const add = useAddFormMembers(form._id);
  const setRole = useChangeFormMemberRole(form._id);
  const remove = useRemoveFormMember(form._id);
  const [picked, setPicked] = useState<SearchedUser[]>([]);
  const [newRole, setNewRole] = useState<"editor" | "viewer">("editor");
  const owner = form.my_role === "owner";
  const fail = (e: any) => enqueueSnackbar(e?.message ?? "Something went wrong", { variant: "error" });

  const changeRole = async (userId: string, username: string, role: MemberRole) => {
    if (
      role === "owner" &&
      !(await confirm({
        title: `Make ${username} the owner?`,
        message:
          "They'll manage people and the link, can delete the form, and its pictures will use their storage allowance. You'll become an editor.",
        confirmLabel: "Hand over",
        destructive: false,
      }))
    )
      return;
    setRole.mutate({ userId, role }, { onError: fail });
  };

  const removeOne = async (userId: string, username: string) => {
    const self = userId === user?.id;
    const ok = await confirm({
      title: self ? `Leave "${form.name}"?` : `Remove ${username}?`,
      message: self
        ? "You'll no longer see this form or its answers unless someone adds you again."
        : "They'll no longer see this form or its answers.",
      confirmLabel: self ? "Leave" : "Remove",
    });
    if (!ok) return;
    remove.mutate(userId, {
      onSuccess: () => {
        if (!self) return;
        enqueueSnackbar("You left the form", { variant: "success" });
        onGone();
        navigate("/internal/xenforms");
      },
      onError: fail,
    });
  };

  return (
    <Box>
      <SectionLabel>People who can edit or see answers</SectionLabel>
      {owner && (
        <Stack spacing={1.5} sx={{ mb: 1.5 }}>
          <UserSelect
            value={picked}
            onChange={setPicked}
            label="Add a person from the hub"
            excludeUserIds={form.members.map((m) => m.user_id)}
          />
          {picked.length > 0 && (
            <Stack direction="row" spacing={1} alignItems="center">
              <TextField
                select
                size="small"
                label="They can"
                value={newRole}
                onChange={(e) => setNewRole(e.target.value as "editor" | "viewer")}
                sx={{ minWidth: 170 }}
              >
                <MenuItem value="editor">Edit the form</MenuItem>
                <MenuItem value="viewer">See answers</MenuItem>
              </TextField>
              <Button
                variant="contained"
                disabled={add.isPending}
                onClick={() =>
                  add.mutate(
                    { userIds: picked.map((u) => u._id), role: newRole },
                    {
                      onSuccess: () => {
                        setPicked([]);
                        enqueueSnackbar("Added. They'll get a notification.", { variant: "success" });
                      },
                      onError: fail,
                    },
                  )
                }
              >
                Add
              </Button>
            </Stack>
          )}
        </Stack>
      )}

      <List disablePadding>
        {form.members.map((m) => {
          const self = m.user_id === user?.id;
          return (
            <ListItem
              key={m.user_id}
              disableGutters
              sx={{ minHeight: 52 }}
              secondaryAction={
                <Stack direction="row" spacing={0.5} alignItems="center">
                  {owner && m.role !== "owner" ? (
                    <TextField
                      select
                      size="small"
                      value={m.role}
                      onChange={(e) => changeRole(m.user_id, m.username, e.target.value as MemberRole)}
                      sx={{ minWidth: 150 }}
                      slotProps={{ htmlInput: { "aria-label": `What ${m.username} can do` } }}
                    >
                      <MenuItem value="editor">{ROLE_LABELS.editor}</MenuItem>
                      <MenuItem value="viewer">{ROLE_LABELS.viewer}</MenuItem>
                      <MenuItem value="owner">Make owner</MenuItem>
                    </TextField>
                  ) : (
                    <Typography variant="body2" color="text.secondary" sx={{ px: 1 }}>
                      {ROLE_LABELS[m.role]}
                    </Typography>
                  )}
                  {m.role !== "owner" && (owner || self) && (
                    <Tooltip title={self ? "Leave form" : "Remove"}>
                      <IconButton
                        onClick={() => removeOne(m.user_id, m.username)}
                        aria-label={self ? "Leave form" : `Remove ${m.username}`}
                        sx={{ width: 44, height: 44 }}
                      >
                        <CloseIcon fontSize="small" />
                      </IconButton>
                    </Tooltip>
                  )}
                </Stack>
              }
            >
              <ListItemAvatar>
                <UserAvatar user={m} sx={{ width: 36, height: 36 }}>
                  {m.username[0]?.toUpperCase()}
                </UserAvatar>
              </ListItemAvatar>
              <ListItemText
                primary={
                  <>
                    <UserName user={m} />
                    {self && " (you)"}
                  </>
                }
              />
            </ListItem>
          );
        })}
      </List>
      <Typography variant="caption" color="text.secondary" sx={{ display: "block", mt: 1 }}>
        Pictures in this form use the owner's storage allowance.
      </Typography>
    </Box>
  );
}
