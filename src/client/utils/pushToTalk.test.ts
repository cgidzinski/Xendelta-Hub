import { describe, expect, it } from "vitest";
import { canUseAsPttKey, DEFAULT_PTT_KEY, isPttKey, isTypingTarget, keyLabel, pttAction } from "./pushToTalk";

const page = { tagName: "DIV" };
const key = (type: string, code: string, target: object | null = page, isComposing = false) => ({
  type,
  code,
  target,
  isComposing,
});

describe("keyLabel", () => {
  it("names keys the way they are printed", () => {
    expect(keyLabel("KeyT")).toBe("T");
    expect(keyLabel("Digit5")).toBe("5");
    expect(keyLabel("Backquote")).toBe("`");
    expect(keyLabel("Numpad1")).toBe("Numpad 1");
    expect(keyLabel("ControlLeft")).toBe("Left Ctrl");
    expect(keyLabel("F8")).toBe("F8");
    expect(keyLabel("PageDown")).toBe("Page Down");
  });
});

describe("which keys can be push to talk", () => {
  it("keeps Escape, Tab and Enter free", () => {
    for (const code of ["Escape", "Tab", "Enter", "NumpadEnter", ""]) expect(canUseAsPttKey(code)).toBe(false);
    for (const code of ["KeyV", "Space", "ControlLeft", "F8", DEFAULT_PTT_KEY]) expect(canUseAsPttKey(code)).toBe(true);
    expect(isPttKey(42)).toBe(false);
  });
});

describe("isTypingTarget", () => {
  it("knows text boxes and editors", () => {
    expect(isTypingTarget({ tagName: "INPUT", type: "text" })).toBe(true);
    expect(isTypingTarget({ tagName: "input" })).toBe(true);
    expect(isTypingTarget({ tagName: "INPUT", type: "search" })).toBe(true);
    expect(isTypingTarget({ tagName: "TEXTAREA" })).toBe(true);
    expect(isTypingTarget({ tagName: "SELECT" })).toBe(true);
    expect(isTypingTarget({ tagName: "DIV", isContentEditable: true })).toBe(true);
  });
  it("leaves buttons, checkboxes, sliders and the page alone", () => {
    expect(isTypingTarget({ tagName: "INPUT", type: "checkbox" })).toBe(false);
    expect(isTypingTarget({ tagName: "INPUT", type: "range" })).toBe(false);
    expect(isTypingTarget({ tagName: "BUTTON" })).toBe(false);
    expect(isTypingTarget(page)).toBe(false);
    expect(isTypingTarget(null)).toBe(false);
  });
});

describe("pttAction", () => {
  it("presses and lets go on the chosen key only", () => {
    expect(pttAction(key("keydown", "KeyV"), "KeyV")).toBe("press");
    expect(pttAction(key("keyup", "KeyV"), "KeyV")).toBe("release");
    expect(pttAction(key("keydown", "KeyB"), "KeyV")).toBeNull();
  });
  it("ignores the key while typing, but always lets go", () => {
    const box = { tagName: "TEXTAREA" };
    expect(pttAction(key("keydown", "KeyV", box), "KeyV")).toBeNull();
    expect(pttAction(key("keyup", "KeyV", box), "KeyV")).toBe("release");
    expect(pttAction(key("keydown", "KeyV", { tagName: "SPAN", isContentEditable: true }), "KeyV")).toBeNull();
  });
  it("ignores a key that is composing text (an input method)", () => {
    expect(pttAction(key("keydown", "KeyV", page, true), "KeyV")).toBeNull();
  });
});
