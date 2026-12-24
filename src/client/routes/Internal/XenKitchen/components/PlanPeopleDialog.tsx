import { useState } from "react";
import { Box, Button, IconButton, Tooltip, Typography } from "@mui/material";
import CloseIcon from "@mui/icons-material/Close";
import { useSnackbar } from "notistack";
import { MEAL_PLAN_PEOPLE_MAX } from "@shared/xenkitchen/shopping";
import ResponsiveDialog from "../../../../components/ui/ResponsiveDialog";
import SectionLabel from "../../../../components/ui/SectionLabel";
import PeoplePicker from "../../../../components/PeoplePicker";
import UserAvatar from "../../../../components/user/UserAvatar";
import { useAuth } from "../../../../contexts/AuthContext";
import type { SearchedUser } from "../../../../hooks/people/usePeople";
import { useAddPlanPeople, useRemovePlanPerson, type MealPlan } from "../../../../hooks/xenkitchen/usePlan";
import { planGroupSx } from "./planStyles";

interface Props {
  plan: MealPlan;
  open: boolean;
  onClose: () => void;
}

/** Who uses a meal plan. Everyone on it can plan meals, use the shopping list, and add or remove people. */
export default function PlanPeopleDialog({ plan, open, onClose }: Props) {
  const { enqueueSnackbar } = useSnackbar();
  const { user } = useAuth();
  const addPeople = useAddPlanPeople();
  const remove = useRemovePlanPerson();
  const [picked, setPicked] = useState<SearchedUser[]>([]);
  const failed = (fallback: string) => (e: unknown) =>
    enqueueSnackbar((e as Error).message || fallback, { variant: "error" });

  const add = () =>
    addPeople.mutate(
      { planId: plan._id, userIds: picked.map((p) => p._id) },
      { onSuccess: () => setPicked([]), onError: failed("Couldn't add them") },
    );

  return (
    <ResponsiveDialog
      open={open}
      onClose={onClose}
      maxWidth="xs"
      title={`People on “${plan.name}”`}
      actions={
        <Button variant="contained" onClick={onClose}>
          Done
        </Button>
      }
    >
      <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
        Everyone on a plan can plan meals, use its shopping list, and read the recipes planned on it.
      </Typography>
      <Box sx={{ ...planGroupSx, mb: 2.5 }}>
        {plan.members.map((m) => (
          <Box
            key={m.user_id}
            sx={{
              display: "flex",
              alignItems: "center",
              gap: 1.5,
              minHeight: 52,
              pl: 1.5,
              pr: 0.5,
              "& + &": { borderTop: 1, borderColor: "divider" },
            }}
          >
            <UserAvatar user={m} sx={{ width: 32, height: 32 }}>
              {m.username[0]?.toUpperCase()}
            </UserAvatar>
            <Typography noWrap sx={{ flex: 1, minWidth: 0 }}>
              {m.username}
              {m.user_id === user.id && (
                <Typography component="span" variant="body2" color="text.secondary">
                  {" "}
                  · you
                </Typography>
              )}
              {m.user_id === plan.owner_id && (
                <Typography component="span" variant="body2" color="text.secondary">
                  {" "}
                  · owner
                </Typography>
              )}
            </Typography>
            {m.user_id !== user.id && (
              <Tooltip title="Take off the plan">
                <IconButton
                  aria-label={`Take ${m.username} off the plan`}
                  disabled={remove.isPending}
                  onClick={() =>
                    remove.mutate({ planId: plan._id, userId: m.user_id }, { onError: failed("Couldn't remove them") })
                  }
                  sx={{ width: 44, height: 44 }}
                >
                  <CloseIcon fontSize="small" />
                </IconButton>
              </Tooltip>
            )}
          </Box>
        ))}
      </Box>
      {plan.members.length < MEAL_PLAN_PEOPLE_MAX && (
        <>
          <SectionLabel sx={{ color: "text.secondary" }}>Add people</SectionLabel>
          <PeoplePicker value={picked} onChange={setPicked} excludeIds={plan.members.map((m) => m.user_id)} />
          {picked.length > 0 && (
            <Button
              variant="contained"
              fullWidth
              onClick={add}
              disabled={addPeople.isPending}
              sx={{ mt: 1.5, height: 44 }}
            >
              Add {picked.length === 1 ? picked[0].username : `${picked.length} people`}
            </Button>
          )}
        </>
      )}
    </ResponsiveDialog>
  );
}
