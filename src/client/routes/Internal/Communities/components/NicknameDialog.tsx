import { useState } from "react";
import { Button, TextField, Typography } from "@mui/material";
import { useSnackbar } from "notistack";
import { COMMUNITY_NICKNAME_MAX, type Community } from "@shared/communities";
import ResponsiveDialog from "../../../../components/ui/ResponsiveDialog";
import { useCommunityAdmin } from "../../../../hooks/communities/useCommunityAdmin";
import { nicknameIn } from "../../../../utils/communityChat";

interface NicknameDialogProps {
  community: Community;
  userId: string;
  /** True when it is the viewer's own name here. */
  self: boolean;
  onClose: () => void;
}

/** Set, change or clear the name someone goes by in one community. */
export default function NicknameDialog({ community, userId, self, onClose }: NicknameDialogProps) {
  const admin = useCommunityAdmin(community._id);
  const { enqueueSnackbar } = useSnackbar();
  const current = nicknameIn(community, userId) ?? "";
  const username = community.people.find((p) => p._id === userId)?.username ?? "them";
  const [value, setValue] = useState(current);

  const save = (nickname: string) =>
    admin.setNickname.mutate(
      { userId, nickname: nickname.trim() },
      {
        onSuccess: onClose,
        onError: (e: any) =>
          enqueueSnackbar(e?.response?.data?.message || e?.message || "Couldn't change the nickname", {
            variant: "error",
          }),
      },
    );

  return (
    <ResponsiveDialog
      open
      onClose={onClose}
      title={self ? "Your nickname" : `Nickname for ${username}`}
      maxWidth="xs"
      fullWidth
      actions={
        <>
          {current && (
            <Button color="inherit" onClick={() => save("")} disabled={admin.setNickname.isPending} sx={{ mr: "auto" }}>
              Clear
            </Button>
          )}
          <Button onClick={onClose}>Cancel</Button>
          <Button
            variant="contained"
            onClick={() => save(value)}
            disabled={admin.setNickname.isPending || value.trim() === current}
          >
            Save
          </Button>
        </>
      }
    >
      <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
        {self
          ? `The name you go by in ${community.name}. Everywhere else you stay ${username}.`
          : `What ${username} is called in ${community.name}.`}
      </Typography>
      <TextField
        autoFocus
        fullWidth
        size="small"
        label="Nickname"
        placeholder={username}
        value={value}
        onChange={(e) => setValue(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Enter" && value.trim() !== current) save(value);
        }}
        helperText="Leave empty to use the account name"
        slotProps={{ htmlInput: { maxLength: COMMUNITY_NICKNAME_MAX } }}
      />
    </ResponsiveDialog>
  );
}
