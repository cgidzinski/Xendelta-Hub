import { useLayoutEffect, useRef, useState, type KeyboardEvent, type PointerEvent } from "react";
import { Box, Button, Checkbox, IconButton, InputBase, useMediaQuery } from "@mui/material";
import { alpha, useTheme } from "@mui/material/styles";
import AddIcon from "@mui/icons-material/Add";
import CloseIcon from "@mui/icons-material/Close";
import DragIndicatorIcon from "@mui/icons-material/DragIndicator";
import SectionLabel from "../../../../components/ui/SectionLabel";
import type { XenNoteItem } from "../../../../types/XenNote";
import { moveAmongActive, moveItem } from "../noteDraft";
import { noteGroupSx } from "../noteFieldSx";

interface NoteChecklistEditorProps {
  items: XenNoteItem[];
  readOnly: boolean;
  /** Focus the first item (a brand new list). */
  autoFocusFirst: boolean;
  onChange: (items: XenNoteItem[]) => void;
}

/** A list note: what is left to do (type, tick, drag to reorder), then what is done, crossed out. */
export default function NoteChecklistEditor({ items, readOnly, autoFocusFirst, onChange }: NoteChecklistEditorProps) {
  const theme = useTheme();
  const isMobile = useMediaQuery(theme.breakpoints.down("sm"));
  const [drag, setDrag] = useState<{ from: number; over: number } | null>(null);
  // The row being typed in. On a phone only that row has a remove button, in place of its grip.
  const [focused, setFocused] = useState<number | null>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  // After the list re-renders, move focus to this row's text field (or its grip).
  const pendingFocus = useRef<{ index: number; target: "text" | "grip" } | null>(null);

  // A layout effect, so focus moves within the key press or tap itself and a phone keeps its keyboard up.
  useLayoutEffect(() => {
    const pending = pendingFocus.current;
    if (!pending) return;
    pendingFocus.current = null;
    // The row's tick box is an input too, and comes first: ask for the text field by name.
    const selector = pending.target === "text" ? "[data-checklist-text]" : "[data-checklist-grip]";
    containerRef.current?.querySelector<HTMLElement>(`[data-checklist-row="${pending.index}"] ${selector}`)?.focus();
  }, [items]);

  const updateItem = (i: number, patch: Partial<XenNoteItem>) =>
    onChange(items.map((item, idx) => (idx === i ? { ...item, ...patch } : item)));

  const insertAfter = (i: number) => {
    pendingFocus.current = { index: i + 1, target: "text" };
    onChange([...items.slice(0, i + 1), { text: "", done: false }, ...items.slice(i + 1)]);
  };

  /** Remove a row. If it was being typed in, carry on in the row above it (or below, for the first) in its group. */
  const removeItem = (i: number) => {
    const group = items.map((item, idx) => ({ item, idx })).filter((x) => x.item.done === items[i].done);
    const at = group.findIndex((x) => x.idx === i);
    const next = group[at - 1] ?? group[at + 1];
    if (focused === i && next) pendingFocus.current = { index: next.idx > i ? next.idx - 1 : next.idx, target: "text" };
    setFocused(null);
    onChange(items.filter((_, idx) => idx !== i));
  };

  const rowUnder = (event: PointerEvent) => {
    const el = document.elementFromPoint(event.clientX, event.clientY)?.closest<HTMLElement>("[data-checklist-row]");
    return el?.dataset.checklistActive === "true" ? Number(el.dataset.checklistRow) : null;
  };

  const gripKeyDown = (event: KeyboardEvent, i: number) => {
    if (event.key !== "ArrowUp" && event.key !== "ArrowDown") return;
    event.preventDefault();
    const next = moveAmongActive(items, i, event.key === "ArrowUp" ? -1 : 1);
    if (next === items) return;
    pendingFocus.current = { index: next.indexOf(items[i]), target: "grip" };
    onChange(next);
  };

  const row = (item: XenNoteItem, i: number) => {
    const canRemove = !readOnly && (!isMobile || focused === i);
    const canDrag = !readOnly && !item.done && !(isMobile && focused === i);
    return (
      <Box
        key={item._id ?? i}
        data-checklist-row={i}
        data-checklist-active={!item.done}
        sx={{
          display: "flex",
          alignItems: "center",
          minHeight: 44,
          borderRadius: 2,
          opacity: drag?.from === i ? 0.4 : 1,
          bgcolor: focused === i ? "action.hover" : "transparent",
          boxShadow:
            drag && drag.over === i && drag.from !== i
              ? `inset 0 ${drag.over > drag.from ? -2 : 2}px 0 ${alpha(theme.palette.primary.main, 0.8)}`
              : "none",
        }}
      >
        <Checkbox
          checked={item.done}
          disabled={readOnly}
          onChange={(e) => updateItem(i, { done: e.target.checked })}
          slotProps={{ input: { "aria-label": `Done: ${item.text || "item"}` } }}
          sx={{ width: 44, height: 44, flexShrink: 0, "&.Mui-checked": { color: "text.disabled" } }}
        />
        <InputBase
          fullWidth
          autoFocus={autoFocusFirst && i === 0}
          value={item.text}
          readOnly={readOnly}
          placeholder="List item"
          onChange={(e) => updateItem(i, { text: e.target.value })}
          onFocus={() => !readOnly && setFocused(i)}
          onBlur={() => setFocused((current) => (current === i ? null : current))}
          onKeyDown={(e) => {
            if (readOnly) return;
            if (e.key === "Enter") {
              e.preventDefault();
              insertAfter(i);
            } else if (e.key === "Backspace" && item.text === "" && items.length > 1) {
              e.preventDefault();
              removeItem(i);
            }
          }}
          slotProps={{
            input: {
              maxLength: 500,
              "aria-label": `Item ${i + 1}`,
              "data-checklist-text": "",
              enterKeyHint: "enter",
            } as object,
          }}
          sx={{
            px: 0.5,
            fontSize: 16,
            color: item.done ? "text.disabled" : "text.primary",
            "& input": { textDecoration: item.done ? "line-through" : "none", textOverflow: "ellipsis" },
          }}
        />
        {canRemove && (
          <IconButton
            aria-label="Remove item"
            // Keep the cursor in the row until the tap lands: on a phone the button goes away with it.
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => removeItem(i)}
            sx={{ width: 44, height: 44, flexShrink: 0 }}
          >
            <CloseIcon fontSize="small" />
          </IconButton>
        )}
        {canDrag && (
          <Box
            role="button"
            tabIndex={0}
            data-checklist-grip
            aria-label={`Reorder ${item.text || "item"}`}
            aria-keyshortcuts="ArrowUp ArrowDown"
            onKeyDown={(e) => gripKeyDown(e, i)}
            onPointerDown={(e) => {
              if (!e.isPrimary || e.button !== 0) return;
              e.currentTarget.setPointerCapture(e.pointerId);
              setDrag({ from: i, over: i });
            }}
            onPointerMove={(e) => {
              if (!drag) return;
              const over = rowUnder(e);
              if (over !== null && over !== drag.over) setDrag({ ...drag, over });
            }}
            onPointerUp={(e) => {
              if (!drag) return;
              const over = rowUnder(e) ?? drag.over;
              setDrag(null);
              if (over !== drag.from) onChange(moveItem(items, drag.from, over));
            }}
            onPointerCancel={() => setDrag(null)}
            // touch-action: none so a finger on the grip drags instead of scrolling the note.
            sx={{
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              width: 44,
              height: 44,
              flexShrink: 0,
              color: "text.disabled",
              cursor: drag ? "grabbing" : "grab",
              touchAction: "none",
              userSelect: "none",
              WebkitTouchCallout: "none",
              borderRadius: 1,
            }}
          >
            <DragIndicatorIcon fontSize="small" />
          </Box>
        )}
      </Box>
    );
  };

  const indexed = items.map((item, i) => ({ item, i }));
  const active = indexed.filter((x) => !x.item.done);
  const done = indexed.filter((x) => x.item.done);
  return (
    <Box ref={containerRef}>
      {(active.length > 0 || !readOnly) && (
        <>
          <SectionLabel sx={{ color: "text.secondary" }}>To do · {active.length}</SectionLabel>
          <Box sx={noteGroupSx}>
            {active.map((x) => row(x.item, x.i))}
            {!readOnly && (
              <Button
                fullWidth
                color="inherit"
                onClick={() => {
                  pendingFocus.current = { index: items.length, target: "text" };
                  onChange([...items, { text: "", done: false }]);
                }}
                sx={{
                  justifyContent: "flex-start",
                  height: 44,
                  p: 0,
                  fontSize: 16,
                  fontWeight: 400,
                  color: "text.secondary",
                }}
              >
                <Box component="span" sx={{ width: 44, mr: 0.5, display: "flex", justifyContent: "center" }}>
                  <AddIcon />
                </Box>
                Add item
              </Button>
            )}
          </Box>
        </>
      )}
      {done.length > 0 && (
        <Box sx={{ mt: active.length > 0 || !readOnly ? 2.5 : 0 }}>
          <SectionLabel sx={{ color: "text.secondary" }}>Completed · {done.length}</SectionLabel>
          <Box sx={noteGroupSx}>{done.map((x) => row(x.item, x.i))}</Box>
        </Box>
      )}
    </Box>
  );
}
