import { useCallback, useState } from "react";
import type { Answers } from "@shared/xenforms/answers";
import { browserStorage, readStored, writeStored } from "../../../../hooks/useLocalStorageState";
import { isAnswers } from "./fillHelpers";

/**
 * The answers being filled in. With a `key` they are kept in this browser too, so a refresh or a closed tab doesn't lose
 * them (useLocalStorageState's guarded storage); without one (the preview, editing a sent response) they live in memory.
 */
export function useFillDraft(key: string | null, initial: Answers = {}) {
  const [answers, setAnswers] = useState<Answers>(() =>
    key ? readStored(browserStorage(), key, isAnswers, initial) : initial,
  );
  const save = useCallback(
    (next: Answers) => {
      setAnswers(next);
      if (key) writeStored(browserStorage(), key, next);
    },
    [key],
  );
  const clear = useCallback(() => {
    setAnswers({});
    if (key) {
      try {
        browserStorage()?.removeItem(key);
      } catch {
        /* storage unavailable */
      }
    }
  }, [key]);
  return { answers, setAnswers: save, clear };
}
