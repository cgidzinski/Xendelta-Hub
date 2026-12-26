import { useState } from "react";
import { Link as RouterLink, useNavigate } from "react-router-dom";
import { Box, Button, IconButton, InputBase, ListItemIcon, Menu, MenuItem, Tooltip } from "@mui/material";
import AddIcon from "@mui/icons-material/Add";
import ContentCopyIcon from "@mui/icons-material/ContentCopy";
import EditOutlinedIcon from "@mui/icons-material/EditOutlined";
import MoreVertIcon from "@mui/icons-material/MoreVert";
import ShoppingCartOutlinedIcon from "@mui/icons-material/ShoppingCartOutlined";
import StickyNote2OutlinedIcon from "@mui/icons-material/StickyNote2Outlined";
import { parseISO } from "date-fns";
import { closeSnackbar, useSnackbar } from "notistack";
import { SHOPPING_EXTRAS_LIMIT, SHOPPING_EXTRA_MAX, extraLine, shoppingLineText } from "@shared/xenkitchen/shopping";
import ErrorDisplay from "../../../components/ErrorDisplay";
import EmptyState from "../../../components/ui/EmptyState";
import ListSkeleton from "../../../components/ui/ListSkeleton";
import PageContainer from "../../../components/ui/PageContainer";
import PageHeader from "../../../components/ui/PageHeader";
import { cardSx } from "../../../components/ui/surfaceStyles";
import { useKitchenSocket } from "../../../hooks/xenkitchen/useKitchenSocket";
import {
  useAddShoppingExtra,
  useDiscardShoppingList,
  useExportShoppingList,
  useFinishShopping,
  useRemoveShoppingExtra,
  useShoppingList,
  useTickShoppingExtra,
  useTickShoppingLine,
} from "../../../hooks/xenkitchen/usePlan";
import { useTitle } from "../../../hooks/useTitle";
import FinishListDialog from "./components/FinishListDialog";
import ShoppingRow from "./components/ShoppingRow";
import { bottomBarSx } from "./components/planStyles";
import { rangeLabel, shopPath } from "./planDays";
import { useTimers } from "./timers/TimerProvider";
import { useMealPlan } from "./useMealPlan";

const recipeCount = (n: number) => `${n} ${n === 1 ? "recipe" : "recipes"}`;

/**
 * A plan's open shopping list, the same one for everyone on the plan. It stays open, ticks and all, until someone
 * finishes it: then its recipes are marked bought, or the whole list is discarded.
 */
