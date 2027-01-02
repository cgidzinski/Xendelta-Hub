import { parseQuickLinkUrl } from "@shared/xenstart";
import index from "./siteIconIndex.json";

// Icons that ship with the app (public/site-icons), for sites whose own can't be looked up: apps on someone's own network,
// which neither the server nor an HTTPS page can reach, and websites that turn the server away or send it to a sign-in page.
// scripts/update-site-icons.ts downloads them and writes siteIconIndex.json.

/** Every icon that ships with the app, with the other names to search for it by. */
const ICONS: Record<string, string> = index;

interface App {
  /** Its file in public/site-icons. Without its dashes it is also a name the app goes by. */
  icon: string;
  /** What else it is called, in lower case without spaces or punctuation. */
  names?: string[];
  /** What it is called only on a local address. */
  localNames?: string[];
  /** The port it uses unless told otherwise, when hardly anything else does. */
  port?: number;
  /** An everyday word, or another company's name: only trusted on a local address. */
  common?: boolean;
}

const APPS: App[] = [
  { icon: "home-assistant", names: ["hass", "hassio"], port: 8123 },
  { icon: "plex", port: 32400 },
  { icon: "jellyfin" },
  { icon: "emby" },
  { icon: "proxmox", names: ["pve"], port: 8006 },
  { icon: "unifi" },
  { icon: "pi-hole" },
  { icon: "adguard-home", names: ["adguard"] },
  { icon: "portainer", port: 9443 },
  { icon: "traefik" },
  { icon: "nginx-proxy-manager", names: ["npm"], common: true },
  { icon: "grafana" },
  { icon: "prometheus", common: true },
  { icon: "uptime-kuma", names: ["kuma"], port: 3001 },
  { icon: "sonarr", port: 8989 },
  { icon: "radarr", port: 7878 },
  { icon: "lidarr", port: 8686 },
  { icon: "prowlarr", port: 9696 },
  { icon: "bazarr", port: 6767 },
  { icon: "readarr", port: 8787 },
  { icon: "overseerr", port: 5055 },
  { icon: "jellyseerr" },
  { icon: "qbittorrent", names: ["qbit"] },
  { icon: "transmission", common: true },
  { icon: "deluge", common: true },
  { icon: "sabnzbd", names: ["sab"] },
  { icon: "nextcloud" },
  { icon: "immich", port: 2283 },
  { icon: "vaultwarden" },
  { icon: "bitwarden" },
  { icon: "synology", names: ["diskstation"] },
  { icon: "truenas" },
  { icon: "unraid", localNames: ["tower"] },
  { icon: "openmediavault", names: ["omv"] },
  { icon: "opnsense" },
  { icon: "pfsense" },
  { icon: "tailscale" },
  { icon: "node-red", port: 1880 },
  { icon: "frigate", common: true },
  { icon: "esphome" },
  { icon: "zigbee2mqtt", names: ["z2m"] },
  { icon: "homebridge" },
  { icon: "octoprint", names: ["octopi"] },
  { icon: "paperless-ngx", names: ["paperless"], common: true },
  { icon: "gitea" },
  { icon: "forgejo" },
  { icon: "gitlab" },
  { icon: "jenkins", common: true },
  { icon: "code-server" },
  { icon: "syncthing", port: 8384 },
  { icon: "tautulli", port: 8181 },
  { icon: "audiobookshelf", port: 13378 },
  { icon: "kavita" },
  { icon: "komga" },
  { icon: "calibre-web", names: ["calibre"] },
  { icon: "mealie" },
  { icon: "homarr" },
  { icon: "homepage", common: true },
  { icon: "dashy", common: true },
  { icon: "heimdall", common: true },
  { icon: "netdata" },
  { icon: "influxdb" },
  { icon: "minio" },
  { icon: "n8n", port: 5678 },
  { icon: "cockpit", common: true },
  { icon: "guacamole", common: true },
  { icon: "authentik" },
  { icon: "authelia" },
  { icon: "freshrss" },
  { icon: "photoprism" },
  { icon: "navidrome", port: 4533 },
  { icon: "duplicati" },
  { icon: "open-webui" },
  { icon: "ollama", port: 11434 },
  { icon: "librechat" },
  { icon: "lobe-chat", names: ["lobehub"] },
  { icon: "anything-llm" },
  { icon: "localai" },
  { icon: "comfyui", port: 8188 },
  { icon: "claude-ai", names: ["claude"] },
];

/**
 * Websites whose icon isn't named after their address, or that have one for a part of them. An address also stands for
 * what is under it, and the longest that fits is used.
 */
