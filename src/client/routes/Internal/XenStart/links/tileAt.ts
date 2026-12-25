/**
 * The link or empty box at a point on the page, looked for in one group. A widget that isn't selected is covered by its own
 * button in edit mode, so the browser's hit test never gets to the boxes in it.
 */
export function tileAt(group: Element, x: number, y: number) {
  const tile = [...group.querySelectorAll<HTMLElement>("[data-link]")].find((box) => {
    const { left, right, top, bottom } = box.getBoundingClientRect();
    return x >= left && x <= right && y >= top && y <= bottom;
  });
  return tile && { link: tile.dataset.link!, slot: Number(tile.dataset.slot) };
}
