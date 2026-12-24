import { useState } from "react";
import { Link as RouterLink, useNavigate } from "react-router-dom";
import {
  Box,
  Button,
  Card,
  Chip,
  Divider,
  IconButton,
  Link,
  ListItemIcon,
  ListSubheader,
  Menu,
  MenuItem,
  Popover,
  Stack,
  TextField,
  Tooltip,
  Typography,
} from "@mui/material";
import AddIcon from "@mui/icons-material/Add";
import CheckIcon from "@mui/icons-material/Check";
import ChevronLeftIcon from "@mui/icons-material/ChevronLeft";
import ChevronRightIcon from "@mui/icons-material/ChevronRight";
import ContentCopyIcon from "@mui/icons-material/ContentCopy";
import DeleteOutlineIcon from "@mui/icons-material/DeleteOutline";
import EastIcon from "@mui/icons-material/East";
import MoreVertIcon from "@mui/icons-material/MoreVert";
import NotesIcon from "@mui/icons-material/Notes";
import RemoveIcon from "@mui/icons-material/Remove";
import RestaurantIcon from "@mui/icons-material/Restaurant";
import ShoppingCartOutlinedIcon from "@mui/icons-material/ShoppingCartOutlined";
import TodayIcon from "@mui/icons-material/Today";
import ExpandMoreIcon from "@mui/icons-material/ExpandMore";
import { addDays, format, isSameDay } from "date-fns";
import { closeSnackbar, useSnackbar } from "notistack";
import { PLAN_SLOTS, PLAN_SLOT_LABELS } from "@shared/xenkitchen/shopping";
import PageContainer from "../../../components/ui/PageContainer";
import PageHeader from "../../../components/ui/PageHeader";
import EmptyState from "../../../components/ui/EmptyState";
import ListSkeleton from "../../../components/ui/ListSkeleton";
import ErrorDisplay from "../../../components/ErrorDisplay";
import { useTitle } from "../../../hooks/useTitle";
import { canEditBook } from "../../../hooks/xenkitchen/useKitchen";
import { useKitchenSocket } from "../../../hooks/xenkitchen/useKitchenSocket";
import {
  useAddPlanEntry,
  useCopyPlanDays,
  usePlan,
  useRemovePlanEntry,
  useShoppingList,
  useUpdatePlanEntry,
  type PlanEntry,
} from "../../../hooks/xenkitchen/usePlan";
import AddMealDialog from "./components/AddMealDialog";
import { bottomBarSx, mealTileSx } from "./components/planStyles";
import { TimersButton } from "./timers/TimerButtons";
import DaysDialog from "./components/DaysDialog";
import ResponsiveDialog from "../../../components/ui/ResponsiveDialog";
import SectionLabel from "../../../components/ui/SectionLabel";
import { DAY, dayFromParam, rangeLabel, shoppingPath, today } from "./planDays";
import { usePlanBook } from "./usePlanBook";

const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

