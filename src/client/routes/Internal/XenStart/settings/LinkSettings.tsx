import { useEffect, useRef, useState, type FormEvent } from "react";
import { Button, InputAdornment, Stack, TextField } from "@mui/material";
import DeleteOutlineIcon from "@mui/icons-material/DeleteOutline";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  defaultLinkLabel,
  fallbackIconUrl,
  parseQuickLinkUrl,
  type BookmarkMetadata,
  type QuickLink,
} from "@shared/xenstart";
import { editLink } from "@shared/xenstartEdit";
import { api } from "../../../../config/api";
import { xenstartKeys } from "../../../../hooks/xenstart/keys";
import type { EditXenStart } from "../../../../hooks/xenstart/useXenStartEditor";
import LinkIconImage from "../links/LinkIconImage";
import { LiveTextField } from "./fields";

const BAD_ADDRESS = "Enter an HTTP or HTTPS website URL.";
const addressInput = { inputMode: "url", maxLength: 2048 } as const;

/** What a website calls itself, and its icon. */
const lookup = (address: string) => ({
  queryKey: xenstartKeys.bookmark(address),
  queryFn: ({ signal }: { signal: AbortSignal }) =>
    api.post<BookmarkMetadata>("/api/xenstart/bookmark", { url: address }, { signal }),
  staleTime: 5 * 60_000,
  retry: false,
});

export function AddLink({ onAdd }: { onAdd: (link: Omit<QuickLink, "id" | "slot">) => void }) {
  const client = useQueryClient();
  const [url, setUrl] = useState("");
  const [label, setLabel] = useState<string>();
  const [error, setError] = useState(false);
  const [adding, setAdding] = useState(false);
  const parsed = parseQuickLinkUrl(url);
  const address = parsed?.href;
  /** The address, once it has not changed for a moment. */
  const [settled, setSettled] = useState<string>();
  useEffect(() => {
    const timer = window.setTimeout(() => setSettled(address), 450);
    return () => window.clearTimeout(timer);
  }, [address]);
  const site = useQuery({ ...lookup(address ?? ""), enabled: !!address && settled === address }).data;

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (adding) return;
    if (!parsed) return setError(true);
    setAdding(true);
    const details = await client.fetchQuery(lookup(parsed.href)).catch(() => undefined);
    onAdd({
      label: label?.trim() || details?.label || defaultLinkLabel(parsed),
      url: url.trim(),
      iconUrl: details?.iconUrl,
    });
  };
  const icon = site?.iconUrl ?? (parsed ? fallbackIconUrl(parsed) : undefined);

  return (
    <Stack component="form" noValidate spacing={2} onSubmit={(event) => void submit(event)}>
      <TextField
        autoFocus
        required
        size="small"
        disabled={adding}
        label="Address"
        placeholder="https://example.com"
        value={url}
        onChange={(event) => {
          setUrl(event.target.value);
          setError(false);
        }}
        error={error}
        helperText={error ? BAD_ADDRESS : "XenStart fills in the name and icon."}
        slotProps={{ htmlInput: addressInput }}
      />
      <TextField
        size="small"
        disabled={adding}
        label="Name"
        value={label ?? site?.label ?? (parsed ? defaultLinkLabel(parsed) : "")}
        onChange={(event) => setLabel(event.target.value)}
        slotProps={{
          htmlInput: { maxLength: 80 },
          input: {
            startAdornment: (
              <InputAdornment position="start">
                <LinkIconImage key={icon} url={icon} />
              </InputAdornment>
            ),
          },
        }}
      />
      <Button type="submit" variant="contained" disabled={adding || !url.trim()} sx={{ alignSelf: "flex-start" }}>
        {adding ? "Looking up website…" : "Add link"}
      </Button>
    </Stack>
  );
}

interface EditProps {
  link: QuickLink;
  edit: EditXenStart;
  onRemove: () => void;
}

export function EditLink({ link, edit, onRemove }: EditProps) {
  const client = useQueryClient();
  /** The address being typed, or looked up, until it is the link's. */
  const [draft, setDraft] = useState<string>();
  const [error, setError] = useState(false);
  const wanted = useRef<string>(undefined);

  const applyUrl = async () => {
    const url = draft?.trim();
    if (url === undefined || wanted.current === url) return;
    if (url === link.url) return setDraft(undefined);
    const parsed = parseQuickLinkUrl(url);
    if (!parsed) return setError(true);
    wanted.current = url;
    const details = await client.fetchQuery(lookup(parsed.href)).catch(() => undefined);
    if (wanted.current !== url) return; // Changed again meanwhile.
    wanted.current = undefined;
    // A name the person never chose follows the address. One they did stays.
    const old = parseQuickLinkUrl(link.url);
    const unnamed = !!old && link.label === defaultLinkLabel(old);
    const label = unnamed ? (details?.label ?? defaultLinkLabel(parsed)) : link.label;
    edit((config) => editLink(config, link, { label, url, iconUrl: details?.iconUrl }));
    setDraft(undefined);
  };

  return (
    <Stack spacing={2}>
      <LiveTextField
        label="Name"
        required
        value={link.label}
        maxLength={80}
        onChange={(label) =>
          edit((config) => editLink(config, link, { ...link, label }), { key: `link-label-${link.id}` })
        }
      />
      <TextField
        size="small"
        label="Address"
        value={draft ?? link.url}
        onChange={(event) => {
          setDraft(event.target.value);
          setError(false);
          wanted.current = undefined;
        }}
        onBlur={() => void applyUrl()}
        onKeyDown={(event) => event.key === "Enter" && void applyUrl()}
        error={error}
        helperText={error ? BAD_ADDRESS : undefined}
        slotProps={{ htmlInput: addressInput }}
      />
      <Button color="error" startIcon={<DeleteOutlineIcon />} onClick={onRemove} sx={{ alignSelf: "flex-start" }}>
        Remove link
      </Button>
    </Stack>
  );
}
