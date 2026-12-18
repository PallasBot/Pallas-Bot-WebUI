import DOMPurify from "dompurify";
import { Marked, type Token, type Tokens } from "marked";

// README relative links have different rendering semantics from update release notes.
const readmeMarked = new Marked({ breaks: true, gfm: true });

const README_PURIFY = {
  ALLOWED_TAGS: [
    "div",
    "span",
    "h1",
    "h2",
    "h3",
    "h4",
    "h5",
    "h6",
    "p",
    "ul",
    "ol",
    "li",
    "strong",
    "em",
    "b",
    "i",
    "code",
    "pre",
    "blockquote",
    "a",
    "br",
    "hr",
    "table",
    "thead",
    "tbody",
    "tr",
    "th",
    "td",
    "img",
    "details",
    "summary",
    "kbd",
  ],
  ALLOWED_ATTR: [
    "href",
    "target",
    "rel",
    "class",
    "src",
    "alt",
    "title",
    "align",
    "width",
    "height",
  ],
  ALLOW_DATA_ATTR: false,
} as const;

export function parseGithubRepo(url: string): { owner: string; repo: string } | null {
  const raw = (url || "").trim();
  const match = raw.match(/github\.com[/:]([^/]+)\/([^/.]+?)(?:\.git)?(?:\/|$)/i);
  if (!match) return null;
  return { owner: match[1], repo: match[2] };
}

function readmeRawUrls(owner: string, repo: string): string[] {
  const bases = [
    `https://raw.githubusercontent.com/${owner}/${repo}/refs/heads/main/README.md`,
    `https://raw.githubusercontent.com/${owner}/${repo}/refs/heads/master/README.md`,
  ];
  return bases;
}

export async function fetchGithubReadme(repositoryUrl: string): Promise<string> {
  const parsed = parseGithubRepo(repositoryUrl);
  if (!parsed) {
    throw new Error("无法解析 GitHub 仓库地址");
  }
  const { owner, repo } = parsed;
  for (const url of readmeRawUrls(owner, repo)) {
    try {
      const resp = await fetch(url);
      if (resp.ok) {
        return await resp.text();
      }
    } catch {
      continue;
    }
  }
  throw new Error("未找到 README.md");
}

function readmeAssetCandidates(owner: string, repo: string, path: string): string[] {
  return [
    readmeRawAssetUrl(owner, repo, path, "main"),
    readmeRawAssetUrl(owner, repo, path, "master"),
  ];
}

function readmeRawAssetUrl(owner: string, repo: string, path: string, branch: "main" | "master"): string {
  const clean = path.replace(/^\.\//, "");
  return `https://raw.githubusercontent.com/${owner}/${repo}/refs/heads/${branch}/${clean}`;
}

function readmeBlobAssetUrl(owner: string, repo: string, path: string, branch: "main" | "master"): string {
  const clean = path.replace(/^\.\//, "");
  return `https://github.com/${owner}/${repo}/blob/${branch}/${clean}`;
}

function isRelativeReadmeUrl(value: string): boolean {
  const trimmed = (value || "").trim();
  if (!trimmed) return false;
  if (trimmed.startsWith("/")) return false;
  return !/^(?:[a-z]+:|#|\/\/)/i.test(trimmed);
}

function rewriteHtmlAssetUrls(html: string, repositoryUrl: string): string {
  const parsed = parseGithubRepo(repositoryUrl);
  if (!parsed || typeof DOMParser === "undefined") return html;
  const { owner, repo } = parsed;
  const doc = new DOMParser().parseFromString(html, "text/html");
  for (const img of doc.querySelectorAll("img")) {
    const rawSrc = (img.getAttribute("src") || "").trim();
    if (!isRelativeReadmeUrl(rawSrc)) continue;
    img.setAttribute("src", readmeRawAssetUrl(owner, repo, rawSrc, "main"));
  }
  for (const link of doc.querySelectorAll("a")) {
    const rawHref = (link.getAttribute("href") || "").trim();
    if (!isRelativeReadmeUrl(rawHref)) continue;
    link.setAttribute("href", readmeBlobAssetUrl(owner, repo, rawHref, "main"));
    link.setAttribute("target", "_blank");
    link.setAttribute("rel", "noreferrer");
  }
  return doc.body.innerHTML;
}

export function resolveReadmeMarkdownAssets(markdown: string, repositoryUrl: string): string {
  const parsed = parseGithubRepo(repositoryUrl);
  if (!parsed) return markdown;
  const { owner, repo } = parsed;
  return markdown.replace(/!\[([^\]]*)\]\(([^)]+)\)/g, (match, alt, src) => {
    const value = String(src || "").trim();
    if (!value || /^(https?:|data:|\/)/i.test(value)) return match;
    return `![${alt}](${readmeRawAssetUrl(owner, repo, value, "main")})`;
  });
}

function firstNonEmpty(...values: Array<string | null | undefined>): string | null {
  for (const value of values) {
    const trimmed = String(value || "").trim();
    if (trimmed) return trimmed;
  }
  return null;
}

function resolveReadmeImageUrl(src: string, repositoryUrl: string): string | null {
  const value = src.trim();
  if (!value) return null;
  if (/^(https?:|data:)/i.test(value)) return value;
  const parsed = parseGithubRepo(repositoryUrl);
  if (!parsed) return null;
  if (!isRelativeReadmeUrl(value)) return null;
  return firstNonEmpty(...readmeAssetCandidates(parsed.owner, parsed.repo, value));
}

export function extractReadmeAvatarUrl(markdown: string, repositoryUrl: string): string | null {
  const raw = (markdown || "").trim();
  if (!raw) return null;
  const htmlImg = raw.match(/<img\b[^>]*\bsrc=["']([^"']+)["'][^>]*>/i);
  if (htmlImg?.[1]) {
    return resolveReadmeImageUrl(htmlImg[1], repositoryUrl);
  }
  const mdImg = raw.match(/!\[[^\]]*]\(([^)\s]+)(?:\s+["'][^"']*["'])?\)/i);
  if (mdImg?.[1]) {
    return resolveReadmeImageUrl(mdImg[1], repositoryUrl);
  }
  return null;
}

