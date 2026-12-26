import type { WidgetRegion, WidgetType } from "@shared/xenstart";
import { useDrag } from "../useDrag";

export interface Place {
  region: WidgetRegion;
  /** Among the region's other widgets. */
  index: number;
}

const NEW = "new:";
/** The type of the widget being dragged in from the sidebar, or undefined when it is one on the page. */
export const newType = (id: string) => (id.startsWith(NEW) ? (id.slice(NEW.length) as WidgetType) : undefined);
export const newWidgetHandle = (type: WidgetType) => NEW + type;

/** Dragging widgets around the page, and onto it from the sidebar. */
export function useWidgetDrag({
  onMove,
  onAdd,
}: {
  onMove: (id: string, place: Place) => void;
  onAdd: (type: WidgetType, place: Place) => void;
}) {
  return useDrag<Place>({
    targetAt: (x, y, dragged, previous) => {
      const under = document.elementFromPoint(x, y);
      // Over the space made for it: that is where it goes.
      if (under?.closest("[data-drop-slot]")) return previous;
      const area = under?.closest<HTMLElement>("[data-region]");
      if (!area) return undefined;
      const others = [...area.querySelectorAll<HTMLElement>("[data-widget]")].filter(
        (element) => element.dataset.widget !== dragged,
      );
      const after = others.findIndex((element) => {
        const { top, height } = element.getBoundingClientRect();
        return y < top + height / 2;
      });
      return { region: area.dataset.region as WidgetRegion, index: after < 0 ? others.length : after };
    },
    onDrop: (id, place) => {
      const type = newType(id);
      if (type) onAdd(type, place);
      else onMove(id, place);
    },
  });
}

export type WidgetDrag = ReturnType<typeof useWidgetDrag>;
