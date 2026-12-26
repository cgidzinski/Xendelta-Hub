import { useState } from "react";
import { Link as RouterLink, useNavigate } from "react-router-dom";
import { Box, Button, Checkbox, Stack, Typography } from "@mui/material";
import RestaurantIcon from "@mui/icons-material/Restaurant";
import { addDays, format, parseISO } from "date-fns";
import { useSnackbar } from "notistack";
import { PLAN_VIEW_MAX_DAYS } from "@shared/xenkitchen/shopping";
import ErrorDisplay from "../../../components/ErrorDisplay";
import EmptyState from "../../../components/ui/EmptyState";
import ListSkeleton from "../../../components/ui/ListSkeleton";
import PageContainer from "../../../components/ui/PageContainer";
import PageHeader from "../../../components/ui/PageHeader";
import { cardSx } from "../../../components/ui/surfaceStyles";
import { useKitchenSocket } from "../../../hooks/xenkitchen/useKitchenSocket";
import { usePlan, useSetShoppingMeals, useShoppingList, type PlanEntry } from "../../../hooks/xenkitchen/usePlan";
import { useTitle } from "../../../hooks/useTitle";
import MealTile from "./components/MealTile";
import { bottomBarSx } from "./components/planStyles";
import { DAY, dayLabel, planPath, shoppingPath, today } from "./planDays";
import { useTimers } from "./timers/TimerProvider";
import { useMealPlan } from "./useMealPlan";

/** Days whose recipes are ticked to begin with. */
const FIRST_DAYS = 7;

/** Pick what to shop for: whole days of the meal plan, or single recipes. Also changes what an open list is for. */
export default function ShopFor() {
  useTitle("Shop");
  useKitchenSocket();
  const navigate = useNavigate();
  const { enqueueSnackbar } = useSnackbar();
  const { barShown } = useTimers();
  const { plans, plan, isLoading } = useMealPlan();
  const now = today();
  const ahead = usePlan(plan?._id, format(now, DAY), format(addDays(now, PLAN_VIEW_MAX_DAYS - 1), DAY));
  const list = useShoppingList(plan?._id);
  const save = useSetShoppingMeals();
  // What was ticked by hand; until then it is what the open list is for, or the next week.
  const [ticked, setTicked] = useState<Set<string> | null>(null);

  if (isLoading || !plan) return <ListSkeleton rows={4} height={96} />;

  const open = !!list.data?.open;
  // The open list can be for a meal whose day has passed.
  const listed = list.data?.meals ?? [];
  const planned = (ahead.data ?? []).filter((m) => m.item_id && !m.bought && !listed.some((l) => l._id === m._id));
  const meals = [...listed, ...planned].sort((a, b) => a.date.localeCompare(b.date));
  const lastFirstDay = format(addDays(now, FIRST_DAYS - 1), DAY);
  const isTicked = (m: PlanEntry) => (ticked ? ticked.has(m._id) : open ? listed.includes(m) : m.date <= lastFirstDay);
  const picked = meals.filter(isTicked);
  const days = [...new Set(meals.map((m) => m.date))];

  const set = (changed: PlanEntry[], on: boolean) => {
    const next = new Set(picked.map((m) => m._id));
    for (const m of changed) {
      if (on) next.add(m._id);
      else next.delete(m._id);
    }
    setTicked(next);
  };
  const make = () =>
    save.mutate(
      { planId: plan._id, meal_ids: picked.map((m) => m._id) },
      {
        onSuccess: () => navigate(shoppingPath(plan._id), { replace: true }),
        onError: (e) => enqueueSnackbar((e as Error).message || "Couldn't make the list", { variant: "error" }),
      },
    );

  const recipes = `${picked.length} ${picked.length === 1 ? "recipe" : "recipes"}`;
  const failed = [ahead, list].find((q) => q.isError && !q.data);
  return (
    <PageContainer width="narrow">
      <PageHeader
        title="Shop for"
        subtitle={plans.length > 1 ? plan.name : undefined}
        onBack={() => navigate(open ? shoppingPath(plan._id) : "/internal/xenkitchen")}
      />
      {failed ? (
        <ErrorDisplay error={failed.error as Error} onRetry={() => failed.refetch()} />
      ) : !ahead.data || !list.data ? (
        <ListSkeleton rows={4} height={96} />
      ) : meals.length === 0 ? (
        <EmptyState
          icon={<RestaurantIcon />}
          title="Nothing to shop for"
          description="Recipes you plan show up here until their ingredients are bought."
          action={
            <Button component={RouterLink} to={planPath(plan._id)} variant="contained">
              Open meal plan
            </Button>
          }
        />
      ) : (
        <>
          <Stack spacing={1}>
            {days.map((date) => {
              const inDay = meals.filter((m) => m.date === date);
              const on = inDay.filter(isTicked).length;
              const label = dayLabel(parseISO(date));
              return (
                <Box key={date} component="section" aria-label={label} sx={{ ...cardSx, pb: 1 }}>
                  <Box component="label" sx={{ display: "flex", alignItems: "center", cursor: "pointer" }}>
                    <Checkbox
                      checked={on === inDay.length}
                      indeterminate={on > 0 && on < inDay.length}
                      onChange={() => set(inDay, on < inDay.length)}
                      slotProps={{ input: { "aria-label": `Everything on ${label}` } }}
                      sx={{ width: 48, height: 48 }}
                    />
                    <Typography variant="body2" sx={{ fontWeight: 600 }}>
                      {label}
                    </Typography>
                  </Box>
                  {inDay.map((m) => (
                    <Box
                      key={m._id}
                      component="label"
                      sx={{
                        display: "flex",
                        alignItems: "center",
                        minHeight: 60,
                        pr: 1.5,
                        cursor: "pointer",
                        "&:hover": { bgcolor: "action.hover" },
                      }}
                    >
                      <Checkbox
                        checked={isTicked(m)}
                        onChange={(e) => set([m], e.target.checked)}
                        slotProps={{ input: { "aria-label": `${m.title}, ${label}` } }}
                        sx={{ width: 48, height: 48 }}
                      />
                      <MealTile kind="recipe" photo={m.photo} color={m.color} icon={m.icon} />
                      <Typography sx={{ ml: 1.5, minWidth: 0, fontWeight: 500, lineHeight: 1.35 }}>
                        {m.title}
                      </Typography>
                    </Box>
                  ))}
                </Box>
              );
            })}
          </Stack>
          <Box sx={{ ...bottomBarSx, ...(barShown && { pb: 11 }) }}>
            <Button
              variant="contained"
              fullWidth
              disabled={picked.length === 0 || save.isPending}
              onClick={make}
              sx={{ minHeight: 48 }}
            >
              {picked.length === 0
                ? "Tick a day or a recipe"
                : open
                  ? `Update list for ${recipes}`
                  : `Make list from ${recipes}`}
            </Button>
          </Box>
        </>
      )}
    </PageContainer>
  );
}