function wrapReadmeTables(html: string): string {
  if (typeof DOMParser === "undefined") {
    return html.replace(/<table\b[\s\S]*?<\/table>/gi, (table) => `<div class="readme-table-wrap">${table}</div>`);
  }
  const doc = new DOMParser().parseFromString(html, "text/html");
  for (const table of Array.from(doc.querySelectorAll("table"))) {
    if (table.parentElement?.classList.contains("readme-table-wrap")) continue;
    const wrap = doc.createElement("div");
    wrap.className = "readme-table-wrap";
    table.replaceWith(wrap);
    wrap.appendChild(table);
  }
  return doc.body.innerHTML;
}

const README_ALERT_LABELS = {
  NOTE: "Note",
  TIP: "Tip",
  IMPORTANT: "Important",
  WARNING: "Warning",
  CAUTION: "Caution",
} as const;

type ReadmeAlertKind = keyof typeof README_ALERT_LABELS;

/** Only a top-level blockquote whose first source line is the marker is an alert.
 * Reuse its already-lexed inline tokens so reference links and nested Markdown survive.
 */
function readmeAlertToken(token: Token): Token {
  if (token.type !== "blockquote") return token;
  const quote = token as Tokens.Blockquote;
  const match = quote.raw.match(/^ {0,3}>[ \t]?\[!(NOTE|TIP|IMPORTANT|WARNING|CAUTION)\][ \t]*(?:\n|$)/i);
  if (!match) return token;

  const kind = match[1].toUpperCase() as ReadmeAlertKind;
  const first = quote.tokens[0];
  if (first?.type !== "paragraph") return token;
  const paragraph = first as Tokens.Paragraph;
  const [marker, lineBreak, ...rest] = paragraph.tokens;
  if (marker?.raw.trim().toUpperCase() !== `[!${kind}]`) return token;
  if (lineBreak && lineBreak.type !== "br") return token;

  const bodyTokens = quote.tokens.slice(1);
  if (rest.length) bodyTokens.unshift({ ...paragraph, tokens: rest });
  const body = readmeMarked.parser(bodyTokens);
  const html = `<div class="readme-alert readme-alert--${kind.toLowerCase()}"><p class="readme-alert__title">${README_ALERT_LABELS[kind]}</p>${body}</div>\n`;
  // The resulting HTML still flows through the same DOMPurify allowlist below.
  return { type: "html", raw: quote.raw, text: html, block: true, pre: false };
}

function parseReadmeMarkdown(raw: string): string {
  return readmeMarked.parser(readmeMarked.lexer(raw).map(readmeAlertToken));
}

export function readmeMarkdownToSafeHtml(markdown: string, repositoryUrl?: string | null): string {
  let raw = (markdown || "").trim();
  if (!raw) return "";
  if (repositoryUrl) {
    raw = resolveReadmeMarkdownAssets(raw, repositoryUrl);
  }
  let parsed = parseReadmeMarkdown(raw);
  if (repositoryUrl) {
    parsed = rewriteHtmlAssetUrls(parsed, repositoryUrl);
  }
  parsed = wrapReadmeTables(parsed);
  return DOMPurify.sanitize(parsed, {
    ALLOWED_TAGS: [...README_PURIFY.ALLOWED_TAGS],
    ALLOWED_ATTR: [...README_PURIFY.ALLOWED_ATTR],
    ALLOW_DATA_ATTR: README_PURIFY.ALLOW_DATA_ATTR,
  });
}

export function normalizeBundledReadmeMarkdown(markdown: string, pluginId?: string): string {
  let out = (markdown || "")
    .replace(/\.\.\/assets\//g, "/pallas/assets/")
    .replace(/docs\/assets\//g, "/pallas/assets/");
  const pid = (pluginId || "").trim();
  if (!pid) return out;
  const assetPrefix = `/pallas/plugin-assets/${pid}/`;
  out = out.replace(
    /(!\[[^\]]*]\(|<img\b[^>]*\bsrc=["'])(?:\.\/)?assets\//gi,
    `$1${assetPrefix}assets/`,
  );
  return out;
}

export function pluginCoverHue(seed: string): number {
  let hash = 0;
  for (let i = 0; i < seed.length; i++) {
    hash = (hash << 5) - hash + seed.charCodeAt(i);
    hash |= 0;
  }
  return Math.abs(hash) % 360;
}
