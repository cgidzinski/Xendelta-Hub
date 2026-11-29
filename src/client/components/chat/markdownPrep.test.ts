import { describe, it, expect } from "vitest";
import {
  emojiIdFromHref,
  isMaskedLink,
  isSpoilerHref,
  mentionFromHref,
  prepareMarkdown,
  type MentionContext,
} from "./markdownPrep";

const ID = "64b64b64b64b64b64b64b64b";

describe("prepareMarkdown", () => {
  it("turns a custom emoji token into a link the renderer draws as a picture", () => {
    expect(prepareMarkdown(`hi <:party:${ID}>!`)).toBe(`hi [:party:](emoji:${ID})!`);
  });
  it("turns a spoiler into a link, escaping brackets in it", () => {
    expect(prepareMarkdown("it was ||the butler||")).toBe("it was [the butler](spoiler:)");
    expect(prepareMarkdown("||a [b] c||")).toBe("[a \\[b\\] c](spoiler:)");
  });
  it("leaves code exactly as written", () => {
    expect(prepareMarkdown("use `||x||` or <:a_b:" + ID + "> then\n```\n||y||\n<:c_d:" + ID + ">\n```")).toBe(
      "use `||x||` or [:a_b:](emoji:" + ID + ") then\n```\n||y||\n<:c_d:" + ID + ">\n```",
    );
  });
  it("allows three sizes of heading, and leaves smaller ones as typed", () => {
    expect(prepareMarkdown("# a heading")).toBe("# a heading");
    expect(prepareMarkdown("ok\n### small")).toBe("ok\n### small");
    expect(prepareMarkdown("#### not one")).toBe("\\#### not one");
    expect(prepareMarkdown("words\n---")).toBe("words\n\\---");
    expect(prepareMarkdown("> words\n> ===")).toBe("> words\n> \\===");
    expect(prepareMarkdown("words\n- a list item")).toBe("words\n- a list item");
    expect(prepareMarkdown("#hashtag")).toBe("#hashtag");
  });
  it("leaves ordinary text alone", () => {
    expect(prepareMarkdown("just **bold** words")).toBe("just **bold** words");
    expect(prepareMarkdown("")).toBe("");
  });
});

describe("reading the links back", () => {
  it("finds the emoji id and the spoiler", () => {
    expect(emojiIdFromHref(`emoji:${ID}`)).toBe(ID);
    expect(emojiIdFromHref("https://x")).toBeNull();
    expect(emojiIdFromHref(undefined)).toBeNull();
    expect(isSpoilerHref("spoiler:")).toBe(true);
    expect(isSpoilerHref("https://x")).toBe(false);
  });
});

describe("mentions", () => {
  const SAM = "b".repeat(24);
  const OUT = "c".repeat(24);
  const context = (over: Partial<MentionContext> = {}): MentionContext => ({
    nameOf: (id) => ({ [SAM]: "sam", [OUT]: "out[side]" })[id],
    ids: new Set([SAM]),
    everyone: false,
    here: false,
    ...over,
  });

  it("turns an accepted mention into a link drawn as a chip", () => {
    expect(prepareMarkdown(`hi <@${SAM}>!`, context())).toBe(`hi [@sam](mention:${SAM})!`);
    expect(mentionFromHref(`mention:${SAM}`)).toBe(SAM);
    expect(mentionFromHref("https://x")).toBeNull();
  });
  it("shows a mention the server didn't accept as plain words, with brackets made safe", () => {
    expect(prepareMarkdown(`hi <@${OUT}>`, context())).toBe("hi @out\\[side\\]");
    expect(prepareMarkdown(`hi <@${"d".repeat(24)}>`, context())).toBe("hi @someone");
  });
  it("makes @everyone and @here chips only when the message was allowed to use them", () => {
    expect(prepareMarkdown("hey @everyone and @here", context())).toBe("hey @everyone and @here");
    expect(prepareMarkdown("hey @everyone and @here", context({ everyone: true, here: true }))).toBe(
      "hey [@everyone](mention:everyone) and [@here](mention:here)",
    );
    expect(prepareMarkdown("mail me@everyone.com", context({ everyone: true }))).toBe("mail me@everyone.com");
  });
  it("leaves code alone", () => {
    expect(prepareMarkdown(`\`<@${SAM}> @everyone\``, context({ everyone: true }))).toBe(`\`<@${SAM}> @everyone\``);
  });
});

describe("isMaskedLink", () => {
  it("is only a link whose words aren't its address", () => {
    expect(isMaskedLink("my bank", "https://elsewhere.example")).toBe(true);
    expect(isMaskedLink("https://bank.example", "https://elsewhere.example")).toBe(true);
    expect(isMaskedLink("https://a.example/", "https://a.example")).toBe(false);
    expect(isMaskedLink("www.a.example", "http://www.a.example")).toBe(false);
    expect(isMaskedLink("https://a.example/caf\u00e9", "https://a.example/caf%C3%A9")).toBe(false);
    expect(isMaskedLink("me@a.example", "mailto:me@a.example")).toBe(false);
  });
});
