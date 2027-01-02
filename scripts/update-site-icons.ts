// Downloads the icons XenStart ships with (public/site-icons) and writes the list of them that the icon picker searches.
// To add icons, put their names in ALWAYS and run `npx tsx scripts/update-site-icons.ts`. Files already here stay as they
// are (delete one first to get it again). None are removed: people's links point to them.
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import sharp from "sharp";

const OUT = "public/site-icons";
const INDEX = "src/client/routes/Internal/XenStart/links/siteIconIndex.json";
const MATCHER = "src/client/routes/Internal/XenStart/links/siteIcons.ts";
const RAW = "https://raw.githubusercontent.com/homarr-labs/dashboard-icons/main";
const CDN = "https://cdn.jsdelivr.net/gh/homarr-labs/dashboard-icons/webp";
const SIZE = 96;
const AT_ONCE = 24;
/** Filled up to this many with others from the source. */
const LIMIT = 1000;
/** Well-known websites. So are the icons siteIcons.ts names; the rest are those the source has had the longest. */
const ALWAYS =
  "facebook facebook-messenger instagram youtube youtube-music reddit github x twitter linkedin netflix twitch discord spotify amazon amazon-web-services aws ebay wikipedia paypal steam tiktok pinterest whatsapp telegram claude-ai anthropic chatgpt openai codex google-ai-studio microsoft-copilot ollama qwen kimi-ai minimax z-ai midjourney eleven-labs lovable boltnew librechat lobe-chat anything-llm localai comfyui vllm disney-plus prime-video hulu notion figma dropbox slack zoom microsoft microsoft-365 microsoft-teams microsoft-outlook microsoft-onedrive icloud apple apple-music apple-tv-plus apple-podcasts apple-maps cloudflare google google-maps google-translate google-gemini google-news google-play google-search-console google-analytics google-cloud google-forms google-chat google-home google-one duckduckgo bing medium soundcloud proton-mail proton-drive proton-vpn proton-pass proton-calendar bluesky mastodon threads snapchat tumblr patreon aliexpress perplexity gitlab bitbucket docker hacker-news max hbo paramount-plus xbox playstation nintendo-switch strava duolingo udemy kick signal skype todoist evernote jira confluence atlassian azure vercel netlify digital-ocean namecheap godaddy wordpress shopify stripe kagi brave firefox deepl trakt tmdb goodreads tidal deezer linear asana clickup supabase firebase sentry hugging-face mistral-ai deepseek grok github-copilot roblox crunchyroll ups nvidia amd adobe yahoo yahoo-mail zoho fastmail tuta hetzner ovh linode vultr porkbun raspberry-pi arch-linux protondb duckdns ubiquiti fast-com ookla-speedtest speedtest-tracker wolframalpha coursera codeberg pypi rust python nodejs typescript visual-studio-code".split(
    " ",
  );

/** The source has these two the wrong way around: Claude's starburst is its "anthropic". */
const SOURCE_NAMES: Record<string, string> = { "claude-ai": "anthropic", anthropic: "claude-ai" };
const atSource = (name: string) => SOURCE_NAMES[name] ?? name;

interface Metadata {
  aliases?: string[];
  colors?: Record<string, string>;
  wordmark?: Record<string, string>;
  update: { timestamp: string };
}

async function getJson<T>(file: string): Promise<T> {
  const response = await fetch(`${RAW}/${file}`, { signal: AbortSignal.timeout(30_000) });
  if (!response.ok) throw new Error(`${file}: ${response.status}`);
  return (await response.json()) as T;
}

