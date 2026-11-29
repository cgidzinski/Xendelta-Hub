import { memo, useState, type KeyboardEvent } from "react";
import ReactMarkdown, { defaultUrlTransform } from "react-markdown";
import remarkGfm from "remark-gfm";
import { toString } from "mdast-util-to-string";
import { Box, Link } from "@mui/material";
import type { SxProps, Theme } from "@mui/material";
import type { CustomEmoji } from "@shared/emoji";
import { CustomEmojiImage } from "../emoji/EmojiText";
import CodeText from "./CodeText";
import MaskedLink from "./MaskedLink";
import {
  EMOJI_SCHEME,
  MENTION_SCHEME,
  SPOILER_SCHEME,
  emojiIdFromHref,
  isMaskedLink,
  isSpoilerHref,
  mentionFromHref,
  prepareMarkdown,
  type MentionContext,
} from "./markdownPrep";
import { FONT_MONO } from "../../theme";

// A chat message's Markdown: headings, bold, italic, strikethrough, code, quotes, lists, links, and ||spoilers||. It is
// drawn as React elements, never as an HTML string, and raw HTML is dropped, so a message can't inject markup or script.
// Tables and pictures are not part of chat: their words show, and nothing is loaded from another site (a picture would
// tell that site who is reading). Custom emoji and spoilers are read from links that prepareMarkdown makes.
const ALLOWED = [
  "p",
  "strong",
  "em",
  "del",
  "code",
  "pre",
  "blockquote",
  "a",
  "br",
  "ul",
  "ol",
  "li",
  "h1",
  "h2",
  "h3",
];

const sx: SxProps<Theme> = {
  wordBreak: "break-word",
  overflowWrap: "anywhere",
  "& > :first-of-type": { mt: 0 },
  "& > :last-child": { mb: 0 },
  "& p": { m: 0, whiteSpace: "pre-wrap" },
  // Headings stay close to the size of the words around them: this is a chat, not a page.
  "& h1, & h2, & h3": { m: 0, mt: 0.75, mb: 0.25, fontWeight: 700, lineHeight: 1.3 },
  "& h1": { fontSize: "1.4em" },
  "& h2": { fontSize: "1.2em" },
  "& h3": { fontSize: "1.05em" },
  "& p + p, & p + pre, & pre + p, & blockquote + p, & p + blockquote": { mt: 0.75 },
  "& ul, & ol": { my: 0.5, pl: 3 },
  "& a": { color: "inherit", textDecoration: "underline" },
  // Code and quotes take their colour from the text around them, so they read in your own bubble as well.
  "& code": {
    px: 0.5,
    borderRadius: 0.5,
    fontFamily: FONT_MONO,
    fontSize: "0.9em",
    bgcolor: "color-mix(in srgb, currentColor 16%, transparent)",
  },
  "& pre": {
    m: 0,
    my: 0.5,
    p: 1,
    borderRadius: 1,
    overflowX: "auto",
    bgcolor: "color-mix(in srgb, currentColor 12%, transparent)",
  },
  "& pre code": { p: 0, bgcolor: "transparent" },
  "& blockquote": { m: 0, my: 0.5, pl: 1.5, borderLeft: 3, borderColor: "currentColor", opacity: 0.85 },
};

const urlTransform = (url: string) =>
  url.startsWith(EMOJI_SCHEME) || url.startsWith(SPOILER_SCHEME) || url.startsWith(MENTION_SCHEME)
    ? url
    : defaultUrlTransform(url);

/** `@name`: set apart from the words around it, and stronger when it is you (or everyone) who is named. */
function MentionChip({ children, toMe }: { children: React.ReactNode; toMe: boolean }) {
  return (
    <Box
      component="span"
      sx={{
        px: 0.5,
        borderRadius: 0.5,
        fontWeight: 500,
        color: toMe ? "primary.main" : "inherit",
        bgcolor: toMe
          ? "color-mix(in srgb, currentColor 18%, transparent)"
          : "color-mix(in srgb, currentColor 10%, transparent)",
      }}
    >
      {children}
    </Box>
  );
}

/** Words hidden until someone clicks (or presses Enter on) them. */
function Spoiler({ children }: { children: React.ReactNode }) {
  const [shown, setShown] = useState(false);
  const toggle = (e: KeyboardEvent) => {
    if (e.key === "Enter" || e.key === " ") {
      e.preventDefault();
      setShown((v) => !v);
    }
  };
  return (
    <Box
      component="span"
      role="button"
      tabIndex={0}
      aria-label={shown ? "Spoiler, shown" : "Spoiler, press to show"}
      aria-pressed={shown}
      onClick={() => setShown((v) => !v)}
      onKeyDown={toggle}
      sx={{
        cursor: "pointer",
        borderRadius: 0.5,
        px: 0.25,
        bgcolor: shown ? "action.selected" : "text.primary",
        color: shown ? "inherit" : "transparent",
        "& *": { color: shown ? "inherit" : "transparent !important" },
      }}
    >
      {children}
    </Box>
  );
}

function MessageMarkdownView({
  body,
  byId,
  mentions,
  meId,
}: {
  body: string;
  byId: Map<string, CustomEmoji>;
  mentions?: MentionContext;
  /** Who is reading, so a mention of them stands out. */
  meId?: string;
}) {
  return (
    <Box component="div" sx={sx}>
      <ReactMarkdown
        skipHtml
        allowedElements={ALLOWED}
        unwrapDisallowed
        remarkPlugins={[remarkGfm]}
        urlTransform={urlTransform}
        components={{
          code: ({ className, children }) => {
            const language = /language-(\S+)/.exec(className ?? "")?.[1];
            return language ? (
              <CodeText language={language} code={String(children).replace(/\n$/, "")} />
            ) : (
              <code>{children}</code>
            );
          },
          a: ({ href, children, node }) => {
            const emojiId = emojiIdFromHref(href);
            if (emojiId !== null) {
              const emoji = byId.get(emojiId);
              // An emoji that isn't known here (another community's, or removed) reads as its :name:.
              return emoji ? <CustomEmojiImage emoji={emoji} /> : <>{children}</>;
            }
            if (isSpoilerHref(href)) return <Spoiler>{children}</Spoiler>;
            const target = mentionFromHref(href);
            if (target !== null)
              return (
                <MentionChip toMe={target === meId || target === "everyone" || target === "here"}>
                  {children}
                </MentionChip>
              );
            if (href && isMaskedLink(toString(node), href)) return <MaskedLink href={href}>{children}</MaskedLink>;
            return (
              <Link href={href} target="_blank" rel="noopener noreferrer nofollow" onClick={(e) => e.stopPropagation()}>
                {children}
              </Link>
            );
          },
        }}
      >
        {prepareMarkdown(body, mentions)}
      </ReactMarkdown>
    </Box>
  );
}

export const MessageMarkdown = memo(MessageMarkdownView);
