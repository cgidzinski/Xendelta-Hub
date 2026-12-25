import { Button, Divider, IconButton, Stack } from "@mui/material";
import ArrowDownwardIcon from "@mui/icons-material/ArrowDownward";
import ArrowUpwardIcon from "@mui/icons-material/ArrowUpward";
import ContentCopyOutlinedIcon from "@mui/icons-material/ContentCopyOutlined";
import DeleteOutlineIcon from "@mui/icons-material/DeleteOutline";
import ExpandIcon from "@mui/icons-material/Expand";
import { newWidget, WIDGET_REGIONS, type Widget, type XenStartConfig } from "@shared/xenstart";
import { addWidget, copyWidget, endOf, findWidget, moveWidget, nudgedPlace } from "@shared/xenstartEdit";
import type { EditXenStart } from "../../../../hooks/xenstart/useXenStartEditor";
import { regionNames } from "../labels";
import { Group, SelectField } from "./fields";
import WidgetOptions from "./WidgetOptions";

interface Props {
  id: string;
  config: XenStartConfig;
  edit: EditXenStart;
  onSelect: (id: string) => void;
  onAddLink: () => void;
  onRemove: () => void;
}

/** One widget: its own settings, then where it is on the page. */
export default function WidgetSettings({ id, config, edit, onSelect, onAddLink, onRemove }: Props) {
  const found = findWidget(config.layout, id);
  if (!found) return null;
  const { widget, region } = found;

  /** Put another widget right below this one, wherever this one is by the time it is saved. */
  const addBelow = (added: Widget) =>
    edit((latest) => {
      const place = findWidget(latest.layout, id) ?? { region, index: Infinity };
      return addWidget(latest, added, place.region, place.index + 1);
    });

  return (
    <Stack spacing={3} divider={<Divider />}>
      <Stack spacing={2}>
        <WidgetOptions widget={widget} region={region} config={config} edit={edit} onAddLink={onAddLink} />
      </Stack>
      <Group title="Position">
        <Stack direction="row" alignItems="center" spacing={0.5}>
          <SelectField
            label="Area"
            value={region}
            options={WIDGET_REGIONS}
            labels={regionNames}
            onChange={(next) => edit((latest) => moveWidget(latest, id, next, endOf(latest.layout, next)))}
          />
          {([-1, 1] as const).map((step) => {
            const place = nudgedPlace(config.layout, id, step);
            const Icon = step < 0 ? ArrowUpwardIcon : ArrowDownwardIcon;
            return (
              <IconButton
                key={step}
                aria-label={step < 0 ? "Move up" : "Move down"}
                disabled={!place}
                onClick={() => place && edit((latest) => moveWidget(latest, id, place.region, place.index))}
              >
                <Icon fontSize="small" />
              </IconButton>
            );
          })}
        </Stack>
        {widget.type !== "spacer" && (
          <Button
            startIcon={<ExpandIcon />}
            onClick={() => addBelow(newWidget("spacer", crypto.randomUUID()))}
            sx={{ alignSelf: "flex-start" }}
          >
            Add space below
          </Button>
        )}
      </Group>
      <Stack direction="row" spacing={1} useFlexGap flexWrap="wrap">
        <Button
          variant="outlined"
          startIcon={<ContentCopyOutlinedIcon />}
          onClick={() => {
            const copy = copyWidget(widget, () => crypto.randomUUID());
            addBelow(copy);
            onSelect(copy.id);
          }}
        >
          Duplicate
        </Button>
        <Button color="error" startIcon={<DeleteOutlineIcon />} onClick={onRemove}>
          Remove from page
        </Button>
      </Stack>
    </Stack>
  );
}
