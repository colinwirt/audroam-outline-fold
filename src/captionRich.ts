/**
 * Safe rich captions for Outline toHtml + Map measure/paint.
 * Never trusts raw HTML. Inline SVG in captions is OUT (XSS).
 * Markdown images/links/bare https → allowlisted <img>/<a> only.
 * Tiny HTML allowlist: <b>/<strong>, <i>/<em>, breaks (<br>/<nr> + real/literal \n/\r).
 */

import { displayTags } from './tagSpelling.js';
import { ID_PATTERN } from './ids.js';
import { displayShortcodes } from './emoji/icons.js';

function esc(s: string): string {
  return String(s)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

/** Control chars, backslash, or empty → reject. */
function hasForbiddenChars(url: string): boolean {
  return /[\u0000-\u001f\\\u007f]/.test(url);
}

/**
 * URL allowlist for caption href/src.
 * - Reject: javascript/data/vbscript/file/blob, protocol-relative //, \, controls
 * - Absolute: https always; http when allowHttp (links)
 * - Relative: same-origin-style paths with no scheme tricks
 */
export function isAllowedCaptionUrl(
  raw: string,
  opts: { allowHttp?: boolean } = {},
): boolean {
  const url = String(raw).trim();
  if (!url || hasForbiddenChars(url)) return false;
  if (url.startsWith('//')) return false;

  const scheme = url.match(/^([a-zA-Z][a-zA-Z0-9+.-]*):/);
  if (scheme) {
    const s = scheme[1].toLowerCase();
    if (s === 'https') return true;
    if (s === 'http') return opts.allowHttp !== false;
    return false;
  }

  // Relative / query / hash (non-hop handled by caller for #id:)
  if (/^[a-zA-Z][a-zA-Z0-9+.-]*:/i.test(url)) return false;
  return true;
}

/**
 * In-board hop: `#id:nodeId` only (reject bare #fragment without id:). The id uses
 * the `<id:>` characters, dots included (`#id:W4.1`).
 */
export function parseHopTarget(url: string): string | null {
  const u = String(url).trim();
  const m = /^#id:(.+)$/.exec(u);
  return m && ID_PATTERN.test(m[1]!) ? m[1]! : null;
}

/** Note link: `#pnid:N` (digits), the markdown spelling of `<t:N>` (0.2.34). */
export function parseNoteTarget(url: string): string | null {
  const m = /^#pnid:(\d+)$/.exec(String(url).trim());
  return m ? m[1]! : null;
}

/** Host hooks for caption links that depend on the document (0.2.34). */
export interface CaptionHtmlOptions {
  /** False for a hop or jump target that is not in this outline: drawn muted, still shown. */
  hasNode?: (id: string) => boolean;
  /** `#pnid:N` href (the noteUri pattern), or null for a button. */
  noteHref?: (pnid: string) => string | null;
  /** Owning node id, for `data-note-node` on `#pnid:` links. */
  nodeId?: string;
}

/**
 * Normalize break tokens BEFORE wrap/measure/paint.
 * Real LF/CR/CRLF, literal escape sequences `\n`/`\r`/`\r\n` (two chars
 * backslash+letter — what a line-oriented markdown textarea stores), and
 * `<br>` / `<br/>` / `<nr>` → LF.
 * Collapses 3+ LFs to at most one blank line (paragraph gap).
 */
/**
 * A backtick span (and a fenced block) is literal. Break tokens inside it —
 * a backslash-n, `<br>`, `<nr>` — stay characters. The shield is only for
 * this pass: the spans are put back before the caller parses them.
 *
 * A one-line fence is written with a backslash-n between the markers
 * (```js\ncode\n```). That pair still opens the block. A backslash-n inside
 * the code stays the two characters; turning it into a line break split the block.
 */
function shieldCode(text: string): { text: string; spans: string[] } {
  const spans: string[] = [];
  const hold = (span: string) => {
    spans.push(span);
    return `\uE000${spans.length - 1}\uE001`;
  };
  let s = text.replace(/(^|\n)```[^\n`]*\n[\s\S]*?\n```[ \t]*(?=\n|$)/g, (m) => hold(m));
  // A run of backticks is a fence, not an inline span. Do not shield from the
  // middle of ```, or a <br> fence never becomes newlines.
  s = s.replace(/(^|[^`])(`[^`\n]+`)(?!`)/g, (_all, lead: string, span: string) => lead + hold(span));
  s = s.replace(
    /(^|[^`])```([^\n`\\]*)(?:\\r\\n|\\n|\\r)([\s\S]*?)(?:\\r\\n|\\n|\\r)```(?!`)/g,
    (_all, lead: string, info: string, body: string) => {
      const kept = body
        .replace(/\\r\\n|\\n|\\r/g, (esc) => hold(esc))
        .replace(/<\s*br\s*\/?\s*>/gi, (tag) => hold(tag))
        .replace(/<\s*nr\s*\/?\s*>/gi, (tag) => hold(tag));
      return `${lead}\`\`\`${info}\n${kept}\n\`\`\``;
    },
  );
  return { text: s, spans };
}

