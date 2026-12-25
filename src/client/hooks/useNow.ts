import { useEffect, useState } from "react";
import { addDays, startOfDay } from "date-fns";

type Unit = "second" | "minute" | "day";

const untilNext = (unit: Unit, now: Date) =>
  unit === "second"
    ? 1000 - now.getMilliseconds()
    : unit === "minute"
      ? 60_000 - (now.getSeconds() * 1000 + now.getMilliseconds())
      : startOfDay(addDays(now, 1)).getTime() - now.getTime();

/** The current time, updated as each second, minute or day begins. Rests while the tab is hidden and catches up after. */
export function useNow(unit: Unit): Date {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    let timer: number;
    const tick = () => {
      window.clearTimeout(timer);
      const time = new Date();
      setNow(time);
      if (!document.hidden) timer = window.setTimeout(tick, untilNext(unit, time));
    };
    tick();
    document.addEventListener("visibilitychange", tick);
    return () => {
      document.removeEventListener("visibilitychange", tick);
      window.clearTimeout(timer);
    };
  }, [unit]);
  return now;
}
