import { useMemo, useRef, useState } from "react";
import { Alert, Box, Stack, Typography, useMediaQuery, useTheme } from "@mui/material";
import CheckIcon from "@mui/icons-material/Check";
import ErrorOutlineIcon from "@mui/icons-material/ErrorOutline";
import QuizOutlinedIcon from "@mui/icons-material/QuizOutlined";
import { useSnackbar } from "notistack";
import EmptyState from "../../../../components/ui/EmptyState";
import UploadProgress from "../../../../components/ui/UploadProgress";
import { useConfirm } from "../../../../components/ui/ConfirmProvider";
import { useUploadProgress } from "../../../../hooks/useUploadProgress";
import { discardFormPicture, uploadFormPicture } from "../../../../hooks/xenforms/useXenForms";
import {
  type FormItem,
  type Question,
  type QuestionType,
  blankQuestion,
  isGradable,
  newId,
  questionsOf,
} from "@shared/xenforms/form";
import { useFormEditor } from "../FormEditor";
import { useFormDraft, type SaveStatus } from "./useFormDraft";
import { useItemDrag } from "./useItemDrag";
import {
  addSection,
  changeType,
  duplicateItem,
  insertItem,
  moveItem,
  moveItemTo,
  pictureIds,
  removeItem,
  removeSection,
  updateItem,
  updateQuestion,
  updateSection,
} from "./formDraft";
import HeaderCard from "./HeaderCard";
import ItemCard from "./ItemCard";
import AddBar from "./AddBar";
import { AfterSection, SectionHeader } from "./SectionHeader";
import QuestionEditor from "./editors/QuestionEditor";
import { ImageBlockEditor, ItemPreview, TextBlockEditor } from "./editors/BlockEditors";

const STATUS: Record<SaveStatus, string> = {
  saved: "All changes saved",
  waiting: "Saving…",
  saving: "Saving…",
  error: "Couldn't save. Check your connection; your changes are kept here.",
  unfinished: "Not saved yet",
};

function SaveIndicator({ status }: { status: SaveStatus }) {
  const color = status === "error" ? "error.main" : "text.secondary";
  return (
    <Stack
      direction="row"
      spacing={0.5}
      alignItems="center"
      role="status"
      aria-live="polite"
      sx={{ color, minHeight: 24 }}
    >
      {status === "saved" && <CheckIcon sx={{ fontSize: 16, color: "success.main" }} />}
      {status === "error" && <ErrorOutlineIcon sx={{ fontSize: 16 }} />}
      <Typography variant="caption">{STATUS[status]}</Typography>
    </Stack>
  );
}

const itemLabel = (item: FormItem) =>
  item.kind === "question"
    ? item.title || "untitled question"
    : item.kind === "text"
      ? item.title || "title and text"
      : item.alt || "picture";