function unshieldCode(text: string, spans: string[]): string {
  if (!spans.length) return text;
  return text.replace(/\uE000(\d+)\uE001/g, (all, i: string) => spans[Number(i)] ?? all);
}

export function normalizeCaptionBreaks(text: string): string {
  const shielded = shieldCode(String(text ?? ''));
  let s = shielded.text;
  // Literal escapes first (editor may store backslash-n, not a real LF).
  // Order: \r\n before \n / \r so CRLF escape is one break, not two.
  s = s.replace(/\\r\\n/g, '\n').replace(/\\n/g, '\n').replace(/\\r/g, '\n');
  // Real CRLF first, then lone CR
  s = s.replace(/\r\n/g, '\n').replace(/\r/g, '\n');
  // <br>, <br/>, <br />, <nr>, <nr/> — any case; optional slash/space
  s = s.replace(/<\s*br\s*\/?\s*>/gi, '\n');
  s = s.replace(/<\s*nr\s*\/?\s*>/gi, '\n');
  // At most one blank line (collapse 3+ newlines → 2)
  s = s.replace(/\n{3,}/g, '\n\n');
  return unshieldCode(s, shielded.spans);
}

/** `<font:code>` / `<style:code>` paints this node as code. `text` and `none` stop an inherited code format. `auto` follows the parent. */
export function showsAsCode(node: { font?: string | undefined }, inherited = false): boolean {
  if (node.font === 'code') return true;
  if (node.font === 'text' || node.font === 'none') return false;
  return inherited;
}

/** Own or inherited code format for every node in the tree (children follow the parent unless they set font). */
export function markCode<T extends { font?: 'code' | 'text' | 'none' | 'auto'; children?: readonly T[] | undefined }>(
  nodes: readonly T[],
  into = new WeakMap<T, boolean>(),
  inherited = false,
): WeakMap<T, boolean> {
  for (const n of nodes) {
    const on = showsAsCode(n, inherited);
    into.set(n, on);
    if (n.children?.length) markCode(n.children, into, on);
  }
  return into;
}

export interface CaptionStyleRun {
  text: string;
  bold: boolean;
  italic: boolean;
  code: boolean;
}

const OPEN_TAG =
  /^<\s*(b|strong|i|em|code)\s*>/i;
const CLOSE_TAG =
  /^<\s*\/\s*(b|strong|i|em|code)\s*>/i;
/** Allowlisted open tag WITH attributes (onclick and the like) — show as text. */
const OPEN_WITH_ATTRS =
  /^<\s*(b|strong|i|em|code)\s+[^>]*>/i;
/** Any other tag (open or close) — show as text, never as an element. */
const ANY_TAG = /^<\/?[A-Za-z][^>]*>/;