/** A meal on a day: what it is, how many it's for, and a menu to move, repeat or remove it. */
function MealRow({
  entry,
  canEdit,
  bookId,
  days,
}: {
  entry: PlanEntry;
  canEdit: boolean;
  bookId: string;
  days: Date[];
}) {
  const { enqueueSnackbar } = useSnackbar();
  const update = useUpdatePlanEntry();
  const remove = useRemovePlanEntry();
  const add = useAddPlanEntry();
  const [menu, setMenu] = useState<{ anchor: HTMLElement; view: "main" | "move" | "repeat" } | null>(null);
  const [servingsAnchor, setServingsAnchor] = useState<HTMLElement | null>(null);
  const servings = entry.servings ?? entry.recipe_servings;
  const failed = (fallback: string) => (e: unknown) =>
    enqueueSnackbar((e as Error).message || fallback, { variant: "error" });

  // What the meal is, so it can be put on another day or put back.
  const same = entry.item_id ? { item_id: entry.item_id, servings: entry.servings } : { text: entry.title };
  const setServings = (n: number) => {
    if (n < 1 || n > 1000) return;
    update.mutate({ id: entry._id, servings: n }, { onError: failed("Couldn't save") });
  };

  // Takes the meal off the day, and offers to put it back (the row is gone by then, so the undo is a promise, not state).
  const removeMeal = () =>
    remove.mutateAsync(entry._id).then(
      () =>
        enqueueSnackbar(`Removed ${entry.title}`, {
          action: (key) => (
            <Button
              color="inherit"
              size="small"
              onClick={() => {
                closeSnackbar(key);
                add
                  .mutateAsync({ bookId, date: entry.date, slot: entry.slot, ...same })
                  .catch(failed("Couldn't put it back"));
              }}
            >
              Undo
            </Button>
          ),
        }),
      failed("Couldn't remove it"),
    );

  const onDay = (day: Date) => {
    const view = menu?.view;
    setMenu(null);
    const date = format(day, DAY);
    if (view === "move") update.mutate({ id: entry._id, date }, { onError: failed("Couldn't move it") });
    else {
      add.mutate(
        { bookId, date, slot: entry.slot, ...same },
        {
          onSuccess: () => enqueueSnackbar(`Added to ${format(day, "EEEE")}`, { variant: "success" }),
          onError: failed("Couldn't add it"),
        },
      );
    }
  };

  return (
    <Stack direction="row" alignItems="center" spacing={1.25} sx={{ py: 0.5, minHeight: 52 }}>
      <Box
        aria-hidden
        sx={entry.item_id ? mealTileSx : { ...mealTileSx, color: "text.secondary", bgcolor: "action.hover" }}
      >
        {entry.item_id ? <RestaurantIcon fontSize="small" /> : <NotesIcon fontSize="small" />}
      </Box>
      <Box sx={{ flex: 1, minWidth: 0 }}>
        {entry.slot && (
          <Typography variant="caption" color="text.secondary" component="div" sx={{ lineHeight: 1.3 }}>
            {PLAN_SLOT_LABELS[entry.slot]}
          </Typography>
        )}
        {entry.item_id ? (
          <Link
            component={RouterLink}
            to={`/internal/xenkitchen/${entry.item_id}`}
            underline="hover"
            color="inherit"
            noWrap
            sx={{ display: "block" }}
          >
            {entry.title}
          </Link>
        ) : (
          <Typography noWrap>{entry.title}</Typography>
        )}
      </Box>
      {entry.item_id && servings !== null && (
        <Chip
          variant="outlined"
          label={`Serves ${servings}`}
          aria-label={canEdit ? `Serves ${servings}. Change how many ${entry.title} is for` : undefined}
          onClick={canEdit ? (e) => setServingsAnchor(e.currentTarget) : undefined}
          sx={{ flexShrink: 0 }}
        />
      )}
      {canEdit && (
        <>
          <IconButton
            aria-label={`Move, repeat or remove ${entry.title}`}
            aria-haspopup="menu"
            onClick={(e) => setMenu({ anchor: e.currentTarget, view: "main" })}
            sx={{ width: 44, height: 44, mr: -1 }}
          >
            <MoreVertIcon fontSize="small" />
          </IconButton>
          <Popover
            open={!!servingsAnchor}
            anchorEl={servingsAnchor}
            onClose={() => setServingsAnchor(null)}
            anchorOrigin={{ vertical: "bottom", horizontal: "right" }}
            transformOrigin={{ vertical: "top", horizontal: "right" }}
          >
            <Stack direction="row" alignItems="center" spacing={0.5} sx={{ p: 1 }}>
              <Typography sx={{ px: 1 }}>Serves</Typography>
              <IconButton
                aria-label="Fewer servings"
                disabled={(servings ?? 1) <= 1}
                onClick={() => setServings(Math.ceil(servings ?? 1) - 1)}
                sx={{ width: 44, height: 44 }}
              >
                <RemoveIcon />
              </IconButton>
              <Typography sx={{ minWidth: 28, textAlign: "center", fontWeight: 600 }} aria-live="polite">
                {servings}
              </Typography>
              <IconButton
                aria-label="More servings"
                onClick={() => setServings(Math.floor(servings ?? 0) + 1)}
                sx={{ width: 44, height: 44 }}
              >
                <AddIcon />
              </IconButton>
            </Stack>
          </Popover>
          <Menu open={!!menu} anchorEl={menu?.anchor} onClose={() => setMenu(null)}>
            {menu?.view === "main"
              ? [
                  <ListSubheader key="when" role="presentation" sx={{ bgcolor: "transparent", lineHeight: 2.5 }}>
                    When
                  </ListSubheader>,
                  ...PLAN_SLOTS.map((slot) => (
                    <MenuItem
                      key={slot || "any"}
                      role="menuitemradio"
                      aria-checked={entry.slot === slot}
                      onClick={() => {
                        setMenu(null);
                        if (slot !== entry.slot)
                          update.mutate({ id: entry._id, slot }, { onError: failed("Couldn't save") });
                      }}
                    >
                      <ListItemIcon>
                        {entry.slot === slot && <CheckIcon fontSize="small" color="primary" />}
                      </ListItemIcon>
                      {PLAN_SLOT_LABELS[slot]}
                    </MenuItem>
                  )),
                  <Divider key="d1" />,
                  <MenuItem key="move" onClick={() => setMenu({ anchor: menu.anchor, view: "move" })}>
                    <ListItemIcon>
                      <EastIcon fontSize="small" />
                    </ListItemIcon>
                    Move to another day
                  </MenuItem>,
                  <MenuItem key="repeat" onClick={() => setMenu({ anchor: menu.anchor, view: "repeat" })}>
                    <ListItemIcon>
                      <ContentCopyIcon fontSize="small" />
                    </ListItemIcon>
                    Repeat on another day
                  </MenuItem>,
                  <MenuItem
                    key="remove"
                    onClick={() => {
                      setMenu(null);
                      void removeMeal();
                    }}
                  >
                    <ListItemIcon>
                      <DeleteOutlineIcon fontSize="small" />
                    </ListItemIcon>
                    Remove
                  </MenuItem>,
                ]
              : [
                  <ListSubheader key="head" role="presentation" sx={{ bgcolor: "transparent", lineHeight: 2.5 }}>
                    {menu?.view === "move" ? "Move to" : "Repeat on"}
                  </ListSubheader>,
                  ...days
                    .filter((d) => format(d, DAY) !== entry.date)
                    .map((d) => (
                      <MenuItem key={d.toISOString()} onClick={() => onDay(d)}>
                        {format(d, "EEEE, MMM d")}
                      </MenuItem>
                    )),
                ]}
          </Menu>
        </>
      )}
    </Stack>
  );
}

