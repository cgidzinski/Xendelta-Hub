import { Box, Switch, Typography } from "@mui/material";

/** One on/off setting: a title, a line on what it does, and a switch, the whole row a 44px+ target. */
export default function SettingRow({
  title,
  help,
  checked,
  disabled,
  onChange,
}: {
  title: string;
  help: string;
  checked: boolean;
  disabled?: boolean;
  onChange: (checked: boolean) => void;
}) {
  const id = `setting-${title.replace(/\W+/g, "-").toLowerCase()}`;
  return (
    <Box
      component="label"
      htmlFor={id}
      sx={{ display: "flex", alignItems: "center", gap: 2, minHeight: 52, cursor: disabled ? "default" : "pointer" }}
    >
      <Box sx={{ flex: 1, minWidth: 0 }}>
        <Typography>{title}</Typography>
        <Typography variant="body2" color="text.secondary">
          {help}
        </Typography>
      </Box>
      <Switch id={id} checked={checked} disabled={disabled} onChange={(e) => onChange(e.target.checked)} />
    </Box>
  );
}
