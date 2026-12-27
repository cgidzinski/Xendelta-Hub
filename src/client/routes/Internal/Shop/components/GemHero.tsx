import { useState } from "react";
import { Box, Button, ButtonBase, Typography } from "@mui/material";
import { alpha } from "@mui/material/styles";
import { formatMoney } from "@shared/money";
import { gemBonusPercent } from "@shared/monetization";
import GemAmount from "../../../../components/GemAmount";
import { cardSx } from "../../../../components/ui/surfaceStyles";
import type { ShopItem } from "../../../../hooks/user/useShop";
import ContactAdminDialog from "./ContactAdminDialog";

const cost = (pack: ShopItem) =>
  formatMoney((pack.priceCents ?? 0) / 100, pack.currency ?? "USD", { symbol: "narrow" });
const bonusOf = (pack: ShopItem) => gemBonusPercent(pack.grantsGems ?? 0, pack.priceCents ?? 1);

interface PackButtonProps {
  pack: ShopItem;
  selected: boolean;
  onSelect: () => void;
}

/** A pack you can pick to see what you would get. */
function PackButton({ pack, selected, onSelect }: PackButtonProps) {
  const bonus = bonusOf(pack);
  return (
    <ButtonBase
      onClick={onSelect}
      aria-pressed={selected}
      sx={{
        ...cardSx,
        borderColor: selected ? "primary.main" : "divider",
        borderWidth: selected ? 2 : 1,
        bgcolor: (t) => (selected ? alpha(t.palette.primary.main, 0.12) : "transparent"),
        px: 1.75,
        py: 1.25,
        minHeight: 52,
        display: "flex",
        justifyContent: "space-between",
        textAlign: "left",
        "&:hover": { borderColor: "primary.main" },
      }}
    >
      <Typography component="span" variant="body1" sx={{ fontWeight: selected ? 700 : 500 }}>
        {(pack.grantsGems ?? 0).toLocaleString()} gems
        {bonus > 0 && (
          <Typography component="span" variant="caption" color="success.main" sx={{ ml: 0.75, fontWeight: 700 }}>
            +{bonus}%
          </Typography>
        )}
      </Typography>
      <Typography component="span" variant="body2" color={selected ? "text.primary" : "text.secondary"}>
        {cost(pack)}
      </Typography>
    </ButtonBase>
  );
}

interface GemHeroProps {
  /** The Shop's items in the Gems category: ordinary items priced in money that add gems. */
  packs: ShopItem[];
  balance: number;
}

/**
 * The top of the Shop: the gem packs on the left, what you would have and the pay button on the right. The packs can
 * be picked to compare them. Paying online is switched off for now, so the buy button says to e-transfer the admin. To turn it
 * on, pass `onBuy` and send the picked pack to it.
 */
export default function GemHero({ packs, balance }: GemHeroProps) {
  const [pickedId, setPickedId] = useState<string | null>(null);
  const [contacting, setContacting] = useState(false);

  if (packs.length === 0) {
    return (
      <Box sx={{ ...cardSx, p: 3 }}>
        <Typography variant="overline" color="text.secondary">
          Gems
        </Typography>
        <Typography variant="body2" color="text.secondary">
          E-transfer the admin to buy gems.
        </Typography>
      </Box>
    );
  }

  const selected = packs.find((p) => p.id === pickedId) ?? packs.find((p) => p.badge === "Popular") ?? packs[0];
  const bonus = bonusOf(selected);
  const gems = selected.grantsGems ?? 0;

  return (
    <Box sx={{ ...cardSx, display: "flex", flexDirection: { xs: "column", md: "row" }, overflow: "hidden" }}>
      <Box sx={{ flex: 1, p: { xs: 2.5, md: 3.5 }, display: "flex", flexDirection: "column", gap: 1.5 }}>
        <Typography variant="overline" color="text.secondary" sx={{ lineHeight: 1.5 }}>
          Gems
        </Typography>
        <Typography variant="h5" component="h2" sx={{ fontWeight: 700 }}>
          Top up your gems
        </Typography>
        <Typography variant="body2" color="text.secondary" sx={{ maxWidth: 460 }}>
          Gems pay for storage and ways to stand out. Bigger packs give a bonus.
        </Typography>
        <Box sx={{ display: "grid", gridTemplateColumns: { xs: "1fr", sm: "repeat(2, 1fr)" }, gap: 1.25, mt: 1 }}>
          {packs.map((pack) => (
            <PackButton
              key={pack.id}
              pack={pack}
              selected={pack.id === selected.id}
              onSelect={() => setPickedId(pack.id)}
            />
          ))}
        </Box>
      </Box>

      <Box
        sx={{
          width: { md: 340 },
          flexShrink: 0,
          bgcolor: "action.hover",
          borderTop: { xs: 1, md: 0 },
          borderLeft: { md: 1 },
          borderColor: "divider",
          p: { xs: 2.5, md: 3.5 },
          display: "flex",
          flexDirection: "column",
          justifyContent: "center",
          gap: 1.75,
        }}
      >
        <Box>
          <GemAmount amount={gems} variant="h4" iconSize={40} />
          <Typography variant="body2" color="text.secondary">
            {cost(selected)}
            {bonus > 0 && ` · ${bonus}% bonus`}
          </Typography>
        </Box>
        <Typography variant="body2" color="text.secondary">
          You would have {(balance + gems).toLocaleString()} gems.
        </Typography>
        <Box sx={{ display: "flex", flexDirection: "column", gap: 0.75 }}>
          <Button variant="contained" size="large" onClick={() => setContacting(true)}>
            E-transfer the admin
          </Button>
          <Typography variant="caption" color="text.secondary" sx={{ textAlign: "center" }}>
            They add the gems once your {cost(selected)} arrives.
          </Typography>
        </Box>
      </Box>
      <ContactAdminDialog open={contacting} gems={gems} price={cost(selected)} onClose={() => setContacting(false)} />
    </Box>
  );
}