/** Plan meals from a recipe book for any run of days, then make the shopping list for them. */
export default function MealPlan() {
  useTitle("Meal plan");
  // Plans are shared per book: a meal someone else adds shows up here.
  useKitchenSocket();
  const { enqueueSnackbar } = useSnackbar();
  const navigate = useNavigate();
  const { books, book, isLoading: booksLoading, start, count, days, from, to, label, set } = usePlanBook();
  const canEdit = canEditBook(book?.my_role);
  const last = days[days.length - 1];

  // The shopping list is for what is still to come: from today when today is among the days shown.
  const now = today();
  const shopStart = now > start && now <= last ? now : start;
  const shopFrom = format(shopStart, DAY);

  const { data: entries = [], isLoading, isError, error, refetch } = usePlan(book?._id, from, to);
  const shopping = useShoppingList(book?._id, shopFrom, to);
  const copyDays = useCopyPlanDays();
  const [adding, setAdding] = useState<Date | null>(null);
  const [options, setOptions] = useState<HTMLElement | null>(null);
  const [choosing, setChoosing] = useState(false);
  // Copying from earlier: the first day to copy from, while it is being chosen.
  const [copyFrom, setCopyFrom] = useState<string | null>(null);
  const back = () => navigate("/internal/xenkitchen");

  if (booksLoading) return <ListSkeleton rows={4} height={96} />;
  if (!book) {
    return (
      <PageContainer>
        <PageHeader title="Meal plan" onBack={back} actions={<TimersButton compact />} />
        <EmptyState
          title="No recipe book yet"
          description="Open XenKitchen first to make your recipe book, then plan meals from it."
        />
      </PageContainer>
    );
  }

  const copySource = dayFromParam(copyFrom);
  const copy = () => {
    if (!copyFrom || !copySource) return;
    copyDays.mutate(
      { bookId: book._id, from: copyFrom, to: from, days: count },
      {
        onSuccess: ({ copied }) => {
          setCopyFrom(null);
          enqueueSnackbar(
            copied === 0 ? "Nothing new to copy from those days" : `Copied ${plural(copied, "meal", "meals")}`,
            {
              variant: copied === 0 ? "info" : "success",
            },
          );
        },
        onError: (e) => enqueueSnackbar((e as Error).message || "Couldn't copy the meals", { variant: "error" }),
      },
    );
  };

  const fromToday = isSameDay(start, now);
  const list = shopping.data;
  const total = list ? list.lines.length + list.extras.length : 0;
  const got = list ? list.have.length + list.extras.filter((e) => e.done).length : 0;
  const listSummary = !list
    ? ""
    : total === 0
      ? "Plan a recipe first"
      : got > 0
        ? `${got} of ${total} got`
        : `${plural(total, "item", "items")} for ${plural(list.meals, "meal", "meals")}`;
  const months = new Set(days.map((d) => d.getMonth())).size;

  return (
    <PageContainer>
      <PageHeader
        title="Meal plan"
        onBack={back}
        mb={1}
        subtitle={
          books.length > 1 ? (
            <TextField
              select
              variant="standard"
              value={book._id}
              onChange={(e) => set({ book: e.target.value })}
              slotProps={{ htmlInput: { "aria-label": "Recipe book" }, input: { disableUnderline: true } }}
              sx={{ "& .MuiSelect-select": { py: 0.25, color: "text.secondary", fontSize: 14 } }}
            >
              {books.map((b) => (
                <MenuItem key={b._id} value={b._id}>
                  {b.name}
                </MenuItem>
              ))}
            </TextField>
          ) : (
            book.name
          )
        }
        actions={
          <>
            <TimersButton compact />
            <Tooltip title="More">
              <IconButton
                aria-label="More plan actions"
                aria-haspopup="menu"
                onClick={(e) => setOptions(e.currentTarget)}
                sx={{ width: 44, height: 44 }}
              >
                <MoreVertIcon />
              </IconButton>
            </Tooltip>
          </>
        }
      />
      <Menu open={!!options} anchorEl={options} onClose={() => setOptions(null)}>
        <MenuItem
          disabled={fromToday}
          onClick={() => {
            setOptions(null);
            set({ from: now });
          }}
        >
          <ListItemIcon>
            <TodayIcon fontSize="small" />
          </ListItemIcon>
          Go to today
        </MenuItem>
        {canEdit && (
          <MenuItem
            onClick={() => {
              setOptions(null);
              setCopyFrom(format(addDays(start, -count), DAY));
            }}
          >
            <ListItemIcon>
              <ContentCopyIcon fontSize="small" />
            </ListItemIcon>
            Copy from earlier…
          </MenuItem>
        )}
      </Menu>

      <Stack direction="row" alignItems="center" sx={{ mb: 1 }}>
        <Tooltip title={`Earlier ${plural(count, "day", "days")}`}>
          <IconButton
            aria-label={`Earlier ${plural(count, "day", "days")}`}
            onClick={() => set({ from: addDays(start, -count) })}
            sx={{ width: 44, height: 44 }}
          >
            <ChevronLeftIcon />
          </IconButton>
        </Tooltip>
        <Box sx={{ flex: 1, display: "flex", justifyContent: "center" }}>
          <Button
            color="inherit"
            onClick={() => setChoosing(true)}
            endIcon={<ExpandMoreIcon />}
            aria-label={`${label}, ${plural(count, "day", "days")}. Change the days shown`}
            sx={{ minHeight: 44, fontWeight: 600, fontSize: 16 }}
          >
            {label}
            <Typography component="span" variant="body2" color="text.secondary" sx={{ ml: 0.75 }}>
              · {plural(count, "day", "days")}
            </Typography>
          </Button>
        </Box>
        <Tooltip title={`Later ${plural(count, "day", "days")}`}>
          <IconButton
            aria-label={`Later ${plural(count, "day", "days")}`}
            onClick={() => set({ from: addDays(start, count) })}
            sx={{ width: 44, height: 44 }}
          >
            <ChevronRightIcon />
          </IconButton>
        </Tooltip>
      </Stack>

      {!canEdit && (
        <Typography variant="body2" color="text.secondary" sx={{ mb: 1.5 }}>
          You can see this plan and use the shopping list, but only editors of “{book.name}” can change the meals.
        </Typography>
      )}

      {isLoading ? (
        <ListSkeleton rows={4} height={96} />
      ) : isError ? (
        <ErrorDisplay error={error as Error} onRetry={() => refetch()} />
      ) : (
        <Stack spacing={1}>
          {days.map((day, i) => {
            const meals = entries.filter((e) => e.date === format(day, DAY));
            const isToday = isSameDay(day, now);
            return (
              <Box key={day.toISOString()}>
                {months > 1 && (i === 0 || day.getDate() === 1) && (
                  <SectionLabel sx={{ color: "text.secondary", mt: i === 0 ? 0 : 1.5 }}>
                    {format(day, "MMMM")}
                  </SectionLabel>
                )}
                <Card
                  variant="outlined"
                  sx={{
                    pl: 1.5,
                    pr: 0.5,
                    pb: meals.length ? 0.5 : 0,
                    borderColor: isToday ? "primary.main" : undefined,
                  }}
                >
                  <Stack direction="row" alignItems="center" sx={{ minHeight: 44 }}>
                    <Typography sx={{ fontWeight: 600, flex: 1 }}>
                      {format(day, "EEEE")}{" "}
                      <Typography component="span" variant="body2" color="text.secondary">
                        {format(day, "MMM d")}
                        {isToday ? " · today" : ""}
                      </Typography>
                    </Typography>
                    {canEdit ? (
                      <Button
                        startIcon={<AddIcon />}
                        onClick={() => setAdding(day)}
                        aria-label={`Add a meal on ${format(day, "EEEE, MMM d")}`}
                        sx={{ minHeight: 44 }}
                      >
                        {meals.length ? "Add" : "Add meal"}
                      </Button>
                    ) : (
                      meals.length === 0 && (
                        <Typography variant="body2" color="text.disabled" sx={{ pr: 1 }}>
                          Nothing planned
                        </Typography>
                      )
                    )}
                  </Stack>
                  <Box sx={{ pr: 1 }}>
                    {meals.map((m) => (
                      <MealRow key={m._id} entry={m} canEdit={canEdit} bookId={book._id} days={days} />
                    ))}
                  </Box>
                </Card>
              </Box>
            );
          })}
        </Stack>
      )}

      <Box sx={bottomBarSx}>
        <Button
          component={RouterLink}
          to={shoppingPath(book._id, shopFrom, to)}
          variant="contained"
          fullWidth
          startIcon={<ShoppingCartOutlinedIcon />}
          endIcon={<ChevronRightIcon />}
          sx={{ height: 52, justifyContent: "flex-start", "& .MuiButton-endIcon": { ml: 0.5 } }}
        >
          <Box component="span" sx={{ flex: 1, textAlign: "left" }}>
            Shopping list
            <Box component="span" sx={{ fontWeight: 400, display: { xs: "none", sm: "inline" } }}>
              {" "}
              · {rangeLabel(shopStart, last)}
            </Box>
          </Box>
          <Box component="span" sx={{ fontWeight: 400 }}>
            {listSummary}
          </Box>
        </Button>
      </Box>

      <AddMealDialog
        day={adding}
        bookId={book._id}
        bookName={book.name}
        entries={entries}
        onClose={() => setAdding(null)}
      />
      <DaysDialog
        open={choosing}
        title="Days to plan"
        start={start}
        count={count}
        onChange={set}
        onClose={() => setChoosing(false)}
      />
      <ResponsiveDialog
        open={copyFrom !== null}
        onClose={() => setCopyFrom(null)}
        maxWidth="xs"
        title="Copy from earlier"
        actions={
          <>
            <Button onClick={() => setCopyFrom(null)}>Cancel</Button>
            <Button
              variant="contained"
              onClick={copy}
              disabled={!copySource || copyFrom === from || copyDays.isPending}
            >
              Copy
            </Button>
          </>
        }
      >
        <Stack spacing={2} sx={{ pt: 1 }}>
          <TextField
            type="date"
            label="Copy the meals starting on"
            fullWidth
            value={copyFrom ?? ""}
            onChange={(e) => setCopyFrom(e.target.value)}
            slotProps={{ inputLabel: { shrink: true } }}
          />
          <Typography variant="body2" color="text.secondary">
            {copySource
              ? `The meals from ${rangeLabel(copySource, addDays(copySource, count - 1))} go onto ${label}, day for day. Meals already planned stay as they are.`
              : "Pick a day."}
          </Typography>
        </Stack>
      </ResponsiveDialog>
    </PageContainer>
  );
}