function tagKind(name: string): 'bold' | 'italic' | 'code' | null {
  const n = name.toLowerCase();
  if (n === 'b' || n === 'strong') return 'bold';
  if (n === 'i' || n === 'em') return 'italic';
  if (n === 'code') return 'code';
  return null;
}

/**
 * Parse tiny HTML allowlist into styled runs.
 * Input should already be break-normalized (LF only; no <br>/<nr>).
 * - <b>/<strong>, <i>/<em> without attributes → style
 * - Tags with attributes → literal text (not an element)
 * - Unknown tags → literal text, including the tag source
 * - Nesting OK; pathological depth flattens via boolean flags
 * - Raw `<` that is not a tag stays as text (escaped at render)
 */
function parseTagRuns(text: string): CaptionStyleRun[] {
  const s = String(text ?? '');
  const runs: CaptionStyleRun[] = [];
  let bold = 0;
  let italic = 0;
  let code = 0;
  let i = 0;
  let buf = '';

  const flush = () => {
    if (!buf) return;
    runs.push({
      text: buf,
      bold: bold > 0,
      italic: italic > 0,
      code: code > 0,
    });
    buf = '';
  };

  while (i < s.length) {
    if (s[i] === '<') {
      const rest = s.slice(i);
      let m = OPEN_TAG.exec(rest);
      if (m) {
        flush();
        const kind = tagKind(m[1]);
        if (kind === 'bold') bold++;
        else if (kind === 'italic') italic++;
        else if (kind === 'code') code++;
        i += m[0].length;
        continue;
      }
      m = CLOSE_TAG.exec(rest);
      if (m) {
        flush();
        const kind = tagKind(m[1]);
        if (kind === 'bold') bold = Math.max(0, bold - 1);
        else if (kind === 'italic') italic = Math.max(0, italic - 1);
        else if (kind === 'code') code = Math.max(0, code - 1);
        i += m[0].length;
        continue;
      }
      m = OPEN_WITH_ATTRS.exec(rest);
      if (m) {
        buf += m[0];
        i += m[0].length;
        continue;
      }
      m = ANY_TAG.exec(rest);
      if (m) {
        buf += m[0];
        i += m[0].length;
        continue;
      }
    }
    buf += s[i];
    i++;
  }
  flush();
  return runs;
}

/** Backticks and <code> become code runs. Backtick contents are not parsed as HTML. */
export function parseTinyHtmlRuns(text: string): CaptionStyleRun[] {
  // 0.5.23: a fenced block (``` line, body, ``` line) is one code run; the fence lines go.
  const src = String(text ?? '');
  const fence = /(^|\n)```[^\n`]*\n([\s\S]*?)\n```[ \t]*(?=\n|$)/g;
  if (src.includes('```')) {
    const out: CaptionStyleRun[] = [];
    let at = 0;
    let f: RegExpExecArray | null;
    while ((f = fence.exec(src)) !== null) {
      const head = src.slice(at, f.index) + f[1];
      if (head) out.push(...parseInlineRuns(head));
      out.push({ text: f[2]!, bold: false, italic: false, code: true });
      at = f.index + f[0].length;
    }
    if (at > 0) {
      if (at < src.length) out.push(...parseInlineRuns(src.slice(at)));
      return out;
    }
  }
  return parseInlineRuns(src);
}

