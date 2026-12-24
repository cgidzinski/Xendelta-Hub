import CalendarMonthIcon from "@mui/icons-material/CalendarMonth";
import ChevronRightIcon from "@mui/icons-material/ChevronRight";
import { alpha } from "@mui/material/styles";
import { lazy, Suspense, useEffect, useState } from "react";
import { Box, Button, Dialog, DialogContent, Stack, Typography, useMediaQuery, useTheme } from "@mui/material";
import { useNavigate } from "react-router-dom";
import { formatDistanceToNow } from "date-fns";
import ListSkeleton from "../../../../components/ui/ListSkeleton";
import SectionLabel from "../../../../components/ui/SectionLabel";
import { isSafeUrl } from "@shared/xennote/notes";
import { canEditWithNoteBlocks } from "@shared/xennote/noteBlockMarkdown";
import type { XenNote } from "../../../../types/XenNote";
import { useNoteDraft } from "../hooks/useNoteDraft";
import { changeType, checklistProgress, toggleList } from "../noteDraft";
import { noteSurfaceSx } from "../noteColors";
import { noteFieldSx, textNoteMinHeight } from "../noteFieldSx";
import NoteBacklinks from "./NoteBacklinks";
import NoteChecklistEditor from "./NoteChecklistEditor";
import NoteChips from "./NoteChips";
import NoteColorPopover from "./NoteColorPopover";
import NoteEditorToolbar from "./NoteEditorToolbar";
import NoteHistoryDialog from "./NoteHistoryDialog";
import NoteLabelPopover from "./NoteLabelPopover";
import NoteLinkFields from "./NoteLinkFields";
import NoteMoreMenu from "./NoteMoreMenu";
import NotePhotoGrid from "./NotePhotoGrid";
import NoteReminderMenu from "./NoteReminderMenu";
import NoteShareDialog from "./NoteShareDialog";
import NoteTextBody from "./NoteTextBody";
import NoteTitleRow from "./NoteTitleRow";
import NoteTypeToggle from "./NoteTypeToggle";

const NoteBlockEditor = lazy(() => import("../editor/NoteBlockEditor"));

interface NoteEditorProps {
  open: boolean;
  onClose: () => void;
  /** The note to edit; null starts a new one. */
  note: XenNote | null;
  labelSuggestions: string[];
  /** Every note with a title, newest first: what a [[link]] can point to and what typing "[[" suggests. */
  titles?: Array<{ _id: string; title: string }>;
  /** Open another note (a [[link]] in the preview, or one under "Linked from"). */
  onOpenNote?: (id: string) => void;
  onDelete: (note: XenNote) => void;
}

/**
 * Write or edit a note. It opens ready to type in, and closing saves it (like Keep) unless it is empty or was not
 * changed; delete is explicit. A person with view-only access sees the note without being able to change it.
 * This is the dialog shell: the sections and the draft/autosave logic live in their own files.
 */
