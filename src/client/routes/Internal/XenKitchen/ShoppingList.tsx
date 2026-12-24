import { useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  Alert,
  Box,
  Button,
  Checkbox,
  Chip,
  IconButton,
  ListItemIcon,
  Menu,
  MenuItem,
  Tooltip,
  Typography,
} from "@mui/material";
import AddIcon from "@mui/icons-material/Add";
import ContentCopyIcon from "@mui/icons-material/ContentCopy";
import MoreVertIcon from "@mui/icons-material/MoreVert";
import OpenInNewIcon from "@mui/icons-material/OpenInNew";
import { useSnackbar } from "notistack";
import { shoppingLineText, type ShoppingLine } from "@shared/xenkitchen/shopping";
import PageContainer from "../../../components/ui/PageContainer";
import PageHeader from "../../../components/ui/PageHeader";
import EmptyState from "../../../components/ui/EmptyState";
import ListSkeleton from "../../../components/ui/ListSkeleton";
import ResponsiveDialog from "../../../components/ui/ResponsiveDialog";
import SectionLabel from "../../../components/ui/SectionLabel";
import ErrorDisplay from "../../../components/ErrorDisplay";
import PeoplePicker from "../../../components/PeoplePicker";
import UserAvatar from "../../../components/user/UserAvatar";
import { useAuth } from "../../../contexts/AuthContext";
import { useTitle } from "../../../hooks/useTitle";
import type { SearchedUser } from "../../../hooks/people/usePeople";
import { useKitchenSocket } from "../../../hooks/xenkitchen/useKitchenSocket";
import { useSaveShoppingHave, useSendShoppingList, useShoppingList } from "../../../hooks/xenkitchen/usePlan";
import { bottomBarSx, planGroupSx } from "./components/planStyles";
import { planPath } from "./planWeek";
import { usePlanBook } from "./usePlanBook";

const count = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;
const notePath = (id: string) => `/internal/xennote?note=${id}`;

/** One thing to buy: tap it to say it's already in the cupboard, and again to put it back. */
function Line({ line, have, onToggle }: { line: ShoppingLine; have: boolean; onToggle: () => void }) {
  return (
    <Box
      component="label"
      sx={{
        display: "flex",
        alignItems: "center",
        minHeight: have ? 44 : 52,
        pr: 1.5,
        cursor: "pointer",
        color: have ? "text.disabled" : "text.primary",
        "& + &": { borderTop: 1, borderColor: "divider" },
      }}
    >
      <Checkbox
        checked={!have}
        onChange={onToggle}
        slotProps={{ input: { "aria-label": `Buy ${line.name}` } }}
        sx={{ width: 48, height: 44 }}
      />
      <Box sx={{ flex: 1, minWidth: 0 }}>
        <Typography noWrap>{line.name}</Typography>
        {!have && (
          <Typography variant="caption" color="text.secondary" noWrap component="div">
            {line.sources.join(", ")}
          </Typography>
        )}
      </Box>
      <Typography sx={{ pl: 1, whiteSpace: "nowrap", color: have ? "text.disabled" : "text.secondary" }}>
        {[line.quantity, line.unit].filter(Boolean).join(" ")}
      </Typography>
    </Box>
  );
}

