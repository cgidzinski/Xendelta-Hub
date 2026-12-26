import type { Application } from "express";
import { rateLimit } from "express-rate-limit";
import { defaultLinkLabel, fallbackIconUrl, parseQuickLinkUrl, type BookmarkMetadata } from "@shared/xenstart";
import { parsePreview } from "../../chat/linkPreview";
import { authenticateToken } from "../../middleware/auth";
import { callerId } from "../../utils/http";
import { fetchPublic, type FetchedPage } from "../../utils/safeFetch";
import { validate, xenStartBookmarkSchema } from "../../utils/validation";
import { XENSTART_API } from "./shared";

const bookmarkLimiter = rateLimit({
  windowMs: 60_000,
  // A lookup starts at every pause in typing, so one link can take a few.
  limit: 90,
  keyGenerator: callerId,
  standardHeaders: true,
  legacyHeaders: false,
  message: { status: false, message: "Too many bookmark lookups. Try again in a minute." },
});

/** Big enough to stay sharp on the largest tile. */
const GOOD_SIZE = 64;
const ICON_TRIES = 4;

/** The icons a page names, the best one first: sharp enough but no larger than it has to be. */
function namedIcons(html: string, pageUrl: string): string[] {
  const icons = [...html.matchAll(/<link\b(?:[^>"']|"[^"]*"|'[^']*')*>/gi)].flatMap(([tag]) => {
    const attrs = new Map(
      [...tag.matchAll(/([^\s=<>]+)\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/g)].map(([, key, quoted, single, bare]) => [
        key.toLowerCase(),
        quoted ?? single ?? bare,
      ]),
    );
    const rel = attrs.get("rel")?.toLowerCase().split(/\s+/) ?? [];
    const touch = rel.some((name) => name.startsWith("apple-touch-icon"));
    const href = attrs.get("href")?.trim().replaceAll("&amp;", "&");
    if (!href || !(touch || rel.includes("icon")) || !URL.canParse(href, pageUrl)) return [];
    const url = new URL(href, pageUrl);
    if (url.href.length > 2048 || !parseQuickLinkUrl(url.href)) return [];
    const size = parseInt(attrs.get("sizes") ?? "", 10) || (touch ? 180 : 32);
    // The server only reads pictures made of pixels, so it can't tell whether a drawing is really there.
    const drawing = /\.svg$/i.test(url.pathname) || attrs.get("type") === "image/svg+xml";
    return [{ url: url.href, rank: drawing ? 20_000 : size >= GOOD_SIZE ? size : 10_000 - size }];
  });
  return [...new Set(icons.sort((a, b) => a.rank - b.rank).map(({ url }) => url))];
}

/** The page as text, in the encoding it says it is in. */
function decode({ body, contentType }: FetchedPage): string {
  const start = body.subarray(0, 2048).toString("latin1");
  const charset = /charset=["']?([\w-]+)/i.exec(contentType ?? "") ?? /<meta[^>]*charset=["']?([\w-]+)/i.exec(start);
  try {
    return new TextDecoder(charset?.[1]).decode(body);
  } catch {
    return body.toString("utf8");
  }
}

/** Without its scripts and styles. Some websites put hundreds of KB of them before the title. */
function withoutCode(html: string): string {
  const text = html.toLowerCase();
  let kept = "";
  let from = 0;
  for (const { 0: open, 1: name, index } of text.matchAll(/<(script|style)\b/g)) {
    if (index < from) continue;
    kept += html.slice(from, index);
    const end = text.indexOf(`</${name}`, index + open.length);
    if (end < 0) return kept;
    from = end;
  }
  return kept + html.slice(from);
}

async function isIcon(url: string): Promise<boolean> {
  try {
    await fetchPublic(url, { kind: "image", maxBytes: 1024 * 1024, timeoutMs: 3000 });
    return true;
  } catch {
    return false;
  }
}

async function bookmarkMetadata(url: URL): Promise<BookmarkMetadata> {
  const fallback = { label: defaultLinkLabel(url) };
  try {
    const page = await fetchPublic(url.href, { kind: "html", maxBytes: 2 * 1024 * 1024, cut: true, timeoutMs: 8000 });
    const html = withoutCode(decode(page)).slice(0, 200_000);
    const label = parsePreview(html, page.url)?.title.slice(0, 80).trimEnd() || fallback.label;
    const named = namedIcons(html, page.url);
    const tries = [...named.slice(0, ICON_TRIES), fallbackIconUrl(page.url)];
    const works = await Promise.all(tries.map(isIcon));
    // A website can refuse the server and still show its icon to a browser.
    return { label, iconUrl: tries.find((_, i) => works[i]) ?? tries[0] };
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
