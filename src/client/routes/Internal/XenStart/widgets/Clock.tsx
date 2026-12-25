import { useMemo } from "react";
import { Box, Typography } from "@mui/material";
import { isTimeZone, type ClockFormat, type WidgetOf } from "@shared/xenstart";
import type { XenStartStyle } from "@shared/xenstartStyle";
import { useNow } from "../../../../hooks/useNow";
import { fonts, textScales } from "../pageStyle";
import WidgetTitle from "./WidgetTitle";

const formats: Record<ClockFormat, Intl.DateTimeFormatOptions> = {
  locale: { hour: "numeric" },
  "12-hour": { hour: "numeric", hourCycle: "h12" },
  "24-hour": { hour: "2-digit", hourCycle: "h23" },
};

/** The widest a character of the time gets, in em, whichever font it is in. */
const CHARACTER_WIDTH = 0.64;

export default function Clock({ clock, text }: { clock: WidgetOf<"clock">; text: XenStartStyle["text"] }) {
  const { format, seconds, size, font, weight } = clock;
  const now = useNow(seconds ? "second" : "minute");
  // This browser may not know a time zone that was chosen in another one.
  const timeZone = clock.timeZone && isTimeZone(clock.timeZone) ? clock.timeZone : undefined;
  const { timeFormat, dateFormat } = useMemo(
    () => ({
      timeFormat: new Intl.DateTimeFormat(undefined, {
        ...formats[format],
        minute: "2-digit",
        ...(seconds && { second: "2-digit" }),
        timeZone,
      }),
      dateFormat: new Intl.DateTimeFormat(undefined, { weekday: "long", month: "long", day: "numeric", timeZone }),
    }),
    [format, seconds, timeZone],
  );
  const time = timeFormat.format(now);

  return (
    <Box sx={{ containerType: "inline-size", textAlign: "center" }}>
      <WidgetTitle title={clock.title} />
      <Typography
        component="time"
        dateTime={now.toISOString()}
        sx={{
          display: "block",
          fontFamily: fonts[font === "inherit" ? text.font : font],
          fontSize: `min(${size * textScales[text.scale]}px, ${Math.floor(100 / (time.length * CHARACTER_WIDTH))}cqi)`,
          fontWeight: weight,
          fontVariantNumeric: "tabular-nums",
          lineHeight: 1.15,
          whiteSpace: "nowrap",
        }}
      >
        {time}
      </Typography>
      {clock.date && <Typography sx={{ mt: 0.5 }}>{dateFormat.format(now)}</Typography>}
    </Box>
  );
}
