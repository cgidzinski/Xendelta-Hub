import { useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  Alert,
  Box,
  Button,
  ButtonBase,
  Checkbox,
  Collapse,
  IconButton,
  InputBase,
  ListItemIcon,
  Menu,
  MenuItem,
  Stack,
  Tooltip,
  Typography,
} from "@mui/material";
import AddIcon from "@mui/icons-material/Add";
import CalendarMonthIcon from "@mui/icons-material/CalendarMonth";
import CloseIcon from "@mui/icons-material/Close";
import ContentCopyIcon from "@mui/icons-material/ContentCopy";
import ExpandMoreIcon from "@mui/icons-material/ExpandMore";
import IosShareIcon from "@mui/icons-material/IosShare";
import MoreVertIcon from "@mui/icons-material/MoreVert";
import OpenInNewIcon from "@mui/icons-material/OpenInNew";
import { addDays, format, parseISO } from "date-fns";
import ReplayIcon from "@mui/icons-material/Replay";
import DeleteOutlineIcon from "@mui/icons-material/DeleteOutline";
import { useSnackbar } from "notistack";
import {
  PLAN_SLOT_LABELS,
  SHOPPING_EXTRAS_LIMIT,
  SHOPPING_EXTRA_MAX,
  extraLine,
  shoppingLineText,
} from "@shared/xenkitchen/shopping";
import PageContainer from "../../../components/ui/PageContainer";
import PageHeader from "../../../components/ui/PageHeader";
import ListSkeleton from "../../../components/ui/ListSkeleton";
import ResponsiveDialog from "../../../components/ui/ResponsiveDialog";
import SectionLabel from "../../../components/ui/SectionLabel";
import ErrorDisplay from "../../../components/ErrorDisplay";
import PeoplePicker from "../../../components/PeoplePicker";
import { useTitle } from "../../../hooks/useTitle";
import { useConfirm } from "../../../components/ui/ConfirmProvider";
import type { SearchedUser } from "../../../hooks/people/usePeople";
import { useKitchenSocket } from "../../../hooks/xenkitchen/useKitchenSocket";
import {
  useAddShoppingExtra,
  usePlan,
  useRemoveShoppingExtra,
  useSendShoppingList,
  useSetShoppingDays,
  useDiscardShoppingList,
  useShoppingList,
  useTickShoppingExtra,
  useTickShoppingLine,
} from "../../../hooks/xenkitchen/usePlan";
import DaysDialog from "./components/DaysDialog";
import { planGroupSx } from "./components/planStyles";
import { DAY, clampDays, countDays, planPath, rangeLabel, today, weekOf } from "./planDays";
import { useMealPlan } from "./useMealPlan";

const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;
const notePath = (id: string) => `/internal/xennote?note=${id}`;

/** One thing on the list: tick it when you have it. `onRemove` is for things added by hand. */
function Row({
  name,
  detail,
  amount,
  got,
  onToggle,
  onRemove,
}: {
  name: string;
  detail?: string;
  amount?: string;
  got: boolean;
  onToggle: () => void;
  onRemove?: () => void;
}) {
  return (
    <Box
      sx={{
        display: "flex",
        alignItems: "center",
        minHeight: got ? 44 : 52,
        pr: onRemove ? 0.5 : 1.5,
        "& + &": { borderTop: 1, borderColor: "divider" },
      }}
    >
      <Box component="label" sx={{ display: "flex", alignItems: "center", flex: 1, minWidth: 0, cursor: "pointer" }}>
        <Checkbox
          checked={got}
          onChange={onToggle}
          slotProps={{ input: { "aria-label": `Got ${name}` } }}
          sx={{ width: 48, height: 44 }}
        />
        <Box sx={{ flex: 1, minWidth: 0 }}>
          <Typography
            noWrap
            sx={got ? { color: "text.disabled", textDecoration: "line-through" } : { color: "text.primary" }}
          >
            {name}
          </Typography>
          {!got && detail && (
            <Typography variant="caption" color="text.secondary" noWrap component="div">
              {detail}
            </Typography>
          )}
        </Box>
        {amount && (
          <Typography sx={{ pl: 1, whiteSpace: "nowrap", color: got ? "text.disabled" : "text.secondary" }}>
            {amount}
          </Typography>
        )}
      </Box>
      {onRemove && (
        <IconButton aria-label={`Remove ${name}`} onClick={onRemove} sx={{ width: 44, height: 44 }}>
          <CloseIcon fontSize="small" />
        </IconButton>
      )}
    </Box>
  );
}

