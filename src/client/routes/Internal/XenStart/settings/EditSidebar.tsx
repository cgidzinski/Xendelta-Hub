import { useEffect, useRef, useState, type ReactNode } from "react";
import { Box, Drawer, IconButton, Stack, Tab, Tabs, Typography } from "@mui/material";
import type { SvgIconComponent } from "@mui/icons-material";
import ArrowBackIcon from "@mui/icons-material/ArrowBack";
import CloseIcon from "@mui/icons-material/Close";
import LinkIcon from "@mui/icons-material/Link";
import type { QuickLink, WidgetType, XenStartConfig } from "@shared/xenstart";
import { findWidget } from "@shared/xenstartEdit";
import type { EditXenStart } from "../../../../hooks/xenstart/useXenStartEditor";
import { WIDGETS } from "../labels";
import type { Selection } from "../selection";
import { SHEET_HEIGHT, SIDEBAR_WIDTH } from "../sidebarSize";
import type { WidgetDrag } from "../widgets/useWidgetDrag";
import AddWidgets from "./AddWidgets";
import { AddLink, EditLink } from "./LinkSettings";
import PageSettings from "./PageSettings";
import WidgetSettings from "./WidgetSettings";

export type SidebarTab = "widgets" | "settings";
const tabLabels: Record<SidebarTab, string> = { widgets: "Widgets", settings: "Settings" };

interface Props {
  config: XenStartConfig;
  edit: EditXenStart;
  hasImage: boolean;
  phone: boolean;
  tab: SidebarTab;
  onTab: (tab: SidebarTab) => void;
  selection?: Selection;
  onSelect: (selection?: Selection) => void;
  /** The selection was made with the keyboard, which should go on in its settings. */
  takeFocus: boolean;
  handleProps: WidgetDrag["handleProps"];
  onAdd: (type: WidgetType) => void;
  onAddLink: (groupId: string, link: Omit<QuickLink, "id">) => void;
  onRemove: (id: string) => void;
  onRemoveLink: (groupId: string, link: QuickLink) => void;
}

/** The settings of one thing on the page, in place of the tabs until it is closed. */
function Details({
  title,
  icon: Icon,
  takeFocus,
  onBack,
  onClose,
  children,
}: {
  title: string;
  icon: SvgIconComponent;
  takeFocus: boolean;
  onBack?: () => void;
  onClose: () => void;
  children: ReactNode;
}) {
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    if (takeFocus) heading.current?.focus();
  }, [takeFocus]);
  return (
    <>
      <Stack
        direction="row"
        alignItems="center"
        spacing={1.25}
        sx={{ flexShrink: 0, minHeight: 56, px: 2, pr: 1, borderBottom: "1px solid", borderColor: "divider" }}
      >
        {onBack && (
          <IconButton edge="start" aria-label="Back to Quick links" onClick={onBack}>
            <ArrowBackIcon fontSize="small" />
          </IconButton>
        )}
        <Icon fontSize="small" color="primary" />
        <Typography ref={heading} tabIndex={-1} component="h2" variant="h6" sx={{ flex: 1, outline: "none" }}>
          {title}
        </Typography>
        <IconButton aria-label="Close these settings" onClick={onClose}>
          <CloseIcon fontSize="small" />
        </IconButton>
      </Stack>
      <Box sx={{ p: 2, overflowY: "auto", flex: 1 }}>{children}</Box>
    </>
  );
}

/**
 * Beside the page while it is edited: what can be added and what applies to the whole page, or the settings of whatever
 * was clicked on the page.
 */
export default function EditSidebar({
  config,
  edit,
  hasImage,
  phone,
  tab,
  onTab,
  selection,
  onSelect,
  takeFocus,
  handleProps,
  onAdd,
  onAddLink,
  onRemove,
  onRemoveLink,
}: Props) {
  const widget = selection && findWidget(config.layout, selection.id)?.widget;
  const links = widget?.type === "links" ? widget : undefined;
  const link = links?.items.find(({ id }) => id === selection?.link);
  /** Every link gets a fresh form. */
  const [linksAdded, setLinksAdded] = useState(0);
  const close = () => onSelect(undefined);
  const back = () => widget && onSelect({ id: widget.id });

  return (
    <Drawer
      open
      variant="persistent"
      anchor={phone ? "bottom" : "right"}
      slotProps={{
        paper: {
          component: "aside",
          "aria-label": widget ? `${WIDGETS[widget.type].name} settings` : "Edit XenStart",
          sx: {
            ...(phone ? { height: SHEET_HEIGHT } : { width: SIDEBAR_WIDTH }),
            ...(widget && {
              [phone ? "borderTop" : "borderLeft"]: "2px solid",
              [phone ? "borderTopColor" : "borderLeftColor"]: "primary.main",
            }),
          },
        },
      }}
    >
      {widget ? (
        links && selection.addingLink ? (
          <Details key="add-link" title="Add link" icon={LinkIcon} takeFocus={false} onBack={back} onClose={close}>
            <AddLink
              key={linksAdded}
              onAdd={(added) => {
                onAddLink(links.id, added);
                setLinksAdded(linksAdded + 1);
              }}
            />
          </Details>
        ) : links && link ? (
          <Details key={link.id} title="Edit link" icon={LinkIcon} takeFocus={takeFocus} onBack={back} onClose={close}>
            <EditLink link={link} edit={edit} onRemove={() => onRemoveLink(links.id, link)} />
          </Details>
        ) : (
          <Details
            key={widget.id}
            title={WIDGETS[widget.type].name}
            icon={WIDGETS[widget.type].icon}
            takeFocus={takeFocus}
            onClose={close}
          >
            <WidgetSettings
              id={widget.id}
              config={config}
              edit={edit}
              onSelect={(id) => onSelect({ id })}
              onAddLink={() => onSelect({ id: widget.id, addingLink: true })}
              onRemove={() => onRemove(widget.id)}
            />
          </Details>
        )
      ) : (
        <>
          <Tabs
            aria-label="Edit XenStart"
            value={tab}
            onChange={(_, value: SidebarTab) => onTab(value)}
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
            {tab === "widgets" ? (
              <AddWidgets layout={config.layout} phone={phone} handleProps={handleProps} onAdd={onAdd} />
            ) : (
              <PageSettings config={config} hasImage={hasImage} phone={phone} edit={edit} />
            )}
          </Box>
        </>
      )}
    </Drawer>
  );
}
