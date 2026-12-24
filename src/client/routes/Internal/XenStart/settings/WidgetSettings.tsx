import { useEffect, useRef, useState } from "react";
import {
  Box,
  Button,
  ButtonBase,
  Collapse,
  Divider,
  IconButton,
  Stack,
  Switch,
  TextField,
  Typography,
} from "@mui/material";
import ArrowDownwardIcon from "@mui/icons-material/ArrowDownward";
import ArrowUpwardIcon from "@mui/icons-material/ArrowUpward";
import ContentCopyOutlinedIcon from "@mui/icons-material/ContentCopyOutlined";
import { WIDGET_REGIONS, WIDGET_TYPES, XENSTART_PATH, type WidgetType, type XenStartConfig } from "@shared/xenstart";
import { nudgedPlace, placeWidget, widgetRegion } from "@shared/xenstartEdit";
import type { EditXenStart } from "../../../../hooks/xenstart/useXenStartEditor";
import { RADIUS } from "../../../../theme";
import { regionNames, WIDGETS } from "../labels";
import { Group, SelectField } from "./fields";
import WidgetOptions from "./WidgetOptions";

interface Props {
  config: XenStartConfig;
  edit: EditXenStart;
  selected?: WidgetType;
  onSelect: (widget?: WidgetType) => void;
  onRemove: (widget: WidgetType) => void;
}

/** Up and down arrows, following the order widgets stack on a phone. */
export function MoveButtons({ widget, config, edit }: { widget: WidgetType } & Pick<Props, "config" | "edit">) {
  return (
    <>
      {([-1, 1] as const).map((step) => {
        const place = nudgedPlace(config.layout, widget, step);
        const Icon = step < 0 ? ArrowUpwardIcon : ArrowDownwardIcon;
        return (
          <IconButton
            key={step}
            aria-label={`Move ${WIDGETS[widget].name} ${step < 0 ? "up" : "down"}`}
            disabled={!place}
            onClick={() => place && edit((latest) => placeWidget(latest, widget, place.region, place.index))}
          >
            <Icon fontSize="small" />
          </IconButton>
        );
      })}
    </>
  );
}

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

export default function WidgetSettings({ config, edit, selected, onSelect, onRemove }: Props) {
  const list = useRef<HTMLDivElement>(null);
  // A widget chosen on the page may be further down the list.
  useEffect(() => {
    if (selected) list.current?.querySelector(`[data-option="${selected}"]`)?.scrollIntoView({ block: "nearest" });
  }, [selected]);

  return (
    <Stack spacing={3}>
      <Stack ref={list} spacing={1}>
        {WIDGET_TYPES.map((widget) => {
          const { name, description, icon: Icon, home } = WIDGETS[widget];
          const region = widgetRegion(config.layout, widget);
          const open = !!region && selected === widget;
          return (
            <Box
              key={widget}
              data-option={widget}
              sx={{ border: "1px solid", borderColor: open ? "primary.main" : "divider", borderRadius: RADIUS.lg }}
            >
              <Stack direction="row" alignItems="center" sx={{ pr: 0.5 }}>
                <ButtonBase
                  disabled={!region}
                  aria-expanded={open}
                  onClick={() => onSelect(open ? undefined : widget)}
                  sx={{
                    flex: 1,
                    minWidth: 0,
                    gap: 1.5,
                    p: 1.25,
                    justifyContent: "flex-start",
                    textAlign: "left",
                    borderRadius: RADIUS.lg,
                    "&:hover": { bgcolor: "action.hover" },
                  }}
                >
                  <Icon fontSize="small" sx={{ color: region ? "primary.main" : "text.secondary" }} />
                  <Box sx={{ minWidth: 0 }}>
                    <Typography variant="body2" fontWeight={500}>
                      {name}
                    </Typography>
                    <Typography variant="caption" color="text.secondary" component="p">
                      {description}
                    </Typography>
                  </Box>
                </ButtonBase>
                <Switch
                  checked={!!region}
                  slotProps={{ input: { "aria-label": `Show ${name}` } }}
                  onChange={(_, on) => {
                    if (!on) return onRemove(widget);
                    edit((latest) => placeWidget(latest, widget, home));
                    onSelect(widget);
                  }}
                />
              </Stack>
              <Collapse in={open} unmountOnExit>
                <Divider />
                <Stack spacing={2} sx={{ p: 1.5, pt: 2 }}>
                  <Stack direction="row" alignItems="center">
                    <SelectField
                      label="Position"
                      value={region ?? home}
                      options={WIDGET_REGIONS}
                      labels={regionNames}
                      onChange={(next) => edit((latest) => placeWidget(latest, widget, next))}
                    />
                    <MoveButtons widget={widget} config={config} edit={edit} />
                  </Stack>
                  <WidgetOptions widget={widget} config={config} edit={edit} />
                </Stack>
              </Collapse>
            </Box>
          );
        })}
      </Stack>
      <HomepageAddress />
    </Stack>
  );
}
