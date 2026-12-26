import { useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  Box,
  Button,
  Divider,
  IconButton,
  ListItemIcon,
  Menu,
  MenuItem,
  TextField,
  Tooltip,
  Typography,
} from "@mui/material";
import AddIcon from "@mui/icons-material/Add";
import CheckIcon from "@mui/icons-material/Check";
import ContentCopyIcon from "@mui/icons-material/ContentCopy";
import EditOutlinedIcon from "@mui/icons-material/EditOutlined";
import ExpandMoreIcon from "@mui/icons-material/ExpandMore";
import GroupOutlinedIcon from "@mui/icons-material/GroupOutlined";
import HistoryIcon from "@mui/icons-material/History";
import LogoutIcon from "@mui/icons-material/Logout";
import MoreVertIcon from "@mui/icons-material/MoreVert";
import { addDays, format } from "date-fns";
import { useSnackbar } from "notistack";
import { MEAL_PLAN_NAME_MAX } from "@shared/xenkitchen/shopping";
import PageContainer from "../../../components/ui/PageContainer";
import PageHeader from "../../../components/ui/PageHeader";
import ListSkeleton from "../../../components/ui/ListSkeleton";
import ResponsiveDialog from "../../../components/ui/ResponsiveDialog";
import { useConfirm } from "../../../components/ui/ConfirmProvider";
import { useAuth } from "../../../contexts/AuthContext";
import { useTitle } from "../../../hooks/useTitle";
import { useKitchenSocket } from "../../../hooks/xenkitchen/useKitchenSocket";
import {
  useCopyPlanDays,
  useCreateMealPlan,
  useRemovePlanPerson,
  useRenameMealPlan,
} from "../../../hooks/xenkitchen/usePlan";
import PlanDays from "./components/PlanDays";
import PlanPeopleDialog from "./components/PlanPeopleDialog";
import { DAY, today } from "./planDays";
import { useMealPlan } from "./useMealPlan";

const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

/** A meal plan: today and the days after it, any of which can be filled in. */
export default function MealPlan() {
  useTitle("Meal plan");
  // A plan is used together: a meal someone else adds shows up here.
  useKitchenSocket();
  const { enqueueSnackbar } = useSnackbar();
  const navigate = useNavigate();
  const { user } = useAuth();
  const confirm = useConfirm();
  const { plans, plan, isLoading: plansLoading, choose } = useMealPlan();
  const now = today();

  const copyDays = useCopyPlanDays();
  const createPlan = useCreateMealPlan();
  const renamePlan = useRenameMealPlan();
  const leave = useRemovePlanPerson();
  // How many runs of days before today are shown.
  const [earlier, setEarlier] = useState(0);
  const [options, setOptions] = useState<HTMLElement | null>(null);
  const [picker, setPicker] = useState<HTMLElement | null>(null);
  const [people, setPeople] = useState(false);
  // Naming a plan: a new one, or this one being renamed.
  const [naming, setNaming] = useState<{ mode: "new" | "rename"; name: string } | null>(null);
  const pick = (planId: string) => {
    setEarlier(0);
    choose(planId);
  };
  const back = () => navigate("/internal/xenkitchen");
  const failed = (fallback: string) => (e: unknown) =>
    enqueueSnackbar((e as Error).message || fallback, { variant: "error" });

  if (plansLoading || !plan) return <ListSkeleton rows={4} height={96} />;

  const copyLastWeek = () =>
    copyDays.mutate(
      { planId: plan._id, from: format(addDays(now, -7), DAY), to: format(now, DAY), days: 7 },
      {
        onSuccess: ({ copied }) =>
          enqueueSnackbar(
            copied === 0 ? "Nothing to copy from the last 7 days" : `Copied ${plural(copied, "meal", "meals")}`,
            { variant: copied === 0 ? "info" : "success" },
          ),
        onError: failed("Couldn't copy the meals"),
      },
    );

  const saveName = () => {
    const name = naming?.name.trim();
    if (!naming || !name) return;
    if (naming.mode === "new") {
      createPlan.mutate(name, {
        onSuccess: (made) => {
          setNaming(null);
          pick(made._id);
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

  return (
    <PageContainer width="narrow">
      <PageHeader
        title="Meal plan"
        onBack={back}
        subtitle={
          <Button
            color="inherit"
            onClick={(e) => setPicker(e.currentTarget)}
            endIcon={<ExpandMoreIcon />}
            aria-haspopup="menu"
            aria-label={`Meal plan: ${plan.name}. Choose another or make a new one`}
            sx={{ ml: -1, minHeight: 36, color: "text.secondary", whiteSpace: "pre" }}
          >
            <Box component="span" sx={{ overflow: "hidden", textOverflow: "ellipsis", maxWidth: { xs: 120, sm: 320 } }}>
              {plan.name}
            </Box>
            {plan.members.length > 1 && ` · ${plan.members.length} people`}
          </Button>
        }
        actions={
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
        }
      />
      <Menu open={!!picker} anchorEl={picker} onClose={() => setPicker(null)}>
        {plans.map((p) => (
          <MenuItem
            key={p._id}
            selected={p._id === plan._id}
            onClick={() => {
              setPicker(null);
              pick(p._id);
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
          onClick={() => {
            setOptions(null);
            setEarlier((n) => n + 1);
          }}
        >
          <ListItemIcon>
            <HistoryIcon fontSize="small" />
          </ListItemIcon>
          {earlier ? "Show even earlier days" : "Show earlier days"}
        </MenuItem>
        {earlier > 0 && (
          <MenuItem
            onClick={() => {
              setOptions(null);
              setEarlier(0);
            }}
          >
            <ListItemIcon />
            Hide earlier days
          </MenuItem>
        )}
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
          Copy the last 7 days onto the next 7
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

      <PlanDays key={plan._id} planId={plan._id} earlier={earlier} />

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
