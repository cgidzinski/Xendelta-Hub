import { useSearchParams } from "react-router-dom";
import { useLocalStorageState } from "../../../hooks/useLocalStorageState";
import { useMealPlans } from "../../../hooks/xenkitchen/usePlan";

/** The meal plan the plan pages are on: from the address, else the plan last used. */
export function useMealPlan() {
  const [params, setParams] = useSearchParams();
  const { data: plans = [], isLoading } = useMealPlans();
  const [saved, setSaved] = useLocalStorageState<string>(
    "xenkitchen:plan:id",
    "",
    (v): v is string => typeof v === "string",
  );
  const plan = plans.find((p) => p._id === params.get("plan")) ?? plans.find((p) => p._id === saved) ?? plans[0];

  const choose = (planId: string) => {
    setSaved(planId);
    setParams({ plan: planId }, { replace: true });
  };

  return { plans, plan, isLoading, choose };
}
