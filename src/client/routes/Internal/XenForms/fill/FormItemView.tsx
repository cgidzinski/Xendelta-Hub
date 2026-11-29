import { useState } from "react";
import { Box, ButtonBase, Card, Typography } from "@mui/material";
import ErrorOutlineIcon from "@mui/icons-material/ErrorOutline";
import { cardSx } from "../../../../components/ui/surfaceStyles";
import ImageLightbox from "../../../../components/ui/ImageLightbox";
import type { Answer } from "@shared/xenforms/answers";
import { type FormItem, type Question, isChoice, isGrid } from "@shared/xenforms/form";
import type { Pictures } from "../../../../hooks/xenforms/useXenForms";
import TextAnswer from "./fields/TextAnswer";
import ChoiceAnswer from "./fields/ChoiceAnswer";
import ScaleAnswer from "./fields/ScaleAnswer";
import DateTimeAnswer from "./fields/DateTimeAnswer";
import GridAnswer from "./fields/GridAnswer";

/** The element id of a question's card, so the page can scroll to the first one with an error. */
export const questionDomId = (id: string) => `xf-q-${id}`;

function Field({
  question,
  ...rest
}: {
  question: Question;
  value: Answer | undefined;
  onChange: (v: Answer | undefined) => void;
  labelId: string;
  errorId?: string;
  disabled?: boolean;
}) {
  if (isChoice(question)) return <ChoiceAnswer question={question} {...rest} />;
  if (isGrid(question)) return <GridAnswer question={question} {...rest} />;
  switch (question.type) {
    case "short":
    case "paragraph":
      return <TextAnswer question={question} {...rest} />;
    case "linear_scale":
    case "rating":
      return <ScaleAnswer question={question} {...rest} />;
    case "date":
    case "time":
      return <DateTimeAnswer question={question} {...rest} />;
  }
}

interface ItemProps {
  item: FormItem;
  value: Answer | undefined;
  onChange: (v: Answer | undefined) => void;
  error?: string;
  pictures: Pictures;
  disabled?: boolean;
}

/** One item of a section: a question in its card, a heading with text, or a picture. */
export default function FormItemView({ item, value, onChange, error, pictures, disabled }: ItemProps) {
  const [open, setOpen] = useState<string | null>(null);

  if (item.kind === "text") {
    return (
      <Card sx={{ ...cardSx, p: { xs: 2, sm: 3 } }}>
        {item.title && <Typography variant="h6">{item.title}</Typography>}
        {item.description && (
          <Typography variant="body2" color="text.secondary" sx={{ whiteSpace: "pre-line", mt: 0.5 }}>
            {item.description}
          </Typography>
        )}
      </Card>
    );
  }

  if (item.kind === "image") {
    const picture = pictures[item.fileId];
    return (
      <Card component="figure" sx={{ ...cardSx, m: 0, p: { xs: 1.5, sm: 2 } }}>
        {picture ? (
          <ButtonBase
            onClick={() => setOpen(picture.url)}
            aria-label={`Open picture: ${item.alt}`}
            sx={{ display: "block", width: "100%", borderRadius: 1 }}
          >
            <Box
              component="img"
              src={picture.url}
              alt={item.alt}
              loading="lazy"
              sx={{ display: "block", width: "100%", maxHeight: 480, objectFit: "contain", borderRadius: 1 }}
            />
          </ButtonBase>
        ) : (
          <Typography variant="body2" color="text.secondary">
            This picture is no longer available.
          </Typography>
        )}
        {item.caption && (
          <Typography component="figcaption" variant="body2" color="text.secondary" sx={{ mt: 1 }}>
            {item.caption}
          </Typography>
        )}
        <ImageLightbox url={open} onClose={() => setOpen(null)} />
      </Card>
    );
  }

  const labelId = `${questionDomId(item.id)}-title`;
  const errorId = error ? `${questionDomId(item.id)}-error` : undefined;
  return (
    <Card
      id={questionDomId(item.id)}
      tabIndex={-1}
      sx={{ ...cardSx, p: { xs: 2, sm: 3 }, outline: "none", ...(error ? { borderColor: "error.main" } : {}) }}
    >
      <Typography id={labelId} variant="subtitle1" component="h3" sx={{ fontWeight: 500, lineHeight: 1.4 }}>
        {item.title || "Untitled question"}
        {item.required && (
          <Box component="span" sx={{ color: "error.main", ml: 0.5 }} aria-label="required">
            *
          </Box>
        )}
      </Typography>
      {item.description && (
        <Typography variant="body2" color="text.secondary" sx={{ whiteSpace: "pre-line", mt: 0.5 }}>
          {item.description}
        </Typography>
      )}
      {!!item.quiz?.points && (
        <Typography variant="caption" color="text.secondary" component="p">
          {item.quiz.points} {item.quiz.points === 1 ? "point" : "points"}
        </Typography>
      )}
      <Box sx={{ mt: 1.5 }}>
        <Field
          question={item}
          value={value}
          onChange={onChange}
          labelId={labelId}
          errorId={errorId}
          disabled={disabled}
        />
      </Box>
      {error && (
        <Typography
          id={errorId}
          role="alert"
          variant="body2"
          color="error"
          sx={{ display: "flex", alignItems: "center", gap: 0.75, mt: 1.5 }}
        >
          <ErrorOutlineIcon fontSize="small" />
          {error}
        </Typography>
      )}
    </Card>
  );
}
