// Syntax colouring for code blocks. It is loaded only when a message has one that names its language.
import { common, createLowlight } from "lowlight";

const lowlight = createLowlight(common);

/** The code as a tree of coloured pieces, or null for a language this doesn't know. */
export const highlightCode = (code: string, language: string) =>
  lowlight.registered(language) ? lowlight.highlight(language, code) : null;