export default function ShoppingList() {
  useTitle("Shopping list");
  useKitchenSocket();
  const { enqueueSnackbar } = useSnackbar();
  const navigate = useNavigate();
  const { barShown } = useTimers();
  const { plans, plan, isLoading } = useMealPlan();
  const list = useShoppingList(plan?._id);
  const finish = useFinishShopping();
  const discard = useDiscardShoppingList();
  const exportNote = useExportShoppingList();
  const tickLine = useTickShoppingLine();
  const addExtra = useAddShoppingExtra();
  const tickExtra = useTickShoppingExtra();
  const removeExtra = useRemoveShoppingExtra();
  const [menu, setMenu] = useState<HTMLElement | null>(null);
  const [finishing, setFinishing] = useState(false);
  const [draft, setDraft] = useState("");

  if (isLoading || !plan) return <ListSkeleton rows={6} height={52} />;

  const ref = { planId: plan._id };
  const { open = false, meals = [], lines = [], extras = [], have = [] } = list.data ?? {};
  // Ended from here: the page is on its way out, so it doesn't flash "no list".
  const ended = [finish, discard].some((m) => m.isPending || m.isSuccess);
  const linesToBuy = lines.filter((l) => !have.includes(l.key));
  const extrasToBuy = extras.filter((e) => !e.done);
  const toBuy = linesToBuy.length + extrasToBuy.length;
  const days = meals.length ? rangeLabel(parseISO(meals[0].date), parseISO(meals[meals.length - 1].date)) : "";

  const back = () => navigate("/internal/xenkitchen");
  const failed = (fallback: string) => (e: unknown) =>
    enqueueSnackbar((e as Error).message || fallback, { variant: "error" });

  // Promises rather than callbacks: the list is gone from this page by the time these finish.
  const markBought = () =>
    finish.mutateAsync(plan._id).then(({ bought }) => {
      enqueueSnackbar(bought ? `${recipeCount(bought)} marked as bought` : "Shopping list finished", {
        variant: "success",
      });
      back();
    }, failed("Couldn't finish the list"));
  const discardList = () =>
    discard.mutateAsync(plan._id).then(() => {
      enqueueSnackbar("Shopping list discarded");
      back();
    }, failed("Couldn't discard the list"));

  const add = () => {
    const text = draft.trim();
    if (!text) return;
    setDraft("");
    addExtra.mutate({ ...ref, text }, { onError: failed("Couldn't add it") });
  };

  const copy = async () => {
    try {
      const text = [...linesToBuy, ...extrasToBuy.map(extraLine)].map(shoppingLineText).join("\n");
      await navigator.clipboard.writeText(text);
      enqueueSnackbar("Copied", { variant: "success" });
    } catch {
      enqueueSnackbar("Couldn't copy the list", { variant: "error" });
    }
  };

  const toNote = () =>
    exportNote.mutate(
      { ...ref, title: days ? `Shopping · ${days}` : "Shopping" },
      {
        onSuccess: ({ note_id }) =>
          enqueueSnackbar("Exported to XenNote", {
            variant: "success",
            action: (key) => (
              <Button
                color="inherit"
                size="small"
                onClick={() => {
                  closeSnackbar(key);
                  navigate(`/internal/xennote?note=${note_id}`);
                }}
              >
                Open note
              </Button>
            ),
          }),
        onError: failed("Couldn't export the list"),
      },
    );
  const choose = (action: () => void) => () => {
    setMenu(null);
    action();
  };

  return (
    <PageContainer width="narrow">
      <PageHeader
        title="Shopping list"
        onBack={back}
        subtitle={
          [plans.length > 1 && plan.name, meals.length > 0 && `${recipeCount(meals.length)}, ${days}`]
            .filter(Boolean)
            .join(" · ") || undefined
        }
        actions={
          open && (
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
          )
        }
      />
      <Menu open={!!menu} anchorEl={menu} onClose={() => setMenu(null)}>
        <MenuItem disabled={toBuy === 0 || exportNote.isPending} onClick={choose(toNote)}>
          <ListItemIcon>
            <StickyNote2OutlinedIcon fontSize="small" />
          </ListItemIcon>
          Export to XenNote
        </MenuItem>
        <MenuItem disabled={toBuy === 0} onClick={choose(() => void copy())}>
          <ListItemIcon>
            <ContentCopyIcon fontSize="small" />
          </ListItemIcon>
          Copy as text
        </MenuItem>
        <MenuItem onClick={choose(() => navigate(shopPath(plan._id)))}>
          <ListItemIcon>
            <EditOutlinedIcon fontSize="small" />
          </ListItemIcon>
          Change recipes
        </MenuItem>
      </Menu>

      {list.isError && !list.data ? (
        <ErrorDisplay error={list.error as Error} onRetry={() => list.refetch()} />
      ) : !list.data || (!open && ended) ? (
        <ListSkeleton rows={6} height={52} />
      ) : !open ? (
        <EmptyState
          icon={<ShoppingCartOutlinedIcon />}
          title="No shopping list open"
          description="Pick the days or recipes to shop for, and their ingredients are added up for you."
          action={
            <Button component={RouterLink} to={shopPath(plan._id)} variant="contained">
              Make a list
            </Button>
          }
        />
      ) : (
        <>
          <Box sx={cardSx}>
            {lines.map((l) => {
              const got = have.includes(l.key);
              return (
                <ShoppingRow
                  key={l.key}
                  name={l.name}
                  amount={[l.quantity, l.unit].filter(Boolean).join(" ")}
                  got={got}
                  onToggle={() =>
                    tickLine.mutate({ ...ref, key: l.key, have: !got }, { onError: failed("Couldn't save") })
                  }
                />
              );
            })}
            {extras.map((e) => (
              <ShoppingRow
                key={e._id}
                name={e.text}
                got={e.done}
                onToggle={() =>
                  tickExtra.mutate({ ...ref, id: e._id, done: !e.done }, { onError: failed("Couldn't save") })
                }
                onRemove={() => removeExtra.mutate({ ...ref, id: e._id }, { onError: failed("Couldn't remove it") })}
              />
            ))}
            {extras.length < SHOPPING_EXTRAS_LIMIT && (
              <Box
                component="form"
                onSubmit={(e) => {
                  e.preventDefault();
                  add();
                }}
                sx={{
                  display: "flex",
                  alignItems: "center",
                  minHeight: 52,
                  "* + &": { borderTop: 1, borderColor: "divider" },
                }}
              >
                <Box sx={{ width: 48, display: "flex", justifyContent: "center", color: "text.secondary" }}>
                  <AddIcon />
                </Box>
                <InputBase
                  value={draft}
                  onChange={(e) => setDraft(e.target.value)}
                  onBlur={add}
                  placeholder="Add item"
                  enterKeyHint="done"
                  inputProps={{ "aria-label": "Add an item to the list", maxLength: SHOPPING_EXTRA_MAX }}
                  sx={{ flex: 1, pr: 1.5 }}
                />
              </Box>
            )}
          </Box>
          <Box sx={{ ...bottomBarSx, ...(barShown && { pb: 11 }) }}>
            <Button variant="contained" fullWidth onClick={() => setFinishing(true)} sx={{ minHeight: 48 }}>
              Finish list
            </Button>
          </Box>
        </>
      )}

      <FinishListDialog
        open={finishing && open}
        recipes={meals.length}
        unticked={toBuy}
        busy={ended}
        onBought={() => void markBought()}
        onDiscard={() => void discardList()}
        onClose={() => setFinishing(false)}
      />
    </PageContainer>
  );
}