function parseInlineRuns(text: string): CaptionStyleRun[] {
  const s = text;
  const runs: CaptionStyleRun[] = [];
  // A real newline ends the span. Break tokens inside the span were left
  // literal by normalizeCaptionBreaks, so they are not structure here.
  const re = /`([^`\n]+)`/g;
  let last = 0;
  let m: RegExpExecArray | null;
  while ((m = re.exec(s)) !== null) {
    if (m.index > last) runs.push(...parseTagRuns(s.slice(last, m.index)));
    runs.push({ text: m[1], bold: false, italic: false, code: true });
    last = m.index + m[0].length;
  }
  if (last < s.length) runs.push(...parseTagRuns(s.slice(last)));
  else if (last === 0) runs.push(...parseTagRuns(s));
  return runs;
}

/** Visible plain text after break-normalize + tiny-HTML strip (for wrap/measure). */
export function captionVisibleText(text: string): string {
  const normalized = normalizeCaptionBreaks(displayShortcodes(displayTags(text)));
  return parseTinyHtmlRuns(normalized)
    .map((r) => r.text)
    .join('');
}

/** Style runs after break-normalize (Map paint). */
export function captionStyleRuns(text: string): CaptionStyleRun[] {
  return parseTinyHtmlRuns(normalizeCaptionBreaks(displayShortcodes(displayTags(text))));
}

type Token =
  | { kind: 'text'; value: string }
  | { kind: 'img'; alt: string; url: string }
  | { kind: 'link'; label: string; url: string; source?: string };

/**
 * Bare http(s) URL at the start of `s`. Balanced parentheses stay in the URL
 * so `https://host/Foo_(bar)` is not cut at the first `(`. Trailing `.,;:!?`
 * stays outside the URL.
 */
export function readBareUrl(s: string): string {
  const m = /^https?:\/\//i.exec(s);
  if (!m) return '';
  let i = m[0].length;
  let depth = 0;
  while (i < s.length) {
    const c = s[i]!;
    if (c === '(') depth++;
    else if (c === ')') {
      if (depth === 0) break;
      depth--;
    } else if (/[\s<>\[\]]/.test(c)) break;
    i++;
  }
  while (i > m[0].length && /[.,;:!?]/.test(s[i - 1]!)) i--;
  return i > m[0].length ? s.slice(0, i) : '';
}

/** Target inside `(...)`, allowing nested parentheses and no spaces. */
function readDelimitedTarget(
  s: string,
  start: number,
): { url: string; end: number } | null {
  let i = start;
  let depth = 0;
  while (i < s.length) {
    const c = s[i]!;
    if (c === '(') depth++;
    else if (c === ')') {
      if (depth === 0) return { url: s.slice(start, i), end: i };
      depth--;
    } else if (/\s/.test(c)) return null;
    i++;
  }
  return null;
}

/**
 * Tokenize caption: images, markdown links, bare http(s) URLs — leftover is text.
 * Does not interpret HTML tags (handled later on text tokens).
 */
function tokenize(title: string): Token[] {
  const s = String(title);
  const tokens: Token[] = [];
  let i = 0;
  let textStart = 0;
  const pushText = (end: number) => {
    if (end > textStart) tokens.push({ kind: 'text', value: s.slice(textStart, end) });
  };
  while (i < s.length) {
    // Inline code is literal: no link, image or bare URL inside backticks.
    if (s[i] === '`') {
      const close = s.indexOf('`', i + 1);
      const nl = s.indexOf('\n', i + 1);
      if (close > i + 1 && (nl < 0 || close < nl)) {
        i = close + 1;
        continue;
      }
    }
    if (s.startsWith('![', i)) {
      const altEnd = s.indexOf('](', i + 2);
      if (altEnd > i) {
        const target = readDelimitedTarget(s, altEnd + 2);
        if (target) {
          pushText(i);
          tokens.push({ kind: 'img', alt: s.slice(i + 2, altEnd), url: target.url });
          i = target.end + 1;
          textStart = i;
          continue;
        }
      }
    }
    if (s[i] === '[') {
      const labelEnd = s.indexOf('](', i + 1);
      if (labelEnd > i && !s.startsWith('![', i)) {
        const target = readDelimitedTarget(s, labelEnd + 2);
        if (target) {
          pushText(i);
          tokens.push({
            kind: 'link',
            label: s.slice(i + 1, labelEnd),
            url: target.url,
            source: s.slice(i, target.end + 1),
          });
          i = target.end + 1;
          textStart = i;
          continue;
        }
      }
    }
    const url = s[i] === 'h' || s[i] === 'H' ? readBareUrl(s.slice(i)) : '';
    if (url) {
      pushText(i);
      tokens.push({ kind: 'link', label: url, url });
      i += url.length;
      textStart = i;
      continue;
    }
    i++;
  }
  pushText(s.length);
  return tokens;
}

