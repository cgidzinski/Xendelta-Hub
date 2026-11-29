import { useState, type KeyboardEvent, type PointerEvent } from "react";

// Reordering by the grip on each item, by pointer (mouse, finger or pen) or keyboard (arrow keys on the focused grip).
// The same hand-rolled approach as the XenNote checklist: pointer capture on the grip, and the row under the pointer is
// found with elementFromPoint, so no drag-and-drop library is needed.

export interface DragState {
  id: string;
  over: string;
}

const itemUnder = (event: PointerEvent) =>
  document.elementFromPoint(event.clientX, event.clientY)?.closest<HTMLElement>("[data-form-item]")?.dataset.formItem ??
  null;

export function useItemDrag(onDrop: (id: string, overId: string) => void, onStep: (id: string, delta: -1 | 1) => void) {
  const [drag, setDrag] = useState<DragState | null>(null);

  const gripProps = (id: string) => ({
    role: "button",
    tabIndex: 0,
    "aria-keyshortcuts": "ArrowUp ArrowDown",
    onKeyDown: (event: KeyboardEvent) => {
      if (event.key !== "ArrowUp" && event.key !== "ArrowDown") return;
      event.preventDefault();
      onStep(id, event.key === "ArrowUp" ? -1 : 1);
    },
    onPointerDown: (event: PointerEvent<HTMLElement>) => {
      if (!event.isPrimary || event.button !== 0) return;
      event.currentTarget.setPointerCapture(event.pointerId);
      setDrag({ id, over: id });
    },
    onPointerMove: (event: PointerEvent) => {
      if (!drag) return;
      const over = itemUnder(event);
      if (over && over !== drag.over) setDrag({ ...drag, over });
    },
    onPointerUp: (event: PointerEvent) => {
      if (!drag) return;
      const over = itemUnder(event) ?? drag.over;
      setDrag(null);
      if (over !== drag.id) onDrop(drag.id, over);
    },
    onPointerCancel: () => setDrag(null),
  });

  return { drag, gripProps };
}
