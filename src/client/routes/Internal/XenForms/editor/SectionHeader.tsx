import { Box, IconButton, MenuItem, Stack, TextField, Tooltip, Typography } from "@mui/material";
import DeleteOutlineIcon from "@mui/icons-material/DeleteOutline";
import type { GoTo, Section } from "@shared/xenforms/form";
import { LIMITS } from "@shared/xenforms/form";
import { goToLabel } from "./editors/ChoiceEditor";

interface Props {
  section: Section;
  index: number;
  sections: Section[];
  accent: string;
  editable: boolean;
  onChange: (patch: Partial<Pick<Section, "title" | "description" | "next">>) => void;
  onDelete: () => void;
}

/** The band that starts a section (from the second one on): its number, title, text and a delete button. */
export function SectionHeader({ section, index, sections, accent, editable, onChange, onDelete }: Props) {
  return (
    <Box sx={{ border: 1, borderColor: "divider", borderRadius: 2, overflow: "hidden", bgcolor: "background.paper" }}>
      <Stack
        direction="row"
        alignItems="center"
        sx={{ bgcolor: accent, color: (theme) => theme.palette.getContrastText(accent), px: 2, minHeight: 36 }}
      >
        <Typography variant="subtitle2" sx={{ flexGrow: 1 }}>
          Section {index + 1} of {sections.length}
        </Typography>
        {editable && (
          <Tooltip title="Delete section (its questions join the one above)">
            <IconButton
              aria-label={`Delete section ${index + 1}`}
              onClick={onDelete}
              sx={{ color: "inherit", width: 44, height: 44 }}
            >
              <DeleteOutlineIcon fontSize="small" />
            </IconButton>
          </Tooltip>
        )}
      </Stack>
      <Stack spacing={1.5} sx={{ p: { xs: 2, sm: 3 } }}>
        {editable ? (
          <>
            <TextField
              variant="standard"
              label="Section title"
              value={section.title}
              onChange={(e) => onChange({ title: e.target.value })}
              slotProps={{ htmlInput: { maxLength: LIMITS.title } }}
            />
            <TextField
              variant="standard"
              label="Description (optional)"
              value={section.description ?? ""}
              onChange={(e) => onChange({ description: e.target.value || undefined })}
              slotProps={{ htmlInput: { maxLength: LIMITS.description } }}
              multiline
            />
          </>
        ) : (
          <>
            <Typography variant="h6">{section.title || "Untitled section"}</Typography>
            {section.description && (
              <Typography variant="body2" color="text.secondary">
                {section.description}
              </Typography>
            )}
          </>
        )}
      </Stack>
    </Box>
  );
}

/** "After section N, go to …": shown under every section once there is more than one. */
export function AfterSection({
  section,
  index,
  sections,
  editable,
  onChange,
}: Pick<Props, "section" | "index" | "sections" | "editable" | "onChange">) {
  return (
    <Stack direction="row" alignItems="center" spacing={1} sx={{ px: 0.5, flexWrap: "wrap", rowGap: 1 }}>
      <Typography variant="body2" color="text.secondary">
        After section {index + 1}
      </Typography>
      {editable ? (
        <TextField
          select
          size="small"
          value={section.next}
          onChange={(e) => onChange({ next: e.target.value as GoTo })}
          slotProps={{ htmlInput: { "aria-label": `After section ${index + 1}` } }}
          sx={{ minWidth: 220 }}
        >
          <MenuItem value="next">{goToLabel("next", sections)}</MenuItem>
          {sections.map((s, i) =>
            i === index ? null : (
              <MenuItem key={s.id} value={s.id}>
                {goToLabel(s.id, sections)}
              </MenuItem>
            ),
          )}
          <MenuItem value="submit">{goToLabel("submit", sections)}</MenuItem>
        </TextField>
      ) : (
        <Typography variant="body2">{goToLabel(section.next, sections)}</Typography>
      )}
    </Stack>
  );
}
