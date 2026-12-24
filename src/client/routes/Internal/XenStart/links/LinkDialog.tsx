import { useEffect, useState, type FormEvent } from "react";
import { Button, InputAdornment, Stack, TextField } from "@mui/material";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  defaultLinkLabel,
  fallbackIconUrl,
  parseQuickLinkUrl,
  type BookmarkMetadata,
  type QuickLink,
} from "@shared/xenstart";
import ResponsiveDialog from "../../../../components/ui/ResponsiveDialog";
import { api } from "../../../../config/api";
import { xenstartKeys } from "../../../../hooks/xenstart/keys";
import LinkIconImage from "./LinkIconImage";

interface Props {
  link: QuickLink | null;
  onClose: () => void;
  onSave: (bookmark: BookmarkMetadata & { url: string }) => void;
  onRemove: () => void;
}

export default function LinkDialog({ link, onClose, onSave, onRemove }: Props) {
  const [label, setLabel] = useState<string>();
  const [url, setUrl] = useState(link?.url ?? "");
  const [urlError, setUrlError] = useState(false);
  const [lookup, setLookup] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const parsed = parseQuickLinkUrl(url);
  const changedUrl = url.trim() !== link?.url;
  const client = useQueryClient();
  const options = (address: string) => ({
    queryKey: xenstartKeys.bookmark(address),
    queryFn: ({ signal }: { signal: AbortSignal }) =>
      api.post<BookmarkMetadata>("/api/xenstart/bookmark", { url: address }, { signal }),
    staleTime: 5 * 60_000,
    retry: false,
  });
  const metadata = useQuery({ ...options(lookup), enabled: !!lookup && changedUrl && lookup === parsed?.href });
  const suggestion = changedUrl
    ? ((lookup === parsed?.href ? metadata.data?.label : undefined) ?? (parsed ? defaultLinkLabel(parsed) : undefined))
    : link?.label;
  useEffect(() => {
    if (!changedUrl || !parsed?.href) return;
    const address = parsed.href;
    const timer = window.setTimeout(() => setLookup(address), 450);
    return () => window.clearTimeout(timer);
  }, [changedUrl, parsed?.href]);

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (submitting) return;
    if (!parsed) {
      setUrlError(true);
      return;
    }
    setSubmitting(true);
    try {
      const details = changedUrl ? await client.fetchQuery(options(parsed.href)).catch(() => undefined) : link;
      onSave({
        label: label?.trim() || details?.label || defaultLinkLabel(parsed),
        url: url.trim(),
        iconUrl: details?.iconUrl,
      });
    } finally {
      setSubmitting(false);
    }
  };
  const previewIcon =
    (changedUrl ? (lookup === parsed?.href ? metadata.data?.iconUrl : undefined) : link?.iconUrl) ??
    (parsed ? fallbackIconUrl(parsed) : undefined);

  return (
    <ResponsiveDialog
      open
      maxWidth="xs"
      title={link ? "Edit link" : "Add link"}
      onClose={() => !submitting && onClose()}
      actions={
        <>
          {link && (
            <Button color="error" disabled={submitting} onClick={onRemove} sx={{ mr: "auto" }}>
              Remove link
            </Button>
          )}
          <Button disabled={submitting} onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" form="xenstart-link" variant="contained" disabled={submitting || !url.trim()}>
            {submitting ? "Looking up website…" : "Save link"}
          </Button>
        </>
      }
    >
      <Stack id="xenstart-link" component="form" spacing={2} onSubmit={(event) => void submit(event)} sx={{ pt: 1 }}>
        <TextField
          autoFocus
          required
          disabled={submitting}
          label="Website URL"
          value={url}
          placeholder="https://example.com"
          onChange={(event) => {
            setUrl(event.target.value);
            setUrlError(false);
          }}
          error={urlError}
          helperText={urlError ? "Enter an HTTP or HTTPS website URL." : "XenStart fills in the title and icon."}
          slotProps={{ htmlInput: { inputMode: "url", maxLength: 2048 } }}
        />
        <TextField
          disabled={submitting}
          label="Title"
          value={label ?? suggestion ?? ""}
          onChange={(event) => setLabel(event.target.value)}
          slotProps={{
            htmlInput: { maxLength: 80 },
            input: {
              startAdornment: (
                <InputAdornment position="start">
                  <LinkIconImage key={previewIcon} url={previewIcon} />
                </InputAdornment>
              ),
            },
          }}
        />
      </Stack>
    </ResponsiveDialog>
  );
}
