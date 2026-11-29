import { Box, IconButton, Stack, Tooltip } from "@mui/material";
import AddCircleOutlineIcon from "@mui/icons-material/AddCircleOutline";
import TitleIcon from "@mui/icons-material/Title";
import ImageOutlinedIcon from "@mui/icons-material/ImageOutlined";
import ViewAgendaOutlinedIcon from "@mui/icons-material/ViewAgendaOutlined";

export interface AddActions {
  question: () => void;
  text: () => void;
  picture: () => void;
  section: () => void;
}

const BUTTONS = [
  { key: "question", label: "Add question", Icon: AddCircleOutlineIcon },
  { key: "text", label: "Add title and text", Icon: TitleIcon },
  { key: "picture", label: "Add picture", Icon: ImageOutlinedIcon },
  { key: "section", label: "Add section", Icon: ViewAgendaOutlinedIcon },
] as const;

/**
 * What can be added below the chosen item: a sticky rail beside the form on a computer, a bar along the bottom on a
 * phone (where a rail would cover the questions).
 */
export default function AddBar({ actions, phone, busy }: { actions: AddActions; phone: boolean; busy: boolean }) {
  const buttons = BUTTONS.map(({ key, label, Icon }) => (
    <Tooltip key={key} title={label} placement={phone ? "top" : "left"}>
      <span>
        <IconButton
          aria-label={label}
          onClick={actions[key]}
          disabled={key === "picture" && busy}
          sx={{ width: 48, height: 48 }}
        >
          <Icon />
        </IconButton>
      </span>
    </Tooltip>
  ));

  if (phone) {
    return (
      <Box
        role="toolbar"
        aria-label="Add to the form"
        sx={{
          position: "sticky",
          bottom: 0,
          zIndex: 2,
          mt: 2,
          mx: -1.5,
          px: 1,
          pb: "env(safe-area-inset-bottom, 0px)",
          bgcolor: "background.paper",
          borderTop: 1,
          borderColor: "divider",
          display: "flex",
          justifyContent: "space-around",
        }}
      >
        {buttons}
      </Box>
    );
  }
  return (
    <Stack
      role="toolbar"
      aria-label="Add to the form"
      aria-orientation="vertical"
      sx={{
        position: "sticky",
        top: 16,
        flex: "0 0 56px",
        alignSelf: "flex-start",
        alignItems: "center",
        py: 0.5,
        border: 1,
        borderColor: "divider",
        borderRadius: 2,
        bgcolor: "background.paper",
      }}
    >
      {buttons}
    </Stack>
  );
}