/** The Questions tab: build the form, saved as you go. */
export default function QuestionsTab() {
  const { form, canEdit } = useFormEditor();
  const theme = useTheme();
  const phone = useMediaQuery(theme.breakpoints.down("sm"));
  const confirm = useConfirm();
  const { enqueueSnackbar } = useSnackbar();
  const { draft, change, status, problem } = useFormDraft(form, canEdit);
  const [selected, setSelected] = useState<string | null>(null);
  // Links for pictures uploaded in this visit, until the saved form carries them.
  const [localPictures, setLocalPictures] = useState<Record<string, string>>({});
  const picker = useRef<HTMLInputElement>(null);
  const upload = useUploadProgress();
  const { content } = draft;
  const sections = content.sections;
  const savedPictures = useMemo(() => new Set(pictureIds(form.content)), [form.content]);

  const setContent = (fn: (c: typeof content) => typeof content) => change((d) => ({ ...d, content: fn(d.content) }));
  const { drag, gripProps } = useItemDrag(
    (id, over) => setContent((c) => moveItemTo(c, id, over)),
    (id, delta) => setContent((c) => moveItem(c, id, delta)),
  );

  const lastItemId = () => sections.at(-1)?.items.at(-1)?.id ?? null;
  const add = (item: FormItem) => {
    setContent((c) => insertItem(c, item, selected));
    setSelected(item.id);
  };

  const addPicture = async (file: File | undefined) => {
    if (picker.current) picker.current.value = "";
    if (!file) return;
    try {
      const { file_id, url } = await uploadFormPicture(form._id, file, upload.onUploadProgress);
      if (url) setLocalPictures((p) => ({ ...p, [file_id]: url }));
      add({ kind: "image", id: newId(), fileId: file_id, alt: "" });
    } catch (error) {
      enqueueSnackbar((error as Error).message || "Couldn't add the picture", { variant: "error" });
    } finally {
      upload.reset();
    }
  };

  const deleteItem = (item: FormItem) => {
    setContent((c) => removeItem(c, item.id));
    if (selected === item.id) setSelected(null);
    // A picture the server never saw in the form isn't cleaned up by a save: discard it now.
    if (item.kind === "image" && !savedPictures.has(item.fileId))
      void discardFormPicture(form._id, item.fileId).catch(() => {});
  };

  const deleteSection = async (id: string, index: number) => {
    const ok = await confirm({
      title: `Delete section ${index + 1}?`,
      message: "Its questions stay: they join the section above. Answers that jumped to it go on to the next section.",
    });
    if (ok) setContent((c) => removeSection(c, id));
  };

  const pictures = useMemo(() => {
    const merged = { ...form.pictures };
    for (const [id, url] of Object.entries(localPictures)) merged[id] = merged[id] ?? { url, thumbUrl: null };
    return merged;
  }, [form.pictures, localPictures]);

  const renderItem = (item: FormItem) => {
    const editQuestion = (fn: (q: Question) => Question) => setContent((c) => updateQuestion(c, item.id, fn));
    const patch = (p: Partial<FormItem>) =>
      setContent((c) => updateItem(c, item.id, (i) => ({ ...i, ...p }) as FormItem));
    return (
      <ItemCard
        key={item.id}
        item={item}
        selected={selected === item.id}
        editable={canEdit}
        drag={drag}
        grip={gripProps(item.id)}
        label={itemLabel(item)}
        onSelect={() => setSelected(item.id)}
        onDuplicate={() => {
          const result = duplicateItem(content, item.id);
          setContent(() => result.content);
          if (result.id) setSelected(result.id);
        }}
        onDelete={() => deleteItem(item)}
        onMove={(delta) => setContent((c) => moveItem(c, item.id, delta))}
        preview={<ItemPreview item={item} pictures={pictures} quiz={form.quiz.enabled} />}
        editor={(actions) =>
          item.kind === "question" ? (
            <QuestionEditor
              q={item}
              sections={sections}
              quiz={form.quiz.enabled}
              onChange={editQuestion}
              onType={(type: QuestionType) => setContent((c) => changeType(c, item.id, type))}
              actions={actions}
            />
          ) : (
            <Stack spacing={1.5}>
              {item.kind === "text" ? (
                <TextBlockEditor item={item} onChange={patch} />
              ) : (
                <ImageBlockEditor item={item} src={pictures[item.fileId]?.url ?? null} onChange={patch} />
              )}
              <Stack direction="row" justifyContent="flex-end">
                {actions}
              </Stack>
            </Stack>
          )
        }
      />
    );
  };

  // Quiz questions that can be marked but have no right answer set yet: they score nothing until they do.
  const unkeyed = questionsOf(draft.content).filter((q) => isGradable(q) && !q.quiz?.answers.length).length;

  return (
    <Box>
      {canEdit && (
        <Stack direction="row" justifyContent="space-between" alignItems="center" sx={{ mb: 1, minHeight: 32 }}>
          <SaveIndicator status={status} />
          {form.quiz.enabled && unkeyed > 0 && (
            <Stack direction="row" spacing={0.5} alignItems="center" sx={{ color: "text.secondary" }}>
              <QuizOutlinedIcon sx={{ fontSize: 16 }} />
              <Typography variant="caption">
                {unkeyed === 1 ? "1 question has" : `${unkeyed} questions have`} no answer key yet
              </Typography>
            </Stack>
          )}
        </Stack>
      )}
      {!canEdit && (
        <Alert severity="info" sx={{ mb: 2 }}>
          You can see this form and its answers. Only its owner and editors can change it.
        </Alert>
      )}
      {problem && status === "unfinished" && (
        <Alert severity="info" sx={{ mb: 2 }}>
          {problem}
        </Alert>
      )}
      <Stack direction="row" spacing={2} alignItems="flex-start">
        <Stack spacing={1.5} sx={{ flex: 1, minWidth: 0 }}>
          <HeaderCard form={form} draft={draft} editable={canEdit} onChange={(p) => change((d) => ({ ...d, ...p }))} />
          {upload.percent !== null && <UploadProgress percent={upload.percent} label="picture" />}
          {sections.map((section, index) => (
            <Stack key={section.id} spacing={1.5}>
              {sections.length > 1 && (
                <SectionHeader
                  section={section}
                  index={index}
                  sections={sections}
                  accent={form.theme.accent}
                  editable={canEdit}
                  onChange={(p) => setContent((c) => updateSection(c, section.id, p))}
                  onDelete={() => deleteSection(section.id, index)}
                />
              )}
              {section.items.length === 0 ? (
                <Box sx={{ border: 1, borderColor: "divider", borderStyle: "dashed", borderRadius: 2 }}>
                  <EmptyState
                    title="Nothing in this section yet"
                    description={canEdit ? "Choose it, then add a question from the add bar." : undefined}
                    sx={{ py: 3 }}
                  />
                </Box>
              ) : (
                section.items.map(renderItem)
              )}
              {sections.length > 1 && (
                <AfterSection
                  section={section}
                  index={index}
                  sections={sections}
                  editable={canEdit}
                  onChange={(p) => setContent((c) => updateSection(c, section.id, p))}
                />
              )}
            </Stack>
          ))}
        </Stack>
        {canEdit && !phone && (
          <AddBar
            phone={false}
            busy={upload.percent !== null}
            actions={{
              question: () => add(blankQuestion("multiple_choice")),
              text: () => add({ kind: "text", id: newId(), title: "" }),
              picture: () => picker.current?.click(),
              section: () => setContent((c) => addSection(c, selected ?? lastItemId()).content),
            }}
          />
        )}
      </Stack>
      {canEdit && phone && (
        <AddBar
          phone
          busy={upload.percent !== null}
          actions={{
            question: () => add(blankQuestion("multiple_choice")),
            text: () => add({ kind: "text", id: newId(), title: "" }),
            picture: () => picker.current?.click(),
            section: () => setContent((c) => addSection(c, selected ?? lastItemId()).content),
          }}
        />
      )}
      <input
        ref={picker}
        type="file"
        accept="image/*"
        hidden
        aria-label="Add a picture"
        onChange={(e) => addPicture(e.target.files?.[0])}
      />
    </Box>
  );
}
