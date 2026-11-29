import type { MouseEvent, ReactNode } from "react";
import { Link } from "@mui/material";
import { useConfirm } from "../ui/ConfirmProvider";

/** A link whose words don't say where it goes: the address is shown, and agreed to, before it opens. */
export default function MaskedLink({ href, children }: { href: string; children: ReactNode }) {
  const confirm = useConfirm();
  const open = async (e: MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    const ok = await confirm({
      title: "Open this link?",
      message: `It goes to ${href}`,
      confirmLabel: "Open link",
    });
    if (ok) window.open(href, "_blank", "noopener,noreferrer");
  };
  return (
    <Link
      href={href}
      title={href}
      rel="noopener noreferrer nofollow"
      onClick={open}
      // The middle button opens a link without a click.
      onAuxClick={(e) => (e.button === 1 ? void open(e) : undefined)}
    >
      {children}
    </Link>
  );
}
