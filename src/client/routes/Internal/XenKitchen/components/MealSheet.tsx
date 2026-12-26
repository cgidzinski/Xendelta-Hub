import { useState } from "react";
import { Link as RouterLink } from "react-router-dom";
import {
  Box,
  Button,
  Chip,
  FormControlLabel,
  IconButton,
  Stack,
  Switch,
  ToggleButton,
  ToggleButtonGroup,
  Typography,
} from "@mui/material";
import AddIcon from "@mui/icons-material/Add";
import DeleteOutlineIcon from "@mui/icons-material/DeleteOutline";
import RemoveIcon from "@mui/icons-material/Remove";
import { addDays, differenceInCalendarDays, format, isSameDay, parseISO } from "date-fns";
import { closeSnackbar, useSnackbar } from "notistack";
import ResponsiveDialog from "../../../../components/ui/ResponsiveDialog";
import {
  useAddPlanEntry,
  useRemovePlanEntry,
  useUpdatePlanEntry,
  type PlanEntry,
} from "../../../../hooks/xenkitchen/usePlan";
import { DAY, today } from "../planDays";
import SlotChips from "./SlotChips";

/** How many days a meal can be moved to or repeated on from here. */
const TARGET_DAYS = 14;

/** Everything to do with one planned meal: open it, how many it is for, when, move, repeat or remove it. */
export default function MealSheet({
  entry,
  planId,
  onClose,
}: {
  entry: PlanEntry;
  planId: string;
  onClose: () => void;
}) {
  const { enqueueSnackbar } = useSnackbar();
  const update = useUpdatePlanEntry();
  const remove = useRemovePlanEntry();
  const add = useAddPlanEntry();
  const [mode, setMode] = useState<"move" | "repeat">("move");
  const day = parseISO(entry.date);
  const servings = entry.servings ?? entry.recipe_servings;
  const failed = (fallback: string) => (e: unknown) =>
    enqueueSnackbar((e as Error).message || fallback, { variant: "error" });

  // What the meal is, so it can be put on another day or put back.
  const same = entry.item_id ? { item_id: entry.item_id, servings: entry.servings } : { text: entry.title };
  const setServings = (n: number) => {
    if (n < 1 || n > 1000) return;
    update.mutate({ id: entry._id, servings: n }, { onError: failed("Couldn't save") });
  };

  // From today, or from around the meal when it is planned further ahead than the days shown would reach.
  const firstTarget = differenceInCalendarDays(day, today()) >= TARGET_DAYS ? addDays(day, -3) : today();
  const targets = Array.from({ length: TARGET_DAYS }, (_, i) => addDays(firstTarget, i)).filter(
    (d) => !isSameDay(d, day),
  );
  const onDay = (target: Date) => {
    const date = format(target, DAY);
    const where = format(target, "EEEE, MMM d");
    onClose();
    // Promises rather than callbacks: the sheet is closed by the time these finish.
    const saved =
      mode === "move"
        ? update.mutateAsync({ id: entry._id, date })
        : add.mutateAsync({ planId, date, slot: entry.slot, ...same });
    saved.then(
      () =>
        enqueueSnackbar(mode === "move" ? `Moved to ${where}` : `Added to ${where}`, {
          variant: "success",
        }),
      failed(mode === "move" ? "Couldn't move it" : "Couldn't add it"),
    );
  };

  const removeMeal = () => {
    onClose();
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
  };

  return (
    <ResponsiveDialog
      sheet
      open
      onClose={onClose}
      maxWidth="xs"
      title={
        <Box sx={{ minWidth: 0 }}>
          <Box sx={{ overflowWrap: "anywhere" }}>{entry.title}</Box>
          <Typography variant="body2" color="text.secondary">
            {format(day, "EEEE, MMM d")}
          </Typography>
        </Box>
      }
    >
      <Stack spacing={2}>
        {entry.item_id && (
          <Button
            component={RouterLink}
            to={`/internal/xenkitchen/${entry.item_id}`}
            variant="contained"
            fullWidth
            sx={{ minHeight: 44 }}
          >
            Open recipe
          </Button>
        )}
        {entry.item_id && servings !== null && (
          <Stack direction="row" alignItems="center">
            <Typography sx={{ flex: 1 }}>Serves</Typography>
            <IconButton
              aria-label="Fewer servings"
              disabled={servings <= 1}
              onClick={() => setServings(Math.ceil(servings) - 1)}
              sx={{ width: 44, height: 44 }}
            >
              <RemoveIcon />
            </IconButton>
            <Typography sx={{ minWidth: 36, textAlign: "center", fontWeight: 600 }} aria-live="polite">
              {servings}
            </Typography>
            <IconButton
              aria-label="More servings"
              onClick={() => setServings(Math.floor(servings) + 1)}
              sx={{ width: 44, height: 44 }}
            >
              <AddIcon />
            </IconButton>
          </Stack>
        )}
        {entry.item_id && (
          <FormControlLabel
            label="Ingredients bought"
            labelPlacement="start"
            sx={{ justifyContent: "space-between", mx: "0 !important" }}
            control={
              <Switch
                checked={entry.bought}
                disabled={update.isPending}
                onChange={(e) =>
                  update.mutate({ id: entry._id, bought: e.target.checked }, { onError: failed("Couldn't save") })
                }
              />
            }
          />
        )}
        <SlotChips
          value={entry.slot}
          onChange={(slot) =>
            slot !== entry.slot && update.mutate({ id: entry._id, slot }, { onError: failed("Couldn't save") })
          }
        />
        <Box sx={{ borderTop: 1, borderColor: "divider", pt: 2 }}>
          <ToggleButtonGroup
            exclusive
            fullWidth
            size="small"
            value={mode}
            onChange={(_, v: "move" | "repeat" | null) => v && setMode(v)}
            aria-label="Move or repeat this meal"
            sx={{ mb: 1.5 }}
          >
            <ToggleButton value="move">Move to</ToggleButton>
            <ToggleButton value="repeat">Repeat on</ToggleButton>
          </ToggleButtonGroup>
          <Box sx={{ display: "flex", gap: 1, overflowX: "auto", pb: 1 }}>
            {targets.map((d) => (
              <Chip
                key={d.toISOString()}
                variant="outlined"
                label={isSameDay(d, today()) ? "Today" : format(d, "EEE d")}
                aria-label={`${mode === "move" ? "Move to" : "Repeat on"} ${format(d, "EEEE, MMM d")}`}
                onClick={() => onDay(d)}
                sx={{ height: 36, flexShrink: 0 }}
              />
            ))}
          </Box>
        </Box>
        <Button color="error" startIcon={<DeleteOutlineIcon />} onClick={removeMeal} sx={{ minHeight: 44 }}>
          Remove from plan
        </Button>
      </Stack>
    </ResponsiveDialog>
  );
}
