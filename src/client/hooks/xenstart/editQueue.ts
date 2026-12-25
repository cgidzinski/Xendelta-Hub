import type { XenStartConfig } from "@shared/xenstart";

export type ApplyEdit = (config: XenStartConfig) => XenStartConfig;

export interface EditOptions {
  /** An image to upload with this change. */
  background?: File;
  /** Changes in a row with the same key replace each other: a slider being dragged is one change, not fifty. */
  key?: string;
}

interface Edit extends EditOptions {
  apply: ApplyEdit;
  sending?: boolean;
  /** The revision that holds this change. It is still applied until a config that new is the one on screen. */
  savedAs?: number;
}

interface Deps {
  /** The newest config from the server. */
  latest: () => XenStartConfig | undefined;
  /** Save, and make the answer the `latest` one before resolving. */
  save: (config: XenStartConfig, background?: File) => Promise<XenStartConfig>;
  reload: () => Promise<unknown>;
  onError: (message: string) => void;
}

const MAX_CONFLICTS = 3;
const SAVE_DELAY = 400;
const messageOf = (error: unknown) => (error instanceof Error ? error.message : "Couldn't save XenStart.");

/** What the person should see: the server's config with every change that isn't in it yet. */
export function withEdits(config: XenStartConfig, edits: readonly Edit[]): XenStartConfig {
  return edits.reduce((current, { apply, savedAs }) => {
    if (savedAs !== undefined && savedAs <= config.revision) return current;
    try {
      return apply(current);
    } catch {
      return current; // It no longer fits; saving it reports why.
    }
  }, config);
}

/**
 * Saves changes in the order they were made, one request at a time, and shows them before they are saved. When another
 * tab saved first, the changes are applied on top of what it saved and sent again. One that can't be saved is undone and
 * the reason reported.
 */
export class EditQueue {
  private edits: readonly Edit[] = [];
  private listeners = new Set<() => void>();
  private timer?: ReturnType<typeof setTimeout>;
  private running?: Promise<void>;

  constructor(private readonly deps: Deps) {}

  subscribe = (listener: () => void) => {
    this.listeners.add(listener);
    return () => void this.listeners.delete(listener);
  };
  getEdits = () => this.edits;

  push(apply: ApplyEdit, options: EditOptions = {}) {
    const revision = this.deps.latest()?.revision ?? 0;
    const edits = this.edits.filter(({ savedAs }) => savedAs === undefined || savedAs > revision);
    const last = edits.at(-1);
    if (options.key && last?.key === options.key && !last.sending && last.savedAs === undefined) edits.pop();
    this.set([...edits, { apply, ...options }]);
    clearTimeout(this.timer);
    this.timer = setTimeout(() => void this.flush(), SAVE_DELAY);
  }

  /** Save what is waiting now, without the pause that groups quick changes. */
  flush = (): Promise<void> => {
    clearTimeout(this.timer);
    this.running ??= this.run().finally(() => (this.running = undefined));
    return this.running;
  };

  private set(edits: readonly Edit[]) {
    this.edits = edits;
    this.listeners.forEach((listener) => listener());
  }

  private async run() {
    let conflicts = 0;
    for (;;) {
      const latest = this.deps.latest();
      const waiting = this.edits.filter(({ savedAs }) => savedAs === undefined);
      if (!latest || !waiting.length) return;
      // One upload per request, and nothing made after it: a later "remove image" has to win.
      const upload = waiting.findIndex(({ background }) => background);
      const batch = new Set(upload < 0 ? waiting : waiting.slice(0, upload + 1));

      let next = latest;
      for (const edit of [...batch]) {
        try {
          next = edit.apply(next);
          edit.sending = true;
        } catch (error) {
          batch.delete(edit);
          this.drop(new Set([edit]), messageOf(error));
        }
      }
      if (!batch.size) continue;

      try {
        const saved = await this.deps.save(next, [...batch].find(({ background }) => background)?.background);
        conflicts = 0;
        this.set(this.edits.map((edit) => (batch.has(edit) ? { ...edit, savedAs: saved.revision } : edit)));
      } catch (error) {
        if ((error as { status?: number }).status === 409 && ++conflicts < MAX_CONFLICTS) {
          try {
            await this.deps.reload();
            continue;
          } catch {
            // Report the conflict below.
          }
        }
        this.drop(batch, messageOf(error));
      }
    }
  }

  private drop(edits: Set<Edit>, message: string) {
    this.set(this.edits.filter((edit) => !edits.has(edit)));
    this.deps.onError(message);
  }
}
