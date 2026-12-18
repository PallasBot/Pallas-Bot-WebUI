import type { Marked, Token, Tokens } from "marked";

const GITHUB_ALERT_LABELS = {
  NOTE: "Note",
  TIP: "Tip",
  IMPORTANT: "Important",
  WARNING: "Warning",
  CAUTION: "Caution",
} as const;

type GithubAlertKind = keyof typeof GITHUB_ALERT_LABELS;

/** Only a top-level blockquote whose first source line is the marker is an alert.
 * Reuse its already-lexed inline tokens so reference links and nested Markdown survive.
 */
function githubAlertToken(markdown: Marked, token: Token): Token {
  if (token.type !== "blockquote") return token;
  const quote = token as Tokens.Blockquote;
  const match = quote.raw.match(/^ {0,3}>[ \t]?\[!(NOTE|TIP|IMPORTANT|WARNING|CAUTION)\][ \t]*(?:\n|$)/i);
  if (!match) return token;

  const kind = match[1].toUpperCase() as GithubAlertKind;
  const first = quote.tokens[0];
  if (first?.type !== "paragraph") return token;
  const paragraph = first as Tokens.Paragraph;
  const [marker, lineBreak, ...rest] = paragraph.tokens;
  if (marker?.raw.trim().toUpperCase() !== `[!${kind}]`) return token;
  if (lineBreak && lineBreak.type !== "br") return token;

  const bodyTokens = quote.tokens.slice(1);
  if (rest.length) bodyTokens.unshift({ ...paragraph, tokens: rest });
  const body = markdown.parser(bodyTokens);
  const html = `<div class="readme-alert readme-alert--${kind.toLowerCase()}"><p class="readme-alert__title">${GITHUB_ALERT_LABELS[kind]}</p>${body}</div>\n`;
  // The caller still sanitizes the resulting HTML with its own DOMPurify allowlist.
  return { type: "html", raw: quote.raw, text: html, block: true, pre: false };
}

export function parseGithubMarkdownWithAlerts(markdown: Marked, raw: string): string {
  return markdown.parser(markdown.lexer(raw).map((token) => githubAlertToken(markdown, token)));
}
