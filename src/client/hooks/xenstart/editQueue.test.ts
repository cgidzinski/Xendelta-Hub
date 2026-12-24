import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { defaultXenStartConfig, type XenStartConfig } from "@shared/xenstart";
import { addLink, moveLink, placeWidget } from "@shared/xenstartEdit";
import { EditQueue, withEdits } from "./editQueue";

const link = (id: string) => ({ id, label: id, url: `https://${id}.example.com` });
const dim = (value: number) => (config: XenStartConfig) => ({
  ...config,
  background: { ...config.background, dim: value },
});

/** A server that keeps one config and refuses a save made from an older one, and the tab talking to it. */
function setup() {
  let server = defaultXenStartConfig();
  let latest: XenStartConfig | undefined = server;
  const errors: string[] = [];
  const save = vi.fn(async (config: XenStartConfig, _background?: File) => {
    if (config.revision !== server.revision) throw Object.assign(new Error("Changed in another tab"), { status: 409 });
    server = { ...config, revision: config.revision + 1 };
    latest = server;
    return server;
  });
  const reload = vi.fn(async () => {
    latest = server;
  });
  const queue = new EditQueue({ latest: () => latest, save, reload, onError: (message) => errors.push(message) });
  return {
    queue,
    save,
    errors,
    shown: () => withEdits(latest!, queue.getEdits()),
    server: () => server,
    otherTab: (change: (config: XenStartConfig) => XenStartConfig) => {
      server = { ...change(server), revision: server.revision + 1 };
    },
  };
}

beforeEach(() => void vi.useFakeTimers());
afterEach(() => void vi.useRealTimers());

describe("XenStart's edit queue", () => {
  it("shows a change at once and saves quick ones together a moment later", async () => {
    const { queue, save, shown, server } = setup();
    queue.push((config) => addLink(config, link("a"), 0));
    queue.push((config) => placeWidget(config, "clock", "top"));
    expect(shown().links.items).toHaveLength(1);
    expect(save).not.toHaveBeenCalled();
    await vi.runAllTimersAsync();
    expect(save).toHaveBeenCalledTimes(1);
    expect(server()).toMatchObject({
      revision: 1,
      layout: { top: ["clock"] },
      links: { items: [{ id: "a", slot: 0 }] },
    });
    expect(shown()).toEqual(server());
  });

  it("keeps one change for a slider that is being dragged", () => {
    const { queue, shown } = setup();
    for (const value of [10, 20, 30]) queue.push(dim(value), { key: "dim" });
    expect(queue.getEdits()).toHaveLength(1);
    expect(shown().background.dim).toBe(30);
  });

  it("sends a change made during a save after it, even with the same key", async () => {
    const { queue, save, server, shown } = setup();
    queue.push(dim(10), { key: "dim" });
    const saving = queue.flush();
    queue.push(dim(20), { key: "dim" });
    expect(shown().background.dim).toBe(20);
    await saving;
    expect(save.mock.calls.map(([config]) => config.background.dim)).toEqual([10, 20]);
    expect(server().background.dim).toBe(20);
  });

  it("applies a change on top of what another tab saved", async () => {
    const { queue, errors, server, otherTab } = setup();
    otherTab((config) => addLink(config, link("theirs"), 0));
    queue.push((config) => addLink(config, link("mine"), 1));
    await queue.flush();
    expect(errors).toEqual([]);
    expect(server().links.items.map(({ id }) => id)).toEqual(["theirs", "mine"]);
  });

  it("drops only the change that no longer fits, and says why", async () => {
    const { queue, errors, server, shown, otherTab } = setup();
    otherTab((config) => addLink(config, link("theirs"), 0));
    queue.push((config) => addLink(config, link("mine"), 0));
    queue.push(dim(5));
    await queue.flush();
    expect(errors).toEqual(["That quick-link spot is no longer available."]);
    expect(server()).toMatchObject({ background: { dim: 5 }, links: { items: [{ id: "theirs" }] } });
    expect(shown()).toEqual(server());
  });

  it("undoes a change the server refuses", async () => {
    const { queue, save, errors, shown } = setup();
    save.mockRejectedValueOnce(new Error("No connection"));
    queue.push(dim(5));
    await queue.flush();
    expect(errors).toEqual(["No connection"]);
    expect(shown()).toEqual(defaultXenStartConfig());
  });

  it("gives up on a page that keeps changing", async () => {
    const { queue, save, errors } = setup();
    save.mockRejectedValue(Object.assign(new Error("Changed in another tab"), { status: 409 }));
    queue.push(dim(5));
    await queue.flush();
    expect(save).toHaveBeenCalledTimes(3);
    expect(errors).toEqual(["Changed in another tab"]);
  });

  it("uploads an image by itself, so removing it right after still removes it", async () => {
    const { queue, save } = setup();
    const file = new File(["x"], "a.png");
    queue.push(dim(5));
    queue.push((config) => config, { background: file });
    queue.push((config) => ({ ...config, background: { ...config.background, imageId: null } }));
    await queue.flush();
    expect(save.mock.calls.map(([, background]) => background)).toEqual([file, undefined]);
  });

  it("doesn't apply a move twice once the saved page is the one shown", async () => {
    const { queue, shown } = setup();
    queue.push((config) => addLink(config, link("a"), 0));
    queue.push((config) => addLink(config, link("b"), 1));
    queue.push((config) => moveLink(config, "a", 1));
    await queue.flush();
    expect(shown().links.items.map(({ id }) => id)).toEqual(["b", "a"]);
  });
});
