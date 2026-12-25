import { useState } from "react";
import { Button, Divider, Stack, TextField, Typography } from "@mui/material";
import ContentCopyOutlinedIcon from "@mui/icons-material/ContentCopyOutlined";
import { PAGE_SIDES, WIDGET_GAP, XENSTART_PATH, type XenStartConfig } from "@shared/xenstart";
import type { EditXenStart } from "../../../../hooks/xenstart/useXenStartEditor";
import BackgroundSettings from "./BackgroundSettings";
import { Group, SliderField } from "./fields";
import StyleSettings from "./StyleSettings";

function HomepageAddress() {
  const [copied, setCopied] = useState<boolean>();
  const homepage = new URL(XENSTART_PATH, window.location.origin).href;
  const copy = () =>
    navigator.clipboard.writeText(homepage).then(
      () => setCopied(true),
      () => setCopied(false),
    );
  return (
    <Group title="Browser homepage">
      <Typography variant="body2" color="text.secondary">
        Paste this address into your browser’s homepage settings.
      </Typography>
      <TextField
        label="Homepage address"
        fullWidth
        size="small"
        value={homepage}
        slotProps={{ input: { readOnly: true } }}
        onFocus={(event) => event.target.select()}
      />
      <Stack direction="row" alignItems="center" spacing={1.5} useFlexGap flexWrap="wrap">
        <Button variant="outlined" startIcon={<ContentCopyOutlinedIcon />} onClick={() => void copy()}>
          Copy address
        </Button>
        {copied !== undefined && (
          <Typography role="status" variant="body2" color="text.secondary">
            {copied ? "Address copied." : "Select the address to copy it yourself."}
          </Typography>
        )}
      </Stack>
    </Group>
  );
}

interface Props {
  config: XenStartConfig;
  hasImage: boolean;
  phone: boolean;
  edit: EditXenStart;
}

/** What applies to the whole page. A widget's own settings are in WidgetSettings. */
export default function PageSettings({ config, hasImage, phone, edit }: Props) {
  const { spacing } = config;
  const setSpacing = (patch: Partial<XenStartConfig["spacing"]>) =>
    edit((latest) => ({ ...latest, spacing: { ...latest.spacing, ...patch } }), {
      key: `spacing-${Object.keys(patch).join()}`,
    });
  return (
    <Stack spacing={3} divider={<Divider />}>
      <Group title="Background">
        <BackgroundSettings background={config.background} hasImage={hasImage} edit={edit} />
      </Group>
      <StyleSettings config={config} hasImage={hasImage} edit={edit} />
      <Group title="Spacing">
        <SliderField
          label="Between widgets"
          unit="px"
          value={spacing.gap}
          {...WIDGET_GAP}
          onChange={(gap) => setSpacing({ gap })}
        />
        {/* A phone has no width to spare, so its sides stay as they are. */}
        {!phone && (
          <SliderField
            label="Page sides"
            unit="px"
            value={spacing.sides}
            {...PAGE_SIDES}
            onChange={(sides) => setSpacing({ sides })}
          />
        )}
      </Group>
      <HomepageAddress />
    </Stack>
  );
}
