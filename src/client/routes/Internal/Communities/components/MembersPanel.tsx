import { useState } from "react";
import { Box, Button, Menu, MenuItem, Typography } from "@mui/material";
import { alpha } from "@mui/material/styles";
import { useNavigate } from "react-router-dom";
import PersonOutlineIcon from "@mui/icons-material/PersonOutline";
import BlockIcon from "@mui/icons-material/Block";
import { useAuth } from "../../../../contexts/AuthContext";
import { useToggleBlock } from "../../../../hooks/people/useBlocks";
import BadgeOutlinedIcon from "@mui/icons-material/BadgeOutlined";
import { nicknameIn } from "../../../../utils/communityChat";
import { canSetNicknameClient } from "../../../../utils/communityRoles";
import NicknameDialog from "./NicknameDialog";
import PersonAddAltIcon from "@mui/icons-material/PersonAddAlt";
import type { Community } from "@shared/communities";
import type { Theme } from "@mui/material/styles";
import { memberGroups, roleTextColor } from "../communityUi";
import { PresenceBadge } from "../../../../components/presence/PresenceDot";
import { usePresence } from "../../../../hooks/presence/usePresence";
import UserAvatar from "../../../../components/user/UserAvatar";

/** Who is in the community, in sections: the owner, each role, then everyone else. */
export default function MembersPanel({ community, onInvite }: { community: Community; onInvite?: () => void }) {
  const people = new Map(community.people.map((p) => [p._id, p]));
  const { of } = usePresence();
  const { user } = useAuth();
  const navigate = useNavigate();
  const blocking = useToggleBlock();
  // Pressing a member opens what you can do about them.
  const [menu, setMenu] = useState<{ anchor: HTMLElement; userId: string } | null>(null);
  const menuPerson = menu ? people.get(menu.userId) : undefined;
  const [naming, setNaming] = useState<string | null>(null);
  const groups = memberGroups(community);
  // Online people sit under their role; everyone who is offline is gathered at the end, dimmed.
  const online = groups
    .map((g) => ({ ...g, ids: g.ids.filter((id) => of(id).status !== "offline") }))
    .filter((g) => g.ids.length > 0);
  const offline = groups.flatMap((g) =>
    g.ids.filter((id) => of(id).status === "offline").map((id) => ({ id, color: g.color })),
  );
  const row = (id: string, color: string, dim: boolean) => {
    const person = people.get(id);
    const { customStatus } = of(id);
    return (
      <Box
        key={id}
        component="button"
        type="button"
        onClick={(e: React.MouseEvent<HTMLElement>) => setMenu({ anchor: e.currentTarget, userId: id })}
        aria-haspopup="menu"
        aria-label={`Options for ${person?.username ?? "member"}`}
        sx={{
          display: "flex",
          alignItems: "center",
          gap: 1.25,
          px: 1,
          width: "100%",
          height: customStatus ? 48 : 40,
          opacity: dim ? 0.5 : 1,
          border: 0,
          borderRadius: 1,
          bgcolor: "transparent",
          color: "inherit",
          font: "inherit",
          textAlign: "left",
          cursor: "pointer",
          "&:hover, &:focus-visible": { bgcolor: (t: Theme) => alpha(t.palette.primary.main, 0.08) },
        }}
      >
        <PresenceBadge userId={id} size={9}>
          <UserAvatar user={person} sx={{ width: 28, height: 28, fontSize: 13 }}>
            {person?.username[0]?.toUpperCase()}
          </UserAvatar>
        </PresenceBadge>
        <Box sx={{ minWidth: 0 }}>
          <Typography
            noWrap
            variant="body2"
            sx={{
              color: (t: Theme) => roleTextColor(t, color) ?? t.palette.text.primary,
              fontWeight: color ? 500 : 400,
            }}
          >
            {nicknameIn(community, id) ?? person?.username ?? "Someone"}
          </Typography>
          {customStatus && (
            <Typography noWrap variant="caption" color="text.secondary" sx={{ display: "block", lineHeight: 1.2 }}>
              {`${customStatus.emoji} ${customStatus.text}`.trim()}
            </Typography>
          )}
        </Box>
      </Box>
    );
  };
  return (
    <Box component="aside" aria-label="Members" sx={{ p: 1.5, overflowY: "auto", height: "100%" }}>
      {onInvite && community.permissions.includes("invite") && (
        <Button
          fullWidth
          variant="outlined"
          size="small"
          startIcon={<PersonAddAltIcon />}
          onClick={onInvite}
          sx={{ mb: 1.5 }}
        >
          Invite people
        </Button>
      )}
      {online.map((group) => (
        <Box key={group.key} sx={{ mb: 1.5 }}>
          <Typography
            variant="overline"
            sx={{
              display: "block",
              px: 1,
              lineHeight: 2,
              color: (t: Theme) => roleTextColor(t, group.color) ?? t.palette.text.secondary,
            }}
          >
            {group.label}, {group.ids.length}
          </Typography>
          {group.ids.map((id) => row(id, group.color, false))}
        </Box>
      ))}
      {offline.length > 0 && (
        <Box sx={{ mb: 1.5 }}>
          <Typography variant="overline" color="text.secondary" sx={{ display: "block", px: 1, lineHeight: 2 }}>
            Offline, {offline.length}
          </Typography>
          {offline.map((x) => row(x.id, x.color, true))}
        </Box>
      )}
      <Menu anchorEl={menu?.anchor} open={!!menu} onClose={() => setMenu(null)}>
        <MenuItem
          onClick={() => {
            if (menu) navigate(`/internal/people/${menu.userId}`);
            setMenu(null);
          }}
        >
          <PersonOutlineIcon fontSize="small" sx={{ mr: 1.5 }} /> View profile
        </MenuItem>
        {menu && canSetNicknameClient(community, user.id, menu.userId) && (
          <MenuItem
            onClick={() => {
              setNaming(menu.userId);
              setMenu(null);
            }}
          >
            <BadgeOutlinedIcon fontSize="small" sx={{ mr: 1.5 }} />{" "}
            {menu.userId === user.id ? "Change my nickname" : "Change nickname"}
          </MenuItem>
        )}
        {menuPerson && menuPerson._id !== user.id && (
          <MenuItem
            onClick={() => {
              setMenu(null);
              void blocking.toggle(menuPerson);
            }}
          >
            <BlockIcon fontSize="small" sx={{ mr: 1.5 }} /> {blocking.isBlocked(menuPerson._id) ? "Unblock" : "Block"}
          </MenuItem>
        )}
      </Menu>
      {naming && (
        <NicknameDialog
          community={community}
          userId={naming}
          self={naming === user.id}
          onClose={() => setNaming(null)}
        />
      )}
    </Box>
  );
}