function renderImg(alt: string, url: string): string {
  if (!isAllowedCaptionUrl(url, { allowHttp: false })) {
    return esc(`![${alt}](${url})`);
  }
  return `<img class="of-caption-img" src="${esc(url)}" alt="${esc(alt)}" loading="lazy" decoding="async" referrerpolicy="no-referrer" />`;
}

function renderLink(label: string, url: string, opts: CaptionHtmlOptions = {}): string {
  const hopId = parseHopTarget(url);
  if (hopId !== null) {
    const href = `#id:${hopId}`;
    if (opts.hasNode && !opts.hasNode(hopId)) {
      return `<a href="${esc(href)}" class="of-hop of-link-broken" data-hop-id="${esc(hopId)}" aria-disabled="true">${esc(label)}</a>`;
    }
    return `<a href="${esc(href)}" class="of-hop" data-hop-id="${esc(hopId)}">${esc(label)}</a>`;
  }
  const pnid = parseNoteTarget(url);
  if (pnid !== null) {
    const attrs = `class="of-note-link of-note-md" data-note-link="${esc(pnid)}" data-note-node="${esc(opts.nodeId ?? '')}"`;
    const href = opts.noteHref?.(pnid) ?? null;
    if (!href) return `<a ${attrs} role="button" tabindex="0">${esc(label)}</a>`;
    return `<a ${attrs} href="${esc(href)}" target="_blank" rel="noopener noreferrer">${esc(label)}</a>`;
  }
  // Reject hops that look like # but lack id:
  if (url.trim().startsWith('#')) {
    return esc(`[${label}](${url})`);
  }
  if (!isAllowedCaptionUrl(url, { allowHttp: true })) {
    return esc(`[${label}](${url})`);
  }
  return `<a href="${esc(url)}" title="${esc(url)}" target="_blank" rel="noopener noreferrer">${esc(label)}</a>`;
}

/**
 * Emit allowlisted tiny HTML for a text segment (already break-normalized).
 * `\n` → `<br>`; bold/italic tags without attrs; everything else escaped/stripped.
 */
export function tinyHtmlToSafeHtml(segment: string): string {
  const runs = parseTinyHtmlRuns(segment);
  let out = '';
  for (let i = 0; i < runs.length; i++) {
    const r = runs[i]!;
    // Escape text, then turn LF into <br>
    const parts = r.text.split('\n');
    const escaped = parts.map((p) => esc(p)).join('<br>');
    if (!escaped) {
      // empty between breaks already handled via split
      continue;
    }
    let chunk = escaped;
    if (r.italic) chunk = `<i>${chunk}</i>`;
    if (r.bold) chunk = `<b>${chunk}</b>`;
    if (r.code) chunk = `<code class="of-code">${chunk}</code>`;
    out += chunk;
  }
  return out;
}

/**
 * Convert a node title/caption to safe HTML for the Outline title span.
 * Order: normalize breaks → markdown img/a → tiny HTML allowlist on text.
 * Escapes by default; only allowlisted markdown img/a/bare-https and tiny HTML.
 * Inline SVG strings in captions are never emitted as markup.
 */
export type CaptionLink = {
  label: string;
  href: string;
  hopId: string | null;
  /** Set on a `#pnid:N` note link (0.2.34). The Map shows it as a `#N` chip, not a globe row. */
  pnid?: string;
};

/** A markdown `[label](url)` exactly as written in the caption (not inside code). */
export type MarkdownLinkSpan = { label: string; url: string; source: string };

