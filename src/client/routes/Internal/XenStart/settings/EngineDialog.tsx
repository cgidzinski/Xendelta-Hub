import { useState, type FormEvent } from "react";
import { Alert, Button, Stack, TextField, Typography } from "@mui/material";
import {
  engineProblem,
  engineUrl,
  isEngineUrl,
  MAX_ENGINE_NAME,
  MAX_ENGINE_URL,
  MAX_KEYWORD,
  type SearchEngine,
} from "@shared/xenstartSearch";
import ResponsiveDialog from "../../../../components/ui/ResponsiveDialog";

interface Props {
  engine: SearchEngine | null;
  /** The person's other engines, which need different names and keywords. */
  others: SearchEngine[];
  onClose: () => void;
  onSave: (engine: SearchEngine) => void;
}

export default function EngineDialog({ engine, others, onClose, onSave }: Props) {
  const [draft, setDraft] = useState({
    name: engine?.name ?? "",
    url: engine?.url ?? "",
    keyword: engine?.keyword ?? "",
  });
  const [problem, setProblem] = useState<string | null>(null);
  const change = (patch: Partial<typeof draft>) => {
    setDraft({ ...draft, ...patch });
    setProblem(null);
  };
  const url = draft.url.trim();

  const submit = (event: FormEvent) => {
    event.preventDefault();
    const next: SearchEngine = { id: engine?.id ?? crypto.randomUUID(), name: draft.name.trim(), url };
    const keyword = draft.keyword.trim();
    if (keyword) next.keyword = keyword;
    const found = engineProblem(next, others);
    if (found) setProblem(found);
    else onSave(next);
  };

  return (
    <ResponsiveDialog
      open
      maxWidth="xs"
      title={engine ? "Edit search engine" : "Add search engine"}
      onClose={onClose}
      actions={
        <>
          <Button onClick={onClose}>Cancel</Button>
          <Button type="submit" form="xenstart-engine" variant="contained">
            Save
          </Button>
        </>
      }
    >
      <Stack id="xenstart-engine" component="form" noValidate spacing={2} onSubmit={submit} sx={{ pt: 1 }}>
        {problem && <Alert severity="error">{problem}</Alert>}
        <TextField
          autoFocus
          required
          label="Name"
          value={draft.name}
          onChange={(event) => change({ name: event.target.value })}
          slotProps={{ htmlInput: { maxLength: MAX_ENGINE_NAME } }}
        />
        <TextField
          required
          label="Search address"
          placeholder="https://example.com/search?q=%s"
          value={draft.url}
          onChange={(event) => change({ url: event.target.value })}
          helperText="Search for something on the site, copy the address, and put %s where your words are."
          slotProps={{ htmlInput: { inputMode: "url", maxLength: MAX_ENGINE_URL } }}
        />
        <TextField
          label="Keyword (optional)"
          value={draft.keyword}
          onChange={(event) => change({ keyword: event.target.value })}
          helperText={`Type ${draft.keyword.trim() || "it"} before a search to use this engine for it.`}
          slotProps={{ htmlInput: { maxLength: MAX_KEYWORD, autoCapitalize: "none" } }}
        />
        {isEngineUrl(url) && (
          <Typography variant="body2" color="text.secondary" sx={{ overflowWrap: "anywhere" }}>
            Searching for “blue cats” opens {engineUrl({ url }, "blue cats")}
          </Typography>
        )}
      </Stack>
    </ResponsiveDialog>
  );
}
