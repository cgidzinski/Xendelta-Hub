import { useEffect, useRef, useState, type FormEvent } from "react";
import { Button, InputAdornment, Stack, TextField } from "@mui/material";
import AppsIcon from "@mui/icons-material/Apps";
import DeleteOutlineIcon from "@mui/icons-material/DeleteOutline";
import RefreshIcon from "@mui/icons-material/Refresh";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useSnackbar } from "notistack";
import {
  defaultLinkLabel,
  isSiteIcon,
  parseQuickLinkUrl,
  type BookmarkMetadata,
  type QuickLink,
} from "@shared/xenstart";
import { editLink } from "@shared/xenstartEdit";
import { fullAddress } from "@shared/xenstartSearch";
import { api } from "../../../../config/api";
import { xenstartKeys } from "../../../../hooks/xenstart/keys";
import type { EditXenStart } from "../../../../hooks/xenstart/useXenStartEditor";
import LinkIconImage from "../links/LinkIconImage";
import { siteIcon, siteIconName } from "../links/siteIcons";
import { LiveTextField } from "./fields";
import IconPicker from "./IconPicker";

const BAD_ADDRESS = "Enter a website's address, like example.com.";
const addressInput = { inputMode: "url", maxLength: 2048 } as const;

/** What a website calls itself, and its icon. */
const lookup = (address: string) => ({
  queryKey: xenstartKeys.bookmark(address),
  queryFn: ({ signal }: { signal: AbortSignal }) =>
    api.post<BookmarkMetadata>("/api/xenstart/bookmark", { url: address }, { signal }),
  staleTime: 5 * 60_000,
  retry: false,
});

/** What a link keeps for the icon in the field: an address, or one that ships with the app. Null when it is neither. */
const fullIcon = (text: string) => (isSiteIcon(text) ? text : fullAddress(text));

/** The address of a link's icon, next to how it looks, and a button to choose one that ships with the app. */
function IconField({
  text,
  own,
  site,
  label,
  error,
  disabled,
  onChange,
  onDone,
  onPick,
}: {
  /** An address as typed, or an icon that ships with the app. */
  text: string;
  /** The person chose it. */
  own: boolean;
  site?: string;
  label?: string;
  error: boolean;
  disabled?: boolean;
  onChange: (text: string) => void;
  onDone?: () => void;
  /** An icon that ships with the app was chosen, or "" for the usual one. */
  onPick: (icon: string) => void;
}) {
  const url = fullIcon(text) ?? undefined;
  const shipped = isSiteIcon(text);
  const [broken, setBroken] = useState<string>();
  const [picking, setPicking] = useState(false);
  return (
    <Stack spacing={1}>
      <TextField
        size="small"
        disabled={disabled}
        label="Icon address (optional)"
        value={shipped ? "" : text}
        onChange={(event) => onChange(event.target.value)}
        onBlur={onDone}
        onKeyDown={(event) => event.key === "Enter" && onDone?.()}
        error={error}
        helperText={
          error
            ? "Enter an image's address, like example.com/icon.png."
            : url && broken === url
              ? "That image didn't load, so the usual icon is shown."
              : shipped
                ? `Using the ${siteIconName(text)} icon.`
                : "Leave it empty for the usual icon."
        }
        slotProps={{
          htmlInput: addressInput,
          input: {
            startAdornment: (
              <InputAdornment position="start">
                <LinkIconImage
                  key={`${site} ${url}`}
                  site={site}
                  label={label}
                  url={url}
                  own={own}
                  onBroken={() => setBroken(url)}
                />
              </InputAdornment>
            ),
          },
        }}
      />
      <Button
        startIcon={<AppsIcon />}
        disabled={disabled}
        onClick={() => setPicking(true)}
        sx={{ alignSelf: "flex-start" }}
      >
        Choose icon
      </Button>
      {picking && (
        <IconPicker
          selected={shipped ? text : undefined}
          onClose={() => setPicking(false)}
          onPick={(icon) => {
            onPick(icon);
            setPicking(false);
          }}
        />
      )}
    </Stack>
  );
}

