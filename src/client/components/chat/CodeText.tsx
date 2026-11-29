import { useEffect, useState, type ReactNode } from "react";
import { Box } from "@mui/material";
import type { Theme } from "@mui/material/styles";
import type { Root, RootContent } from "hast";

/** A theme colour that stays readable on the block's background in light and dark. */
const tone = (name: "primary" | "info" | "success" | "warning" | "error") => (t: Theme) =>
  t.palette[name][t.palette.mode === "dark" ? "light" : "dark"];

const sx = {
  // A solid background of its own: the colours would be lost on a coloured bubble.
  display: "block",
  m: -1,
  "pre &": { p: 1, bgcolor: "background.paper", color: "text.primary" },
  "& .hljs-comment, & .hljs-quote, & .hljs-meta": { color: "text.secondary" },
  "& .hljs-keyword, & .hljs-selector-tag, & .hljs-literal, & .hljs-name": { color: tone("primary") },
  "& .hljs-string, & .hljs-regexp, & .hljs-addition": { color: tone("success") },
  "& .hljs-number, & .hljs-symbol, & .hljs-attr, & .hljs-variable": { color: tone("warning") },
  "& .hljs-title, & .hljs-type, & .hljs-built_in, & .hljs-section": { color: tone("info") },
  "& .hljs-deletion": { color: tone("error") },
};

/** The highlighter's tree as React elements (never an HTML string, like the rest of a message). */
const draw = (node: RootContent, key: number): ReactNode => {
  if (node.type === "text") return node.value;
  if (node.type !== "element") return null;
  const classes = node.properties.className;
  return (
    <span key={key} className={Array.isArray(classes) ? classes.join(" ") : undefined}>
      {node.children.map(draw)}
    </span>
  );
};

/** A code block that names its language: plain at first, coloured once the highlighter has loaded. */
export default function CodeText({ code, language }: { code: string; language: string }) {
  const [tree, setTree] = useState<Root | null>(null);
  useEffect(() => {
    let current = true;
    setTree(null);
    void import("../../utils/highlight")
      .then(({ highlightCode }) => current && setTree(highlightCode(code, language)))
      // Offline, or replaced by a newer release: the code still reads without colour.
      .catch(() => undefined);
    return () => {
      current = false;
    };
  }, [code, language]);

  if (!tree) return <code>{code}</code>;
  return (
    <Box component="code" sx={sx}>
      {tree.children.map(draw)}
    </Box>
  );
}
