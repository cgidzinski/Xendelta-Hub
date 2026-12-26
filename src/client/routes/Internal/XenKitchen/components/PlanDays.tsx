import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { Box, Button, ButtonBase, IconButton, Typography } from "@mui/material";
import AddIcon from "@mui/icons-material/Add";
import KeyboardArrowDownIcon from "@mui/icons-material/KeyboardArrowDown";
import KeyboardArrowUpIcon from "@mui/icons-material/KeyboardArrowUp";
import { addDays, differenceInCalendarDays, format } from "date-fns";
import { PLAN_SLOT_LABELS } from "@shared/xenkitchen/shopping";
import ErrorDisplay from "../../../../components/ErrorDisplay";
import ListSkeleton from "../../../../components/ui/ListSkeleton";
import { cardSx } from "../../../../components/ui/surfaceStyles";
import { usePlanRanges, type PlanEntry } from "../../../../hooks/xenkitchen/usePlan";
import { RADIUS } from "../../../../theme";
import { DAY, dayLabel, today } from "../planDays";
import { useTimers } from "../timers/TimerProvider";
import AddMealDialog from "./AddMealDialog";
import MealSheet from "./MealSheet";
import MealTile from "./MealTile";

/** Days fetched at a time, and how far ahead scrolling goes (a year). */
const CHUNK = 28;
const MAX_CHUNKS = 13;

/** One meal on a day: tap it for everything to do with it. */
function MealButton({ meal, onOpen }: { meal: PlanEntry; onOpen: () => void }) {
  const detail = [meal.slot && PLAN_SLOT_LABELS[meal.slot], meal.bought && "Bought"].filter(Boolean).join(" · ");
  return (
    <ButtonBase
      onClick={onOpen}
      aria-haspopup="dialog"
      sx={{
        width: "100%",
        gap: 1.5,
        borderRadius: RADIUS.lg,
        justifyContent: "flex-start",
        textAlign: "left",
        "&:hover": { bgcolor: "action.hover" },
      }}
    >
      <MealTile kind={meal.item_id ? "recipe" : "text"} photo={meal.photo} color={meal.color} icon={meal.icon} />
      <Box component="span" sx={{ minWidth: 0 }}>
        <Typography component="span" noWrap sx={{ display: "block", fontWeight: 600, lineHeight: 1.35 }}>
          {meal.title}
        </Typography>
        {detail && (
          <Typography component="span" variant="body2" color="text.secondary" noWrap sx={{ display: "block" }}>
            {detail}
          </Typography>
        )}
      </Box>
    </ButtonBase>
  );
}

interface PlanDaysProps {
  planId: string;
  /** How many runs of days before today to show. */
  earlier: number;
}

