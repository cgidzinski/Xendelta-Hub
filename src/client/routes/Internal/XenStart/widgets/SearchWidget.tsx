import { useEffect, useRef, useState, type FormEvent } from "react";
import { Box, Button, InputAdornment, ListItemText, Menu, MenuItem, TextField, Typography } from "@mui/material";
import ArrowDropDownIcon from "@mui/icons-material/ArrowDropDown";
import SearchIcon from "@mui/icons-material/Search";
import { allEngines, findEngine, searchUrl, type SearchSettings } from "@shared/xenstartSearch";
import { RADIUS } from "../../../../theme";
import { CARD_BLUR } from "../pageStyle";

const typing = (element: Element | null) =>
  element instanceof HTMLElement && (element.isContentEditable || element.matches("input, textarea, select"));

export default function SearchWidget({ settings, inactive }: { settings?: SearchSettings; inactive: boolean }) {
  const [query, setQuery] = useState("");
  /** The engine picked for this search; the saved one is only where the box starts. */
  const [picked, setPicked] = useState<string>();
  const [anchor, setAnchor] = useState<HTMLElement | null>(null);
  const input = useRef<HTMLInputElement>(null);
  const engine = settings && findEngine(settings, picked ?? settings.engine);

  useEffect(() => {
    // On a phone, focusing would open the keyboard over the page.
    if (!inactive && document.activeElement === document.body && window.matchMedia("(pointer: fine)").matches)
      input.current?.focus();
    // Only when the page opens: leaving Customize shouldn't take the focus.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (inactive) return;
    const focusSearch = (event: KeyboardEvent) => {
      if (event.key !== "/" || event.ctrlKey || event.metaKey || event.altKey) return;
      if (typing(document.activeElement) || document.querySelector('[role="dialog"], [role="menu"]')) return;
      event.preventDefault();
      input.current?.focus();
    };
    document.addEventListener("keydown", focusSearch);
    return () => document.removeEventListener("keydown", focusSearch);
  }, [inactive]);

  const submit = (event: FormEvent) => {
    event.preventDefault();
    const url = settings && engine && searchUrl(settings, engine.id, query);
    if (!url) return;
    if (settings.newTab) window.open(url, "_blank", "noopener");
    else window.location.assign(url);
  };
  const pick = (id: string) => {
    setPicked(id);
    setAnchor(null);
  };

  return (
    <Box component="form" role="search" onSubmit={submit} sx={{ maxWidth: 550, mx: "auto", width: "100%" }}>
      <TextField
        fullWidth
        type="search"
        placeholder={engine ? `Search with ${engine.name}` : "Search the web"}
        value={query}
        onChange={(event) => setQuery(event.target.value)}
        slotProps={{
          input: {
            sx: { bgcolor: "background.paper", backdropFilter: CARD_BLUR, borderRadius: RADIUS.pill, pl: 2 },
            startAdornment: (
              <InputAdornment position="start" sx={{ mr: 1.25, color: "text.secondary" }}>
                <SearchIcon fontSize="small" aria-hidden />
              </InputAdornment>
            ),
            endAdornment: engine && settings.switcher && (
              <InputAdornment position="end">
                <Button
                  size="small"
                  endIcon={<ArrowDropDownIcon />}
                  aria-haspopup="menu"
                  aria-expanded={!!anchor}
                  aria-label={`Search engine: ${engine.name}`}
                  onClick={(event) => setAnchor(event.currentTarget)}
                  sx={{ borderRadius: RADIUS.pill, whiteSpace: "nowrap" }}
                >
                  {engine.name}
                </Button>
              </InputAdornment>
            ),
          },
          htmlInput: { ref: input, "aria-label": "Web search", enterKeyHint: "search" },
        }}
      />
      {settings && (
        <Menu
          anchorEl={anchor}
          open={!!anchor}
          onClose={() => setAnchor(null)}
          disableRestoreFocus
          slotProps={{
            paper: { sx: { maxHeight: 420, minWidth: 220 } },
            transition: { onExited: () => input.current?.focus() },
          }}
        >
          {allEngines(settings).map(({ id, name, keyword }) => (
            <MenuItem key={id} selected={id === engine?.id} onClick={() => pick(id)}>
              <ListItemText>{name}</ListItemText>
              {settings.keywords && keyword && (
                <Typography variant="body2" sx={{ pl: 2, opacity: 0.7 }}>
                  {keyword}
                </Typography>
              )}
            </MenuItem>
          ))}
        </Menu>
      )}
    </Box>
  );
}
