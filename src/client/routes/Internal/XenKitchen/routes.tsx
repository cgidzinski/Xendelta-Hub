import { Route } from "react-router-dom";
import { lazyPage } from "../../../utils/lazyPage";

const TimerLayout = lazyPage(() => import("./timers/TimerLayout"));
const XenKitchen = lazyPage(() => import("./XenKitchen"));
const XenKitchenItemDetail = lazyPage(() => import("./ItemDetail"));
const XenKitchenMealPlan = lazyPage(() => import("./MealPlan"));
const XenKitchenShopFor = lazyPage(() => import("./ShopFor"));
const XenKitchenShoppingList = lazyPage(() => import("./ShoppingList"));

// XenKitchen: routes mounted under /internal by main.tsx.
export const xenkitchenRoutes = (
  <Route path="xenkitchen" element={<TimerLayout />}>
    <Route index element={<XenKitchen />} />
    <Route path="plan" element={<XenKitchenMealPlan />} />
    <Route path="plan/shop" element={<XenKitchenShopFor />} />
    <Route path="plan/shopping" element={<XenKitchenShoppingList />} />
    <Route path=":id" element={<XenKitchenItemDetail />} />
  </Route>
);