export function AddLink({ onAdd }: { onAdd: (link: Omit<QuickLink, "id" | "slot">) => void }) {
  const client = useQueryClient();
  const [url, setUrl] = useState("");
  const [label, setLabel] = useState<string>();
  const [error, setError] = useState(false);
  /** The icon the person chose, as typed. Without one it is the website's. */
  const [icon, setIcon] = useState<string>();
  const [iconError, setIconError] = useState(false);
  const [adding, setAdding] = useState(false);
  const full = fullAddress(url);
  const parsed = full ? parseQuickLinkUrl(full) : null;
  const address = parsed?.href;
  /** The address, once it has not changed for a moment. */
  const [settled, setSettled] = useState<string>();
  useEffect(() => {
    const timer = window.setTimeout(() => setSettled(address), 450);
    return () => window.clearTimeout(timer);
  }, [address]);
  const site = useQuery({ ...lookup(address ?? ""), enabled: !!address && settled === address }).data;

  const name = label ?? site?.label ?? (parsed ? defaultLinkLabel(parsed) : "");
  const shipped = address && siteIcon(address, name);

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (adding) return;
    if (!parsed || !full) return setError(true);
    const ownIcon = icon?.trim() ? fullIcon(icon) : undefined;
    if (ownIcon === null) return setIconError(true);
    setUrl(full);
    setAdding(true);
    const details = await client.fetchQuery(lookup(parsed.href)).catch(() => undefined);
    onAdd({
      label: label?.trim() || details?.label || defaultLinkLabel(parsed),
      url: full,
      ...(ownIcon ? { iconUrl: ownIcon, ownIcon: true } : { iconUrl: details?.iconUrl }),
    });
  };

  return (
    <Stack component="form" noValidate spacing={2} onSubmit={(event) => void submit(event)}>
      <TextField
        autoFocus
        required
        size="small"
        disabled={adding}
        label="Address"
        placeholder="example.com"
        value={url}
        onChange={(event) => {
          setUrl(event.target.value);
          setError(false);
        }}
        onBlur={() => full && setUrl(full)}
        error={error}
        helperText={error ? BAD_ADDRESS : "XenStart fills in the name and icon."}
        slotProps={{ htmlInput: addressInput }}
      />
      <TextField
        size="small"
        disabled={adding}
        label="Name"
        value={name}
        onChange={(event) => setLabel(event.target.value)}
        slotProps={{ htmlInput: { maxLength: 80 } }}
      />
      <IconField
        text={icon ?? (shipped ? "" : site?.iconUrl) ?? ""}
        own={!!icon?.trim()}
        site={address}
        label={name}
        disabled={adding}
        error={iconError}
        onChange={(text) => {
          setIcon(text);
          setIconError(false);
        }}
        onPick={(picked) => {
          setIcon(picked || undefined);
          setIconError(false);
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
  const { enqueueSnackbar } = useSnackbar();
  /** The address being typed, or looked up, until it is the link's. */
  const [draft, setDraft] = useState<string>();
  const [error, setError] = useState(false);
  const wanted = useRef<string>(undefined);

  const applyUrl = async () => {
    if (draft === undefined) return;
    const url = fullAddress(draft);
    const parsed = url && parseQuickLinkUrl(url);
    if (!parsed) return setError(true);
    if (wanted.current === url) return;
    if (url === link.url) return setDraft(undefined);
    setDraft(url);
    wanted.current = url;
    const details = await client.fetchQuery(lookup(parsed.href)).catch(() => undefined);
    if (wanted.current !== url) return; // Changed again meanwhile.
    wanted.current = undefined;
    // A name the person never chose follows the address. One they did stays.
    const old = parseQuickLinkUrl(link.url);
    const unnamed = !!old && link.label === defaultLinkLabel(old);
    const label = unnamed ? (details?.label ?? defaultLinkLabel(parsed)) : link.label;
    edit((config) =>
      editLink(config, link, {
        label,
        url,
        ...(link.ownIcon ? { iconUrl: link.iconUrl, ownIcon: true } : { iconUrl: details?.iconUrl }),
      }),
    );
    setDraft(undefined);
  };

  const [icon, setIcon] = useState<string>();
  const [iconError, setIconError] = useState(false);
  const applyIcon = (icon?: string) => {
    if (icon === undefined) return;
    const iconUrl = icon.trim() ? fullIcon(icon) : undefined;
    if (iconUrl === null) return setIconError(true);
    if (iconUrl !== link.iconUrl)
      edit((config) => editLink(config, link, { ...link, iconUrl, ownIcon: iconUrl ? true : undefined }));
    setIcon(undefined);
  };

  /** Asks the website again, over whatever name the link has. */
  const [finding, setFinding] = useState(false);
  const readSite = async () => {
    setFinding(true);
    const details = await client.fetchQuery({ ...lookup(link.url), staleTime: 0 }).catch(() => undefined);
    setFinding(false);
    // Every website that could be read comes with an address for its icon.
    if (details?.iconUrl) edit((config) => editLink(config, link, { ...link, ...details, ownIcon: undefined }));
    else enqueueSnackbar("Couldn't read that website. It may not allow it.");
  };

  return (
    <Stack spacing={2}>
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
      <LiveTextField
        label="Name"
        required
        value={link.label}
        maxLength={80}
        onChange={(label) =>
          edit((config) => editLink(config, link, { ...link, label }), { key: `link-label-${link.id}` })
        }
      />
      <IconField
        // The address that was looked up would only confuse next to the icon that ships with the app.
        text={icon ?? (!link.ownIcon && siteIcon(link.url, link.label) ? "" : link.iconUrl) ?? ""}
        own={icon === undefined ? !!link.ownIcon : !!icon.trim()}
        site={link.url}
        label={link.label}
        error={iconError}
        onChange={(text) => {
          setIcon(text);
          setIconError(false);
        }}
        onDone={() => applyIcon(icon)}
        onPick={(picked) => {
          setIconError(false);
          applyIcon(picked);
        }}
      />
      <Button
        startIcon={<RefreshIcon />}
        disabled={finding}
        onClick={() => void readSite()}
        sx={{ alignSelf: "flex-start" }}
      >
        {finding ? "Looking up website…" : "Get name and icon again"}
      </Button>
      <Button color="error" startIcon={<DeleteOutlineIcon />} onClick={onRemove} sx={{ alignSelf: "flex-start" }}>
        Delete link
      </Button>
    </Stack>
  );
}
