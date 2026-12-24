import { useMemo } from "react";
import { Box, Typography } from "@mui/material";
import type { ClockFormat, WidgetSize, XenStartConfig } from "@shared/xenstart";
import type { XenStartStyle } from "@shared/xenstartStyle";
import { useNow } from "../../../../hooks/useNow";
import { fonts, textScales } from "../pageStyle";

const formats: Record<ClockFormat, Intl.DateTimeFormatOptions> = {
  locale: { hour: "numeric" },
  "12-hour": { hour: "numeric", hourCycle: "h12" },
  "24-hour": { hour: "2-digit", hourCycle: "h23" },
};
const dateFormat = new Intl.DateTimeFormat(undefined, { weekday: "long", month: "long", day: "numeric" });

const sizes: Record<WidgetSize, string> = {
  small: "clamp(1rem, 8cqi, 2rem)",
  medium: "clamp(1.25rem, 11cqi, 4rem)",
  large: "clamp(1.5rem, 14cqi, 5.5rem)",
};

export default function Clock({ clock, style }: { clock: XenStartConfig["clock"]; style: XenStartStyle }) {
  const now = useNow(clock.seconds ? "second" : "minute");
  const format = useMemo(
    () =>
      new Intl.DateTimeFormat(undefined, {
        ...formats[clock.format],
        minute: "2-digit",
        ...(clock.seconds && { second: "2-digit" }),
      }),
    [clock.format, clock.seconds],
  );
  const { font, weight } = style.clock;

  return (
    <Box sx={{ containerType: "inline-size", mb: 2, textAlign: "center" }}>
      <Typography
        component="time"
        dateTime={now.toISOString()}
        sx={{
          display: "block",
          fontFamily: fonts[font === "inherit" ? style.text.font : font],
          fontSize: `calc(${sizes[clock.size]} * ${textScales[style.text.scale]})`,
          fontWeight: weight,
          fontVariantNumeric: "tabular-nums",
          lineHeight: 1.15,
        }}
      >
        {format.format(now)}
      </Typography>
      {clock.date && <Typography sx={{ mt: 0.5 }}>{dateFormat.format(now)}</Typography>}
    </Box>
  );
}
