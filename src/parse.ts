import { findSealedOrphans, syncSealedLabels, isEncRef, KID_RE } from './sealedState.js';
import { ID_CHARS, ID_TAG_NAMES, sessionKey, writtenId } from './ids.js';
import { markParsePlaceKey, recordParsedLine, recordParsedLines } from './sessionIndex.js';

/** `<enc:KEYID>` (of-seal-v2): the line names a key id only. */
function encRef(body: string): SealedPayload | null {
  const v = body.trim();
  return KID_RE.test(v) ? { kid: v } : null;
}
import {
  attachLayouts,
  attachPayloads,
  mergeFrontmatter,
  peelTrailingSections,
} from './payloads.js';
import { parseEncBody } from './sealed.js';
import { parseLeadingTask } from './taskChrome.js';
import { parseLeadingIcon } from './emoji/icons.js';
import { canonTag } from './tagSpelling.js';
import { NODE_COLOURS, COLOUR_ALIASES, resolveColour } from './nodeColour.js';
import { markdownLinkSpans, parseHopTarget, parseNoteTarget } from './captionRich.js';
import { scanVersion, type DocVersion } from './trailingBlocks.js';
import { trailingPluginTag, type TagRegistry } from './tagPlugins.js';
import { defaultTagRegistry } from './defaultTags.js';
import type {
  NodeLink,
  NodeFlag,
  NodeTag,
  NodeKind,
  OutlineFoldDoc,
  OutlineFrontmatter,
  OutlineNode,
  SealedPayload,
  TagSpellings,
  TaskState,
} from './types.js';

const DEFAULT_COLLAPSED = '(+)';

/**
 * Tags are lenient on read: optional whitespace around the colon and just inside the
 * brackets (`<id : craft-lab>`, `< t: 41609 >`, `<action: https://… >`). Serialize
 * writes `<name:value>` and keeps a spaced spelling as written while it still names the
 * same value (`tagSpellings`, `noteLinkTags`). Bare words (`<doc>`, `<private>`) stay
 * exact: `< doc >` is caption text.
 */
const KIND_WORDS =
  'doc|ticket|globe|db|feature|form|bug|risk|lock|encrypted|system-link|pending-approve';
/**
 * Time leaves (0.2.40, TL8): `<kind:time>` and `<kind:session>` are kinds in the
 * colon form only. A bare `<time>` / `<session>` stays caption text, so text that
 * already reads that way is never rewritten to a kind on save.
 */
const KIND_TAG_WORDS = `${KIND_WORDS}|time|session`;
/** `<name : value >`: value has no `>`, and its own edge spaces are not part of it. */
const tagRe = (name: string, value: string, flags = 'i') =>
  ({
    span: new RegExp(`^<\\s*${name}\\s*:\\s*(${value})\\s*>\\s*`, flags),
    trailing: new RegExp(`\\s*<\\s*${name}\\s*:\\s*(${value})\\s*>\\s*$`, flags),
  });
const ID_VALUE = ID_CHARS;
/** Free value (enc / action / thread): inner spaces allowed, edge spaces trimmed. */
const FREE_VALUE = '[^>]*?[^\\s>]';

/** `<id:x>` or `<a:x>`, the same id: group 1 is the tag name, group 2 the id. */
const ID_RE = tagRe(`(${ID_TAG_NAMES})`, ID_VALUE, '');
const ID_PREFIXED = ID_RE.span;
const KIND_SPAN = new RegExp(
  `^<(?:\\s*kind\\s*:\\s*(${KIND_TAG_WORDS})\\s*|(${KIND_WORDS}))>\\s*`,
  'i',
);
const FLAG_SPAN = /^<(?:(private|encrypted|db)|\s*(db)\s*:\s*([^\s>]+)\s*)>\s*/i;
/** `<enc:kid=…;alg=…;ct=…>` — body may not contain `>`. */
const ENC_RE = tagRe('enc', FREE_VALUE);
const ENC_SPAN = ENC_RE.span;