/** What to buy for a week's planned meals: leave off what you already have, then send it to XenNote for whoever shops. */
export default function ShoppingList() {
  useTitle("Shopping list");
  useKitchenSocket();
  const { enqueueSnackbar } = useSnackbar();
  const navigate = useNavigate();
  const { user } = useAuth();
  const { book, isLoading: booksLoading, from, to, label } = usePlanBook();
  const list = useShoppingList(book?._id, from, to);
  const saveHave = useSaveShoppingHave();
  const send = useSendShoppingList();
  const back = () => navigate(book ? planPath(book._id, from) : "/internal/xenkitchen/plan");

  // What is already in the cupboard. Kept here so a tap shows at once, and saved so it is still so next time.
  const [have, setHave] = useState<Set<string>>(new Set());
  const savedHave = list.data?.have.join("\n");
  useEffect(() => setHave(new Set(list.data?.have ?? [])), [savedHave]); // eslint-disable-line react-hooks/exhaustive-deps
  const toggle = (key: string) => {
    if (!book) return;
    const next = new Set(have);
    if (!next.delete(key)) next.add(key);
    setHave(next);
    saveHave.mutate({ bookId: book._id, from, to, have: [...next] });
  };

  // Who gets the note. Nobody until picked: the people in the book are offered, and anyone else can be found.
  const [share, setShare] = useState<SearchedUser[]>([]);
  const [picking, setPicking] = useState(false);
  const [menu, setMenu] = useState<HTMLElement | null>(null);
  const offered = useMemo<SearchedUser[]>(
    () =>
      (book?.members ?? [])
        .filter((m) => m.user_id !== user.id)
        .map((m) => ({ _id: m.user_id, username: m.username, avatar: m.avatar, cosmetics: m.cosmetics })),
    [book, user.id],
  );
  const people = [...offered, ...share.filter((p) => !offered.some((o) => o._id === p._id))];
  const picked = (id: string) => share.some((p) => p._id === id);
  const togglePerson = (person: SearchedUser) =>
    setShare((prev) => (picked(person._id) ? prev.filter((p) => p._id !== person._id) : [...prev, person]));

  if (booksLoading) return <ListSkeleton rows={6} height={52} />;
  if (!book) {
    return (
      <PageContainer>
        <PageHeader title="Shopping list" onBack={back} />
        <EmptyState title="No recipe book yet" description="Plan meals from a recipe book to get a shopping list." />
      </PageContainer>
    );
  }

  const lines = list.data?.lines ?? [];
  const toBuy = lines.filter((l) => !have.has(l.key));
  const atHome = lines.filter((l) => have.has(l.key));
  const note = list.data?.note ?? null;

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(toBuy.map(shoppingLineText).join("\n"));
      enqueueSnackbar("Copied", { variant: "success" });
    } catch {
      enqueueSnackbar("Couldn't copy the list", { variant: "error" });
    }
  };

  const sendList = () =>
    send.mutate(
      {
        bookId: book._id,
        from,
        to,
        have: [...have],
        share: share.map((p) => p._id),
        title: `Shopping · ${label}`,
      },
      {
        onSuccess: ({ note_id, made }) => {
          if (made) navigate(notePath(note_id));
          else enqueueSnackbar("The note is up to date", { variant: "success" });
        },
        onError: (e) => enqueueSnackbar((e as Error).message || "Couldn't send the list", { variant: "error" }),
      },
    );

  return (
    <PageContainer>
      <PageHeader
        title="Shopping list"
        onBack={back}
        mb={1.5}
        subtitle={
          list.data
            ? `${label} · ${count(list.data.meals, "meal", "meals")} · ${toBuy.length} to buy`
            : `${label} · ${book.name}`
        }
        actions={
          <Tooltip title="More">
            <IconButton
              aria-label="More list actions"
              aria-haspopup="menu"
              onClick={(e) => setMenu(e.currentTarget)}
              sx={{ width: 44, height: 44 }}
            >
              <MoreVertIcon />
            </IconButton>
          </Tooltip>
        }
      />
      <Menu open={!!menu} anchorEl={menu} onClose={() => setMenu(null)}>
        <MenuItem
          disabled={toBuy.length === 0}
          onClick={() => {
            setMenu(null);
            void copy();
          }}
        >
          <ListItemIcon>
            <ContentCopyIcon fontSize="small" />
          </ListItemIcon>
          Copy as text
        </MenuItem>
      </Menu>

      {list.isLoading ? (
        <ListSkeleton rows={6} height={52} />
      ) : list.isError ? (
        <ErrorDisplay error={list.error as Error} onRetry={() => list.refetch()} />
      ) : lines.length === 0 ? (
        <EmptyState
          title={list.data?.meals === 0 ? "No recipes planned this week" : "Nothing to buy"}
          description={
            list.data?.meals === 0
              ? "Add recipes to the meal plan and what they need shows up here."
              : "The planned recipes have no ingredients."
          }
        />
      ) : (
        <>
          {note && note.changes > 0 && (
            <Alert
              severity="info"
              sx={{ mb: 2, alignItems: "center" }}
              action={
                <Button color="inherit" onClick={sendList} disabled={send.isPending} sx={{ minHeight: 44 }}>
                  Update note
                </Button>
              }
            >
              This list has {count(note.changes, "change", "changes")} since you sent it to XenNote.
            </Alert>
          )}
          <SectionLabel sx={{ color: "text.secondary" }}>To buy · {toBuy.length}</SectionLabel>
          {toBuy.length > 0 ? (
            <Box sx={planGroupSx}>
              {toBuy.map((l) => (
                <Line key={l.key} line={l} have={false} onToggle={() => toggle(l.key)} />
              ))}
            </Box>
          ) : (
            <Typography variant="body2" color="text.secondary" sx={{ px: 0.5 }}>
              You have everything.
            </Typography>
          )}
          <Typography variant="caption" color="text.secondary" component="div" sx={{ mt: 1, px: 0.5 }}>
            Untick what you already have. The same ingredient in the same unit is added together.
          </Typography>
          {atHome.length > 0 && (
            <>
              <SectionLabel sx={{ color: "text.secondary", mt: 2.5 }}>Already have · {atHome.length}</SectionLabel>
              <Box sx={planGroupSx}>
                {atHome.map((l) => (
                  <Line key={l.key} line={l} have onToggle={() => toggle(l.key)} />
                ))}
              </Box>
            </>
          )}

          <Box sx={bottomBarSx}>
            {note ? (
              <Button
                variant="contained"
                fullWidth
                endIcon={<OpenInNewIcon />}
                onClick={() => navigate(notePath(note.id))}
                sx={{ height: 48 }}
              >
                Open list in XenNote
              </Button>
            ) : (
              <>
                <Typography variant="body2" color="text.secondary" sx={{ mb: 0.75 }}>
                  Share the note with
                </Typography>
                <Box sx={{ display: "flex", gap: 1, overflowX: "auto", scrollbarWidth: "none", mb: 1.5 }}>
                  {people.map((p) => (
                    <Chip
                      key={p._id}
                      avatar={<UserAvatar user={p}>{p.username[0]?.toUpperCase()}</UserAvatar>}
                      label={p.username}
                      variant={picked(p._id) ? "filled" : "outlined"}
                      color={picked(p._id) ? "primary" : "default"}
                      aria-pressed={picked(p._id)}
                      onClick={() => togglePerson(p)}
                      sx={{
                        height: 44,
                        borderRadius: 22,
                        flexShrink: 0,
                        "& .MuiChip-avatar": { width: 28, height: 28 },
                      }}
                    />
                  ))}
                  <Chip
                    icon={<AddIcon />}
                    label={people.length ? "Someone else" : "Choose people"}
                    variant="outlined"
                    onClick={() => setPicking(true)}
                    sx={{ height: 44, borderRadius: 22, flexShrink: 0, borderStyle: "dashed" }}
                  />
                </Box>
                <Button
                  variant="contained"
                  fullWidth
                  onClick={sendList}
                  disabled={toBuy.length === 0 || send.isPending}
                  sx={{ height: 48 }}
                >
                  Send {count(toBuy.length, "item", "items")} to XenNote
                </Button>
              </>
            )}
          </Box>
        </>
      )}

      <ResponsiveDialog
        open={picking}
        onClose={() => setPicking(false)}
        maxWidth="xs"
        title="Share the note with"
        actions={
          <Button variant="contained" onClick={() => setPicking(false)}>
            Done
          </Button>
        }
      >
        <PeoplePicker value={share} onChange={setShare} autoFocus />
      </ResponsiveDialog>
    </PageContainer>
  );
}
