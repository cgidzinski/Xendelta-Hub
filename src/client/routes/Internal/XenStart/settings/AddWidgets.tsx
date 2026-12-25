import { Box, Button, Stack, Typography } from "@mui/material";
import AddIcon from "@mui/icons-material/Add";
import { WIDGET_TYPES, type WidgetLayout, type WidgetType } from "@shared/xenstart";
import { placedWidgets } from "@shared/xenstartEdit";
import { RADIUS } from "../../../../theme";
import { WIDGETS } from "../labels";
import { newWidgetHandle, type WidgetDrag } from "../widgets/useWidgetDrag";

interface Props {
  layout: WidgetLayout;
  phone: boolean;
  handleProps: WidgetDrag["handleProps"];
  onAdd: (type: WidgetType) => void;
}

/** Every type of widget, to add as often as wanted. The ones on the page are changed there, not here. */
export default function AddWidgets({ layout, phone, handleProps, onAdd }: Props) {
  const placed = placedWidgets(layout);
  return (
    <Stack spacing={1}>
      <Typography variant="body2" color="text.secondary" sx={{ mb: 0.5 }}>
        {phone ? "Choose Add, then move the widget where you want it." : "Drag a widget onto the page, or choose Add."}
      </Typography>
      {WIDGET_TYPES.map((type) => {
        const { name, description, icon: Icon } = WIDGETS[type];
        const count = placed.filter((widget) => widget.type === type).length;
        return (
          <Stack
            key={type}
            {...handleProps(newWidgetHandle(type))}
            data-add={type}
            direction="row"
            alignItems="center"
            spacing={1.5}
            sx={{
              p: 1.25,
              border: "1px solid",
              borderColor: "divider",
              borderRadius: RADIUS.lg,
              userSelect: "none",
              ...(!phone && { cursor: "grab", "&:hover": { bgcolor: "action.hover" } }),
            }}
          >
            <Icon fontSize="small" sx={{ color: "text.secondary" }} />
            <Box sx={{ flex: 1, minWidth: 0 }}>
              <Typography variant="body2" fontWeight={500}>
                {name}
                {count > 0 && (
                  <Typography component="span" variant="caption" color="text.secondary" sx={{ ml: 1 }}>
                    {count} on page
                  </Typography>
                )}
              </Typography>
              <Typography variant="caption" color="text.secondary" component="p">
                {description}
              </Typography>
            </Box>
            <Button size="small" startIcon={<AddIcon />} aria-label={`Add ${name}`} onClick={() => onAdd(type)}>
              Add
            </Button>
          </Stack>
        );
      })}
    </Stack>
  );
}