const ID_TRAILING = ID_RE.trailing;
/** 0.5.18 (Q16): `<cloud>` / `<cloud:name>` at the line end. */
/** 0.5.21: `<img:key>` thumbnail asset key at the line end. */
const IMG_TRAILING = /\s*<img:([A-Za-z0-9][A-Za-z0-9_-]*)>$/i;
const CLOUD_TRAILING = /\s*<cloud(?::([a-z][a-z0-9-]*))?>$/i;
/** Circuit plugin region root: `<circuit:ID>`, `<cct:ID>`, `<circuit>`, or `<cct>`. */
const CIRCUIT_TRAILING = /\s*<\s*(circuit|cct)(?:\s*:\s*([A-Za-z0-9_.-]+))?\s*>\s*$/i;
/** 0.5.19 (Q12): `<color:name>` / `<colour:name>` with a palette name (never hex). */
const COLOR_TRAILING = new RegExp(`\\s*<\\s*colou?r\\s*:\\s*(${[...NODE_COLOURS, ...Object.keys(COLOUR_ALIASES)].join('|')})\\s*(?::\\s*(fill)\\s*)?>\\s*$`, 'i');
/** `<font:code>` / `<style:code>`. `text` and `none` stop a code format inherited from a parent. `auto` clears an own value and follows the parent. */
const FONT_TRAILING = /\s*<(font|style)\s*:\s*(code|text|none|auto)\s*>\s*$/i;
const KIND_TRAILING = new RegExp(
  `\\s*<(?:\\s*kind\\s*:\\s*(${KIND_TAG_WORDS})\\s*|(${KIND_WORDS}))>\\s*$`,
  'i',
);
const FLAG_TRAILING = /\s*<(?:(private|encrypted|db)|\s*(db)\s*:\s*([^\s>]+)\s*)>\s*$/i;
const ENC_TRAILING = ENC_RE.trailing;
/** `<action:https://…>` or `<action:event:…>` — body must not contain `>`. */
const ACTION_RE = tagRe('action', FREE_VALUE);
const ACTION_SPAN = ACTION_RE.span;
const ACTION_TRAILING = ACTION_RE.trailing;
/** `<thread:pnid:…>` or `<thread:/path>` */
const THREAD_RE = tagRe('thread', FREE_VALUE);
const THREAD_SPAN = THREAD_RE.span;
const THREAD_TRAILING = THREAD_RE.trailing;
/**
 * Trailing `<t:N>` / `<r:x>` (the tag group): a leading space, or the whole
 * remaining line. A glued tag (`3.92<r:5>`) is still a tag, but stays mid-caption
 * so serialize keeps the original spacing.
 */
const trailingLinkRe = (name: string, value: string) =>
  new RegExp(`(?:^|\\s)<\\s*${name}\\s*:\\s*(${value})\\s*>\\s*$`, 'i');
/** Audroam result-row note link: `<t:101>`, also `<t: 101>`, `< t : 101 >`. Digits only. */
const NOTE_LINK_RE = tagRe('t', '\\d+');
const NOTE_LINK_SPAN = NOTE_LINK_RE.span;
const NOTE_LINK_TRAILING = trailingLinkRe('t', '\\d+');
/** How serialize writes a note link when the text gave no spelling. */
const NOTE_LINK_DEFAULT = (id: string) => `<t:${id}>`;
/**
 * Jump to a node in this map: `<r:craft-lab>`, also `<r: craft-lab>`, `< r : craft-lab >`.
 * Same id characters as `<id:>`. Read anywhere on the line, like `<t:N>`.
 */
const JUMP_RE = tagRe('r', ID_VALUE);
const JUMP_SPAN = JUMP_RE.span;
const JUMP_TRAILING = trailingLinkRe('r', ID_VALUE);
/** Mid-caption `<t:N>` or `<r:x>`, in source order. */
const LINK_ANY = new RegExp(`<\\s*(?:t\\s*:\\s*(\\d+)|r\\s*:\\s*(${ID_VALUE}))\\s*>`, 'gi');
/** A `<t:N>` or `<r:x>` (spaced too) at the end, with the space before it. */
const LINK_TRAILING = new RegExp(`\\s*<\\s*(?:t\\s*:\\s*\\d+|r\\s*:\\s*${ID_VALUE})\\s*>\\s*$`, 'i');

function parseFrontmatter(text: string): {
  fm: OutlineFrontmatter;
  body: string;
  version: string | null;
} {
  const fm: OutlineFrontmatter = {};
  const m = text.match(/^---\r?\n([\s\S]*?)\r?\n---\r?\n?/);
  if (!m) return { fm, body: text, version: null };

  const block = m[1];
  const body = text.slice(m[0].length);
  const version = scanVersion(block);

  for (const rawLine of block.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith('#')) continue;

    if (/^fold[+-]\s*:/i.test(line)) continue;
    const cm = line.match(/^collapsedMarker\s*:\s*(.+)$/i);
    if (cm) {
      fm.collapsedMarker = unquote(cm[1].trim());
      continue;
    }
    const em = line.match(/^expandedMarker\s*:\s*(.+)$/i);
    if (em) {
      fm.expandedMarker = unquote(em[1].trim());
      continue;
    }
    const fontSize = line.match(/^fontSize\s*:\s*(\d+(?:\.\d+)?)\s*$/i);
    if (fontSize) {
      fm.fontSize = Number(fontSize[1]);
      continue;
    }
    // URL templates (`noteUri`, `noteMapUri`, `noteDetailsUri`).
    const uri = line.match(/^(noteUri|noteMapUri|noteDetailsUri)\s*:\s*(.+)$/i);
    if (uri) {
      const key = URI_KEYS[uri[1]!.toLowerCase()]!;
      const value = unquote(uri[2]!.trim());
      if (value) fm[key] = value;
    }
  }

  return { fm, body, version };
}

