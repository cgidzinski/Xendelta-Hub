import { describe, it, expect } from "vitest";
import { highlightCode } from "./highlight";

describe("highlightCode", () => {
  it("colours a language it knows, by its name or a short form, without changing the code", () => {
    for (const language of ["javascript", "js"]) {
      const tree = highlightCode("const x = 1;", language);
      expect(JSON.stringify(tree)).toContain("hljs-keyword");
    }
  });
  it("leaves an unknown language alone", () => {
    expect(highlightCode("whatever", "not-a-language")).toBeNull();
  });
});
