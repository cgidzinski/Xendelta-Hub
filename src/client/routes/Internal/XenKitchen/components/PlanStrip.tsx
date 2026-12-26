import { useState } from "react";
import { Link as RouterLink } from "react-router-dom";
import { Box, Button, ButtonBase, Card, Skeleton, Typography } from "@mui/material";
import ChecklistIcon from "@mui/icons-material/Checklist";
import ShoppingCartOutlinedIcon from "@mui/icons-material/ShoppingCartOutlined";
import { addDays, format, isSameDay, parseISO } from "date-fns";
import { mealNames, mealsWhen } from "@shared/xenkitchen/shopping";
import { cardSx } from "../../../../components/ui/surfaceStyles";
import { usePlansOverview, type PlanOverview } from "../../../../hooks/xenkitchen/usePlan";
import { DAY, planPath, shopPath, shoppingPath, today } from "../planDays";
import MealTile from "./MealTile";

/** Plans shown before "All n plans". */
const SHOWN = 3;

/** One plan: today's meals, what is next, and the way to shop for it or back to the list that is open. */
function PlanRow({ plan }: { plan: PlanOverview }) {
  const first = plan.today[0];
  const list = plan.shopping;
  const nextDay = plan.next && parseISO(plan.next.date);
  const next = plan.next
    ? `${isSameDay(nextDay!, addDays(today(), 1)) ? "Tomorrow" : format(nextDay!, "EEEE")}: ${mealNames(plan.next.meals)}`
    : "Nothing else planned this week";
  return (
    <Box sx={{ display: "flex", alignItems: "stretch", "& + &": { borderTop: 1, borderColor: "divider" } }}>
      <ButtonBase
        component={RouterLink}
        to={planPath(plan._id)}
        sx={{
          flex: 1,
          minWidth: 0,
          gap: 1.5,
          p: 1.5,
          pr: 1,
          justifyContent: "flex-start",
          textAlign: "left",
          "&:hover": { bgcolor: "action.hover" },
        }}
      >
        <MealTile
          kind={!first ? "empty" : first.item_id ? "recipe" : "text"}
          photo={first?.photo}
          color={first?.color}
          icon={first?.icon}
        />
        <Box component="span" sx={{ minWidth: 0 }}>
          <Typography variant="caption" color="text.secondary" noWrap component="span" sx={{ display: "block" }}>
            {mealsWhen(plan.today)} · {plan.name}
            {plan.people > 1 && ` · ${plan.people} people`}
          </Typography>
          <Typography noWrap component="span" sx={{ display: "block", fontWeight: 600, lineHeight: 1.35 }}>
            {first ? mealNames(plan.today) : "Plan something"}
          </Typography>
          <Typography variant="body2" color="text.secondary" noWrap component="span" sx={{ display: "block" }}>
            {next}
          </Typography>
        </Box>
      </ButtonBase>
      <ButtonBase
        component={RouterLink}
        to={list ? shoppingPath(plan._id) : shopPath(plan._id)}
        aria-label={
          list ? `Open shopping list for ${plan.name}, ${list.got} of ${list.total} got` : `Shop for ${plan.name}`
        }
        sx={{
          flexShrink: 0,
          width: { xs: list ? 100 : 76, sm: 112 },
          flexDirection: "column",
          gap: 0.25,
          borderLeft: 1,
          borderColor: "divider",
          color: "primary.main",
          bgcolor: list ? "action.selected" : undefined,
          "&:hover": { bgcolor: "action.hover" },
        }}
      >
        {list ? <ChecklistIcon fontSize="small" /> : <ShoppingCartOutlinedIcon fontSize="small" />}
        <Typography component="span" variant="body2" sx={{ fontWeight: 500 }}>
          {list ? "Open list" : "Shop"}
        </Typography>
        {list && (
          <Typography component="span" variant="caption" color="text.secondary">
            {list.got} of {list.total} got
          </Typography>
        )}
      </ButtonBase>
    </Box>
  );
}

/** The way from the recipes to planning and shopping: a row for every meal plan I am on. */
export default function PlanStrip() {
  const { data: plans, isLoading } = usePlansOverview(format(today(), DAY));
  const [all, setAll] = useState(false);

  if (isLoading) return <Skeleton variant="rounded" height={88} sx={{ mb: 2 }} />;
  if (!plans?.length) return null;

  return (
    <Card component="section" aria-label="Meal plans" variant="outlined" sx={{ ...cardSx, mb: 2 }}>
      {(all ? plans : plans.slice(0, SHOWN)).map((plan) => (
        <PlanRow key={plan._id} plan={plan} />
      ))}
      {plans.length > SHOWN && (
        <Box sx={{ borderTop: 1, borderColor: "divider" }}>
          <Button fullWidth onClick={() => setAll((v) => !v)} sx={{ minHeight: 44 }}>
            {all ? "Show fewer" : `All ${plans.length} plans`}
          </Button>
        </Box>
      )}
    </Card>
  );
}