const URI_KEYS: Record<string, 'noteUri' | 'noteMapUri' | 'noteDetailsUri'> = {
  noteuri: 'noteUri',
  notemapuri: 'noteMapUri',
  notedetailsuri: 'noteDetailsUri',
};

function splitIds(s: string): string[] {
  return s
    .split(/[, ]+/)
    .map((x) => x.trim())
    .filter(Boolean);
}

function unquote(s: string): string {
  if (
    (s.startsWith('"') && s.endsWith('"')) ||
    (s.startsWith("'") && s.endsWith("'"))
  ) {
    return s.slice(1, -1);
  }
  return s;
}

function indentWidth(line: string): number {
  let i = 0;
  let w = 0;
  while (i < line.length) {
    if (line[i] === ' ') {
      w += 1;
      i++;
    } else if (line[i] === '\t') {
      w += 2;
      i++;
    } else break;
  }
  return w;
}

/**
 * One leading bullet (`- `, `* `, `+ `) is line syntax, not caption text. A number
 * such as `1. ` or `12. ` is caption text (0.2.37): `- 1. Check the oven` and
 * `1. Check the oven` both read as the caption `1. Check the oven`, and serialize
 * writes it back after the bullet. Task markers are leading only, so `- [ ] 1. x`
 * is a task and `- 1. [ ] x` is plain text.
 */
function stripListMarker(rest: string): string {
  return rest.replace(/^[-*+]\s+/, '');
}

/**
 * Inline code (`…`) is literal: no tag, id, note link or fold marker inside it
 * is read. Each span is swapped for a private-use placeholder (no `<`, `>`, or
 * spaces) while the meta spans are peeled, then put back on the caption.
 */
