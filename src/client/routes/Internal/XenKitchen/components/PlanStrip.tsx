import { useState } from "react";
import { Link as RouterLink } from "react-router-dom";
import { Box, Button, Card, Divider, Skeleton, Stack, Typography } from "@mui/material";
import CalendarMonthIcon from "@mui/icons-material/CalendarMonth";
import ShoppingCartOutlinedIcon from "@mui/icons-material/ShoppingCartOutlined";
import { format } from "date-fns";
import { mealsLabel } from "@shared/xenkitchen/shopping";
import SectionLabel from "../../../../components/ui/SectionLabel";
import { cardSx } from "../../../../components/ui/surfaceStyles";
import { usePlansOverview } from "../../../../hooks/xenkitchen/usePlan";
import { DAY, planPath, shoppingPath, today } from "../planDays";

/** Plans shown before "All n plans". */
const SHOWN = 3;

/**
 * The way from the recipes to planning and shopping: every meal plan I am on, each with what is planned today, and a
 * button for its shopping list when one has been made and still has things to buy.
 */
export default function PlanStrip() {
  const { data: plans, isLoading } = usePlansOverview(format(today(), DAY));
  const [all, setAll] = useState(false);

  if (isLoading) return <Skeleton variant="rounded" height={104} sx={{ mb: 2 }} />;
  if (!plans?.length) return null;
  const shown = all ? plans : plans.slice(0, SHOWN);

  return (
    <Box component="section" aria-label="Meal plans" sx={{ mb: 2 }}>
      <Stack direction="row" alignItems="center" justifyContent="space-between">
        <SectionLabel>{plans.length === 1 ? "Meal plan" : "Meal plans"}</SectionLabel>
        {plans.length > SHOWN && (
          <Button size="small" onClick={() => setAll((v) => !v)} sx={{ minHeight: 44, mt: -1 }}>
            {all ? "Show fewer" : `All ${plans.length} plans`}
          </Button>
        )}
      </Stack>
      {/* A list on a phone; side by side where there is room, so several plans don't push the recipes down. */}
      <Card
        variant="outlined"
        sx={{
          ...cardSx,
          display: "grid",
          gridTemplateColumns: { xs: "1fr", md: "repeat(auto-fill, minmax(320px, 1fr))" },
        }}
      >
        {shown.map((plan, i) => (
          <Box key={plan._id}>
            {i > 0 && <Divider sx={{ display: { md: "none" } }} />}
            <Box sx={{ p: 1.5 }}>
              <Typography variant="subtitle2" noWrap>
                {plan.name}
                {plan.people > 1 && (
                  <Typography component="span" variant="body2" color="text.secondary">
                    {" "}
                    · {plan.people} people
                  </Typography>
                )}
              </Typography>
              <Stack direction="row" spacing={1} sx={{ mt: 1 }}>
                <Button
                  component={RouterLink}
                  to={planPath(plan._id)}
                  variant="outlined"
                  color="inherit"
                  startIcon={<CalendarMonthIcon color="primary" />}
                  aria-label={`Meal plan ${plan.name}: ${mealsLabel(plan.today) ?? "nothing planned today"}`}
                  sx={{ flex: 1, minWidth: 0, height: 44, justifyContent: "flex-start", borderColor: "divider" }}
                >
                  <Box component="span" sx={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                    {mealsLabel(plan.today) ?? "Nothing planned today"}
                  </Box>
                </Button>
                {plan.shopping && (
                  <Button
                    component={RouterLink}
                    to={shoppingPath(plan._id)}
                    variant="outlined"
                    startIcon={<ShoppingCartOutlinedIcon />}
                    aria-label={`Shopping list for ${plan.name}: ${plan.shopping.to_buy} to buy`}
                    sx={{ flexShrink: 0, height: 44, whiteSpace: "nowrap" }}
                  >
                    {plan.shopping.to_buy} to buy
                  </Button>
                )}
              </Stack>
            </Box>
          </Box>
        ))}
      </Card>
    </Box>
  );
}
