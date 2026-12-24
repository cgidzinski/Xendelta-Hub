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
import EditOutlinedIcon from "@mui/icons-material/EditOutlined";
import GroupOutlinedIcon from "@mui/icons-material/GroupOutlined";
import LogoutIcon from "@mui/icons-material/Logout";
import ExpandMoreIcon from "@mui/icons-material/ExpandMore";
import { addDays, format, isSameDay, parseISO } from "date-fns";
import { closeSnackbar, useSnackbar } from "notistack";
import { MEAL_PLAN_NAME_MAX, PLAN_SLOTS, PLAN_SLOT_LABELS } from "@shared/xenkitchen/shopping";
import PageContainer from "../../../components/ui/PageContainer";
import PageHeader from "../../../components/ui/PageHeader";
import ListSkeleton from "../../../components/ui/ListSkeleton";
import ErrorDisplay from "../../../components/ErrorDisplay";
import { useTitle } from "../../../hooks/useTitle";
import { useKitchenSocket } from "../../../hooks/xenkitchen/useKitchenSocket";
import {
  useAddPlanEntry,
  useCopyPlanDays,
  useCreateMealPlan,
  useRemovePlanPerson,
  useRenameMealPlan,
  usePlan,
  useRemovePlanEntry,
  useShoppingList,
  useUpdatePlanEntry,
  type PlanEntry,
} from "../../../hooks/xenkitchen/usePlan";
import AddMealDialog from "./components/AddMealDialog";
import { bottomBarSx, mealTileSx } from "./components/planStyles";
import { TimersButton } from "./timers/TimerButtons";
import PlanPeopleDialog from "./components/PlanPeopleDialog";
import ResponsiveDialog from "../../../components/ui/ResponsiveDialog";
import { DAY, rangeLabel, shoppingPath, today, weekOf } from "./planDays";
import { useMealPlan } from "./useMealPlan";
import { useAuth } from "../../../contexts/AuthContext";
import { useConfirm } from "../../../components/ui/ConfirmProvider";

const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

