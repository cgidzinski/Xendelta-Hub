import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Alert,
  Box,
  Button,
  IconButton,
  Stack,
  ThemeProvider,
  Typography,
  useMediaQuery,
  useTheme,
} from "@mui/material";
import EditOutlinedIcon from "@mui/icons-material/EditOutlined";
import HomeOutlinedIcon from "@mui/icons-material/HomeOutlined";
import { useSnackbar } from "notistack";
import { Link, useLocation } from "react-router-dom";
import {
  emptySlots,
  defaultXenStartConfig,
  newWidget,
  type QuickLink,
  type Widget,
  type WidgetRegion,
  type WidgetType,
} from "@shared/xenstart";
import { findEngine } from "@shared/xenstartSearch";
import {
  addLink,
  addWidget,
  editWidget,
  endOf,
  findWidget,
  moveLink,
  moveWidget,
  placedWidgets,
  removeLink,
  removeWidget,
} from "@shared/xenstartEdit";
import ListSkeleton from "../../../components/ui/ListSkeleton";
import { useTitle } from "../../../hooks/useTitle";
import { useXenStartEditor } from "../../../hooks/xenstart/useXenStartEditor";
import { rememberRecentApp } from "../../../utils/recentApps";
import BackgroundImage from "./BackgroundImage";
import { WIDGETS } from "./labels";
import QuickLinks from "./links/QuickLinks";
import { pageSx, pageTheme } from "./pageStyle";
import { useConfirm } from "../../../components/ui/ConfirmProvider";
import type { Selection } from "./selection";
import type { SidebarTab } from "./settings/EditSidebar";
import { SHEET_HEIGHT, SIDEBAR_WIDTH } from "./sidebarSize";
import Clock from "./widgets/Clock";
import HubWidgetProvider from "./widgets/HubWidgetProvider";
import SearchWidget from "./widgets/SearchWidget";
import { useWidgetDrag, type Place } from "./widgets/useWidgetDrag";
import WidgetBoard from "./widgets/WidgetBoard";

