import { useCallback, useEffect, useRef, useState, type PointerEvent as ReactPointerEvent } from "react";

const THRESHOLD = 5;
/** How close to the top or bottom of the window a drag scrolls the page. */
const SCROLL_EDGE = 48;

export interface Drag<Target> {
  id: string;
  target?: Target;
}

interface Options<Target> {
  /** What is at this point of the window. `previous` is the answer before, to keep while over a placeholder. */
  targetAt: (x: number, y: number, id: string, previous?: Target) => Target | undefined;
  onDrop: (id: string, target: Target) => void;
}

interface Handle {
  /** Let a finger drag it too. Without this a finger scrolls the page. */
  touch?: boolean;
  /** What the pointer carries a copy of. Without this the ghost keeps the content it is rendered with. */
  copy?: (handle: HTMLElement) => HTMLElement | null;
}

/**
 * Drag something by pointer onto a target. Spread `handleProps(id)` on what is grabbed, and while `drag` is set render an
 * element with `ref={ghost}` and `ghostSx`: it follows the pointer without rendering again. A press that doesn't move is
 * still a click; Escape gives up.
 */
export function useDrag<Target>(options: Options<Target>) {
  const [drag, setDrag] = useState<Drag<Target> | null>(null);
  const latest = useRef(options);
  useEffect(() => {
    latest.current = options;
  });
  const cancel = useRef<() => void>(undefined);
  useEffect(() => () => cancel.current?.(), []);

  const place = useRef({ x: 0, y: 0, copy: null as HTMLElement | null, width: 0 });
  const element = useRef<HTMLElement | null>(null);
  const position = () => {
    if (element.current) element.current.style.transform = `translate(${place.current.x}px, ${place.current.y}px)`;
  };
  const ghost = useCallback((node: HTMLElement | null) => {
    element.current = node;
    const { copy, width } = place.current;
    if (node && copy) {
      node.replaceChildren(copy);
      node.style.width = `${width}px`;
    }
    position();
  }, []);

  const handleProps = (id: string, { touch = false, copy }: Handle = {}) => ({
    onPointerDown: (down: ReactPointerEvent<HTMLElement>) => {
      if (!down.isPrimary || down.button !== 0 || (down.pointerType === "touch" && !touch)) return;
      // Something inside something else that can be dragged is what is meant.
      down.stopPropagation();
      cancel.current?.();
      const handle = down.currentTarget;
      const { pointerId, clientX, clientY } = down;
      let offset = { x: -12, y: -12 };
      let target: Target | undefined;
      let moved = false;

      const move = (event: PointerEvent) => {
        if (event.pointerId !== pointerId) return;
        const { clientX: x, clientY: y } = event;
        if (!moved) {
          if (Math.hypot(x - clientX, y - clientY) < THRESHOLD) return;
          moved = true;
          const source = copy?.(handle) ?? null;
          const box = source?.getBoundingClientRect();
          if (box) offset = { x: clientX - box.left, y: clientY - box.top };
          place.current.copy = (source?.cloneNode(true) as HTMLElement | undefined) ?? null;
          place.current.width = box?.width ?? 0;
        }
        event.preventDefault();
        place.current.x = x - offset.x;
        place.current.y = y - offset.y;
        position();
        if (y < SCROLL_EDGE) window.scrollBy(0, -SCROLL_EDGE / 4);
        else if (y > window.innerHeight - SCROLL_EDGE) window.scrollBy(0, SCROLL_EDGE / 4);
        const next = latest.current.targetAt(x, y, id, target);
        const same = JSON.stringify(next) === JSON.stringify(target);
        target = next;
        setDrag((current) => (current && same ? current : { id, target }));
      };
      const up = (event: PointerEvent) => {
        if (event.pointerId !== pointerId) return;
        stop();
        if (moved && target !== undefined) latest.current.onDrop(id, target);
      };
      const key = (event: KeyboardEvent) => {
        if (event.key !== "Escape") return;
        event.stopPropagation();
        stop();
      };
      const swallow = (event: MouseEvent) => {
        event.stopPropagation();
        event.preventDefault();
      };
      const stop = () => {
        window.removeEventListener("pointermove", move);
        window.removeEventListener("pointerup", up);
        window.removeEventListener("pointercancel", stop);
        window.removeEventListener("keydown", key, true);
        cancel.current = undefined;
        if (!moved) return;
        setDrag(null);
        // Letting go also clicks whatever is under the pointer. That isn't a click on it.
        window.addEventListener("click", swallow, true);
        setTimeout(() => window.removeEventListener("click", swallow, true));
      };
      window.addEventListener("pointermove", move);
      window.addEventListener("pointerup", up);
      window.addEventListener("pointercancel", stop);
      window.addEventListener("keydown", key, true);
      cancel.current = stop;
    },
  });

  return { drag, handleProps, ghost };
}

/** Styles for the copy that follows the pointer. */
export const ghostSx = {
  position: "fixed",
  left: 0,
  top: 0,
  zIndex: "tooltip",
  // Its content may ask for the pointer, and would then hide what is under it.
  "&, & *": { pointerEvents: "none !important" },
  opacity: 0.9,
} as const;
