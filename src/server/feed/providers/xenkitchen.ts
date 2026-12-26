import { mealsLabel } from "../../../shared/xenkitchen/shopping";
import { plansOverview } from "../../utils/xenKitchenPlans";
import type { AttentionProvider } from "./types";

const SHOWN = 2;

/**
 * What's for dinner, and a shopping list that is under way. A meal card shows only on a day with something planned; a
 * list card for as long as a list is open. Neither counts towards the app's badge: they
 * are reminders, not things overdue.
 */
export const kitchenProvider: AttentionProvider = {
  key: "xenkitchen",
  async fetch(userId, context) {
    const today = context?.today ?? new Date().toISOString().slice(0, 10);
    const plans = await plansOverview(userId, today);
    const meals = plans
      .filter((p) => p.today.length > 0)
      .slice(0, SHOWN)
      .map((p) => {
        const only = p.today.length === 1 ? p.today[0].item_id : null;
        return {
          key: `xenkitchen:today:${p._id}`,
          app: "xenkitchen",
          severity: "info" as const,
          title: mealsLabel(p.today) ?? "",
          subtitle: `Meal plan · ${p.name}`,
          link: only ? `/internal/xenkitchen/${only}` : `/internal/xenkitchen/plan?plan=${p._id}`,
          count: 0,
        };
      });
    const lists = plans
      .filter((p) => p.shopping)
      .slice(0, SHOWN)
      .map((p) => {
        const s = p.shopping!;
        const left = s.total - s.got;
        return {
          key: `xenkitchen:shopping:${p._id}`,
          app: "xenkitchen",
          severity: "info" as const,
          title: left ? `${left} ${left === 1 ? "thing" : "things"} to buy` : "Your shopping list is all ticked",
          subtitle: `Shopping list · ${p.name}${s.got && left ? ` · ${s.got} of ${s.total} got` : ""}`,
          link: `/internal/xenkitchen/plan/shopping?plan=${p._id}`,
          count: 0,
        };
      });
    return [...meals, ...lists];
  },
};
