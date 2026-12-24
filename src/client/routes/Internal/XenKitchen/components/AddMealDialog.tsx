import { useEffect, useMemo, useState } from "react";
import { Box, Button, Chip, IconButton, InputAdornment, MenuItem, TextField, Typography } from "@mui/material";
import AddIcon from "@mui/icons-material/Add";
import CheckIcon from "@mui/icons-material/Check";
import RestaurantIcon from "@mui/icons-material/Restaurant";
import SearchIcon from "@mui/icons-material/Search";
import { format, parseISO } from "date-fns";
import { useSnackbar } from "notistack";
import { EMPTY_FILTERS } from "@shared/xenkitchen/kitchen";
import { PLAN_SLOTS, PLAN_SLOT_LABELS, PLAN_TEXT_MAX, type PlanSlot } from "@shared/xenkitchen/shopping";
import ResponsiveDialog from "../../../../components/ui/ResponsiveDialog";
import SectionLabel from "../../../../components/ui/SectionLabel";
import { useKitchenBooks, useKitchenItems } from "../../../../hooks/xenkitchen/useKitchen";
import { useLocalStorageState } from "../../../../hooks/useLocalStorageState";
import { useAddPlanEntry, type PlanEntry } from "../../../../hooks/xenkitchen/usePlan";
import { DAY } from "../planDays";
import { mealTileSx, planGroupSx } from "./planStyles";

interface AddMealDialogProps {
  /** The day meals are going on, or null when closed. */
  day: Date | null;
  planId: string;
  /** The week's meals, to say where a recipe already is. */
  entries: PlanEntry[];
  onClose: () => void;
}

// Meals that need no recipe. Anything else can be typed.
const NO_RECIPE = ["Leftovers", "Eating out", "Takeaway"];