/** A plan's days, one after another: from today, going on as it is scrolled. Days before today show when asked for. */
export default function PlanDays({ planId, earlier }: PlanDaysProps) {
  const now = today();
  const { barShown } = useTimers();
  const [ahead, setAhead] = useState(1);
  const [adding, setAdding] = useState<Date | null>(null);
  const [openId, setOpenId] = useState<string | null>(null);

  const starts = Array.from({ length: earlier + ahead }, (_, i) => addDays(now, (i - earlier) * CHUNK));
  const ranges = usePlanRanges(
    planId,
    starts.map((s) => ({ from: format(s, DAY), to: format(addDays(s, CHUNK - 1), DAY) })),
  );
  const entries = ranges.flatMap((r) => r.data ?? []);
  const open = entries.find((e) => e._id === openId);

  // More days when the end comes near.
  const end = useRef<HTMLDivElement>(null);
  const lastLoaded = !!ranges[ranges.length - 1]?.data;
  useEffect(() => {
    if (!end.current || !lastLoaded || ahead >= MAX_CHUNKS) return;
    const observer = new IntersectionObserver(
      (seen) => seen.some((e) => e.isIntersecting) && setAhead((n) => Math.min(MAX_CHUNKS, n + 1)),
      { rootMargin: "600px" },
    );
    observer.observe(end.current);
    return () => observer.disconnect();
  }, [ahead, lastLoaded]);

  // Scrolled away from today: offer the way back, pointing at where it is.
  const todayRow = useRef<HTMLDivElement>(null);
  const [away, setAway] = useState<"up" | "down" | null>(null);
  const firstLoaded = !!ranges[0]?.data;
  const todayLoaded = !!ranges[earlier]?.data;
  useEffect(() => {
    if (!todayRow.current) return;
    const observer = new IntersectionObserver(([e]) =>
      setAway(e.isIntersecting ? null : e.boundingClientRect.top < 0 ? "up" : "down"),
    );
    observer.observe(todayRow.current);
    return () => observer.disconnect();
  }, [todayLoaded]);
  const toToday = () => todayRow.current?.scrollIntoView({ block: "center" });

  // Earlier days go in above, so keep the day that was first in view instead of jumping to weeks ago.
  const list = useRef<HTMLDivElement>(null);
  const settled = useRef(0);
  useLayoutEffect(() => {
    if (!firstLoaded || settled.current === earlier) return;
    const added = earlier - settled.current;
    settled.current = earlier;
    if (added > 0) {
      const first = format(addDays(today(), -(earlier - added) * CHUNK), DAY);
      list.current?.querySelector(`[data-day="${first}"]`)?.scrollIntoView({ block: "center" });
    }
  }, [earlier, firstLoaded]);

  return (
    <Box ref={list} sx={{ display: "flex", flexDirection: "column", gap: 1 }}>
      {starts.map((start, i) => {
        const range = ranges[i];
        const key = format(start, DAY);
        if (range.isError && !range.data) {
          return <ErrorDisplay key={key} error={range.error as Error} onRetry={() => range.refetch()} />;
        }
        if (!range.data) return <ListSkeleton key={key} rows={6} height={60} />;
        return Array.from({ length: CHUNK }, (_, n) => {
          const day = addDays(start, n);
          const date = format(day, DAY);
          const offset = differenceInCalendarDays(day, now);
          const isToday = offset === 0;
          const meals = range.data.filter((e) => e.date === date);
          const label = dayLabel(day);
          const addLabel = `Add a meal on ${format(day, "EEEE, MMMM d")}`;
          // Days with nothing planned are one quiet line, so the planned ones stand out.
          if (meals.length === 0) {
            return (
              <Box key={date} data-day={date} ref={isToday ? todayRow : undefined}>
                <ButtonBase
                  aria-label={addLabel}
                  onClick={() => setAdding(day)}
                  sx={{
                    width: "100%",
                    minHeight: 48,
                    pl: 1.625,
                    pr: 1.25,
                    justifyContent: "space-between",
                    borderRadius: RADIUS.lg,
                    color: "text.secondary",
                    "&:hover": { bgcolor: "action.hover" },
                  }}
                >
                  <Typography component="span" variant="body2" color={isToday ? "primary" : "inherit"}>
                    {label}
                  </Typography>
                  <AddIcon fontSize="small" />
                </ButtonBase>
              </Box>
            );
          }
          return (
            <Box
              key={date}
              data-day={date}
              ref={isToday ? todayRow : undefined}
              component="section"
              aria-label={format(day, "EEEE, MMMM d")}
              sx={{ ...cardSx, pl: 1.5, pr: 0.5, pb: 1 }}
            >
              <Box sx={{ display: "flex", alignItems: "center" }}>
                <Typography
                  component="h2"
                  variant="body2"
                  sx={{ flex: 1, fontWeight: 600, color: isToday ? "primary.main" : "text.primary" }}
                >
                  {label}
                </Typography>
                <IconButton
                  aria-label={addLabel}
                  onClick={() => setAdding(day)}
                  sx={{ width: 44, height: 44, color: "text.secondary" }}
                >
                  <AddIcon fontSize="small" />
                </IconButton>
              </Box>
              <Box sx={{ display: "flex", flexDirection: "column", gap: 0.5, pr: 1 }}>
                {meals.map((m) => (
                  <MealButton key={m._id} meal={m} onOpen={() => setOpenId(m._id)} />
                ))}
              </Box>
            </Box>
          );
        });
      })}
      <div ref={end} />

      {away && (
        <Button
          variant="outlined"
          startIcon={away === "up" ? <KeyboardArrowUpIcon /> : <KeyboardArrowDownIcon />}
          onClick={toToday}
          sx={{
            position: "fixed",
            zIndex: "appBar",
            left: "50%",
            transform: "translateX(-50%)",
            bottom: barShown ? 92 : 24,
            minHeight: 44,
            borderRadius: RADIUS.pill,
            bgcolor: "background.paper",
            "&:hover": { bgcolor: "background.paper" },
          }}
        >
          Today
        </Button>
      )}

      <AddMealDialog day={adding} planId={planId} entries={entries} onClose={() => setAdding(null)} />
      {open && <MealSheet entry={open} planId={planId} onClose={() => setOpenId(null)} />}
    </Box>
  );
}