/** The icon at 96 x 96. A mostly black or white one gets a square behind it, to show on a page of any color. */
async function convert(source: Buffer) {
  const fit = (size: number) => sharp(source).resize(size, size, { fit: "contain", background: "#0000" }).ensureAlpha();
  const pixels = await fit(SIZE).raw().toBuffer();
  let solid = 0;
  let dark = 0;
  let light = 0;
  for (let i = 0; i < pixels.length; i += 4) {
    if (pixels[i + 3] <= 128) continue;
    const brightness = 0.2126 * pixels[i] + 0.7152 * pixels[i + 1] + 0.0722 * pixels[i + 2];
    solid++;
    if (brightness < 70) dark++;
    if (brightness > 225) light++;
  }
  const cutOut = solid < SIZE * SIZE * 0.75;
  const fill = cutOut && dark > solid * 0.6 ? "#ffffff" : cutOut && light > solid * 0.75 ? "#1f2937" : null;
  if (!fill) return fit(SIZE).webp({ quality: 85 }).toBuffer();
  const square = `<svg width="${SIZE}" height="${SIZE}"><rect width="${SIZE}" height="${SIZE}" rx="18" fill="${fill}"/></svg>`;
  return sharp(Buffer.from(square))
    .composite([{ input: await fit(72).png().toBuffer() }])
    .webp({ quality: 85 })
    .toBuffer();
}

async function main() {
  const [metadata, tree] = await Promise.all([
    getJson<Record<string, Metadata>>("metadata.json"),
    getJson<{ webp: string[] }>("tree.json"),
  ]);

  // One icon per app: no wordmarks, and not its dark and light versions too.
  const files = new Set(tree.webp.map((file) => file.replace(/\.webp$/, "")));
  const versions = new Set(
    Object.entries(metadata).flatMap(([name, { colors, wordmark }]) =>
      [...Object.values(colors ?? {}), ...Object.values(wordmark ?? {})].filter((version) => version !== name),
    ),
  );
  const named = new Set(
    [...readFileSync(MATCHER, "utf8").matchAll(/"([a-z0-9-]+)"/g)].map(([, name]) => name).concat(ALWAYS),
  );
  const unknown = ALWAYS.filter((name) => !files.has(name));
  if (unknown.length) throw new Error(`Not at the source: ${unknown.join(", ")}`);
  const always = [...named].filter((name) => files.has(name));
  const others = Object.keys(metadata)
    .filter((name) => files.has(name) && !versions.has(name) && !named.has(name) && /^[a-z0-9-]{2,}$/.test(name))
    .filter((name) => !/wordmark|keyart|grunge|-(light|dark|mono|alt)$/.test(name))
    .sort((a, b) => metadata[a].update.timestamp.localeCompare(metadata[b].update.timestamp));
  mkdirSync(OUT, { recursive: true });
  const here = readdirSync(OUT).flatMap((file) => /^(.+)\.webp$/.exec(file)?.[1] ?? []);
  const needed = new Set([...always, ...here]);
  const more = others.filter((name) => !needed.has(name)).slice(0, Math.max(0, LIMIT - needed.size));
  const names = [...needed, ...more].sort();

  const wanted = names.filter((name) => !existsSync(`${OUT}/${name}.webp`));
  const failed: string[] = [];
  await Promise.all(
    Array.from({ length: AT_ONCE }, async () => {
      for (let name = wanted.pop(); name; name = wanted.pop()) {
        try {
          const response = await fetch(`${CDN}/${atSource(name)}.webp`, { signal: AbortSignal.timeout(20_000) });
          if (!response.ok) throw new Error(String(response.status));
          writeFileSync(`${OUT}/${name}.webp`, await convert(Buffer.from(await response.arrayBuffer())));
        } catch (error) {
          failed.push(`${name}: ${(error as Error).message}`);
        }
      }
    }),
  );

  // Each icon with its other names, to search by.
  const index = Object.fromEntries(
    names
      .filter((name) => existsSync(`${OUT}/${name}.webp`))
      .map((name) => [name, (metadata[atSource(name)]?.aliases ?? []).join(", ").toLowerCase().slice(0, 120)]),
  );
  writeFileSync(INDEX, `${JSON.stringify(index, null, 2)}\n`);
  console.log(`${Object.keys(index).length} icons.`);
  if (failed.length) throw new Error(`Not downloaded (run again to retry):\n${failed.join("\n")}`);
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
