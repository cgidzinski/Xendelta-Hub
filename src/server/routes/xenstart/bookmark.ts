import type { Application } from "express";
import { rateLimit } from "express-rate-limit";
import { defaultLinkLabel, fallbackIconUrl, parseQuickLinkUrl, type BookmarkMetadata } from "@shared/xenstart";
import { parsePreview } from "../../chat/linkPreview";
import { authenticateToken } from "../../middleware/auth";
import { callerId } from "../../utils/http";
import { fetchPublic } from "../../utils/safeFetch";
import { validate, xenStartBookmarkSchema } from "../../utils/validation";
import { XENSTART_API } from "./shared";

const bookmarkLimiter = rateLimit({
  windowMs: 60_000,
  limit: 30,
  keyGenerator: callerId,
  standardHeaders: true,
  legacyHeaders: false,
  message: { status: false, message: "Too many bookmark lookups. Try again in a minute." },
});

async function bookmarkMetadata(url: URL): Promise<BookmarkMetadata> {
  const fallback = { label: defaultLinkLabel(url) };
  try {
    const page = await fetchPublic(url.href, { kind: "html", maxBytes: 512 * 1024, timeoutMs: 5000 });
    const html = page.body.toString("utf8").slice(0, 200_000);
    let iconUrl: string | undefined;
    for (const [tag] of html.matchAll(/<link\b(?:[^>"']|"[^"]*"|'[^']*')*>/gi)) {
      const attrs = new Map(
        [...tag.matchAll(/([^\s=<>]+)\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/g)].map(
          ([, key, quoted, single, bare]) => [key.toLowerCase(), quoted ?? single ?? bare],
        ),
      );
      const href = attrs.get("href");
      if (!href || !attrs.get("rel")?.toLowerCase().split(/\s+/).includes("icon")) continue;
      try {
        const candidate = new URL(href, page.url).href;
        if (candidate.length <= 2048 && parseQuickLinkUrl(candidate)) {
          iconUrl = candidate;
          break;
        }
      } catch {
        continue;
      }
    }
    const label = parsePreview(html, page.url)?.title.slice(0, 80).trimEnd() || fallback.label;
    return { label, iconUrl: iconUrl ?? fallbackIconUrl(page.url) };
  } catch {
    return fallback;
  }
}

/** Looks up a website's title and icon for a new quick link. */
export function registerXenStartBookmarkRoutes(app: Application) {
  app.post(
    `${XENSTART_API}/bookmark`,
    authenticateToken,
    bookmarkLimiter,
    validate(xenStartBookmarkSchema),
    async (req, res) => {
      const data = await bookmarkMetadata(new URL(req.body.url));
      res.json({ status: true, message: "", data });
    },
  );
}
