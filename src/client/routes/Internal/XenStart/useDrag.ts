import { useRef, useState, type PointerEvent } from "react";

const THRESHOLD = 5;

export interface Drag<Target> {
  id: string;
  x: number;
  y: number;
  target?: Target;
}

/**
 * Drag something by pointer (mouse, pen or finger) onto a target. `drag` is what is being dragged, where the pointer is
 * and what it is over, once it has moved enough not to be a click. Spread `handleProps(id)` on what is grabbed.
 */
export function useDrag<Target>({
  targetAt,
  onDrop,
}: {
  targetAt: (x: number, y: number, id: string) => Target | undefined;
  onDrop: (id: string, target: Target) => void;
}) {
  const [drag, setDrag] = useState<Drag<Target> | null>(null);
  const start = useRef<{ pointerId: number; x: number; y: number; moved: boolean } | null>(null);
  const justDragged = useRef(false);
  const stop = () => {
    start.current = null;
    setDrag(null);
  };

  const handleProps = (id: string) => ({
    onPointerDown: (event: PointerEvent<HTMLElement>) => {
      if (!event.isPrimary || event.button !== 0) return;
      justDragged.current = false;
      start.current = { pointerId: event.pointerId, x: event.clientX, y: event.clientY, moved: false };
      event.currentTarget.setPointerCapture(event.pointerId);
    },
    onPointerMove: ({ pointerId, clientX: x, clientY: y }: PointerEvent) => {
      const from = start.current;
      if (from?.pointerId !== pointerId) return;
      if (!from.moved && Math.hypot(x - from.x, y - from.y) < THRESHOLD) return;
      from.moved = true;
      justDragged.current = true;
      setDrag({ id, x, y, target: targetAt(x, y, id) });
    },
    onPointerUp: ({ pointerId, clientX, clientY }: PointerEvent) => {
      const from = start.current;
      if (from?.pointerId !== pointerId) return;
      const target = from.moved ? targetAt(clientX, clientY, id) : undefined;
      stop();
      if (target !== undefined) onDrop(id, target);
    },
    onPointerCancel: stop,
    onLostPointerCapture: stop,
  });

  /** The click that ends a drag isn't a click on the thing dragged. Keyboard clicks (detail 0) always count. */
  const isClick = (event: { detail: number }) => event.detail === 0 || !justDragged.current;

  return { drag, handleProps, isClick };
}

/** Styles for the copy that follows the pointer. */
export const ghostSx = ({ x, y }: { x: number; y: number }) =>
  ({
    position: "fixed",
    left: x,
    top: y,
    transform: "translate(-50%, -50%)",
    zIndex: "tooltip",
    pointerEvents: "none",
    opacity: 0.9,
  }) as const;
