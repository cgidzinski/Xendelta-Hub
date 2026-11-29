// Push to talk: which key, how it is named, and which key presses count. Kept apart from the browser so it can be tested.

/** A physical key (KeyboardEvent.code), so it stays the same key whatever the keyboard layout types. */
export const DEFAULT_PTT_KEY = "Backquote";

/** Escape, Tab and Enter stay free for leaving the menu, moving around the page and pressing buttons. */
const RESERVED = new Set(["Escape", "Tab", "Enter", "NumpadEnter", ""]);

export const canUseAsPttKey = (code: string) => !RESERVED.has(code) && !code.startsWith("Unidentified");

export const isPttKey = (v: unknown): v is string => typeof v === "string" && canUseAsPttKey(v);

const NAMES: Record<string, string> = {
  Backquote: "`",
  Minus: "-",
  Equal: "=",
  BracketLeft: "[",
  BracketRight: "]",
  Backslash: "\\",
  Semicolon: ";",
  Quote: "'",
  Comma: ",",
  Period: ".",
  Slash: "/",
  Space: "Space",
  CapsLock: "Caps Lock",
  ControlLeft: "Left Ctrl",
  ControlRight: "Right Ctrl",
  ShiftLeft: "Left Shift",
  ShiftRight: "Right Shift",
  AltLeft: "Left Alt",
  AltRight: "Right Alt",
  MetaLeft: "Left Command",
  MetaRight: "Right Command",
  ArrowUp: "Up arrow",
  ArrowDown: "Down arrow",
  ArrowLeft: "Left arrow",
  ArrowRight: "Right arrow",
};

/** How a key is shown: "T", "5", "`", "Numpad 1", "Left Ctrl", "F8". */
export function keyLabel(code: string): string {
  if (NAMES[code]) return NAMES[code];
  if (/^Key[A-Z]$/.test(code)) return code.slice(3);
  if (/^Digit\d$/.test(code)) return code.slice(5);
  if (code.startsWith("Numpad")) return `Numpad ${code.slice(6)}`;
  // PageDown -> Page Down
  return code.replace(/([a-z])([A-Z])/g, "$1 $2");
}

/** Just enough of an element to tell whether someone is typing in it. */
export interface TargetLike {
  tagName?: string;
  type?: string;
  isContentEditable?: boolean;
}

/** Inputs that take a key press without it being typing. */
const NOT_TYPED = new Set(["button", "checkbox", "color", "file", "image", "radio", "range", "reset", "submit"]);

/** Whether a key press here is typing (a text box, a select, an editor), which push to talk must leave alone. */
export function isTypingTarget(target: TargetLike | null | undefined): boolean {
  if (!target) return false;
  if (target.isContentEditable) return true;
  const tag = target.tagName?.toUpperCase();
  if (tag === "TEXTAREA" || tag === "SELECT") return true;
  if (tag === "INPUT") return !NOT_TYPED.has((target.type ?? "text").toLowerCase());
  return false;
}

export interface KeyLike {
  type: string;
  code: string;
  isComposing?: boolean;
  target: TargetLike | null;
}

/**
 * What a key event does to push to talk. Pressing the key starts talking unless the person is typing; letting it go always
 * stops, even if focus moved into a text box while it was held. Key repeats while held just say "press" again.
 */
export function pttAction(e: KeyLike, key: string): "press" | "release" | null {
  if (e.code !== key) return null;
  if (e.type === "keyup") return "release";
  if (e.type !== "keydown" || e.isComposing || isTypingTarget(e.target)) return null;
  return "press";
}

/** How long the microphone stays on after the key is let go, so the last word isn't cut. */
export const PTT_RELEASE_MS = 150;

/** How quickly the microphone fades in when the key is pressed, and out after it is let go (time constants, in seconds). */
export const PTT_FADE_IN_S = 0.005;
export const PTT_FADE_OUT_S = 0.02;

/**
 * Whether this device likely has a keyboard: anything with a mouse or trackpad. A phone or tablet without one is offered
 * the Talk button in the call controls instead of a key.
 */
export const hasKeyboard = () =>
  typeof window !== "undefined" && (window.matchMedia?.("(any-pointer: fine)").matches ?? true);
