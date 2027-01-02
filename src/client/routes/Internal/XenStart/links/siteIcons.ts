import { parseQuickLinkUrl } from "@shared/xenstart";

// Icons that ship with the app (public/site-icons), for sites whose own can't be looked up: apps on someone's own network,
// which neither the server nor an HTTPS page can reach, and websites that turn the server away or send it to a sign-in page.

interface App {
  /** Its file in public/site-icons. Without its dashes it is also a name the app goes by. */
  icon: string;
  /** What else it is called, in lower case without spaces or punctuation. */
  names?: string[];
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
  { icon: "unraid" },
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
];

/** Websites by address, a longer one before the one it starts with. */
const WEBSITES: [address: string, icon: string][] = [
  ["mail.google.com", "gmail"],
  ["gmail.com", "gmail"],
  ["calendar.google.com", "google-calendar"],
  ["drive.google.com", "google-drive"],
  ["docs.google.com/spreadsheets", "google-sheets"],
  ["docs.google.com/presentation", "google-slides"],
  ["docs.google.com", "google-docs"],
  ["sheets.google.com", "google-sheets"],
  ["slides.google.com", "google-slides"],
  ["photos.google.com", "google-photos"],
  ["keep.google.com", "google-keep"],
  ["meet.google.com", "google-meet"],
  ["contacts.google.com", "google-contacts"],
  ["epicgames.com", "epic-games"],
  ["store.epicgames.com", "epic-games"],
  ["npmjs.com", "npm"],
  ["crunchyroll.com", "crunchyroll"],
  ["app.plex.tv", "plex"],
];

export const SITE_ICONS = [...new Set([...APPS.map(({ icon }) => icon), ...WEBSITES.map(([, icon]) => icon)])];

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

/** The icon that ships with the app for a link, or null. */
export function siteIcon(address: string, label = ""): string | null {
  const url = parseQuickLinkUrl(address);
  if (!url) return null;
  const host = url.hostname.replace(/^www\./, "");
  const site = WEBSITES.find(([start]) => `${host}${url.pathname}/`.startsWith(`${start}/`));
  const icon = site?.[1] ?? appOf(url, host, label)?.icon;
  return icon ? `/site-icons/${icon}.webp` : null;
}

function appOf(url: URL, host: string, label: string): App | undefined {
  const local = isLocal(host);
  const first = isIp(host) ? "" : host.split(".")[0];
  for (const text of [label, first]) {
    // On the internet only the whole name counts: "Plex" or plex.example.com, but not "Plex alternatives".
    const phrases = local ? phrasesOf(text) : new Set([wordsOf(text).join("")]);
    const app = APPS.find(
      ({ icon, names = [], common }) =>
        (local || !common) && [icon.replaceAll("-", ""), ...names].some((name) => phrases.has(name)),
    );
    if (app) return app;
  }
  return local && url.port ? APPS.find(({ port }) => port === Number(url.port)) : undefined;
}
