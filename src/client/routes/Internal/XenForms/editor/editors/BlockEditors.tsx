import { Box, Stack, TextField, Typography } from "@mui/material";
import ImageOutlinedIcon from "@mui/icons-material/ImageOutlined";
import type { FormItem, ImageBlock, Question } from "@shared/xenforms/form";
import { LIMITS, QUESTION_TYPE_LABELS, isChoice, isGrid } from "@shared/xenforms/form";
import type { Pictures } from "../../../../../hooks/xenforms/useXenForms";

type TextBlock = Extract<FormItem, { kind: "text" }>;

/** A title and text between questions. */
export function TextBlockEditor({
  item,
  onChange,
}: {
  item: TextBlock;
  onChange: (patch: Partial<TextBlock>) => void;
}) {
  return (
    <Stack spacing={2}>
      <TextField
        variant="filled"
        label="Title"
        value={item.title}
        onChange={(e) => onChange({ title: e.target.value })}
        slotProps={{ htmlInput: { maxLength: LIMITS.title } }}
        autoFocus={!item.title}
      />
      <TextField
        variant="standard"
        label="Text (optional)"
        value={item.description ?? ""}
        onChange={(e) => onChange({ description: e.target.value || undefined })}
        slotProps={{ htmlInput: { maxLength: LIMITS.description } }}
        multiline
      />
    </Stack>
  );
}

/** The picture itself, or a quiet placeholder while its link is on its way. */
export function PictureView({ src, alt, height = 220 }: { src: string | null; alt: string; height?: number }) {
  if (!src) {
    return (
      <Box
        role="img"
        aria-label={alt || "Picture"}
        sx={{
          height,
          borderRadius: 2,
          bgcolor: "action.hover",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          color: "text.disabled",
        }}
      >
        <ImageOutlinedIcon fontSize="large" />
      </Box>
    );
  }
  return (
    <Box
      component="img"
      src={src}
      alt={alt}
      sx={{ display: "block", maxWidth: "100%", maxHeight: height * 2, borderRadius: 2, mx: "auto" }}
    />
  );
}

/** A picture between questions: the picture, what it shows (for people who can't see it) and an optional caption. */
export function ImageBlockEditor({
  item,
  src,
  onChange,
}: {
  item: ImageBlock;
  src: string | null;
  onChange: (patch: Partial<ImageBlock>) => void;
}) {
  return (
    <Stack spacing={2}>
      <PictureView src={src} alt={item.alt} />
      <TextField
        label="What the picture shows"
        helperText={item.alt.trim() ? "Read out to people who can't see the picture." : "Needed before the form saves."}
        error={!item.alt.trim()}
        value={item.alt}
        onChange={(e) => onChange({ alt: e.target.value })}
        slotProps={{ htmlInput: { maxLength: LIMITS.label } }}
        required
        autoFocus={!item.alt}
      />
      <TextField
        variant="standard"
        label="Caption (optional)"
        value={item.caption ?? ""}
        onChange={(e) => onChange({ caption: e.target.value || undefined })}
        slotProps={{ htmlInput: { maxLength: LIMITS.label } }}
      />
    </Stack>
  );
}

/** One line on what answering looks like, for a question that isn't open. */
function questionHint(q: Question): string {
  if (isChoice(q)) {
    const labels = q.options.map((o) => o.label || "Untitled option");
    if ("other" in q && q.other) labels.push("Other");
    return labels.join("  ·  ");
  }
  if (isGrid(q)) return `${q.rows.length} × ${q.columns.length} grid`;
  if (q.type === "linear_scale")
    return `${q.min} to ${q.max}${q.minLabel ? `, ${q.minLabel} to ${q.maxLabel ?? ""}` : ""}`;
  if (q.type === "rating") return `${q.stars} stars`;
  return QUESTION_TYPE_LABELS[q.type];
}

/** An item that isn't open: what a responder sees, briefly. */
export function ItemPreview({ item, pictures, quiz }: { item: FormItem; pictures: Pictures; quiz: boolean }) {
  if (item.kind === "image") {
    return (
      <Stack spacing={1}>
        <PictureView src={pictures[item.fileId]?.url ?? null} alt={item.alt} height={160} />
        {item.caption && (
          <Typography variant="body2" color="text.secondary">
            {item.caption}
          </Typography>
        )}
      </Stack>
    );
  }
  if (item.kind === "text") {
    return (
      <Stack spacing={0.5}>
        <Typography variant="h6">{item.title || "Untitled title"}</Typography>
        {item.description && (
          <Typography variant="body2" color="text.secondary" sx={{ whiteSpace: "pre-line" }}>
            {item.description}
          </Typography>
        )}
      </Stack>
    );
  }
  return (
    <Stack spacing={0.75}>
      <Typography variant="body1">
        {item.title || "Untitled question"}
        {item.required && (
          <Box component="span" sx={{ color: "error.main", ml: 0.5 }} aria-label="required">
            *
          </Box>
        )}
      </Typography>
      <Typography variant="body2" color="text.secondary" sx={{ overflowWrap: "anywhere" }}>
        {questionHint(item)}
        {quiz && item.quiz ? `  ·  ${item.quiz.points} ${item.quiz.points === 1 ? "point" : "points"}` : ""}
      </Typography>
    </Stack>
  );
}
