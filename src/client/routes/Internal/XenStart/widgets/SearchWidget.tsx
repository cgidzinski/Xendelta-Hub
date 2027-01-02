import { useEffect, useRef, useState, type FormEvent } from "react";
import { Box, InputAdornment, TextField } from "@mui/material";
import SearchIcon from "@mui/icons-material/Search";
import { searchUrl, type SearchEngine } from "@shared/xenstartSearch";
import { RADIUS } from "../../../../theme";
import { CARD_BLUR } from "../pageStyle";

const typing = (element: Element | null) =>
  element instanceof HTMLElement && (element.isContentEditable || element.matches("input, textarea, select"));

/** Nothing has the focus, or only a search box without anything typed in it. */
const focusIsFree = () => {
  const { activeElement } = document;
  if (!activeElement || activeElement === document.body) return true;
  return activeElement instanceof HTMLInputElement && activeElement.type === "search" && !activeElement.value;
};

interface Props {
  /** Undefined until the page has loaded. */
  engine?: SearchEngine;
  newTab: boolean;
  /** In px, where it fits. Undefined for the full width of its area. */
  width?: number;
  /** The page's first search box: the one that is ready to type in, and that "/" jumps to. */
  first: boolean;
  /** Being edited, not used. */
  inactive: boolean;
}

export default function SearchWidget({ engine, newTab, width, first, inactive }: Props) {
  const [query, setQuery] = useState("");
  const input = useRef<HTMLInputElement>(null);

  useEffect(() => {
    // On a phone, focusing would open the keyboard over the page.
    // The box shown while the page loads may have the focus already, and give it to the page's own first one.
    if (first && !inactive && focusIsFree() && window.matchMedia("(pointer: fine)").matches) input.current?.focus();
    // Only when the page opens: neither moving widgets nor leaving edit mode should take the focus.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (inactive || !first) return;
    const focusSearch = (event: KeyboardEvent) => {
      if (event.key !== "/" || event.ctrlKey || event.metaKey || event.altKey) return;
      if (typing(document.activeElement) || document.querySelector('[role="dialog"], [role="menu"]')) return;
      event.preventDefault();
      input.current?.focus();
    };
    document.addEventListener("keydown", focusSearch);
    return () => document.removeEventListener("keydown", focusSearch);
  }, [first, inactive]);

  const submit = (event: FormEvent) => {
    event.preventDefault();
    const url = engine && searchUrl(engine, query);
    if (!url) return;
    if (newTab) window.open(url, "_blank", "noopener");
    else window.location.assign(url);
  };
  const label = engine ? `Search with ${engine.name}` : "Search the web";

  return (
    <Box
      component="form"
      role="search"
      onSubmit={submit}
      sx={{ maxWidth: width ?? "none", mx: "auto", width: "100%", px: width ? 0 : { xs: 1.5, sm: 3 } }}
    >
      <TextField
        fullWidth
        type="search"
        placeholder={label}
        value={query}
        onChange={(event) => setQuery(event.target.value)}
        slotProps={{
          input: {
            // The cards' own corners, whatever they are set to.
            sx: { bgcolor: "background.paper", backdropFilter: CARD_BLUR, borderRadius: RADIUS.lg },
            startAdornment: (
              <InputAdornment position="start" sx={{ color: "text.secondary" }}>
                <SearchIcon fontSize="small" aria-hidden />
              </InputAdornment>
            ),
          },
          htmlInput: { ref: input, "aria-label": label, enterKeyHint: "search" },
        }}
      />
    </Box>
  );
}
