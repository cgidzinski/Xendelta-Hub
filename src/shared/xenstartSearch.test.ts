import { describe, expect, it } from "vitest";
import {
  engineProblem,
  findEngine,
  fullAddress,
  isEngineUrl,
  SEARCH_ENGINES,
  searchUrl,
  type SearchEngine,
} from "./xenstartSearch";

const docs: SearchEngine = { id: "docs", name: "Docs", url: "https://docs.example.com/find/%s?lang=en" };
const search = (query: string, engine = "google") => searchUrl(findEngine([docs], engine), query);

describe("search engines", () => {
  it("every built-in one is valid, with its own id and name", () => {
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

it("fills in what was left out of a link's address, and changes nothing else", () => {
  const typed = [
    " facebook.com ",
    "www.example.com/a?b=c",
    "localhost:3000",
    "http://example.com",
    "HTTPS://Example.com/A",
  ];
  expect(typed.map(fullAddress)).toEqual([
    "https://facebook.com/",
    "https://www.example.com/a?b=c",
    "http://localhost:3000/",
    "http://example.com",
    "HTTPS://Example.com/A",
  ]);
  for (const other of ["", "facebook", "my bank", "javascript:alert(1)", "ftp://example.com"])
    expect(fullAddress(other), other).toBeNull();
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

  it("needs a name of its own", () => {
    const engine = { ...docs, id: "new", name: "New" };
    expect(engineProblem(engine, [docs])).toBeNull();
    expect(engineProblem({ ...engine, name: " docs " }, [docs])).toMatch(/name/);
  });
});