/**
 * A meal plan's shopping list: what the recipes planned in the days picked need. Everyone on the plan shares it and
 * can tick it; for someone who isn't on the plan it can be exported to XenNote.
 */
export default function ShoppingList() {
  useTitle("Shopping list");
  useKitchenSocket();
  const { enqueueSnackbar } = useSnackbar();
  const navigate = useNavigate();
  const { plan, isLoading: plansLoading } = useMealPlan();
  const now = format(today(), DAY);

  const list = useShoppingList(plan?._id, now);
  // The days being shopped for are the plan's, so everyone sees the same list: a week from today until changed.
  const from = list.data?.from ?? now;
  const to = list.data?.to ?? format(addDays(today(), 6), DAY);
  const start = parseISO(from);
  const count = clampDays(countDays(start, parseISO(to)));
  const label = rangeLabel(start, parseISO(to));
  const { data: meals = [] } = usePlan(list.data ? plan?._id : undefined, from, to);
  const setShoppingDays = useSetShoppingDays();
  const discard = useDiscardShoppingList();
  const confirm = useConfirm();
  // Opening this page is what makes the list: until then the plan only has a preview of one. Once per plan per visit,
  // so discarding the list here doesn't make it again.
  const made = useRef<string | null>(null);
  const preview = list.data && !list.data.started ? list.data : null;
  const makeList = setShoppingDays.mutate;
  useEffect(() => {
    if (!plan || !list.data || made.current === plan._id) return;
    // A list that is already there counts as made, so discarding it here leaves it discarded.
    made.current = plan._id;
    if (!preview) return;
    makeList({ planId: plan._id, from: preview.from, to: preview.to });
  }, [plan, list.data, preview, makeList]);
  const tickLine = useTickShoppingLine();
  const addExtra = useAddShoppingExtra();
  const tickExtra = useTickShoppingExtra();
  const removeExtra = useRemoveShoppingExtra();
  const send = useSendShoppingList();

  const [choosing, setChoosing] = useState(false);
  const [showMeals, setShowMeals] = useState(false);
  const [menu, setMenu] = useState<HTMLElement | null>(null);
  const [exporting, setExporting] = useState(false);
  const [share, setShare] = useState<SearchedUser[]>([]);
  const [draft, setDraft] = useState("");
  const back = () => navigate(plan ? planPath(plan._id, format(weekOf(start), DAY)) : "/internal/xenkitchen/plan");

  if (plansLoading || !plan) return <ListSkeleton rows={6} height={52} />;

  const ref = { planId: plan._id };
  const setDays = (next: { from?: Date; days?: number }, fresh = false) => {
    const first = next.from ?? start;
    setShoppingDays.mutate(
      {
        planId: plan._id,
        from: format(first, DAY),
        to: format(addDays(first, (next.days ?? count) - 1), DAY),
        fresh,
      },
      { onError: (e) => enqueueSnackbar((e as Error).message || "Couldn't change the days", { variant: "error" }) },
    );
  };
  /** A new shop: a week from today, with the ticks cleared. */
  const startAgain = () => setDays({ from: today(), days: 7 }, true);
  const failed = (fallback: string) => (e: unknown) =>
    enqueueSnackbar((e as Error).message || fallback, { variant: "error" });
  const lines = list.data?.lines ?? [];
  const extras = list.data?.extras ?? [];
  const have = new Set(list.data?.have ?? []);
  const linesToBuy = lines.filter((l) => !have.has(l.key));
  const extrasToBuy = extras.filter((e) => !e.done);
  const toBuy = linesToBuy.length + extrasToBuy.length;
  const gotLines = lines.filter((l) => have.has(l.key));
  const gotExtras = extras.filter((e) => e.done);
  const got = gotLines.length + gotExtras.length;
  const note = list.data?.note ?? null;
  const amount = (l: { quantity: string; unit: string }) => [l.quantity, l.unit].filter(Boolean).join(" ");

  const discardList = async () => {
    const sure = await confirm({
      title: "Discard this shopping list?",
      message: `The ticks and anything added by hand go, for everyone on “${plan.name}”. The meals stay planned, and you can make a new list any time.`,
      confirmLabel: "Discard list",
    });
    if (!sure) return;
    discard.mutate(plan._id, {
      onSuccess: () => {
        enqueueSnackbar("Shopping list discarded");
        back();
      },
      onError: failed("Couldn't discard the list"),
    });
  };

  const add = () => {
    const text = draft.trim();
    if (!text) return;
    setDraft("");
    addExtra.mutate({ ...ref, text }, { onError: failed("Couldn't add it") });
  };

  const copy = async () => {
    try {
      const text = [...linesToBuy, ...extrasToBuy.map(extraLine)].map(shoppingLineText).join("\n");
      await navigator.clipboard.writeText(text);
      enqueueSnackbar("Copied", { variant: "success" });
    } catch {
      enqueueSnackbar("Couldn't copy the list", { variant: "error" });
    }
  };

  const sendList = () =>
    send.mutate(
      { ...ref, today: now, share: share.map((p) => p._id), title: `Shopping · ${label}` },
      {
        onSuccess: ({ note_id, made }) => {
          setExporting(false);
          if (made) navigate(notePath(note_id));
          else enqueueSnackbar("The note is up to date", { variant: "success" });
        },
        onError: failed("Couldn't export the list"),
      },
    );

  return (
    <PageContainer>
      <PageHeader
        title="Shopping list"
        onBack={back}
        mb={1}
        subtitle={
          plan.members.length > 1
            ? `${plan.name} · shared with ${plan.members.length - 1} ${plan.members.length === 2 ? "other" : "others"}`
            : plan.name
        }
        actions={
          <Tooltip title="More">
            <IconButton
              aria-label="More list actions"
              aria-haspopup="menu"
              onClick={(e) => setMenu(e.currentTarget)}
              sx={{ width: 44, height: 44 }}
            >
              <MoreVertIcon />
            </IconButton>
          </Tooltip>
        }
      />
      <Menu open={!!menu} anchorEl={menu} onClose={() => setMenu(null)}>
        {note ? (
          <MenuItem
            onClick={() => {
              setMenu(null);
              navigate(notePath(note.id));
            }}
          >
            <ListItemIcon>
              <OpenInNewIcon fontSize="small" />
            </ListItemIcon>
            Open the note in XenNote
          </MenuItem>
        ) : (
          <MenuItem
            disabled={toBuy === 0}
            onClick={() => {
              setMenu(null);
              setExporting(true);
            }}
          >
            <ListItemIcon>
              <IosShareIcon fontSize="small" />
            </ListItemIcon>
            Export to XenNote…
          </MenuItem>
        )}
        <MenuItem
          disabled={got === 0}
          onClick={() => {
            setMenu(null);
            startAgain();
          }}
        >
          <ListItemIcon>
            <ReplayIcon fontSize="small" />
          </ListItemIcon>
          Start a new list
        </MenuItem>
        <MenuItem
          onClick={() => {
            setMenu(null);
            void discardList();
          }}
        >
          <ListItemIcon>
            <DeleteOutlineIcon fontSize="small" />
          </ListItemIcon>
          Discard list
        </MenuItem>
        <MenuItem
          disabled={toBuy === 0}
          onClick={() => {
            setMenu(null);
            void copy();
          }}
        >
          <ListItemIcon>
            <ContentCopyIcon fontSize="small" />
          </ListItemIcon>
          Copy as text
        </MenuItem>
      </Menu>

      <Stack direction="row" alignItems="center" sx={{ mb: 1.5, ml: -1 }}>
        <Button
          color="inherit"
          startIcon={<CalendarMonthIcon />}
          endIcon={<ExpandMoreIcon />}
          onClick={() => setChoosing(true)}
          aria-label={`For ${label}, ${plural(count, "day", "days")}. Change the days`}
          sx={{ minHeight: 44, fontWeight: 600, fontSize: 16 }}
        >
          {label}
          <Typography component="span" variant="body2" color="text.secondary" sx={{ ml: 0.75 }}>
            · {plural(count, "day", "days")}
          </Typography>
        </Button>
      </Stack>

      {list.isLoading ? (
        <ListSkeleton rows={6} height={52} />
      ) : list.isError ? (
        <ErrorDisplay error={list.error as Error} onRetry={() => list.refetch()} />
      ) : (
        <>
          {list.data?.passed && (
            <Alert
              severity="info"
              sx={{ mb: 2, alignItems: "center" }}
              action={
                <Button
                  color="inherit"
                  onClick={startAgain}
                  disabled={setShoppingDays.isPending}
                  sx={{ minHeight: 44 }}
                >
                  Start a new list
                </Button>
              }
            >
              These days have passed.
            </Alert>
          )}
          {note && note.changes > 0 && (
            <Alert
              severity="info"
              sx={{ mb: 2, alignItems: "center" }}
              action={
                <Button color="inherit" onClick={sendList} disabled={send.isPending} sx={{ minHeight: 44 }}>
                  Update note
                </Button>
              }
            >
              {plural(note.changes, "change", "changes")} since you exported this to XenNote.
            </Alert>
          )}

          <Box sx={{ ...planGroupSx, mb: 2.5 }}>
            <ButtonBase
              onClick={() => setShowMeals((v) => !v)}
              aria-expanded={showMeals}
              sx={{ width: "100%", minHeight: 48, px: 1.5, justifyContent: "flex-start", borderRadius: 2 }}
            >
              <Typography sx={{ flex: 1, textAlign: "left" }}>
                {meals.length === 0
                  ? "No meals planned in these days"
                  : `${plural(meals.length, "meal", "meals")} in these days`}
              </Typography>
              {meals.length > 0 && (
                <ExpandMoreIcon
                  sx={{
                    color: "text.secondary",
                    transform: showMeals ? "rotate(180deg)" : "none",
                    transition: "transform .2s",
                  }}
                />
              )}
            </ButtonBase>
            <Collapse in={showMeals && meals.length > 0}>
              <Box sx={{ px: 1.5, pb: 1.25 }}>
                {[...new Set(meals.map((m) => m.date))].map((date) => (
                  <Box key={date} sx={{ display: "flex", gap: 1.5, py: 0.5 }}>
                    <Typography variant="body2" color="text.secondary" sx={{ width: 56, flexShrink: 0 }}>
                      {format(parseISO(date), "EEE d")}
                    </Typography>
                    <Box sx={{ minWidth: 0 }}>
                      {meals
                        .filter((m) => m.date === date)
                        .map((m) => (
                          <Typography key={m._id} variant="body2" noWrap>
                            {m.slot && (
                              <Typography component="span" variant="body2" color="text.secondary">
                                {PLAN_SLOT_LABELS[m.slot]} ·{" "}
                              </Typography>
                            )}
                            {m.title}
                          </Typography>
                        ))}
                    </Box>
                  </Box>
                ))}
              </Box>
            </Collapse>
          </Box>

          <SectionLabel sx={{ color: "text.secondary" }}>To buy · {toBuy}</SectionLabel>
          <Box sx={planGroupSx}>
            {linesToBuy.map((l) => (
              <Row
                key={l.key}
                name={l.name}
                detail={l.sources.join(", ")}
                amount={amount(l)}
                got={false}
                onToggle={() =>
                  tickLine.mutate({ ...ref, key: l.key, have: true }, { onError: failed("Couldn't save") })
                }
              />
            ))}
            {extrasToBuy.map((e) => (
              <Row
                key={e._id}
                name={e.text}
                got={false}
                onToggle={() =>
                  tickExtra.mutate({ ...ref, id: e._id, done: true }, { onError: failed("Couldn't save") })
                }
                onRemove={() => removeExtra.mutate({ ...ref, id: e._id }, { onError: failed("Couldn't remove it") })}
              />
            ))}
            {extras.length < SHOPPING_EXTRAS_LIMIT && (
              <Box
                component="form"
                onSubmit={(e) => {
                  e.preventDefault();
                  add();
                }}
                sx={{
                  display: "flex",
                  alignItems: "center",
                  minHeight: 52,
                  "* + &": { borderTop: 1, borderColor: "divider" },
                }}
              >
                <Box sx={{ width: 48, display: "flex", justifyContent: "center", color: "text.secondary" }}>
                  <AddIcon />
                </Box>
                <InputBase
                  value={draft}
                  onChange={(e) => setDraft(e.target.value)}
                  onBlur={add}
                  placeholder="Add item"
                  enterKeyHint="done"
                  inputProps={{ "aria-label": "Add an item to the list", maxLength: SHOPPING_EXTRA_MAX }}
                  sx={{ flex: 1, pr: 1.5 }}
                />
              </Box>
            )}
          </Box>
          <Typography variant="caption" color="text.secondary" component="div" sx={{ mt: 1, px: 0.5 }}>
            {lines.length === 0
              ? "Recipes planned in these days add what they need here."
              : "Tick what you already have or have bought. The same ingredient in the same unit is added together."}
          </Typography>

          {got > 0 && (
            <>
              <SectionLabel sx={{ color: "text.secondary", mt: 2.5 }}>Got it · {got}</SectionLabel>
              <Box sx={planGroupSx}>
                {gotLines.map((l) => (
                  <Row
                    key={l.key}
                    name={l.name}
                    amount={amount(l)}
                    got
                    onToggle={() =>
                      tickLine.mutate({ ...ref, key: l.key, have: false }, { onError: failed("Couldn't save") })
                    }
                  />
                ))}
                {gotExtras.map((e) => (
                  <Row
                    key={e._id}
                    name={e.text}
                    got
                    onToggle={() =>
                      tickExtra.mutate({ ...ref, id: e._id, done: false }, { onError: failed("Couldn't save") })
                    }
                    onRemove={() =>
                      removeExtra.mutate({ ...ref, id: e._id }, { onError: failed("Couldn't remove it") })
                    }
                  />
                ))}
              </Box>
            </>
          )}
        </>
      )}

      <DaysDialog
        open={choosing}
        title="Days to shop for"
        start={start}
        count={count}
        onChange={(next) => setDays(next)}
        onClose={() => setChoosing(false)}
      />
      <ResponsiveDialog
        open={exporting}
        onClose={() => setExporting(false)}
        maxWidth="xs"
        title="Export to XenNote"
        actions={
          <>
            <Button onClick={() => setExporting(false)}>Cancel</Button>
            <Button variant="contained" onClick={sendList} disabled={send.isPending || toBuy === 0}>
              Export {plural(toBuy, "item", "items")}
            </Button>
          </>
        }
      >
        <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
          Makes a checklist note of what is left to buy, for someone who isn’t on “{plan.name}”. Pick who to share the
          note with, or nobody to keep it to yourself.
        </Typography>
        <PeoplePicker value={share} onChange={setShare} />
      </ResponsiveDialog>
    </PageContainer>
  );
}