const WEBSITES: [address: string, icon: string][] = [
  ["google.com/maps", "google-maps"],
  ["maps.google.com", "google-maps"],
  ["mail.google.com", "gmail"],
  ["calendar.google.com", "google-calendar"],
  ["drive.google.com", "google-drive"],
  ["docs.google.com", "google-docs"],
  ["docs.google.com/spreadsheets", "google-sheets"],
  ["docs.google.com/presentation", "google-slides"],
  ["docs.google.com/forms", "google-forms"],
  ["sheets.google.com", "google-sheets"],
  ["slides.google.com", "google-slides"],
  ["photos.google.com", "google-photos"],
  ["keep.google.com", "google-keep"],
  ["meet.google.com", "google-meet"],
  ["chat.google.com", "google-chat"],
  ["contacts.google.com", "google-contacts"],
  ["translate.google.com", "google-translate"],
  ["gemini.google.com", "google-gemini"],
  ["news.google.com", "google-news"],
  ["play.google.com", "google-play"],
  ["home.google.com", "google-home"],
  ["one.google.com", "google-one"],
  ["analytics.google.com", "google-analytics"],
  ["console.cloud.google.com", "google-cloud"],
  ["search.google.com/search-console", "google-search-console"],
  ["music.youtube.com", "youtube-music"],
  ["store.epicgames.com", "epic-games"],
  ["npmjs.com", "npm"],
  ["plex.tv", "plex"],
  ["unraid.net", "unraid"],
  ["myunraid.net", "unraid"],
  ["ui.com", "ubiquiti"],
  ["unifi.ui.com", "unifi"],
  ["x.com", "x"],
  ["messenger.com", "facebook-messenger"],
  ["claude.ai", "claude-ai"],
  ["claude.com", "claude-ai"],
  ["anthropic.com", "anthropic"],
  ["chatgpt.com", "chatgpt"],
  ["chat.openai.com", "chatgpt"],
  ["chatgpt.com/codex", "codex"],
  ["openai.com", "openai"],
  ["aistudio.google.com", "google-ai-studio"],
  ["copilot.microsoft.com", "microsoft-copilot"],
  ["github.com/copilot", "github-copilot"],
  ["grok.com", "grok"],
  ["x.ai", "grok"],
  ["meta.ai", "meta"],
  ["perplexity.ai", "perplexity"],
  ["mistral.ai", "mistral-ai"],
  ["deepseek.com", "deepseek"],
  ["qwen.ai", "qwen"],
  ["kimi.com", "kimi-ai"],
  ["moonshot.ai", "kimi-ai"],
  ["minimax.io", "minimax"],
  ["z.ai", "z-ai"],
  ["huggingface.co", "hugging-face"],
  ["midjourney.com", "midjourney"],
  ["elevenlabs.io", "eleven-labs"],
  ["lovable.dev", "lovable"],
  ["bolt.new", "boltnew"],
  ["news.ycombinator.com", "hacker-news"],
  ["outlook.live.com", "microsoft-outlook"],
  ["outlook.office.com", "microsoft-outlook"],
  ["outlook.office365.com", "microsoft-outlook"],
  ["outlook.com", "microsoft-outlook"],
  ["teams.microsoft.com", "microsoft-teams"],
  ["teams.live.com", "microsoft-teams"],
  ["onedrive.live.com", "microsoft-onedrive"],
  ["office.com", "microsoft-365"],
  ["portal.azure.com", "azure"],
  ["aws.amazon.com", "aws"],
  ["music.apple.com", "apple-music"],
  ["tv.apple.com", "apple-tv-plus"],
  ["podcasts.apple.com", "apple-podcasts"],
  ["maps.apple.com", "apple-maps"],
  ["mail.proton.me", "proton-mail"],
  ["drive.proton.me", "proton-drive"],
  ["calendar.proton.me", "proton-calendar"],
  ["pass.proton.me", "proton-pass"],
  ["mail.yahoo.com", "yahoo-mail"],
  ["steampowered.com", "steam"],
  ["steamcommunity.com", "steam"],
  ["bsky.app", "bluesky"],
  ["t.me", "telegram"],
  ["web.telegram.org", "telegram"],
  ["themoviedb.org", "tmdb"],
  ["speedtest.net", "ookla-speedtest"],
  ["fast.com", "fast-com"],
];

/** The ones the picker shows first. */
const KNOWN = new Set([...APPS.map(({ icon }) => icon), ...WEBSITES.map(([, icon]) => icon)]);
export const SITE_ICONS = [...KNOWN, ...Object.keys(ICONS).filter((icon) => !KNOWN.has(icon))];