/** Put meals on a day: recipes from any of my recipe books, or a line of text. It stays open, so several can be added in one go. */
export default function AddMealDialog({ day, planId, entries, onClose }: AddMealDialogProps) {
  const { enqueueSnackbar } = useSnackbar();
  const [q, setQ] = useState("");
  const [slot, setSlot] = useState<PlanSlot>("");
  const add = useAddPlanEntry();
  // Recipes come from one of my books at a time: the one last planned from, until another is picked.
  const { books } = useKitchenBooks();
  const [savedBook, setSavedBook] = useLocalStorageState<string>(
    "xenkitchen:plan:book",
    "",
    (v): v is string => typeof v === "string",
  );
  const book = books.find((b) => b._id === savedBook) ?? books[0];
  const { items, isLoading } = useKitchenItems(EMPTY_FILTERS, book?._id);
  const date = day ? format(day, DAY) : "";
  useEffect(() => {
    if (day) {
      setQ("");
      setSlot("");
    }
  }, [day]);

  // Only things you cook from a recipe: the "instructions" kind (what's on a box) has no ingredients to shop for.
  const needle = q.trim().toLowerCase();
  const matches = useMemo(
    () => items.filter((i) => i.layout === "recipe" && (!needle || i.title.toLowerCase().includes(needle))),
    [items, needle],
  );
  const today = entries.filter((e) => e.date === date);
  const typed = q.trim().slice(0, PLAN_TEXT_MAX);
  const suggestions = typed && !NO_RECIPE.some((s) => s.toLowerCase() === needle) ? [typed, ...NO_RECIPE] : NO_RECIPE;

  const put = (what: { item_id: string } | { text: string }) =>
    add.mutate(
      { planId, date, slot, ...what },
      { onError: (e) => enqueueSnackbar((e as Error).message || "Couldn't add it", { variant: "error" }) },
    );

  /** "Serves 4 · on Monday and Saturday", so a week isn't planned as the same meal by accident. */
  const where = (itemId: string, servings: number | null) => {
    const days = [
      ...new Set(entries.filter((e) => e.item_id === itemId).map((e) => format(parseISO(e.date), "EEE d"))),
    ];
    return [servings ? `Serves ${servings}` : "", days.length ? `on ${days.join(" and ")}` : ""]
      .filter(Boolean)
      .join(" · ");
  };

  return (
    <ResponsiveDialog
      open={!!day}
      onClose={onClose}
      maxWidth="xs"
      title={
        <Box>
          {day ? `Add to ${format(day, "EEEE")}` : ""}
          <Typography variant="body2" color="text.secondary">
            {day ? format(day, "MMM d") : ""}
            {today.length > 0 && ` · ${today.length} planned`}
          </Typography>
        </Box>
      }
      actions={
        <Button variant="contained" onClick={onClose}>
          Done
        </Button>
      }
    >
      <Box role="group" aria-label="When in the day" sx={{ display: "flex", gap: 1, flexWrap: "wrap", mb: 1.5 }}>
        {PLAN_SLOTS.map((s) => (
          <Chip
            key={s || "any"}
            label={PLAN_SLOT_LABELS[s]}
            variant={slot === s ? "filled" : "outlined"}
            color={slot === s ? "primary" : "default"}
            aria-pressed={slot === s}
            onClick={() => setSlot(s)}
            sx={{ height: 36, px: 0.5 }}
          />
        ))}
      </Box>
      <TextField
        fullWidth
        size="small"
        placeholder="Search recipes, or type anything"
        value={q}
        onChange={(e) => setQ(e.target.value)}
        slotProps={{
          input: {
            startAdornment: (
              <InputAdornment position="start">
                <SearchIcon fontSize="small" />
              </InputAdornment>
            ),
          },
          htmlInput: { "aria-label": "Search recipes, or type anything", maxLength: 120 },
        }}
      />

      <SectionLabel sx={{ color: "text.secondary", mt: 2.5 }}>Without a recipe</SectionLabel>
      <Box sx={{ ...planGroupSx, display: "flex", gap: 1, flexWrap: "wrap", p: 1.25 }}>
        {suggestions.map((text) => {
          const added = today.some((e) => !e.item_id && e.title.toLowerCase() === text.toLowerCase());
          return (
            <Chip
              key={text}
              label={text}
              variant="outlined"
              icon={added ? <CheckIcon /> : <AddIcon />}
              disabled={added || add.isPending}
              onClick={() => put({ text })}
              sx={{ height: 36, maxWidth: "100%" }}
            />
          );
        })}
      </Box>

      <Box sx={{ display: "flex", alignItems: "center", gap: 1, mt: 2.5, mb: 1 }}>
        <SectionLabel sx={{ color: "text.secondary", mb: 0 }}>Recipes in</SectionLabel>
        {books.length > 1 ? (
          <TextField
            select
            variant="standard"
            value={book?._id ?? ""}
            onChange={(e) => setSavedBook(e.target.value)}
            slotProps={{ htmlInput: { "aria-label": "Recipe book" } }}
            sx={{ minWidth: 0, flex: 1 }}
          >
            {books.map((b) => (
              <MenuItem key={b._id} value={b._id}>
                {b.name}
              </MenuItem>
            ))}
          </TextField>
        ) : (
          <SectionLabel sx={{ color: "text.secondary", mb: 0 }}>{book?.name}</SectionLabel>
        )}
      </Box>
      {isLoading ? (
        <Typography variant="body2" color="text.secondary" sx={{ p: 1 }}>
          Loading…
        </Typography>
      ) : matches.length === 0 ? (
        <Typography variant="body2" color="text.secondary" sx={{ p: 1 }}>
          {items.length === 0 ? "This book has no recipes yet." : "No recipes match."}
        </Typography>
      ) : (
        <Box sx={{ ...planGroupSx, py: 0.5 }}>
          {matches.map((item) => {
            const added = today.some((e) => e.item_id === item._id);
            const title = item.title || "Untitled";
            return (
              <Box key={item._id} sx={{ display: "flex", alignItems: "center", gap: 1.5, minHeight: 56, pl: 1 }}>
                <Box sx={mealTileSx} aria-hidden>
                  <RestaurantIcon fontSize="small" />
                </Box>
                <Box sx={{ flex: 1, minWidth: 0 }}>
                  <Typography noWrap>{title}</Typography>
                  <Typography variant="caption" color="text.secondary" noWrap component="div">
                    {where(item._id, item.servings ?? null)}
                  </Typography>
                </Box>
                <IconButton
                  color="primary"
                  aria-label={added ? `Add ${title} again` : `Add ${title}`}
                  disabled={add.isPending}
                  onClick={() => put({ item_id: item._id })}
                  sx={{ width: 44, height: 44 }}
                >
                  {added ? <CheckIcon /> : <AddIcon />}
                </IconButton>
              </Box>
            );
          })}
        </Box>
      )}
    </ResponsiveDialog>
  );
}