/** A meal on a day: what it is, how many it's for, and a menu to move, repeat or remove it. */
function MealRow({
  entry,
  canEdit,
  planId,
  days,
}: {
  entry: PlanEntry;
  canEdit: boolean;
  planId: string;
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
                  .mutateAsync({ planId, date: entry.date, slot: entry.slot, ...same })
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
        { planId, date, slot: entry.slot, ...same },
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

/** A meal plan, a week at a time: fill in any day, then make the shopping list. */
export default function MealPlan() {
  useTitle("Meal plan");
  // A plan is used together: a meal someone else adds shows up here.
  useKitchenSocket();
  const { enqueueSnackbar } = useSnackbar();
  const navigate = useNavigate();
  const { user } = useAuth();
  const confirm = useConfirm();
  const { plans, plan, isLoading: plansLoading, weekStart, days, from, to, label, set } = useMealPlan();
  const now = today();

  const { data: entries = [], isLoading, isError, error, refetch } = usePlan(plan?._id, from, to);
  const shopping = useShoppingList(plan?._id, format(now, DAY));
  const copyDays = useCopyPlanDays();
  const createPlan = useCreateMealPlan();
  const renamePlan = useRenameMealPlan();
  const leave = useRemovePlanPerson();
  const [adding, setAdding] = useState<Date | null>(null);
  const [options, setOptions] = useState<HTMLElement | null>(null);
  const [picker, setPicker] = useState<HTMLElement | null>(null);
  const [people, setPeople] = useState(false);
  // Naming a plan: a new one, or this one being renamed.
  const [naming, setNaming] = useState<{ mode: "new" | "rename"; name: string } | null>(null);
  const back = () => navigate("/internal/xenkitchen");
  const failed = (fallback: string) => (e: unknown) =>
    enqueueSnackbar((e as Error).message || fallback, { variant: "error" });

  if (plansLoading || !plan) return <ListSkeleton rows={4} height={96} />;

  const copyLastWeek = () =>
    copyDays.mutate(
      { planId: plan._id, from: format(addDays(weekStart, -7), DAY), to: from, days: 7 },
      {
        onSuccess: ({ copied }) =>
          enqueueSnackbar(
            copied === 0
              ? "Nothing to copy from last week"
              : `Copied ${plural(copied, "meal", "meals")} from last week`,
            { variant: copied === 0 ? "info" : "success" },
          ),
        onError: failed("Couldn't copy the week"),
      },
    );

  const saveName = () => {
    const name = naming?.name.trim();
    if (!naming || !name) return;
    if (naming.mode === "new") {
      createPlan.mutate(name, {
        onSuccess: (made) => {
          setNaming(null);
          set({ plan: made._id });
        },
        onError: failed("Couldn't make the plan"),
      });
    } else {
      renamePlan.mutate(
        { planId: plan._id, name },
        { onSuccess: () => setNaming(null), onError: failed("Couldn't rename it") },
      );
    }
  };

  // Leaving is asked about first: for the last person on a plan it deletes the plan and its meals.
  const leavePlan = async () => {
    const last = plan.members.length === 1;
    const sure = await confirm({
      title: last ? `Delete “${plan.name}”?` : `Leave “${plan.name}”?`,
      message: last
        ? "You are the only person on this plan, so its meals and shopping list are deleted too. This can't be undone."
        : "You will no longer see its meals or shopping list. The others keep the plan, and can add you back.",
      confirmLabel: last ? "Delete plan" : "Leave plan",
    });
    if (!sure) return;
    leave.mutate(
      { planId: plan._id, userId: user.id },
      {
        onSuccess: () => enqueueSnackbar(last ? `Deleted “${plan.name}”` : `You left “${plan.name}”`),
        onError: failed(last ? "Couldn't delete the plan" : "Couldn't leave the plan"),
      },
    );
  };

  const thisWeek = isSameDay(weekStart, weekOf(now));
  const list = shopping.data;
  const total = list ? list.lines.length + list.extras.length : 0;
  const got = list ? list.have.length + list.extras.filter((e) => e.done).length : 0;
  const listDays = list ? rangeLabel(parseISO(list.from), parseISO(list.to)) : "";
  const listSummary = !list
    ? ""
    : total === 0
      ? listDays
      : got > 0
        ? `${got} of ${total} got`
        : plural(total, "item", "items");

  return (
    <PageContainer>
      <PageHeader
        title="Meal plan"
        onBack={back}
        mb={1}
        subtitle={
          <Button
            color="inherit"
            onClick={(e) => setPicker(e.currentTarget)}
            endIcon={<ExpandMoreIcon />}
            aria-haspopup="menu"
            aria-label={`Meal plan: ${plan.name}. Choose another or make a new one`}
            sx={{ ml: -1, minHeight: 36, color: "text.secondary", textTransform: "none", fontSize: 14 }}
          >
            {plan.name}
            {plan.members.length > 1 && ` · ${plan.members.length} people`}
          </Button>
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
      <Menu open={!!picker} anchorEl={picker} onClose={() => setPicker(null)}>
        {plans.map((p) => (
          <MenuItem
            key={p._id}
            selected={p._id === plan._id}
            onClick={() => {
              setPicker(null);
              set({ plan: p._id });
            }}
          >
            <ListItemIcon>{p._id === plan._id && <CheckIcon fontSize="small" color="primary" />}</ListItemIcon>
            {p.name}
          </MenuItem>
        ))}
        <Divider />
        <MenuItem
          onClick={() => {
            setPicker(null);
            setNaming({ mode: "new", name: "" });
          }}
        >
          <ListItemIcon>
            <AddIcon fontSize="small" />
          </ListItemIcon>
          New meal plan…
        </MenuItem>
      </Menu>
      <Menu open={!!options} anchorEl={options} onClose={() => setOptions(null)}>
        <MenuItem
          onClick={() => {
            setOptions(null);
            setPeople(true);
          }}
        >
          <ListItemIcon>
            <GroupOutlinedIcon fontSize="small" />
          </ListItemIcon>
          People on this plan…
        </MenuItem>
        <MenuItem
          disabled={thisWeek}
          onClick={() => {
            setOptions(null);
            set({ week: weekOf(now) });
          }}
        >
          <ListItemIcon>
            <TodayIcon fontSize="small" />
          </ListItemIcon>
          Go to this week
        </MenuItem>
        <MenuItem
          disabled={copyDays.isPending}
          onClick={() => {
            setOptions(null);
            copyLastWeek();
          }}
        >
          <ListItemIcon>
            <ContentCopyIcon fontSize="small" />
          </ListItemIcon>
          Copy last week onto this one
        </MenuItem>
        {plan.owner_id === user.id && (
          <MenuItem
            onClick={() => {
              setOptions(null);
              setNaming({ mode: "rename", name: plan.name });
            }}
          >
            <ListItemIcon>
              <EditOutlinedIcon fontSize="small" />
            </ListItemIcon>
            Rename plan…
          </MenuItem>
        )}
        <MenuItem
          onClick={() => {
            setOptions(null);
            void leavePlan();
          }}
        >
          <ListItemIcon>
            <LogoutIcon fontSize="small" />
          </ListItemIcon>
          {plan.members.length > 1 ? "Leave this plan" : "Delete this plan"}
        </MenuItem>
      </Menu>

      <Stack direction="row" alignItems="center" sx={{ mb: 1 }}>
        <Tooltip title="Previous week">
          <IconButton
            aria-label="Previous week"
            onClick={() => set({ week: addDays(weekStart, -7) })}
            sx={{ width: 44, height: 44 }}
          >
            <ChevronLeftIcon />
          </IconButton>
        </Tooltip>
        <Typography sx={{ flex: 1, textAlign: "center", fontWeight: 600 }} aria-live="polite">
          {label}
          {thisWeek && (
            <Typography component="span" variant="body2" color="text.secondary">
              {" "}
              · this week
            </Typography>
          )}
        </Typography>
        <Tooltip title="Next week">
          <IconButton
            aria-label="Next week"
            onClick={() => set({ week: addDays(weekStart, 7) })}
            sx={{ width: 44, height: 44 }}
          >
            <ChevronRightIcon />
          </IconButton>
        </Tooltip>
      </Stack>

      {isLoading ? (
        <ListSkeleton rows={4} height={96} />
      ) : isError ? (
        <ErrorDisplay error={error as Error} onRetry={() => refetch()} />
      ) : (
        <Stack spacing={1}>
          {days.map((day) => {
            const meals = entries.filter((e) => e.date === format(day, DAY));
            const isToday = isSameDay(day, now);
            return (
              <Card
                key={day.toISOString()}
                variant="outlined"
                sx={{ pl: 1.5, pr: 0.5, pb: meals.length ? 0.5 : 0, borderColor: isToday ? "primary.main" : undefined }}
              >
                <Stack direction="row" alignItems="center" sx={{ minHeight: 44 }}>
                  <Typography sx={{ fontWeight: 600, flex: 1 }}>
                    {format(day, "EEEE")}{" "}
                    <Typography component="span" variant="body2" color="text.secondary">
                      {format(day, "MMM d")}
                      {isToday ? " · today" : ""}
                    </Typography>
                  </Typography>
                  <Button
                    startIcon={<AddIcon />}
                    onClick={() => setAdding(day)}
                    aria-label={`Add a meal on ${format(day, "EEEE")}`}
                    sx={{ minHeight: 44 }}
                  >
                    {meals.length ? "Add" : "Add meal"}
                  </Button>
                </Stack>
                <Box sx={{ pr: 1 }}>
                  {meals.map((m) => (
                    <MealRow key={m._id} entry={m} canEdit planId={plan._id} days={days} />
                  ))}
                </Box>
              </Card>
            );
          })}
        </Stack>
      )}

      <Box sx={bottomBarSx}>
        <Button
          component={RouterLink}
          to={shoppingPath(plan._id)}
          variant="contained"
          fullWidth
          startIcon={<ShoppingCartOutlinedIcon />}
          endIcon={<ChevronRightIcon />}
          sx={{ height: 52, justifyContent: "flex-start", "& .MuiButton-endIcon": { ml: 0.5 } }}
        >
          <Box component="span" sx={{ flex: 1, textAlign: "left" }}>
            {shopping.data && !shopping.data.started ? "Make a shopping list" : "Shopping list"}
            {total > 0 && (
              <Box component="span" sx={{ fontWeight: 400 }}>
                {" "}
                · {listDays}
              </Box>
            )}
          </Box>
          <Box component="span" sx={{ fontWeight: 400 }}>
            {listSummary}
          </Box>
        </Button>
      </Box>

      <AddMealDialog day={adding} planId={plan._id} entries={entries} onClose={() => setAdding(null)} />
      <PlanPeopleDialog plan={plan} open={people} onClose={() => setPeople(false)} />
      <ResponsiveDialog
        open={!!naming}
        onClose={() => setNaming(null)}
        maxWidth="xs"
        title={naming?.mode === "rename" ? "Rename plan" : "New meal plan"}
        actions={
          <>
            <Button onClick={() => setNaming(null)}>Cancel</Button>
            <Button
              variant="contained"
              onClick={saveName}
              disabled={!naming?.name.trim() || createPlan.isPending || renamePlan.isPending}
            >
              {naming?.mode === "rename" ? "Save" : "Make plan"}
            </Button>
          </>
        }
      >
        <TextField
          autoFocus
          fullWidth
          label="Name"
          placeholder="Home, Cabin trip…"
          value={naming?.name ?? ""}
          onChange={(e) => setNaming((n) => n && { ...n, name: e.target.value })}
          onKeyDown={(e) => e.key === "Enter" && saveName()}
          slotProps={{ htmlInput: { maxLength: MEAL_PLAN_NAME_MAX } }}
          sx={{ mt: 1 }}
        />
        {naming?.mode === "new" && (
          <Typography variant="body2" color="text.secondary" sx={{ mt: 1.5 }}>
            A plan has its own meals, shopping list and people. Add people to it afterwards.
          </Typography>
        )}
      </ResponsiveDialog>
    </PageContainer>
  );
}
