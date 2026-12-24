// Search engines and what the search box does with what was typed. An engine is a name and an address with %s where the
// words go; the built-in ones and the ones a person adds work the same way.

export interface SearchEngine {
  id: string;
  name: string;
  /** Holds exactly one %s. */
  url: string;
  /** Typed before a search ("w cats") to use this engine once. */
  keyword?: string;
}

/** Built-in keywords avoid words people start a search with ("g force", "kg to lb"). */
export const SEARCH_ENGINES: readonly SearchEngine[] = [
  { id: "google", name: "Google", url: "https://www.google.com/search?q=%s", keyword: "gg" },
  { id: "duckduckgo", name: "DuckDuckGo", url: "https://duckduckgo.com/?q=%s", keyword: "ddg" },
  { id: "bing", name: "Bing", url: "https://www.bing.com/search?q=%s", keyword: "bng" },
  { id: "brave", name: "Brave Search", url: "https://search.brave.com/search?q=%s", keyword: "brv" },
  { id: "startpage", name: "Startpage", url: "https://www.startpage.com/do/search?q=%s", keyword: "stp" },
  { id: "ecosia", name: "Ecosia", url: "https://www.ecosia.org/search?q=%s", keyword: "ecos" },
  { id: "kagi", name: "Kagi", url: "https://kagi.com/search?q=%s", keyword: "kag" },
  { id: "perplexity", name: "Perplexity", url: "https://www.perplexity.ai/search?q=%s", keyword: "pplx" },
  { id: "wikipedia", name: "Wikipedia", url: "https://en.wikipedia.org/w/index.php?search=%s", keyword: "w" },
  { id: "youtube", name: "YouTube", url: "https://www.youtube.com/results?search_query=%s", keyword: "yt" },
  { id: "github", name: "GitHub", url: "https://github.com/search?q=%s", keyword: "gh" },
];

export interface SearchSettings {
  /** The id of the engine the search box starts on. */
  engine: string;
  custom: SearchEngine[];
  /** Show the engine list inside the search box. */
  switcher: boolean;
  keywords: boolean;
  newTab: boolean;
}

export const DEFAULT_SEARCH: SearchSettings = {
  engine: "google",
  custom: [],
  switcher: true,
  keywords: true,
  newTab: false,
};

export const MAX_ENGINE_URL = 2048;
export const MAX_ENGINE_NAME = 40;
export const MAX_KEYWORD = 20;

export function parseWebUrl(value: string): URL | null {
  if (!/^https?:\/\//i.test(value.trim())) return null;
  try {
    const url = new URL(value.trim());
    return url.username || url.password ? null : url;
  } catch {
    return null;
  }
}

/** The person's own engines come first, so their keyword wins over a built-in one. */
export const allEngines = (settings: Pick<SearchSettings, "custom">) => [...settings.custom, ...SEARCH_ENGINES];

export const findEngine = (settings: Pick<SearchSettings, "custom">, id: string): SearchEngine =>
  allEngines(settings).find((engine) => engine.id === id) ?? SEARCH_ENGINES[0];

/** The address an engine opens for these words. A function replacement, so "$&" in a search stays as typed. */
export const engineUrl = (engine: Pick<SearchEngine, "url">, words: string) =>
  engine.url.replace("%s", () => encodeURIComponent(words));

export const isEngineUrl = (value: string) =>
  value.split("%s").length === 2 &&
  !!parseWebUrl(value) &&
  // The words may only land after the host: "https://%s/" would send a search to whatever site it names.
  parseWebUrl(value.replace("%s", "a"))?.host === parseWebUrl(value.replace("%s", "b"))?.host;

/** What is wrong with an engine someone is adding, in words for the form, or null. */
export function engineProblem(engine: SearchEngine, others: SearchEngine[]): string | null {
  const same = (a = "", b = "") => a.trim().toLowerCase() === b.trim().toLowerCase();
  if (!engine.name.trim()) return "Give the search engine a name.";
  if (others.some((other) => same(other.name, engine.name))) return "You already have a search engine with this name.";
  if (!isEngineUrl(engine.url)) return "Enter an HTTP or HTTPS address with %s once, after the website's name.";
  if (engine.keyword && /\s/.test(engine.keyword.trim())) return "A keyword can't contain spaces.";
  if (engine.keyword && others.some((other) => same(other.keyword, engine.keyword)))
    return "Another of your search engines uses this keyword.";
  return null;
}

/** Endings that are file names rather than websites, so "index.js" is searched for instead of opened. */
const FILE_ENDINGS =
  /\.(c|conf|cpp|css|csv|doc|docx|exe|gif|h|htm|html|ini|java|jpeg|jpg|js|json|jsx|log|mjs|pdf|png|scss|sql|svg|toml|ts|tsx|txt|webp|xls|xlsx|xml|yaml|yml)$/i;

/** The site someone typed ("example.com/news", "localhost:3000"), or null when it reads as words to search for. */
export function typedAddress(value: string): string | null {
  const text = value.trim();
  if (/\s/.test(text)) return null;
  const full = parseWebUrl(text);
  if (full) return full.href;
  if (/^(localhost|\d{1,3}(\.\d{1,3}){3})(:\d+)?([/?#]|$)/i.test(text) && text.toLowerCase() !== "localhost")
    return parseWebUrl(`http://${text}`)?.href ?? null;
  const [host] = text.split(/[/?#]/);
  if (!/^([a-z0-9]([a-z0-9-]*[a-z0-9])?\.)+[a-z]{2,}(:\d+)?$/i.test(host)) return null;
  if (host === text && FILE_ENDINGS.test(host)) return null;
  return parseWebUrl(`https://${text}`)?.href ?? null;
}

/** Where the search box goes: a typed address, the engine a keyword names, or else the chosen engine. */
export function searchUrl(settings: SearchSettings, engineId: string, query: string): string | null {
  const words = query.trim();
  if (!words) return null;
  const address = typedAddress(words);
  if (address) return address;
  if (settings.keywords) {
    const [, keyword, rest] = /^(\S+)\s+(.+)$/s.exec(words) ?? [];
    const named = keyword && allEngines(settings).find((e) => e.keyword?.toLowerCase() === keyword.toLowerCase());
    if (named) return engineUrl(named, rest);
  }
  return engineUrl(findEngine(settings, engineId), words);
}
