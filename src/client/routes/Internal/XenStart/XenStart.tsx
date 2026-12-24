import { lazy, Suspense, useEffect, useMemo, useRef, useState } from "react";
import { Alert, Box, Button, IconButton, ThemeProvider, useMediaQuery, useTheme } from "@mui/material";
import HomeOutlinedIcon from "@mui/icons-material/HomeOutlined";
import TuneIcon from "@mui/icons-material/Tune";
import { useSnackbar } from "notistack";
import { Link, useLocation } from "react-router-dom";
import { defaultXenStartConfig, type QuickLink, type WidgetRegion, type WidgetType } from "@shared/xenstart";
import {
  addLink,
  editLink,
  moveLink,
  placedWidgets,
  placeWidget,
  removeLink,
  removeWidget,
  restoreLink,
  widgetRegion,
} from "@shared/xenstartEdit";
import ListSkeleton from "../../../components/ui/ListSkeleton";
import { useTitle } from "../../../hooks/useTitle";
import { useXenStartEditor } from "../../../hooks/xenstart/useXenStartEditor";
import { rememberRecentApp } from "../../../utils/recentApps";
import BackgroundImage from "./BackgroundImage";
import { WIDGETS } from "./labels";
import LinkDialog from "./links/LinkDialog";
import QuickLinks, { quickLinkColumns } from "./links/QuickLinks";
import { pageSx, pageTheme } from "./pageStyle";
import { PANEL_HEIGHT, PANEL_WIDTH } from "./regionLayout";
import type { PanelTab } from "./settings/CustomizePanel";
import Clock from "./widgets/Clock";
import HubWidgetProvider from "./widgets/HubWidgetProvider";
import SearchWidget from "./widgets/SearchWidget";
import WidgetBoard from "./widgets/WidgetBoard";

const HubWidget = lazy(() => import("./widgets/HubWidget"));
const TodayWidget = lazy(() => import("./widgets/TodayWidget"));
// Most visits are to search or open a link, so what customizing needs is loaded when it is opened.
const CustomizePanel = lazy(() => import("./settings/CustomizePanel"));

const iconSx = {
  bgcolor: "background.paper",
  border: "1px solid",
  borderColor: "divider",
  width: 44,
  height: 44,
} as const;
const defaults = defaultXenStartConfig();