/** Markdown links in caption order, with their source text (parse uses it for `links`). */
export function markdownLinkSpans(title: string): MarkdownLinkSpan[] {
  const out: MarkdownLinkSpan[] = [];
  for (const t of tokenize(String(title ?? ''))) {
    if (t.kind === 'link' && t.source) out.push({ label: t.label, url: t.url, source: t.source });
  }
  return out;
}

/**
 * True when a caption line is nothing but one link: a bare http(s) URL or a
 * markdown `[label](url)`. Only such a line is hoisted off the Map pill.
 */
export function isLoneLinkLine(line: string): boolean {
  const toks = tokenize(line).filter((t) => !(t.kind === 'text' && !t.value.trim()));
  // A `#pnid:` link keeps its label on the pill; its `#N` chip opens it.
  return toks.length === 1 && toks[0]!.kind === 'link' && parseNoteTarget(toks[0]!.url) === null;
}

/**
 * Map pill text. A line that is only a link (a lone bare URL or a lone
 * `[label](url)`) is hoisted: it leaves the pill and is reached from the globe
 * (captionLinks). A link inside a sentence stays where it is: a bare URL keeps
 * its text, a markdown link keeps its label. Images show their alt text.
 */
/** `<r:REGION:N>` / `<r:s:x>` region refs (body has a `:`); plain `<r:x>` is the parser's. */
export const REGION_REF_TAG = /[ \t]*<\s*r\s*:\s*([sn]:[^\s>]+)\s*>/gi;
/** Region-ref targets in a caption, in order, unique. */
export function captionRegionRefs(title: string): string[] {
  const out: string[] = [];
  for (const m of String(title).matchAll(new RegExp(REGION_REF_TAG.source, 'gi'))) if (!out.includes(m[1]!)) out.push(m[1]!);
  return out;
}