const plain = (text: string) => text.toLowerCase().replace(/[^a-z0-9]/g, "");
/** Icons by their name without dashes. One or two letters say too little, and so do the everyday words above. */
const COMMON = new Set(APPS.filter(({ common }) => common).map(({ icon }) => icon));
const BY_NAME = new Map(
  Object.keys(ICONS)
    .filter((icon) => plain(icon).length > 2 && !COMMON.has(icon))
    .map((icon) => [plain(icon), icon]),
);

export const siteIconPath = (icon: string) => `/site-icons/${icon}.webp`;
/** "Home Assistant" for home-assistant, or for the path of its icon. */
export const siteIconName = (icon: string) =>
  icon
    .replace(/^.*\/|\.webp$/g, "")
    .split("-")
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
    .join(" ");

/** The icons for what was typed: those whose name starts with it, then has it, then those also called that. */
export function searchSiteIcons(query: string): string[] {
  const wanted = plain(query);
  if (!wanted) return SITE_ICONS;
  const rank = (icon: string) => {
    const at = plain(icon).indexOf(wanted);
    return at === 0 ? 0 : at > 0 ? 1 : plain(ICONS[icon]).includes(wanted) ? 2 : 3;
  };
  return SITE_ICONS.map((icon) => ({ icon, rank: rank(icon) }))
    .filter(({ rank }) => rank < 3)
    .sort((a, b) => a.rank - b.rank)
    .map(({ icon }) => icon);
}

const isIp = (host: string) => /^\d+(\.\d+){3}$/.test(host) || host.startsWith("[");
const isLocal = (host: string) =>
  /^(10|127|192\.168|169\.254|172\.(1[6-9]|2\d|3[01])|100\.(6[4-9]|[7-9]\d|1[01]\d|12[0-7]))\./.test(host)
    ? isIp(host)
    : /^\[(::1|f[cd]|fe[89ab])/.test(host) ||
      (!isIp(host) && !host.includes(".")) ||
      /\.(local|localdomain|lan|home|internal|home\.arpa)$/.test(host);

const wordsOf = (text: string) => text.toLowerCase().match(/[a-z0-9]+/g) ?? [];
/** The words on their own and joined with the ones after them: "my home assistant" has "homeassistant". */
const phrasesOf = (text: string) => {
  const words = wordsOf(text);
  return new Set(words.flatMap((_, from) => words.slice(from).map((_, i) => words.slice(from, from + i + 1).join(""))));
};

/** The website a host is: "facebook" for m.facebook.com and "amazon" for amazon.co.uk, but nothing for a.example.com. */
const siteName = (host: string) =>
  /^(?:(?:m|mobile|app|web|my|open|old|new|en|login|accounts?)\.)?([a-z0-9-]+)\.(?:[a-z]{2,}|(?:co|com|org|net)\.[a-z]{2})$/.exec(
    host,
  )?.[1] ?? "";

/** The icon that ships with the app for a link, or null. */
export function siteIcon(address: string, label = ""): string | null {
  const url = parseQuickLinkUrl(address);
  if (!url) return null;
  const host = url.hostname.replace(/^www\./, "");
  const place = `.${host}${url.pathname}/`;
  const [site] = WEBSITES.filter(([start]) =>
    start.includes("/") ? place.startsWith(`.${start}/`) : `.${host}`.endsWith(`.${start}`),
  ).sort(([a], [b]) => b.length - a.length);
  const icon = site?.[1] ?? iconByName(url, host, label);
  return icon ? siteIconPath(icon) : null;
}

function iconByName(url: URL, host: string, label: string): string | undefined {
  const local = isLocal(host);
  const first = isIp(host) ? "" : host.split(".")[0];
  for (const text of [label, first]) {
    // On the internet only the whole name counts: "Plex" or plex.example.com, but not "Plex alternatives".
    const phrases = local ? phrasesOf(text) : new Set([plain(text)]);
    const app = APPS.find(
      ({ icon, names = [], localNames = [], common }) =>
        (local || !common) && [plain(icon), ...names, ...(local ? localNames : [])].some((name) => phrases.has(name)),
    );
    if (app) return app.icon;
  }
  const named = BY_NAME.get(plain(local ? first : siteName(host))) ?? BY_NAME.get(plain(label));
  if (named) return named;
  return local && url.port ? APPS.find(({ port }) => port === Number(url.port))?.icon : undefined;
}
