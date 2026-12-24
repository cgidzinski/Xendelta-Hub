import { useState } from "react";
import { Box, Button, Drawer, Stack, Tab, Tabs, Typography } from "@mui/material";
import type { WidgetType, XenStartConfig } from "@shared/xenstart";
import type { EditXenStart } from "../../../../hooks/xenstart/useXenStartEditor";
import { PANEL_HEIGHT, PANEL_WIDTH } from "../regionLayout";
import BackgroundSettings from "./BackgroundSettings";
import LayoutSettings, { WidgetOrder } from "./LayoutSettings";
import StyleSettings from "./StyleSettings";
import WidgetSettings from "./WidgetSettings";

export type PanelTab = "widgets" | "layout" | "background" | "style";
const tabLabels: Record<PanelTab, string> = {
  widgets: "Widgets",
  layout: "Layout",
  background: "Background",
  style: "Style",
};

interface Props {
  config: XenStartConfig;
  edit: EditXenStart;
  saving: boolean;
  hasImage: boolean;
  phone: boolean;
  tab: PanelTab;
  onTab: (tab: PanelTab) => void;
  selected?: WidgetType;
  onSelect: (widget?: WidgetType) => void;
  onRemove: (widget: WidgetType) => void;
  onClose: () => void;
}

/** Everything about the page in one place, beside the page so each change can be seen on it. */
export default function CustomizePanel({
  config,
  edit,
  saving,
  hasImage,
  phone,
  tab,
  onTab,
  selected,
  onSelect,
  onRemove,
  onClose,
}: Props) {
  // "Saved" is only news after something was changed.
  const [changed, setChanged] = useState(false);
  if (saving && !changed) setChanged(true);

  return (
    <Drawer
      open
      variant="persistent"
      anchor={phone ? "bottom" : "right"}
      slotProps={{
        paper: {
          component: "aside",
          id: "xenstart-customize",
          "aria-label": "Customize",
          sx: phone ? { height: PANEL_HEIGHT } : { width: PANEL_WIDTH },
        },
      }}
    >
      <Stack direction="row" alignItems="center" sx={{ pl: 2, pr: 1.5, pt: 1.5 }}>
        <Typography component="h2" variant="h6">
          Customize
        </Typography>
        <Typography role="status" variant="body2" color="text.secondary" sx={{ ml: 1.5, flex: 1 }}>
          {saving ? "Saving…" : changed ? "Saved" : ""}
        </Typography>
        <Button onClick={onClose}>Close</Button>
      </Stack>
      <Tabs
        aria-label="Customize"
        value={tab}
        onChange={(_, value: PanelTab) => onTab(value)}
        variant="fullWidth"
        sx={{ flexShrink: 0, borderBottom: "1px solid", borderColor: "divider" }}
      >
        {Object.entries(tabLabels).map(([value, label]) => (
          <Tab
            key={value}
            value={value}
            label={label}
            id={`xenstart-tab-${value}`}
            aria-controls="xenstart-tabpanel"
            sx={{ minWidth: 0, px: 1 }}
          />
        ))}
      </Tabs>
      <Box
        key={tab}
        id="xenstart-tabpanel"
        role="tabpanel"
        aria-labelledby={`xenstart-tab-${tab}`}
        sx={{ p: 2, overflowY: "auto", flex: 1 }}
      >
        {tab === "widgets" && (
          <WidgetSettings config={config} edit={edit} selected={selected} onSelect={onSelect} onRemove={onRemove} />
        )}
        {tab === "layout" &&
          (phone ? <WidgetOrder config={config} edit={edit} /> : <LayoutSettings config={config} edit={edit} />)}
        {tab === "background" && <BackgroundSettings background={config.background} hasImage={hasImage} edit={edit} />}
        {tab === "style" && <StyleSettings config={config} hasImage={hasImage} edit={edit} />}
      </Box>
    </Drawer>
  );
}
