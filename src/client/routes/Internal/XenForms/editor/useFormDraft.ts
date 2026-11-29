import { useCallback, useEffect, useRef, useState } from "react";
import { useUpdateXenForm, type XenFormDetail } from "../../../../hooks/xenforms/useXenForms";
import { type FormDraft, draftProblem } from "./formDraft";

// The builder's one piece of state: the form being edited. Every change goes through `change`, and is saved on its own
// a moment after the last edit. While nothing is waiting to save, a change made elsewhere (another tab, a collaborator)
// replaces the draft, so the screen shows what is saved.

export type SaveStatus = "saved" | "saving" | "waiting" | "error" | "unfinished";

const AUTOSAVE_MS = 800;

const fromForm = (form: XenFormDetail): FormDraft => ({
  name: form.name,
  description: form.description,
  content: form.content,
});

/** A fingerprint of what the server holds, to tell our own save coming back from someone else's change. */
const keyOf = (form: XenFormDetail) => JSON.stringify([form.version, form.name, form.description]);

export function useFormDraft(form: XenFormDetail, editable: boolean) {
  const [draft, setDraft] = useState<FormDraft>(() => fromForm(form));
  const [status, setStatus] = useState<SaveStatus>("saved");
  const [problem, setProblem] = useState<string | null>(null);
  const update = useUpdateXenForm(form._id);
  // Bumped on every local edit; a save only marks the draft clean if nothing changed while it was on its way.
  const revision = useRef(0);
  const savedRevision = useRef(0);
  const known = useRef(keyOf(form));
  const saving = useRef(false);

  const dirty = () => revision.current !== savedRevision.current;

  // Someone else changed the form: take their version when we have nothing unsaved.
  useEffect(() => {
    const key = keyOf(form);
    if (key === known.current) return;
    known.current = key;
    if (!dirty() && !saving.current) setDraft(fromForm(form));
  }, [form]);

  const change = useCallback(
    (fn: (d: FormDraft) => FormDraft) => {
      if (!editable) return;
      revision.current += 1;
      setDraft(fn);
      setStatus("waiting");
    },
    [editable],
  );

  const { mutateAsync } = update;
  useEffect(() => {
    if (!dirty() || !editable) return;
    const timer = setTimeout(async () => {
      const issue = draftProblem(draft.content);
      setProblem(issue);
      if (issue) {
        setStatus("unfinished");
        return;
      }
      const sent = revision.current;
      saving.current = true;
      setStatus("saving");
      try {
        const saved = await mutateAsync({ name: draft.name, description: draft.description, content: draft.content });
        known.current = keyOf(saved);
        savedRevision.current = Math.max(savedRevision.current, sent);
        setStatus(dirty() ? "waiting" : "saved");
      } catch {
        setStatus("error");
      } finally {
        saving.current = false;
      }
    }, AUTOSAVE_MS);
    return () => clearTimeout(timer);
  }, [draft, editable, mutateAsync]);

  return { draft, change, status, problem };
}
