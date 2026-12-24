import { describe, expect, it } from "vitest";
import {
  allEngines,
  DEFAULT_SEARCH,
  engineProblem,
  isEngineUrl,
  SEARCH_ENGINES,
  searchUrl,
  type SearchEngine,
  type SearchSettings,
} from "./xenstartSearch";

const docs: SearchEngine = { id: "docs", name: "Docs", url: "https://docs.example.com/find/%s?lang=en", keyword: "d" };
const settings: SearchSettings = { ...DEFAULT_SEARCH, custom: [docs] };
const search = (query: string, engine = "google", change: Partial<SearchSettings> = {}) =>
  searchUrl({ ...settings, ...change }, engine, query);

describe("search engines", () => {
  it("every built-in one is valid, with its own id, name and keyword", () => {
    SEARCH_ENGINES.forEach((engine, i) => {
      expect(engineProblem(engine, SEARCH_ENGINES.toSpliced(i, 1)), engine.name).toBeNull();
    });
    expect(new Set(SEARCH_ENGINES.map(({ id }) => id)).size).toBe(SEARCH_ENGINES.length);
  });

  it.each(SEARCH_ENGINES.map(({ id }) => id))("%s gets the words as one encoded value", (id) => {
    const url = new URL(search("  tea & coffee # café  ", id)!);
    expect([...url.searchParams.values()]).toEqual(["tea & coffee # café"]);
    expect(url.hash).toBe("");
  });

  it("a custom one works like the rest, and words are never treated as a pattern", () => {
    expect(search("a/b $& $1", "docs")).toBe("https://docs.example.com/find/a%2Fb%20%24%26%20%241?lang=en");
  });

  it("falls back to Google when the engine was removed, and ignores a blank search", () => {
    expect(search("cats", "gone")).toBe("https://www.google.com/search?q=cats");
    expect(search("   ")).toBeNull();
  });
});

describe("keywords", () => {
  it("send one search to another engine", () => {
    expect(search("w cats and dogs")).toBe("https://en.wikipedia.org/w/index.php?search=cats%20and%20dogs");
    expect(search("GH react")).toBe("https://github.com/search?q=react");
    expect(search("d setup")).toContain("docs.example.com");
  });

  it("a person's own engine wins a keyword from a built-in one", () => {
    expect(search("w cats", "google", { custom: [{ ...docs, keyword: "w" }] })).toContain("docs.example.com");
  });

  it("are plain words on their own, in the middle, or when turned off", () => {
    expect(search("w")).toBe("https://www.google.com/search?q=w");
    expect(search("cats w dogs")).toContain("google.com");
    expect(search("w cats", "google", { keywords: false })).toBe("https://www.google.com/search?q=w%20cats");
  });
});

describe("typed addresses", () => {
  it.each([
    ["https://example.com/a?b=c", "https://example.com/a?b=c"],
    ["example.com", "https://example.com/"],
    ["news.example.co.uk/today", "https://news.example.co.uk/today"],
    ["example.com/index.js", "https://example.com/index.js"],
    ["asp.net", "https://asp.net/"],
    ["localhost:3000/x", "http://localhost:3000/x"],
    ["192.168.1.1", "http://192.168.1.1/"],
  ])("%s goes straight there", (typed, url) => expect(search(typed)).toBe(url));

  it.each([
    "example.com reviews",
    "node.js",
    "package.json",
    "3.14",
    "localhost",
    "what?",
    "e.g.",
    "javascript:alert(1)",
    "https://user:pass@example.com",
  ])("%s is searched for", (typed) => {
    expect(search(typed)).toBe(`https://www.google.com/search?q=${encodeURIComponent(typed)}`);
  });
});

describe("adding an engine", () => {
  it.each([
    ["https://example.com/?q=%s", true],
    ["http://example.com/%s", true],
    ["https://example.com/", false],
    ["https://example.com/%s/%s", false],
    ["https://%s/", false],
    ["https://%s.example.com/", false],
    ["https://a:b@example.com/%s", false],
    ["javascript:alert('%s')", false],
    ["example.com/?q=%s", false],
  ])("%s: %s", (url, valid) => expect(isEngineUrl(url)).toBe(valid));

  it("needs a name and keyword of its own", () => {
    const engine = { ...docs, id: "new", name: "New", keyword: "n" };
    expect(engineProblem(engine, [docs])).toBeNull();
    expect(engineProblem({ ...engine, name: " docs " }, [docs])).toMatch(/name/);
    expect(engineProblem({ ...engine, keyword: "D" }, [docs])).toMatch(/keyword/);
    expect(engineProblem({ ...engine, keyword: "a b" }, [docs])).toMatch(/spaces/);
    expect(engineProblem({ ...engine, keyword: undefined }, [{ ...docs, keyword: undefined }])).toBeNull();
    expect(allEngines({ custom: [docs] })[0]).toBe(docs);
  });
});
