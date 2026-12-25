import { useContext } from "react";
import { Alert, Box, Button } from "@mui/material";
import type { HubSection, WidgetOf } from "@shared/xenstart";
import ListSkeleton from "../../../../components/ui/ListSkeleton";
import { CARD_BLUR } from "../pageStyle";
import { AttentionContext } from "./HubWidgetProvider";
import { useUserProfile } from "../../../../hooks/user/useUserProfile";
import { resolvePinnedApps } from "../../../../constants/apps";
import ActivityFeed from "../../Home/components/ActivityFeed";
import AttentionStrip from "../../Home/components/AttentionStrip";
import QuickPanel from "../../Home/components/QuickPanel";

function SectionError({ name, retry }: { name: string; retry: () => void }) {
  return (
    <Alert severity="error" action={<Button onClick={retry}>Retry</Button>}>
      Couldn't load {name}.
    </Alert>
  );
}

function PinnedApps({ title, compact }: { title?: string; compact: boolean }) {
  const attention = useContext(AttentionContext);
  const { profile, isLoading, isError, refetch } = useUserProfile();
  if (isLoading) return <ListSkeleton rows={1} columns={compact ? 2 : { xs: 3, md: 6 }} />;
  if (isError || !profile) return <SectionError name="pinned apps" retry={refetch} />;
  return (
    // The tiles aren't Cards, so the page's style reaches their text and blur here.
    <Box sx={{ "& .MuiButtonBase-root": { color: "text.primary", backdropFilter: CARD_BLUR } }}>
      <QuickPanel
        title={title}
        pinnedApps={resolvePinnedApps(profile.pinnedApps)}
        counts={attention?.data?.counts ?? {}}
        totals={attention?.data?.totals}
        compact={compact}
        readOnly
      />
    </Box>
  );
}

function Attention({ title }: { title?: string }) {
  const attention = useContext(AttentionContext);
  if (attention?.isLoading) return <ListSkeleton rows={1} />;
  if (attention?.isError) return <SectionError name="what needs attention" retry={() => void attention.refetch()} />;
  return attention?.data ? <AttentionStrip title={title} cards={attention.data.cards} /> : null;
}

export default function HubWidget({ widget, compact }: { widget: WidgetOf<HubSection>; compact: boolean }) {
  const title = widget.title || undefined;
  if (widget.type === "pinned") return <PinnedApps title={title} compact={compact} />;
  if (widget.type === "attention") return <Attention title={title} />;
  return <ActivityFeed title={title} showTips={false} />;
}