export default function XenStart() {
  useTitle("XenStart");
  const { pathname } = useLocation();
  useEffect(() => rememberRecentApp(pathname), [pathname]);
  const { query, config, edit, saving, image } = useXenStartEditor();
  const { enqueueSnackbar, closeSnackbar } = useSnackbar();
  const baseTheme = useTheme();
  const phone = useMediaQuery(baseTheme.breakpoints.down("md"));
  const [customizing, setCustomizing] = useState(false);
  const [tab, setTab] = useState<PanelTab>("widgets");
  const [selected, setSelected] = useState<WidgetType>();
  const [linkDialog, setLinkDialog] = useState<{ link: QuickLink | null; slot: number } | null>(null);
  const customizeButton = useRef<HTMLButtonElement>(null);

  const { layout, regionStyles, background, style, clock, links } = config ?? defaults;
  const placed = placedWidgets(layout);
  const hasImage = !!(image || background.url || background.imageId);
  // Edits make new objects all the way down only where something changed, so this follows the style alone.
  const theme = useMemo(() => pageTheme(baseTheme, style), [baseTheme, style]);

  const offerUndo = (message: string, undo: () => void) =>
    enqueueSnackbar(message, {
      action: (key) => (
        <Button
          color="inherit"
          size="small"
          onClick={() => {
            closeSnackbar(key);
            undo();
          }}
        >
          Undo
        </Button>
      ),
    });

  const takeOff = (widget: WidgetType) => {
    const region = widgetRegion(layout, widget);
    if (!region) return;
    const index = layout[region].indexOf(widget);
    edit((latest) => removeWidget(latest, widget));
    setSelected((current) => (current === widget ? undefined : current));
    offerUndo(`${WIDGETS[widget].name} removed`, () => edit((latest) => placeWidget(latest, widget, region, index)));
  };

  const renderWidget = (widget: WidgetType, region: WidgetRegion) => {
    const compact = region === "left" || region === "right";
    if (widget === "clock") return <Clock clock={clock} style={style} />;
    if (widget === "search") return <SearchWidget settings={config?.search} inactive={customizing} />;
    if (widget === "links")
      return (
        <Box component="section" aria-label="Quick links">
          {config ? (
            <QuickLinks
              links={links}
              tiles={style.tiles}
              compact={compact}
              editing={customizing}
              onMove={(id, slot) => edit((latest) => moveLink(latest, id, slot))}
              onEdit={(link, slot) => setLinkDialog({ link, slot })}
            />
          ) : (
            <ListSkeleton rows={links.rows} columns={quickLinkColumns(links.columns)} height={78} gap={1} />
          )}
        </Box>
      );
    return (
      <Suspense fallback={widget === "today" ? <ListSkeleton rows={2} height={48} /> : null}>
        {widget === "today" ? <TodayWidget /> : <HubWidget widget={widget} compact={compact} />}
      </Suspense>
    );
  };

  return (
    <Box
      component="main"
      aria-label="XenStart"
      sx={{
        position: "relative",
        isolation: "isolate",
        display: "flex",
        flexDirection: "column",
        minHeight: "100dvh",
        px: { xs: 1.5, sm: 3 },
        pb: 6,
      }}
    >
      {hasImage && <BackgroundImage url={background.url} blob={image} fit={background.fit} dim={background.dim} />}
      <Box
        sx={{
          display: "flex",
          flexDirection: "column",
          flexGrow: 1,
          // Nothing on the page should be behind the panel.
          ...(customizing && { mr: { md: `${PANEL_WIDTH}px` }, mb: { xs: PANEL_HEIGHT, md: 0 } }),
        }}
      >
        <Box sx={{ display: "flex", justifyContent: "space-between", pt: { xs: 1.25, sm: 1.75 } }}>
          <IconButton component={Link} to="/internal" aria-label="Open Hub Home" color="primary" sx={iconSx}>
            <HomeOutlinedIcon fontSize="small" />
          </IconButton>
          <IconButton
            ref={customizeButton}
            onClick={() => setCustomizing(!customizing)}
            disabled={!config}
            aria-label="Customize XenStart"
            aria-expanded={customizing}
            aria-controls={customizing ? "xenstart-customize" : undefined}
            color="primary"
            sx={iconSx}
          >
            <TuneIcon fontSize="small" />
          </IconButton>
        </Box>
        <ThemeProvider theme={theme}>
          <Box
            sx={{
              display: "flex",
              flexDirection: "column",
              flexGrow: 1,
              pt: { xs: 3.25, sm: 6 },
              ...pageSx(baseTheme, style, { image: hasImage, dim: background.dim }),
            }}
          >
            {query.isError && !config ? (
              <Alert
                severity="error"
                sx={{ maxWidth: 800, mx: "auto" }}
                action={<Button onClick={() => void query.refetch()}>Retry</Button>}
              >
                Couldn't load XenStart.
              </Alert>
            ) : (
              <HubWidgetProvider enabled={placed.includes("pinned") || placed.includes("attention")}>
                <WidgetBoard
                  layout={layout}
                  styles={regionStyles}
                  editing={customizing}
                  selected={selected}
                  onSelect={(widget) => {
                    setSelected(widget);
                    setTab("widgets");
                  }}
                  onMove={(widget, region, index) => edit((latest) => placeWidget(latest, widget, region, index))}
                  onRemove={takeOff}
                  renderWidget={renderWidget}
                />
              </HubWidgetProvider>
            )}
          </Box>
        </ThemeProvider>
      </Box>
      {customizing && config && (
        <Suspense fallback={null}>
          <CustomizePanel
            config={config}
            edit={edit}
            saving={saving}
            hasImage={hasImage}
            phone={phone}
            tab={tab}
            onTab={setTab}
            selected={selected}
            onSelect={setSelected}
            onRemove={takeOff}
            onClose={() => {
              setCustomizing(false);
              customizeButton.current?.focus();
            }}
          />
        </Suspense>
      )}
      {linkDialog && (
        <LinkDialog
          link={linkDialog.link}
          onClose={() => setLinkDialog(null)}
          onSave={(bookmark) => {
            const { link: original, slot } = linkDialog;
            const id = original?.id ?? crypto.randomUUID();
            edit((latest) =>
              original ? editLink(latest, original, bookmark) : addLink(latest, { id, ...bookmark }, slot),
            );
            setLinkDialog(null);
          }}
          onRemove={() => {
            const { link, slot } = linkDialog;
            if (!link) return;
            edit((latest) => removeLink(latest, link.id));
            setLinkDialog(null);
            offerUndo(`${link.label} removed`, () => edit((latest) => restoreLink(latest, { ...link, slot })));
          }}
        />
      )}
    </Box>
  );
}