const HubWidget = lazy(() => import("./widgets/HubWidget"));
const TodayWidget = lazy(() => import("./widgets/TodayWidget"));
// Most visits are to search or open a link, so what editing needs is loaded when it starts.
const EditSidebar = lazy(() => import("./settings/EditSidebar"));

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
  const confirm = useConfirm();
  const baseTheme = useTheme();
  const phone = useMediaQuery(baseTheme.breakpoints.down("md"));
  const [editing, setEditing] = useState(false);
  const [tab, setTab] = useState<SidebarTab>("widgets");
  const [selection, setSelection] = useState<Selection>();
  const [takeFocus, setTakeFocus] = useState(false);
  const [added, setAdded] = useState<string>();
  const [receiving, setReceiving] = useState<string>();
  // Done and the pencil take each other's place, and the keyboard goes along.
  const editButton = useRef<HTMLButtonElement>(null);
  const wasEditing = useRef(false);
  useEffect(() => {
    if (wasEditing.current && !editing) editButton.current?.focus();
    wasEditing.current = editing;
  }, [editing]);
  // "Saved" is only news after something was changed.
  const [changed, setChanged] = useState(false);
  if (saving && !changed) setChanged(true);

  const { layout, engines, spacing, background, style } = config ?? defaults;
  const placed = placedWidgets(layout);
  const firstSearch = placed.find(({ type }) => type === "search")?.id;
  const hasImage = !!(image || background.url || background.imageId);
  // Edits make new objects all the way down only where something changed, so this follows the style alone.
  const theme = useMemo(() => pageTheme(baseTheme, style), [baseTheme, style]);

  const select = (next?: Selection, byKeyboard = false) => {
    setSelection(next);
    setTakeFocus(byKeyboard);
  };
  /** Back to the tabs. The keyboard goes on from the widget whose settings were open. */
  const deselect = useCallback(() => {
    const widget = selection && document.querySelector<HTMLElement>(`[data-edit="${selection.id}"]`);
    if (document.activeElement?.closest("aside")) widget?.focus({ preventScroll: true });
    setSelection(undefined);
  }, [selection]);
  useEffect(() => {
    if (!selection) return;
    // Menus and dialogs keep their Escape to themselves.
    const close = (event: KeyboardEvent) => event.key === "Escape" && !event.defaultPrevented && deselect();
    document.addEventListener("keydown", close);
    return () => document.removeEventListener("keydown", close);
  }, [selection, deselect]);

  const startEditing = () => {
    setEditing(true);
    setAdded(undefined);
    setChanged(false);
    select();
  };

  const add = (type: WidgetType, place?: Place) => {
    const widget = newWidget(type, crypto.randomUUID());
    const { home } = WIDGETS[type];
    edit((latest) =>
      place
        ? addWidget(latest, widget, place.region, place.index)
        : addWidget(latest, widget, home, endOf(latest.layout, home)),
    );
    setAdded(widget.id);
  };
  const drag = useWidgetDrag({
    onAdd: add,
    onMove: (id, { region, index }) => edit((latest) => moveWidget(latest, id, region, index)),
  });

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
  const takeOff = async (id: string) => {
    const found = findWidget(layout, id);
    if (!found) return;
    const { widget, region, index } = found;
    const { name } = WIDGETS[widget.type];
    const links = widget.type === "links" ? widget.items.length : 0;
    const message = links
      ? `This deletes the widget and the ${links === 1 ? "link" : `${links} links`} in it.`
      : "This deletes the widget and its settings.";
    if (!(await confirm({ title: `Delete ${name}?`, message }))) return;
    edit((latest) => removeWidget(latest, id));
    if (selection?.id === id) select();
    offerUndo(`${name} deleted`, () => edit((latest) => addWidget(latest, widget, region, index)));
  };
  const takeOffLink = async (groupId: string, link: QuickLink) => {
    if (!(await confirm({ title: `Delete ${link.label}?`, message: "This deletes the link. Its box stays empty." })))
      return;
    edit((latest) => removeLink(latest, link.id));
    select({ id: groupId });
    offerUndo(`${link.label} deleted`, () => edit((latest) => addLink(latest, groupId, link, link.slot)));
  };

  const renderWidget = (widget: Widget, region: WidgetRegion) => {
    const compact = region === "left" || region === "right";
    switch (widget.type) {
      case "spacer":
        return null;
      case "clock":
        return <Clock clock={widget} text={style.text} />;
      case "search":
        return (
          <SearchWidget
            engine={config && findEngine(engines, widget.engine)}
            newTab={widget.newTab}
            width={widget.wide ? undefined : widget.width}
            first={widget.id === firstSearch}
            inactive={editing}
          />
        );
      case "links":
        return (
          <Box component="section" aria-label={widget.title || "Quick links"}>
            {config ? (
              <QuickLinks
                group={widget}
                editing={editing && selection?.id === widget.id}
                customizing={editing}
                adding={selection?.id === widget.id ? selection.addingLink : undefined}
                selected={selection?.link}
                onAdd={(slot) => select({ id: widget.id, addingLink: slot })}
                onEdit={(link, byKeyboard) => select({ id: widget.id, link: link.id }, byKeyboard)}
                onDelete={(link) => void takeOffLink(widget.id, link)}
                onMove={(id, groupId, slot) => {
                  edit((latest) => moveLink(latest, id, groupId, slot));
                  // Its settings would be looked for in the group it left.
                  if (groupId !== widget.id && selection?.link === id) select({ id: widget.id });
                }}
                onReceiver={setReceiving}
              />
            ) : (
              <ListSkeleton rows={6} columns={{ xs: 3, md: 6 }} height={88} gap={1} />
            )}
          </Box>
        );
      case "today":
        return (
          <Suspense fallback={<ListSkeleton rows={2} height={48} />}>
            <TodayWidget title={widget.title} />
          </Suspense>
        );
      default:
        return (
          <Suspense fallback={null}>
            <HubWidget widget={widget} compact={compact} />
          </Suspense>
        );
    }
  };

  const selected = selection && findWidget(layout, selection.id)?.widget;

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
      }}
    >
      {hasImage && <BackgroundImage url={background.url} blob={image} fit={background.fit} dim={background.dim} />}
      <Box
        onClick={(event) => {
          if (selection && !(event.target as HTMLElement).closest("[data-widget], button, a")) deselect();
        }}
        sx={{
          display: "flex",
          flexDirection: "column",
          flexGrow: 1,
          pb: 6,
          // Nothing on the page should be behind the sidebar.
          ...(editing && { mr: { md: `${SIDEBAR_WIDTH}px` }, mb: { xs: SHEET_HEIGHT, md: 0 } }),
        }}
      >
        <Stack
          direction="row"
          alignItems="center"
          justifyContent="space-between"
          spacing={1.5}
          sx={{
            px: { xs: 1.5, sm: 3 },
            pt: { xs: 1.25, sm: 1.75 },
            // Done stays in reach on a page that scrolls.
            ...(editing && { position: "sticky", top: 0, zIndex: 2, pb: 1, bgcolor: "background.default" }),
          }}
        >
          <IconButton component={Link} to="/internal" aria-label="Open Hub Home" color="primary" sx={iconSx}>
            <HomeOutlinedIcon fontSize="small" />
          </IconButton>
          {editing ? (
            <>
              <Box sx={{ textAlign: "center" }}>
                <Typography variant="body2">
                  {selected?.type === "links"
                    ? "Click a link to change it, or drag it to move it."
                    : "Click a widget to change it, or drag it to move it."}
                </Typography>
                <Typography role="status" variant="caption" color="text.secondary" component="p">
                  {saving ? "Saving…" : changed ? "Saved" : "Changes save by themselves."}
                </Typography>
              </Box>
              <Button
                variant="contained"
                onClick={() => {
                  setEditing(false);
                  setSelection(undefined);
                }}
                sx={{ height: 44 }}
              >
                Done
              </Button>
            </>
          ) : (
            <IconButton
              ref={editButton}
              onClick={startEditing}
              disabled={!config}
              aria-label="Edit XenStart"
              color="primary"
              sx={iconSx}
            >
              <EditOutlinedIcon fontSize="small" />
            </IconButton>
          )}
        </Stack>
        <ThemeProvider theme={theme}>
          <Box
            sx={{
              display: "flex",
              flexDirection: "column",
              flexGrow: 1,
              pt: editing ? 1 : { xs: 3.25, sm: 4 },
              px: { xs: 1.5, sm: 3, md: `${spacing.sides}px` },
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
              <HubWidgetProvider enabled={placed.some(({ type }) => type === "pinned" || type === "attention")}>
                <WidgetBoard
                  layout={layout}
                  spacing={spacing}
                  editing={editing}
                  selected={selected?.id}
                  added={added}
                  receiving={receiving}
                  drag={drag}
                  onSelect={(id, byKeyboard, emptySlot) => select({ id, addingLink: emptySlot }, byKeyboard)}
                  onDelete={(id) => void takeOff(id)}
                  onResize={(spacer, height) =>
                    edit((latest) => editWidget(latest, spacer, { height }), { key: `${spacer.id}-height` })
                  }
                  renderWidget={renderWidget}
                />
              </HubWidgetProvider>
            )}
          </Box>
        </ThemeProvider>
      </Box>
      {editing && config && (
        <Suspense fallback={null}>
          <EditSidebar
            config={config}
            edit={edit}
            hasImage={hasImage}
            phone={phone}
            tab={tab}
            onTab={setTab}
            selection={selection}
            onSelect={(next) => (next ? select(next) : deselect())}
            takeFocus={takeFocus}
            handleProps={drag.handleProps}
            onAdd={add}
            onAddLink={(groupId, link) => {
              const id = crypto.randomUUID();
              const slot = selection?.addingLink;
              edit((latest) => addLink(latest, groupId, { id, ...link }, slot));
              // On to the next empty box, until the group is full.
              const group = findWidget(layout, groupId)?.widget;
              const empty = group?.type === "links" ? emptySlots(group).filter((other) => other !== slot) : [];
              select({ id: groupId, addingLink: empty.find((other) => other > (slot ?? 0)) ?? empty[0] });
            }}
            onRemove={(id) => void takeOff(id)}
            onRemoveLink={(groupId, link) => void takeOffLink(groupId, link)}
          />
        </Suspense>
      )}
    </Box>
  );
}
