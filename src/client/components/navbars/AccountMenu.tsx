import { useState, type ElementType } from "react";
import { useLocation } from "react-router-dom";
import { Box, Divider, ListItemButton, ListItemIcon, ListItemText, Menu, MenuItem, Typography } from "@mui/material";
import UnfoldMoreIcon from "@mui/icons-material/UnfoldMore";
import StorefrontOutlinedIcon from "@mui/icons-material/StorefrontOutlined";
import Inventory2OutlinedIcon from "@mui/icons-material/Inventory2Outlined";
import ReceiptLongOutlinedIcon from "@mui/icons-material/ReceiptLongOutlined";
import PeopleOutlineIcon from "@mui/icons-material/PeopleOutline";
import SettingsOutlinedIcon from "@mui/icons-material/SettingsOutlined";
import type { UserProfile } from "../../hooks/user/useUserProfile";
import { GEM_COLOR } from "../../theme";
import { GemIcon } from "../icons/GemIcon";
import UserAvatar from "../user/UserAvatar";
import UserName from "../user/UserName";

interface AccountPage {
  label: string;
  path: string;
  /** What the current address starts with while on this page, when it is not `path` itself. */
  section?: string;
  icon: ElementType;
  dividerBefore?: boolean;
}

/** The pages about you rather than an app. They live here so the side menu itself is only Home and the apps. */
export const ACCOUNT_PAGES: AccountPage[] = [
  { label: "Shop", path: "/internal/shop", icon: StorefrontOutlinedIcon },
  { label: "Inventory", path: "/internal/inventory", icon: Inventory2OutlinedIcon },
  { label: "Billing", path: "/internal/billing", icon: ReceiptLongOutlinedIcon },
  { label: "People", path: "/internal/people", icon: PeopleOutlineIcon, dividerBefore: true },
  {
    label: "Settings",
    path: "/internal/settings/account",
    section: "/internal/settings",
    icon: SettingsOutlinedIcon,
  },
];

const isOn = (page: AccountPage, pathname: string) => pathname.startsWith(page.section ?? page.path);

interface AccountMenuProps {
  profile?: UserProfile;
  isMobile: boolean;
  onNavigate: (path: string) => void;
}

/** The row at the top of the side menu: who you are and your gems. Pressing it opens your own pages. */
export default function AccountMenu({ profile, isMobile, onNavigate }: AccountMenuProps) {
  const { pathname } = useLocation();
  const [anchor, setAnchor] = useState<HTMLElement | null>(null);
  const open = !!anchor;

  return (
    <>
      <ListItemButton
        onClick={(e) => setAnchor(e.currentTarget)}
        selected={open || ACCOUNT_PAGES.some((page) => isOn(page, pathname))}
        aria-haspopup="menu"
        aria-expanded={open}
        sx={{ flexGrow: 0, flexShrink: 0, height: 56, px: 1.5, gap: 1.5, borderBottom: 1, borderColor: "divider" }}
      >
        <UserAvatar
          key={profile?.avatar || profile?._id} // Remount when the picture changes
          user={profile}
          sx={{ width: 36, height: 36, borderRadius: 2 }}
        >
          {profile?.username?.charAt(0).toUpperCase()}
        </UserAvatar>
        <Box sx={{ flex: 1, minWidth: 0 }}>
          <Typography component="div" noWrap sx={{ fontWeight: 500, fontSize: 15, lineHeight: 1.3 }}>
            <UserName user={profile} />
          </Typography>
          {profile && (
            <Box sx={{ display: "flex", alignItems: "center", gap: 0.5, color: "text.secondary" }}>
              <GemIcon sx={{ color: GEM_COLOR, fontSize: 14 }} />
              <Typography component="span" noWrap sx={{ fontSize: 13, lineHeight: 1.3 }}>
                {(profile.gems ?? 0).toLocaleString()} gems
              </Typography>
            </Box>
          )}
        </Box>
        <UnfoldMoreIcon sx={{ fontSize: 20, color: "text.secondary" }} />
      </ListItemButton>
      {/* Beside the side menu on a computer; under the row on a phone, where there is no room beside it. */}
      <Menu
        open={open}
        anchorEl={anchor}
        onClose={() => setAnchor(null)}
        anchorOrigin={isMobile ? { vertical: "bottom", horizontal: "left" } : { vertical: "top", horizontal: "right" }}
        slotProps={{ paper: { sx: { width: isMobile ? 208 : 248, ml: isMobile ? 0 : 1 } } }}
      >
        {ACCOUNT_PAGES.map((page) => [
          page.dividerBefore && <Divider key={`${page.path}-divider`} />,
          <MenuItem
            key={page.path}
            selected={isOn(page, pathname)}
            onClick={() => {
              setAnchor(null);
              onNavigate(page.path);
            }}
            sx={{ minHeight: { xs: 44, sm: 44 } }} // MUI drops the minimum from `sm` up unless it is named
          >
            <ListItemIcon>
              <page.icon fontSize="small" />
            </ListItemIcon>
            <ListItemText>{page.label}</ListItemText>
          </MenuItem>,
        ])}
      </Menu>
    </>
  );
}
