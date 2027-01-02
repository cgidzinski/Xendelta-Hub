import { useState } from "react";
import { Box, Button, ButtonBase, InputAdornment, TextField, Typography } from "@mui/material";
import SearchIcon from "@mui/icons-material/Search";
import EmptyState from "../../../../components/ui/EmptyState";
import ResponsiveDialog from "../../../../components/ui/ResponsiveDialog";
import { RADIUS } from "../../../../theme";
import { searchSiteIcons, siteIconName, siteIconPath } from "../links/siteIcons";

/** How many are shown at once. Most are found by searching. */
const PAGE = 120;

interface Props {
  /** The path of the one the link has. */
  selected?: string;
  onClose: () => void;
  /** With the icon's path, or "" to go back to the link's usual icon. */
  onPick: (icon: string) => void;
}

/** Every icon that ships with the app, to choose one for a link. */
export default function IconPicker({ selected, onClose, onPick }: Props) {
  const [query, setQuery] = useState("");
  const [shown, setShown] = useState(PAGE);
  const icons = searchSiteIcons(query);

  return (
    <ResponsiveDialog
      open
      title="Choose an icon"
      onClose={onClose}
      actions={<Button onClick={() => onPick("")}>Use the usual icon</Button>}
    >
      <TextField
        autoFocus
        fullWidth
        size="small"
        type="search"
        placeholder="Search icons"
        value={query}
        onChange={(event) => {
          setQuery(event.target.value);
          setShown(PAGE);
        }}
        slotProps={{
          htmlInput: { "aria-label": "Search icons" },
          input: {
            startAdornment: (
              <InputAdornment position="start">
                <SearchIcon fontSize="small" aria-hidden />
              </InputAdornment>
            ),
          },
        }}
        sx={{ position: "sticky", top: 0, zIndex: 1, bgcolor: "background.paper", mb: 2 }}
      />
      {/* As tall as it gets, so the dialog doesn't jump while searching. */}
      <Box sx={{ minHeight: { sm: 360 } }}>
        {icons.length === 0 && (
          <EmptyState
            icon={<SearchIcon />}
            title="No icons found"
            description="Try another name, or paste an image's address instead."
          />
        )}
        <Box sx={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(88px, 1fr))", gap: 1 }}>
          {icons.slice(0, shown).map((icon) => {
            const path = siteIconPath(icon);
            return (
              <ButtonBase
                key={icon}
                onClick={() => onPick(path)}
                aria-pressed={path === selected}
                sx={{
                  display: "flex",
                  flexDirection: "column",
                  justifyContent: "flex-start",
                  gap: 0.75,
                  p: 1,
                  border: "1px solid",
                  borderColor: path === selected ? "primary.main" : "transparent",
                  borderRadius: RADIUS.lg,
                  "&:hover": { bgcolor: "action.hover" },
                  "&.Mui-focusVisible": { outline: "2px solid", outlineColor: "primary.main", outlineOffset: -2 },
                }}
              >
                <Box component="img" src={path} alt="" loading="lazy" width={36} height={36} />
                <Typography variant="caption" sx={{ maxWidth: "100%", overflowWrap: "anywhere", lineHeight: 1.2 }}>
                  {siteIconName(icon)}
                </Typography>
              </ButtonBase>
            );
          })}
        </Box>
        {icons.length > shown && (
          <Button fullWidth onClick={() => setShown(shown + PAGE)} sx={{ mt: 2 }}>
            Show more
          </Button>
        )}
      </Box>
    </ResponsiveDialog>
  );
}