export default function NoteEditor({
  open,
  onClose,
  note,
  labelSuggestions,
  titles = [],
  onOpenNote,
  onDelete,
}: NoteEditorProps) {
  const theme = useTheme();
  const isMobile = useMediaQuery(theme.breakpoints.down("sm"));
  const navigate = useNavigate();
  const n = useNoteDraft({ open, onClose, note, onOpenNote });
  const { draft, setDraft, set, live, readOnly } = n;

  // How a text note is written: in the block editor, or as Markdown. Older notes can hold Markdown the block editor
  // would lose, so those open as a reading view ("read") with a button to edit the Markdown. Worked out once per open
  // and type, while rendering, so the block editor is never given text it can't keep.
  const textKey = `${n.sessionId}:${draft.type}`;
  const openingMode = () =>
    draft.type === "text" && !canEditWithNoteBlocks(draft.body) ? ("read" as const) : ("blocks" as const);
  const [text, setText] = useState<{ key: string; mode: "blocks" | "source" | "read" }>(() => ({
    key: textKey,
    mode: openingMode(),
  }));
  if (text.key !== textKey) setText({ key: textKey, mode: openingMode() });
  const setMode = (mode: "blocks" | "source" | "read") => setText({ key: textKey, mode });
  const [sourceRequired, setSourceRequired] = useState(false);
  // The cursor is in a text note: on a phone the formatting bar takes the place of the note's tools.
  const [typing, setTyping] = useState(false);
  const [mobileToolbar, setMobileToolbar] = useState<HTMLDivElement | null>(null);
  const [viewport, setViewport] = useState<{ height: number; top: number }>();
  useEffect(() => {
    if (!isMobile || !open || !window.visualViewport) return;
    const visual = window.visualViewport;
    const measure = () => setViewport({ height: Math.round(visual.height), top: Math.round(visual.offsetTop) });
    measure();
    visual.addEventListener("resize", measure);
    visual.addEventListener("scroll", measure);
    return () => {
      visual.removeEventListener("resize", measure);
      visual.removeEventListener("scroll", measure);
    };
  }, [isMobile, open]);
  const [colorAnchor, setColorAnchor] = useState<HTMLElement | null>(null);
  const [labelAnchor, setLabelAnchor] = useState<HTMLElement | null>(null);
  const [moreAnchor, setMoreAnchor] = useState<HTMLElement | null>(null);
  const [reminderAnchor, setReminderAnchor] = useState<HTMLElement | null>(null);
  const [shareOpen, setShareOpen] = useState(false);
  const [historyOpen, setHistoryOpen] = useState(false);

  const editSource = () => {
    setSourceRequired(!canEditWithNoteBlocks(draft.body));
    setMode("source");
  };
  const openBlockEditor = () => {
    const needsSource = !canEditWithNoteBlocks(draft.body);
    setSourceRequired(needsSource);
    if (!needsSource) setMode("blocks");
  };
  const isList = draft.type === "checklist";
  const linkError = draft.type === "link" && draft.link.url.trim() !== "" && !isSafeUrl(draft.link.url.trim());
  const photoCount = (live?.images.length ?? 0) + draft.pendingImages.length;
  const progress = checklistProgress(draft.checklist);
  const blocks = draft.type === "text" && !readOnly && text.mode === "blocks";
  const formatting = isMobile && blocks && typing;
  const isBlank = !draft.body.trim() && draft.checklist.every((i) => !i.text.trim());

  return (
    <>
      <Dialog
        aria-label={draft.title || "Note"}
        open={open}
        onClose={n.saveAndClose}
        fullWidth
        maxWidth={false}
        fullScreen={isMobile}
        sx={isMobile ? { "& .MuiDialog-container": { alignItems: "stretch" } } : undefined}
        onPaste={(e) => {
          const images = Array.from(e.clipboardData.files).filter((f) => f.type.startsWith("image/"));
          if (!readOnly && images.length) {
            e.preventDefault();
            n.addPhotos(images);
          }
        }}
        slotProps={{
          paper: {
            style: isMobile && viewport ? { height: viewport.height, marginTop: viewport.top } : undefined,
            sx: [{ maxWidth: { sm: 1320 }, height: { sm: 930 } }, noteSurfaceSx(draft.color)],
          },
          backdrop: { sx: { bgcolor: alpha(theme.palette.common.black, 0.4) } },
        }}
      >
        <NoteTitleRow
          title={draft.title}
          pinned={draft.pinned}
          readOnly={readOnly}
          status={readOnly ? "View only" : n.autosave === "saving" ? "Saving…" : n.autosave === "saved" ? "Saved" : ""}
          onTitle={(title) => set({ title })}
          onTogglePin={() => set({ pinned: !draft.pinned })}
          onMore={readOnly ? undefined : setMoreAnchor}
          moreOpen={!!moreAnchor}
          onClose={n.saveAndClose}
        />

        <DialogContent sx={{ display: "flex", flexDirection: "column", minHeight: 0, pt: 1, px: { xs: 1.5, sm: 3 } }}>
          <Stack spacing={2.5} sx={{ flex: "1 0 auto" }}>
            {!live && !readOnly && isBlank && (
              <NoteTypeToggle
                isList={isList}
                onChange={(v) =>
                  setDraft((d) => {
                    const wantsList = v === "list";
                    return wantsList === (d.type === "checklist") ? d : toggleList(d);
                  })
                }
              />
            )}
            {(live || draft.labels.length > 0) && (
              <Stack direction="row" alignItems="center" gap={1} flexWrap="wrap" sx={{ px: 0.5 }}>
                {draft.labels.length > 0 && (
                  <NoteChips
                    labels={draft.labels}
                    readOnly={readOnly}
                    onRemoveLabel={(label) => set({ labels: draft.labels.filter((l) => l !== label) })}
                  />
                )}
                {live && (
                  <Typography variant="caption" color="text.secondary">
                    {isList && progress.total > 0 && `${progress.done} of ${progress.total} done · `}
                    Edited{live.updated_by_name ? ` by ${live.updated_by_name},` : ""}{" "}
                    {formatDistanceToNow(live.updated_at, { addSuffix: true })}
                  </Typography>
                )}
              </Stack>
            )}
            {live?.source?.app === "xenkitchen" && (
              <Button
                startIcon={<CalendarMonthIcon />}
                endIcon={<ChevronRightIcon />}
                onClick={() => {
                  const { book_id, from, to: until } = live.source!;
                  const to = `/internal/xenkitchen/plan/shopping?book=${book_id}&from=${from}&to=${until}`;
                  n.saveAndClose();
                  navigate(to);
                }}
                sx={{ alignSelf: "flex-start", minHeight: 44, mt: -1 }}
              >
                From the shopping list in XenKitchen
              </Button>
            )}
            {(draft.type === "text" || draft.type === "image") && (
              <Stack sx={{ flex: "1 0 auto", minWidth: 0 }}>
                <SectionLabel sx={{ color: "text.secondary" }}>
                  {draft.type === "text" ? "Note" : "Caption"}
                </SectionLabel>
                {blocks ? (
                  <Suspense
                    fallback={
                      <Box sx={{ ...noteFieldSx(theme), flex: "1 0 auto", minHeight: textNoteMinHeight }}>
                        <ListSkeleton rows={4} />
                        <Button size="small" onClick={editSource}>
                          Edit Markdown source
                        </Button>
                      </Box>
                    }
                  >
                    <NoteBlockEditor
                      key={n.sessionId}
                      body={draft.body}
                      onBody={(body) => set({ body })}
                      titles={titles}
                      noteId={live?._id ?? null}
                      onOpenNote={n.openLinked}
                      onFocusChange={setTyping}
                      mobileToolbar={isMobile ? mobileToolbar : undefined}
                    />
                  </Suspense>
                ) : (
                  <NoteTextBody
                    type={draft.type}
                    body={draft.body}
                    onBody={(body) => set({ body })}
                    readOnly={readOnly || (draft.type === "text" && text.mode === "read")}
                    noteId={live?._id ?? null}
                    titles={titles}
                    onOpenNote={n.openLinked}
                    resetToken={n.initial}
                  />
                )}
              </Stack>
            )}
            {!readOnly && draft.type === "text" && text.mode === "read" && (
              <Box>
                <Typography variant="body2" color="text.secondary">
                  This note has formatting that can only be edited as Markdown.
                </Typography>
                <Button onClick={editSource}>Edit Markdown source</Button>
              </Box>
            )}
            {!readOnly && draft.type === "text" && text.mode === "source" && (
              <Box>
                {sourceRequired && (
                  <Typography variant="body2" color="text.secondary">
                    Edit the Markdown source to preserve this note’s formatting.
                  </Typography>
                )}
                <Button onClick={openBlockEditor}>Use block editor</Button>
              </Box>
            )}
            {isList && (
              <NoteChecklistEditor
                items={draft.checklist}
                readOnly={readOnly}
                autoFocusFirst={!live}
                onChange={(checklist) => set({ checklist })}
              />
            )}
            {draft.type === "link" && (
              <Box>
                <SectionLabel sx={{ color: "text.secondary", mb: 1.5 }}>Link</SectionLabel>
                <NoteLinkFields
                  link={draft.link}
                  error={linkError}
                  readOnly={readOnly}
                  onChange={(link) => set({ link })}
                />
              </Box>
            )}
            {photoCount > 0 && (
              <Box>
                <SectionLabel sx={{ color: "text.secondary" }}>Photos · {photoCount}</SectionLabel>
                <NotePhotoGrid
                  images={live?.images ?? []}
                  pendingImages={draft.pendingImages}
                  readOnly={readOnly}
                  onRemoveSaved={n.removePhoto}
                  onRemovePending={(i) => set({ pendingImages: draft.pendingImages.filter((_, idx) => idx !== i) })}
                />
              </Box>
            )}
            {live && <NoteBacklinks noteId={live._id} onOpenNote={n.openLinked} />}
          </Stack>
        </DialogContent>

        {isMobile && <Box ref={setMobileToolbar} sx={{ flexShrink: 0 }} />}
        {!formatting && (
          <NoteEditorToolbar
            readOnly={readOnly}
            live={live}
            isList={isList}
            onToggleList={isList || draft.type === "text" ? () => setDraft(toggleList) : undefined}
            addingPhotos={n.addingPhotos}
            onAddPhotos={n.addPhotos}
            onColor={setColorAnchor}
            onLabels={setLabelAnchor}
            onReminder={setReminderAnchor}
            onShare={() => setShareOpen(true)}
          />
        )}
      </Dialog>

      <NoteColorPopover
        anchor={colorAnchor}
        alignRight
        value={draft.color}
        onPick={(color) => {
          set({ color });
          setColorAnchor(null);
        }}
        onClose={() => setColorAnchor(null)}
      />

      <NoteLabelPopover
        anchor={labelAnchor}
        options={labelSuggestions}
        value={draft.labels}
        onChange={(labels) => set({ labels })}
        onClose={() => setLabelAnchor(null)}
      />

      <NoteMoreMenu
        anchor={moreAnchor}
        saved={!!live}
        archived={draft.archived}
        onMakeList={
          draft.type === "link" || draft.type === "image"
            ? () => setDraft((d) => changeType(d, "checklist"))
            : undefined
        }
        onSource={blocks ? editSource : undefined}
        onToggleArchived={() => set({ archived: !draft.archived })}
        onHistory={() => setHistoryOpen(true)}
        onDelete={live?.can_manage ? () => onDelete(live) : undefined}
        onClose={() => setMoreAnchor(null)}
      />

      <NoteHistoryDialog
        open={historyOpen}
        noteId={live?._id ?? null}
        canRestore={!readOnly}
        onClose={() => setHistoryOpen(false)}
        // The note is different now, so the editor closes and the board shows it as it stands.
        onRestored={() => {
          setHistoryOpen(false);
          onClose();
        }}
      />

      <NoteReminderMenu
        anchor={reminderAnchor}
        openAbove
        onClose={() => setReminderAnchor(null)}
        reminder={live?.reminder ?? null}
        onSet={n.setReminder}
      />

      <NoteShareDialog noteId={shareOpen ? (live?._id ?? null) : null} onClose={() => setShareOpen(false)} />
    </>
  );
}