const CODE_SPAN = /`[^`\n]+`/g;
const CODE_MARK = /\uE000(\d+)\uE001/g;

function maskCodeSpans(text: string): { text: string; spans: string[] } {
  const spans: string[] = [];
  const masked = text.replace(CODE_SPAN, (span) => {
    spans.push(span);
    return `\uE000${spans.length - 1}\uE001`;
  });
  return { text: masked, spans };
}

function unmaskCodeSpans(text: string, spans: string[]): string {
  if (!spans.length) return text;
  return text.replace(CODE_MARK, (all, i: string) => spans[Number(i)] ?? all);
}

/** True when `core` ends with a tag this grammar reads (not any `<word>`). */
function endsWithKnownTag(core: string): boolean {
  return (
    FLAG_TRAILING.test(core) ||
    ENC_TRAILING.test(core) ||
    ACTION_TRAILING.test(core) ||
    THREAD_TRAILING.test(core) ||
    NOTE_LINK_TRAILING.test(core) ||
    JUMP_TRAILING.test(core) ||
    KIND_TRAILING.test(core) ||
    COLOR_TRAILING.test(core) ||
    FONT_TRAILING.test(core) ||
    ID_TRAILING.test(core)
  );
}

/**
 * Peel leading meta spans (backward compatible), then strip fold marker from
 * the end, then peel trailing meta spans so `(+)` stays outermost.
 * Trailing id overrides a leading id when both are present.
 * Grammar v0.2: caption-first trailing tags; `<enc:…>` → `node.sealed`.
 */
function parseTitleAndMeta(
  content: string,
  collapsedMarker: string,
  expandedMarker: string | undefined,
  pluginTags: readonly string[],
): {
  id?: string;
  idTag?: 'id' | 'a';
  title: string;
  kind?: NodeKind;
  flags?: NodeFlag[];
  dbRef?: string;
  sealed?: SealedPayload;
  inlineCollapsed?: boolean;
  inlineExpanded?: boolean;
  task?: TaskState;
  movedTo?: string;
  icon?: string;
  cloud?: string;
  circuit?: string;
  circuitTag?: string;
  img?: string;
  color?: string;
  colorFill?: true;
  font?: 'code' | 'text' | 'none' | 'auto';
  action?: string;
  thread?: string;
  noteLinks?: string[];
  noteLinkTags?: Record<string, string>;
  links?: NodeLink[];
  tagSpellings?: TagSpellings;
  tags?: NodeTag[];
} {
  const masked = maskCodeSpans(content.trim());
  let rest = masked.text;
  let id: string | undefined;
  // The tag that wrote `id` (`<id:>` or `<a:>`), from the same match, so it follows the winner.
  let idTag: 'id' | 'a' | undefined;
  let kind: NodeKind | undefined;
  const flags: NodeFlag[] = [];
  let dbRef: string | undefined;
  let sealed: SealedPayload | undefined;
  let task: TaskState | undefined;
  let movedTo: string | undefined;
  let action: string | undefined;
  let thread: string | undefined;
  // A colon tag as written, when it is not `<name:value>` (`<id : x>`). Last one read wins,
  // like the value it spells (trailing overrides leading).
  const spelling: TagSpellings = {};
  const spell = (key: keyof TagSpellings, token: string) => {
    spelling[key] = token.trim();
  };
  // `<t:N>` and `<r:x>` as written (`<t: 5>`, `<R:x >`), in source order per list.
  // Serialize writes each spelling back so the body round-trips.
  type TagLink = { kind: 'note' | 'jump'; target: string; source: string };
  const leadingTags: TagLink[] = [];
  // Leading `<t:N>` / `<r:x>` exactly as typed (with the space after each). They stay at
  // the start of the caption when it has text; a line of tags only is a tag group.
  let leadingRaw = '';
  const midTags: TagLink[] = [];
  const trailingTags: TagLink[] = [];
  const remember = (into: TagLink[], kind: TagLink['kind'], raw: string, token: string) => {
    const target = raw.trim();
    if (target) into.push({ kind, target, source: token.trim() });
  };

  // Leading task marker only (mid-caption `[ ]` / `☐` stay plain text).
  {
    const leading = parseLeadingTask(rest);
    if (leading) {
      task = leading.state;
      movedTo = leading.movedTo;
      rest = leading.label;
    }
  }
  // 0.5.18 (EP-1): one leading icon after the task marker, before the title.
  let icon: string | undefined;
  let cloud: string | undefined;
  let circuit: string | undefined;
  let circuitTag: string | undefined;
  let img: string | undefined;
  let color: string | undefined;
  let colorFill: true | undefined;
  let font: 'code' | 'text' | 'none' | 'auto' | undefined;
  {
    const lead = parseLeadingIcon(rest.replace(/^[ \t]+/, ''));
    if (lead) {
      icon = lead.icon;
      rest = lead.rest;
    }
  }

  // Only the known tags are peeled. A bare `<word>` (`<script>`, `<br>`) is caption text.
  let progressed = true;
  while (progressed) {
    progressed = false;

    let m = rest.match(FLAG_SPAN);
    if (m) {
      const flag = (m[1] ?? m[2]).toLowerCase() as NodeFlag;
      flags.push(flag);
      if (flag === 'db' && m[3]) {
        dbRef = m[3];
        spell('db', m[0]);
      }
      rest = rest.slice(m[0].length);
      progressed = true;
      continue;
    }

    m = rest.match(ENC_SPAN);
    if (m) {
      const parsed = parseEncBody(m[1]) ?? encRef(m[1]);
      if (parsed) sealed = parsed;
      rest = rest.slice(m[0].length);
      progressed = true;
      continue;
    }

    m = rest.match(ACTION_SPAN);
    if (m) {
      action = m[1].trim();
      spell('action', m[0]);
      rest = rest.slice(m[0].length);
      progressed = true;
      continue;
    }

    m = rest.match(THREAD_SPAN);
    if (m) {
      thread = m[1].trim();
      spell('thread', m[0]);
      rest = rest.slice(m[0].length);
      progressed = true;
      continue;
    }

    m = rest.match(NOTE_LINK_SPAN);
    if (m) {
      remember(leadingTags, 'note', m[1], m[0]);
      leadingRaw += m[0];
      rest = rest.slice(m[0].length);
      progressed = true;
      continue;
    }

    m = rest.match(JUMP_SPAN);
    if (m) {
      remember(leadingTags, 'jump', m[1], m[0]);
      leadingRaw += m[0];
      rest = rest.slice(m[0].length);
      progressed = true;
      continue;
    }

    m = rest.match(KIND_SPAN);
    if (m) {
      kind = (m[1] ?? m[2]).toLowerCase() as NodeKind;
      if (m[1]) spell('kind', m[0]);
      else delete spelling.kind;
      rest = rest.slice(m[0].length);
      progressed = true;
      continue;
    }

    m = rest.match(ID_PREFIXED);
    if (m) {
      idTag = m[1] as 'id' | 'a';
      id = m[2];
      spell('id', m[0]);
      rest = rest.slice(m[0].length);
      progressed = true;
      continue;
    }
  }

  // A character typed after the closing tag or fold marker (`<id:n>3`,
  // `(+)3`) must not hide the token. Peel that plain suffix, parse the
  // tokens, then put the suffix back on the caption.
  let typedSuffix = '';
  {
    const markers = [collapsedMarker, expandedMarker].filter(
      (m): m is string => !!m,
    );
    const endsWithMarker = markers.some((m) => rest.endsWith(m));
    if (!endsWithMarker && !rest.endsWith('>')) {
      let i = rest.length;
      while (i > 0) {
        const marker = markers.find(
          (m) => i >= m.length && rest.slice(i - m.length, i) === m,
        );
        if (marker || rest[i - 1] === '>' || rest[i - 1] === '\n') break;
        i--;
      }
      if (i > 0 && i < rest.length) {
        const core = rest.slice(0, i).trimEnd();
        const suffix = rest.slice(i).trim();
        // Only a tag this grammar reads (or a fold marker) counts: `the <script> tag`
        // is a sentence, not `<script>` plus a typed suffix.
        // `<t:N>` / `<r:x>` followed by text are mid-caption tags, which stay where they
        // are typed; they count only behind another tag or a fold marker.
        let tagged = core;
        for (let lm = tagged.match(LINK_TRAILING); lm; lm = tagged.match(LINK_TRAILING)) {
          tagged = tagged.slice(0, tagged.length - lm[0].length);
        }
        const tokenEnd =
          (tagged === core ? endsWithKnownTag(core) : endsWithKnownTag(tagged)) ||
          markers.some((m) => tagged.endsWith(m));
        if (suffix && tokenEnd) {
          rest = core;
          typedSuffix = suffix;
        }
      }
    }
  }

  let inlineCollapsed = false;
  let inlineExpanded = false;
  if (collapsedMarker && rest.endsWith(collapsedMarker)) {
    inlineCollapsed = true;
    rest = rest.slice(0, -collapsedMarker.length).trimEnd();
  } else if (expandedMarker && rest.endsWith(expandedMarker)) {
    inlineExpanded = true;
    rest = rest.slice(0, -expandedMarker.length).trimEnd();
  }

  // Caption-first: peel trailing <id:…> / enc / kind / flag from title end.
  const pluginTagsRead: NodeTag[] = [];
  let peeled = -1;
  progressed = true;
  while (progressed) {
    progressed = false;
    peeled += 1;

    const pm = trailingPluginTag(rest, pluginTags);
    if (pm) {
      pluginTagsRead.push({ name: pm[1]!, body: pm[2]!, source: pm[0].trim(), tail: peeled });
      rest = rest.slice(0, rest.length - pm[0].length).trimEnd();
      progressed = true;
      continue;
    }

    let m = rest.match(FLAG_TRAILING);
    if (m) {
      const flag = (m[1] ?? m[2]).toLowerCase() as NodeFlag;
      flags.push(flag);
      if (flag === 'db' && m[3]) {
        dbRef = m[3];
        spell('db', m[0]);
      }
      rest = rest.slice(0, rest.length - m[0].length).trimEnd();
      progressed = true;
      continue;
    }

    m = rest.match(ENC_TRAILING);
    if (m) {
      const parsed = parseEncBody(m[1]) ?? encRef(m[1]);
      if (parsed) sealed = parsed;
      rest = rest.slice(0, rest.length - m[0].length).trimEnd();
      progressed = true;
      continue;
    }

    m = rest.match(ACTION_TRAILING);
    if (m) {
      action = m[1].trim();
      spell('action', m[0]);
      rest = rest.slice(0, rest.length - m[0].length).trimEnd();
      progressed = true;
      continue;
    }

    m = rest.match(THREAD_TRAILING);
    if (m) {
      thread = m[1].trim();
      spell('thread', m[0]);
      rest = rest.slice(0, rest.length - m[0].length).trimEnd();
      progressed = true;
      continue;
    }

    m = rest.match(NOTE_LINK_TRAILING);
    if (m) {
      remember(trailingTags, 'note', m[1], m[0]);
      rest = rest.slice(0, rest.length - m[0].length).trimEnd();
      progressed = true;
      continue;
    }

    m = rest.match(JUMP_TRAILING);
    if (m) {
      remember(trailingTags, 'jump', m[1], m[0]);
      rest = rest.slice(0, rest.length - m[0].length).trimEnd();
      progressed = true;
      continue;
    }

    m = rest.match(KIND_TRAILING);
    if (m) {
      kind = (m[1] ?? m[2]).toLowerCase() as NodeKind;
      if (m[1]) spell('kind', m[0]);
      else delete spelling.kind;
      rest = rest.slice(0, rest.length - m[0].length).trimEnd();
      progressed = true;
      continue;
    }

    m = rest.match(COLOR_TRAILING);
    if (m) {
      color = resolveColour(m[1]) ?? undefined;
      colorFill = !!m[2] || undefined;
      spell('color', m[0]);
      rest = rest.slice(0, rest.length - m[0].length).trimEnd();
      progressed = true;
      continue;
    }

    m = rest.match(FONT_TRAILING);
    if (m) {
      font = m[2]!.toLowerCase() as 'code' | 'text' | 'none' | 'auto';
      spell('font', m[0]);
      rest = rest.slice(0, rest.length - m[0].length).trimEnd();
      progressed = true;
      continue;
    }

    m = rest.match(IMG_TRAILING);
    if (m) {
      img = m[1];
      rest = rest.slice(0, rest.length - m[0].length).trimEnd();
      progressed = true;
      continue;
    }

    m = rest.match(CLOUD_TRAILING);
    if (m) {
      cloud = (m[1] ?? 'default').toLowerCase();
      rest = rest.slice(0, rest.length - m[0].length).trimEnd();
      progressed = true;
      continue;
    }

    m = rest.match(CIRCUIT_TRAILING);
    if (m) {
      circuit = m[2] ?? '';
      circuitTag = m[0].trim();
      rest = rest.slice(0, rest.length - m[0].length).trimEnd();
      progressed = true;
      continue;
    }

    m = rest.match(ID_TRAILING);
    if (m) {
      idTag = m[1] as 'id' | 'a';
      id = m[2]; // trailing overrides leading
      spell('id', m[0]);
      rest = rest.slice(0, rest.length - m[0].length).trimEnd();
      progressed = true;
      continue;
    }
  }

  // Mid-caption `<t: N>` / `<r:x>`: read, and left in the caption exactly as typed.
  for (const m of rest.matchAll(LINK_ANY)) {
    if (m[1]) remember(midTags, 'note', m[1], m[0]);
    else if (m[2]) remember(midTags, 'jump', m[2], m[0]);
  }
  if (typedSuffix) rest = `${rest} ${typedSuffix}`.trim();
  // Leading tags stay in front of a caption that has text.
  if (leadingRaw && rest) rest = leadingRaw + rest;
  rest = unmaskCodeSpans(rest, masked.spans);
  if (action) action = unmaskCodeSpans(action, masked.spans);
  if (thread) thread = unmaskCodeSpans(thread, masked.spans);
  if (dbRef) dbRef = unmaskCodeSpans(dbRef, masked.spans);
  // Trailing tags peel from the end: reverse them back into source order.
  trailingTags.reverse();
  const noteLinks: string[] = [];
  const noteLinkTags: Record<string, string> = {};
  const links: NodeLink[] = [];
  const seenJump = new Set<string>();
  for (const t of [...leadingTags, ...midTags, ...trailingTags]) {
    if (t.kind === 'note') {
      // One link per note: the first one, as written.
      if (noteLinks.includes(t.target)) continue;
      noteLinks.push(t.target);
      if (t.source !== NOTE_LINK_DEFAULT(t.target)) noteLinkTags[t.target] = t.source;
    } else {
      if (seenJump.has(t.target)) continue;
      seenJump.add(t.target);
    }
    links.push({ kind: t.kind, target: t.target, form: 'tag', source: t.source });
  }
  // Markdown links stay in the caption; they are listed after the tags.
  for (const md of markdownLinkSpans(rest)) {
    const note = parseNoteTarget(md.url);
    const hop = note === null ? parseHopTarget(md.url) : null;
    if (note !== null) links.push({ kind: 'note', target: note, form: 'markdown', source: md.source, label: md.label });
    else if (hop !== null) links.push({ kind: 'jump', target: hop, form: 'markdown', source: md.source, label: md.label });
  }

  // `<enc:>` without private/encrypted implies encrypted chrome.
  if (
    sealed &&
    !isEncRef(sealed) &&
    !flags.includes('private') &&
    !flags.includes('encrypted')
  ) {
    flags.push('encrypted');
  }

  return {
    id,
    idTag,
    title: rest,
    kind,
    flags: flags.length ? flags : undefined,
    dbRef,
    sealed,
    inlineCollapsed,
    inlineExpanded,
    task,
    movedTo,
    icon,
    cloud,
    circuit,
    circuitTag,
    img,
    color,
    colorFill,
    font,
    action,
    thread,
    noteLinks: noteLinks.length ? noteLinks : undefined,
    noteLinkTags: Object.keys(noteLinkTags).length ? noteLinkTags : undefined,
    links: links.length ? links : undefined,
    tagSpellings: keptSpellings(spelling, { id, kind, action, thread, db: dbRef, color: color && colorFill ? `${color}:fill` : color, font }, idTag),
    tags: pluginTagsRead.length ? pluginTagsRead.reverse().map((t) => ({ ...t, body: unmaskCodeSpans(t.body, masked.spans), source: unmaskCodeSpans(t.source!, masked.spans) })) : undefined,
  };
}

/** Every jump target (`<r:x>`, `[label](#id:x)`) on these lines. */
function collectJumpTargets(nodes: OutlineNode[], out = new Set<string>()): Set<string> {
  for (const n of nodes) {
    for (const l of n.links ?? []) if (l.kind === 'jump') out.add(l.target);
    if (n.children?.length) collectJumpTargets(n.children, out);
  }
  return out;
}

/** Only spellings that differ from what serialize would write, and still name the value. */
function keptSpellings(
  spelling: TagSpellings,
  values: Partial<Record<keyof TagSpellings, string | undefined>>,
  idTag: 'id' | 'a' = 'id',
): TagSpellings | undefined {
  const out: TagSpellings = {};
  for (const key of Object.keys(spelling) as (keyof TagSpellings)[]) {
    const value = values[key];
    const token = spelling[key];
    if (!value || !token) continue;
    const plain = key === 'id' ? `<${idTag}:${value}>` : `<${key}:${value}>`;
    // `<colour:x>` is the same tag as `<color:x>` (0.5.19).
    const canon = key === 'color'
      ? canonTag(token).replace(/^<colour:/, '<color:')
      : key === 'font'
        ? canonTag(token).replace(/^<style:/, '<font:')
        : canonTag(token);
    if (token !== plain && canon === plain) out[key] = token;
  }
  return Object.keys(out).length ? out : undefined;
}

export interface ParseOptions {
  /**
   * Ignored. Every node gets a `sessionKey`. Serialize never writes it.
   * `(+)` sets `collapsed` on a node that has children.
   */
  sessionIds?: boolean | { prefix?: string };
  /** Tag plugins whose trailing tags are read into `node.tags`. Default: `<p:>`. */
  tags?: TagRegistry;
}

/**
 * Parse indented markdown-ish outline (2 spaces or 1 tab ≈ one depth unit;
 * optional leading `- ` / `* ` / `+ ` bullet; a leading `1. ` is caption text).
 */
export function parse(text: string, opts?: ParseOptions): OutlineFoldDoc {
  const head = parseFrontmatter(text);
  const peeled = peelTrailingSections(head.body);
  const fm = mergeFrontmatter(head.fm, peeled.trailingFm);
  const of4: DocVersion | null = head.version
    ? { version: head.version, source: 'frontmatter' }
    : peeled.version;
  const body = peeled.outline;
  const collapsedMarker = fm.collapsedMarker ?? DEFAULT_COLLAPSED;
  const expandedMarker = fm.expandedMarker;
  const pluginTags = (opts?.tags ?? defaultTagRegistry).names();

  const lines = body.split(/\r?\n/);
  // Lines before the outline body (frontmatter): parsed lines are text lines.
  const lineBase = text.endsWith(head.body) ? (text.slice(0, text.length - head.body.length).match(/\n/g)?.length ?? 0) : 0;
  let lineNo = lineBase - 1;
  const roots: OutlineNode[] = [];
  const stack: OutlineNode[] = [];
  const indentToDepth: number[] = [];
  const collapsedLines = new Set<OutlineNode>();

  for (const raw of lines) {
    lineNo += 1;
    if (!raw.trim()) continue;
    const w = indentWidth(raw);
    const trimmedStart = raw.trimStart();
    // A lone bullet (`-` / `*` / `+`) is a blank list item. peelTrailingSections
    // used to trim the trailing space off a last-line `- `, and serialize then
    // wrote `- -` (caption "-").
    const loneBullet = /^[-*+]$/.test(trimmedStart);
    const content = loneBullet ? '' : stripListMarker(trimmedStart);
    // 0.4.20: a blank list item (`- `, `* `, `+ `, or a lone bullet) is a node
    // with an empty caption. Skipping it made serialize(parse(text)) drop the
    // line, so a Map commitView (tick, fold) inserted a fresh copy beside the
    // original on every write.
    if (!content.trim() && !/^[-*+]\s*$/.test(trimmedStart)) continue;

    let depth = 0;
    if (indentToDepth.length === 0) {
      indentToDepth.push(w);
      depth = 0;
    } else {
      while (
        indentToDepth.length &&
        w < indentToDepth[indentToDepth.length - 1]
      ) {
        indentToDepth.pop();
      }
      // A line indented less than the first one starts a new base indent.
      if (!indentToDepth.length || w > indentToDepth[indentToDepth.length - 1]) {
        indentToDepth.push(w);
      }
      depth = indentToDepth.length - 1;
    }

    const meta = parseTitleAndMeta(content, collapsedMarker, expandedMarker, pluginTags);
    const node: OutlineNode = {
      title: meta.title,
      depth,
      writtenId: meta.id ? writtenId(meta.id) : null,
      sessionKey: sessionKey(0),
      collapsed: false,
    };
    if (meta.id && meta.idTag === 'a') node.writtenIdTag = 'a';
    recordParsedLine(node, lineNo);
    if (meta.kind) node.kind = meta.kind;
    if (meta.flags) node.flags = meta.flags;
    if (meta.dbRef) node.dbRef = meta.dbRef;
    if (meta.sealed) node.sealed = meta.sealed;
    if (meta.task) node.task = meta.task;
    if (meta.task === 'moved' && meta.movedTo) node.movedTo = meta.movedTo;
    if (meta.icon) node.icon = meta.icon;
    if (meta.cloud) node.cloud = meta.cloud;
    if (meta.circuit !== undefined) {
      node.circuit = meta.circuit;
      if (meta.circuitTag) node.circuitTag = meta.circuitTag;
    }
    if (meta.img) node.img = meta.img;
    if (meta.color) node.color = meta.color;
    if (meta.color && meta.colorFill) node.colorFill = true;
    if (meta.font) node.font = meta.font;
    if (meta.action) node.action = meta.action;
    if (meta.thread) node.thread = meta.thread;
    if (meta.noteLinks) node.noteLinks = meta.noteLinks;
    if (meta.noteLinkTags) node.noteLinkTags = meta.noteLinkTags;
    if (meta.links) node.links = meta.links;
    if (meta.tagSpellings) node.tagSpellings = meta.tagSpellings;
    if (meta.tags) node.tags = meta.tags;
    if (meta.inlineCollapsed) collapsedLines.add(node);

    while (stack.length && stack[stack.length - 1].depth >= depth) {
      stack.pop();
    }
    if (stack.length === 0) {
      roots.push(node);
    } else {
      const parent = stack[stack.length - 1];
      if (!parent.children) parent.children = [];
      parent.children.push(node);
    }
    stack.push(node);
  }

  recordParsedLines(roots, text.split(/\r?\n/));
  // Trailer payloads attach by id (overwrite any inline <enc:>).
  attachPayloads(roots, peeled.payloads);
  // Layout keys are ids, or a 1-based position when the line has no id.
  attachLayouts(roots, peeled.layouts);
  applyLayoutStyle(roots);

  let seq = 0;
  const assign = (list: OutlineNode[]) => {
    for (const n of list) {
      seq += 1;
      // A place key for this tree alone. The session index replaces it with the node's
      // identity (carried or freshly minted); it never keeps a place key as an identity.
      n.sessionKey = sessionKey(seq);
      markParsePlaceKey(n);
      n.collapsed = collapsedLines.has(n) && !!n.children?.length;
      if (n.children?.length) assign(n.children);
    }
  };
  assign(roots);

  const frontmatter: OutlineFrontmatter = { ...fm };
  if (!frontmatter.collapsedMarker) {
    frontmatter.collapsedMarker = collapsedMarker;
  }
  // Sealed-branch payloads whose line lost its id are kept (never dropped):
  // serialize() refuses to save until the id is restored or discarded explicitly.
  syncSealedLabels(roots);
  const orphans = findSealedOrphans(roots, peeled.payloads);

  return {
    frontmatter,
    nodes: roots,
    ...(peeled.keys.length ? { keys: peeled.keys } : {}),
    ...(peeled.keyring.length ? { keyring: peeled.keyring } : {}),
    ...(peeled.assets.length ? { assets: peeled.assets } : {}),
    ...(orphans ? { sealedOrphans: orphans } : {}),
    ...(peeled.trailer.length ? { trailer: peeled.trailer } : {}),
    ...(of4 ? { of4 } : {}),
  };
}

/**
 * 0.5.22: colour / icon from the layout block win over inline tags. The shadowed
 * inline value is kept on the node so an untouched line serializes unchanged.
 */
function applyLayoutStyle(list: OutlineNode[]): void {
  for (const n of list) {
    const l = n.layout;
    if (l?.color) {
      if (n.color) n.inlineColor = n.colorFill ? { color: n.color, fill: true } : { color: n.color };
      n.color = l.color;
      if (l.colorFill) n.colorFill = true;
      else delete n.colorFill;
    }
    if (l?.noFill && !l.color) n.noFill = true;
    if (l?.icon) {
      if (n.icon) n.inlineIcon = n.icon;
      n.icon = l.icon;
    }
    if (l?.font) {
      if (n.font) n.inlineFont = n.font;
      n.font = l.font;
    }
    if (n.children?.length) applyLayoutStyle(n.children);
  }
}