/** 0.6.5: pill text for a bare URL: its domain (no `www.`). The link stays behind the globe. */
export function shortUrlLabel(url: string): string {
  const m = /^[a-z][a-z0-9+.-]*:\/\/(?:[^@/?#\s]*@)?([^/?#\s:]+)/i.exec(String(url).trim());
  if (!m) return String(url).trim() || 'link';
  return m[1]!.replace(/^www\./i, '');
}

/** 0.6.5: never-blank link text: domain plus first path segment, else the raw URL. */
export function linkFallbackLabel(url: string): string {
  const u = String(url).trim();
  const m = /^[a-z][a-z0-9+.-]*:\/\/(?:[^@/?#\s]*@)?([^/?#\s:]+)(?::\d+)?([^?#\s]*)/i.exec(u);
  if (!m) return u || 'link';
  const seg = m[2]!.split('/').filter(Boolean)[0];
  return m[1]!.replace(/^www\./i, '') + (seg ? `/${seg}` : '');
}

/**
 * 0.6.5 THE link-text rule, shared by Outline rows, Map pills and the globe popover:
 * the `[label]` when non-empty, otherwise the domain (no `www.`). A bare URL's
 * token label is the URL itself, so it counts as "no label".
 */
export function linkText(label: string, url: string): string {
  const l = String(label ?? '').trim();
  if (l && l !== String(url).trim()) return l;
  return /^[a-z][a-z0-9+.-]*:\/\//i.test(String(url).trim()) ? shortUrlLabel(url) : linkFallbackLabel(url);
}

/** A bare URL, or a markdown link with an empty `[]` label (treated alike on the pill). */
function isBareUrlToken(t: { kind: string; label?: string; url?: string; source?: string }): boolean {
  return t.kind === 'link' && ((!t.source && t.label === t.url) || !String(t.label ?? '').trim());
}

export function captionWithoutLinks(title: string): string {
  // 0.6.5: one rule (linkText). Plain text stays; each link shows its link text; the URL is behind the globe.
  // A label-less link (bare URL or `[](url)`) at the very end of the node text, after other
  // text, is yanked: it lives on the globe only (Colin, 6 Nov 2026). Alone it shows its domain.
  const lines = normalizeCaptionBreaks(displayTags(String(title).replace(new RegExp(REGION_REF_TAG.source, 'gi'), '')))
    .split('\n')
    .map((line) => tokenize(line));
  let li = lines.length - 1;
  while (li >= 0 && lines[li]!.every((t) => t.kind === 'text' && !t.value.trim())) li--;
  if (li >= 0) {
    const toks = lines[li]!;
    let ti = toks.length - 1;
    while (ti >= 0 && toks[ti]!.kind === 'text' && !(toks[ti] as { value: string }).value.trim()) ti--;
    const last = toks[ti];
    const hasOther = li > 0 || toks.slice(0, ti).some((t) => t.kind !== 'text' || t.value.trim());
    if (last && last.kind === 'link' && isBareUrlToken(last) && hasOther) toks.splice(ti);
  }
  return lines
    .map((toks) => {
      const parts: string[] = [];
      for (const t of toks) {
        if (t.kind === 'text') parts.push(t.value);
        else if (t.kind === 'img') parts.push(t.alt);
        else parts.push(linkText(t.label, t.url));
      }
      return parts.join('').replace(/[ \t]{2,}/g, ' ').trim();
    })
    .join('\n')
    .replace(/\n{3,}/g, '\n\n')
    .replace(/^\n+|\n+$/g, '');
}

/** Markdown and bare https links that captionToHtml would turn into anchors. */
export function captionLinks(title: string): CaptionLink[] {
  const out: CaptionLink[] = [];
  for (const t0 of tokenize(normalizeCaptionBreaks(title))) {
    if (t0.kind !== 'link') continue;
    const t = { ...t0, label: linkText(t0.label, t0.url) };
    const hopId = parseHopTarget(t.url);
    if (hopId) {
      out.push({ label: t.label, href: `#id:${hopId}`, hopId });
      continue;
    }
    const pnid = parseNoteTarget(t.url);
    if (pnid) {
      out.push({ label: t.label, href: `#pnid:${pnid}`, hopId: null, pnid });
      continue;
    }
    if (t.url.trim().startsWith('#')) continue;
    if (!isAllowedCaptionUrl(t.url, { allowHttp: true })) continue;
    out.push({ label: t.label, href: t.url, hopId: null });
  }
  return out;
}

export function captionToHtml(title: string, opts: CaptionHtmlOptions = {}): string {
  if (!title) return '';
  const normalized = normalizeCaptionBreaks(displayShortcodes(displayTags(title)));
  return tokenize(normalized)
    .map((t) => {
      if (t.kind === 'text') return tinyHtmlToSafeHtml(t.value);
      if (t.kind === 'img') return renderImg(t.alt, t.url);
      // 0.6.5: a bare URL or an empty [](url) shows as a small domain link; text before it stays plain.
      if (!t.label.trim() || (!t.source && t.label === t.url)) {
        if (/^https?:\/\//i.test(t.url.trim()) && isAllowedCaptionUrl(t.url, { allowHttp: true })) {
          return `<a href="${esc(t.url)}" title="${esc(t.url)}" class="of-link-domain" target="_blank" rel="noopener noreferrer">${esc(linkText(t.label, t.url))}</a>`;
        }
        return renderLink(linkText(t.label, t.url), t.url, opts);
      }
      return renderLink(t.label, t.url, opts);
    })
    .join('');
}

/**
 * SVG tspan innards for a style run (escaped text; nbsp if empty line binder).
 */
export function captionRunToTspanInner(run: CaptionStyleRun): string {
  const show = run.text === '' ? '\u00a0' : esc(run.text);
  const attrs: string[] = [];
  if (run.bold) attrs.push('font-weight="700"');
  if (run.italic) attrs.push('font-style="italic"');
  if (run.code) attrs.push('class="map-code" font-family="ui-monospace, SFMono-Regular, Menlo, Consolas, monospace"');
  const a = attrs.length ? ' ' + attrs.join(' ') : '';
  return `<tspan${a}>${show}</tspan>`;
}
