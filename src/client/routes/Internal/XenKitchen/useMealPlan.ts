import { useSearchParams } from "react-router-dom";
import { format } from "date-fns";
import { useLocalStorageState } from "../../../hooks/useLocalStorageState";
import { useMealPlans } from "../../../hooks/xenkitchen/usePlan";
import { DAY, dayFromParam, today, weekOf, weekRange } from "./planDays";

/** The meal plan and week the plan pages are on: from the address, else the plan last used and this week. */
export function useMealPlan() {
  const [params, setParams] = useSearchParams();
  const { data: plans = [], isLoading } = useMealPlans();
  const [saved, setSaved] = useLocalStorageState<string>(
    "xenkitchen:plan:id",
    "",
    (v): v is string => typeof v === "string",
  );
  const plan = plans.find((p) => p._id === params.get("plan")) ?? plans.find((p) => p._id === saved) ?? plans[0];
  const weekStart = weekOf(dayFromParam(params.get("week")) ?? today());

  const set = (next: { plan?: string; week?: Date }) => {
    const p = new URLSearchParams(params);
    if (next.plan) {
      setSaved(next.plan);
      p.set("plan", next.plan);
    }
    if (next.week) p.set("week", format(next.week, DAY));
    setParams(p, { replace: true });
  };

  return { plans, plan, isLoading, weekStart, ...weekRange(weekStart), set };
}
