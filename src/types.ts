import type { SessionKey, WrittenId } from './ids.js';

export type NodeFlag = 'private' | 'encrypted' | 'db';

export type NodeKind =
  | 'doc'
  | 'ticket'
  | 'globe'
  | 'db'
  | 'feature'
  | 'form'
  | 'bug'
  | 'risk'
  | 'lock'
  | 'encrypted'
  | 'system-link'
  /** Time record leaf (0.2.40, TL8): compact green pill with a `T` letter on the Map. */
  | 'time'
  /** Session record leaf (0.2.40, TL8): compact green pill with an `S` letter on the Map. */
  | 'session'
  | string;

/** Task checkbox state from leading `[ ]` / `[x]` / `[-]` / `[>]` (moved). */
export type TaskState = 'open' | 'done' | 'pending' | 'moved';

/**
 * Sealed payload on a node (v0.2).
 * Cleartext caption stays lossy; secret material is either:
 * - **inline** `ciphertext` (bundled in the outline doc), or
 * - **remote** `uri` (host fetches after auth).
 * Exactly one of `ciphertext` | `uri` should be set.
 * Each sealed node is expected to carry its own `kid`; sharing a `kid` is a
 * deliberate choice when the user judges node sensitivity to be the same.
 * A host may apply the documented single-key fallback for unkeyed whole-document
 * material; this does not change the per-entry grammar.
 */
export interface SealedPayload {
  /** Key id — expected per sealed node; omit only under host single-key fallback. */
  kid?: string;
  /** Base64url (or base64) ciphertext — inline / bundled style. */
  ciphertext?: string;
  /** Remote blob URI — host fetches after key release. */
  uri?: string;
  alg?: string;
  /** Sealed branch only: an explicitly public label shown on the locked placeholder. */
  pub?: string;
  /** SEAL-DRAFT: ISO time the loaded (confirmed) ct was saved. */
  at?: string;
  /** SEAL-DRAFT: `h:` hash of the ct the loaded ct replaced (absent on legacy notes). */
  base?: string;
  /** SEAL-DRAFT: unconfirmed autosave slot (same kid/alg as the entry). */
  autosave?: SealedDraftSlot;
  /** SEAL-DRAFT: the one discarded slot, held until the next confirmed Save. */
  discarded?: SealedDiscardedSlot;
}

/** Autosave slot (`auto-ct`, `auto-at`, `auto-base`). Ciphertext only, never clear text. */
export interface SealedDraftSlot {
  ciphertext: string;
  at?: string;
  /** Hash of the loaded ct this autosave was edited from. */
  base?: string;
}

/** Discarded slot (`gone-ct`, `gone-at`, `gone-by`, `gone-from`). */
export interface SealedDiscardedSlot {
  ciphertext: string;
  at?: string;
  replacedBy?: 'save' | 'discard';
  from?: 'loaded' | 'autosave';
}

export interface OutlineNode {
  /** `<id:…>` or `<a:…>` on the line, or null when the line has none. */
  writtenId: WrittenId | null;
  /**
   * Which tag wrote `writtenId`: `'a'` when the line has `<a:x>`. Absent means `<id:x>`,
   * which is also what software writes for an id it mints. Serialize writes the same tag
   * back, so neither form is converted. Only meaningful while `writtenId` is set.
   */
  writtenIdTag?: 'a';
  /** Runtime identity. Parse assigns it. Serialize never writes it. */
  sessionKey: SessionKey;
  /**
   * Fold state. True when the line's collapsed marker (`(+)`) was parsed and
   * the node has children. The only fold store.
   */
  collapsed: boolean;
  title: string;
  children?: OutlineNode[];
  depth: number;
  kind?: NodeKind;
  flags?: NodeFlag[];
  /** Optional DB connection ref string — host resolves; package never opens DB. */
  dbRef?: string;
  /** Sealed / encrypted payload (`<enc:…>`). Demo or host crypto opens it. */
  sealed?: SealedPayload;
  /**
   * Set only on nodes of a composed Outline doc (`composeOutlineDoc`, never serialized):
   * `'open'` on a sealed anchor whose region is unlocked (no locked chrome / Decrypt),
   * and on the region-root row (`regionRoot`) the kind of zone it heads.
   */
  regionState?: 'open';
  regionRoot?: 'sealed' | 'record';
  /** Leading `[ ]` / `[x]` / `[-]` → task chrome (ASCII stripped from visible label). */
  task?: TaskState;
  /**
   * Moved task (`[>…]`): where the task is now managed. Digits are a note id
   * (`[>40944]`, addressed like `<t:40944>` and not matched to node ids); anything
   * else is an external URL kept as typed. Absent for a bare `[>]`.
   */
  movedTo?: string;
  /**
   * 0.5.18 (EP-1): the node icon, a leading token after the task marker: one emoji
   * character, a built-in clipart `:name:`, or its `<icon:name>` alias, kept as written.
   * The title does not include it.
   */
  icon?: string;
  /** 0.5.18 (EP-39, Q16): user cloud owned by this node: `default` (`<cloud>`) or a colour name (`<cloud:teal>`). */
  cloud?: string;
  /** Circuit plugin region tag (`<circuit:ID>`, `<cct:ID>`, `<circuit>`, `<cct>`). Empty string when bare. */
  circuit?: string;
  /** Exact spelling of the circuit tag as written, for lossless round-tripping. */
  circuitTag?: string;
  /** 0.5.21: thumbnail asset key from `<img:key>` (entry in `--- assets ---`). */
  img?: string;
  /**
   * 0.5.19 (EP-31, EP-32, Q12): node colour token from `<color:name>` (alias `<colour:name>`),
   * one of `NODE_COLOURS`. 0.5.20: rendering paints the whole branch (nearest coloured
   * ancestor wins); the field itself stays per node.
   */
  color?: string;
  /** 0.5.20: `<color:name:fill>` adds the wash; inherited with the colour. Default border + lines only. */
  colorFill?: boolean;
  /** 0.6.2: explicit "no fill" (layout `fill: none`): stops an inherited wash on this node and its sub-branch. */
  noFill?: boolean;
  /**
   * Caption format from `<font:code>` or `<style:code>` (also `text` / `none` / `auto`).
   * `code` paints this node and its children as code. `text` and `none` stop that.
   * `auto` clears an own value and follows the parent. A layout `font:` / `style:`
   * value wins; `inlineFont` keeps the shadowed tag.
   */
  font?: 'code' | 'text' | 'none' | 'auto';
  inlineFont?: 'code' | 'text' | 'none' | 'auto';
  /** 0.5.22: an inline `<color:…>` shadowed by a layout colour, kept so the line round-trips. */
  inlineColor?: { color: string; fill?: boolean };
  /** 0.5.22: a leading inline icon shadowed by a layout icon, kept so the line round-trips. */
  inlineIcon?: string;
  /**
   * Explicit action binding from `<action:https://…>` or `<action:event:…>`.
   * Host runs on open→done only (package emits onTaskToggle; never auto-fires caption https).
   */
  action?: string;
  /** Thread / deep-link ref from `<thread:…>` — host navigates on chip click. */
  thread?: string;
  /**
   * Numeric note links from `<t: 101>` (one or more).
   * Same tag the Audroam result-row outline uses. Distinct from `thread`.
   */
  noteLinks?: string[];
  /**
   * How each note link was written, keyed by id, when it is not the default
   * `<t: N>` (for example `<t:101>`). Serialize writes that spelling back so a
   * fold or a task tick does not rewrite the author's tag. A link without an
   * entry, or whose entry no longer names that id, is written as `<t: N>`.
   */
  noteLinkTags?: Record<string, string>;
  /**
   * Every link on the line (0.2.34), tags first in source order, then the caption's
   * markdown links in caption order. A `note` is a note outside this map by number
   * (`<t:N>`, `[label](#pnid:N)`); a `jump` goes to a node in this map by id
   * (`<r:x>`, `[label](#id:x)`). Tag links are written back from here with their
   * spelling; markdown links live in `title`. `noteLinks` stays the list of `<t:N>`
   * numbers: a number taken out of it drops its tag here too.
   */
  links?: NodeLink[];
  /**
   * Colon tags written with spaces (`<id : x>`, `<kind: doc>`, `<action: … >`), keyed by
   * tag name. Serialize writes the spelling back while it still names the node's value;
   * otherwise it writes `<name:value>`.
   */
  tagSpellings?: TagSpellings;
  /**
   * Layout stored in the outline text (`--- layout ---`), keyed by this node's id.
   * `w` is the caption column width in px. Absent until a custom width (or other
   * payload) needs a persistent id on the outline line.
   * The same block may also carry document keys (fold, markers, fontSize).
   */
  layout?: NodeLayout;
  /**
   * Trailing tags read by a tag plugin (`<p:…>`), in source order. The core keeps each
   * one as written; the plugin reads `body`.
   */
  tags?: NodeTag[];
}

/** A plugin tag on a line. See `OutlineNode.tags`. */
export interface NodeTag {
  /** Tag name, e.g. `p`. */
  name: string;
  /** The text after the colon, trimmed. */
  body: string;
  /** The tag exactly as written (`<p: a..b >`). Written back while it still holds `body`. */
  source?: string;
  /** How many trailing tags followed it on the line, so it is written back in the same place. */
  tail?: number;
}

/** One link on a line. See `OutlineNode.links`. */
export interface NodeLink {
  /** `note`: a note outside this map, by number. `jump`: a node in this map, by id. */
  kind: 'note' | 'jump';
  /** The note number or the node id. */
  target: string;
  /** `tag`: `<t:N>` / `<r:x>`. `markdown`: `[label](#pnid:N)` / `[label](#id:x)`, kept in the caption. */
  form: 'tag' | 'markdown';
  /** Exactly as written (`<r : x>`, `[Seeds](#pnid:1004)`). A new tag link may leave it out. */
  source?: string;
  /** Markdown label. */
  label?: string;
}

/** Per-node layout authored in the outline text, not the map sidecar. */
export interface NodeLayout {
  /** Caption column width in px. The map wraps the pill to this width. */
  w?: number;
  /**
   * `w-auto` in the layout block (hold-to-fit F5a). `single-line`: the map
   * re-measures the caption's natural one-line width on every render and uses
   * it instead of `w` (capped). `w` stays as the fallback for older parsers.
   * An unknown mode is kept as written and falls back to `w`.
   */
  wAuto?: string;
  /** 0.5.22: node colour token stored here (`color:` / `colour:` key, `name` or `name:fill`). Wins over an inline tag. */
  color?: string;
  colorFill?: boolean;
  /** Spelling of the colour key as read (`colour` or `color`); new writes follow the document. */
  colorKey?: 'color' | 'colour';
  /** 0.6.2: `fill: none` — overrides a fill inherited from an ancestor. */
  noFill?: boolean;
  /** Caption format (`font: code` or `style: code`). `text` / `none` stop an inherited code format. `auto` clears it and follows the parent. */
  font?: 'code' | 'text' | 'none' | 'auto';
  /** Which key was written (`font` or `style`). New writes use `font`. */
  fontKey?: 'font' | 'style';
  /** 0.5.22: node icon token (emoji or `:name:`). Wins over a leading inline icon. */
  icon?: string;
}

export interface OutlineFrontmatter {
  collapsedMarker?: string;
  expandedMarker?: string;
  /** Map label size in px. Overridden by the layout file and by a node fontSize. */
  fontSize?: number;
  /**
   * 0.2.43 `autoWidth:` in the layout block: what Auto means map-wide
   * (`32ch` default, `48ch`, `64ch`, any `Nch`, or `fit-view`). A node's own
   * `w` / `w-auto` / wrapCh overrides it.
   */
  autoWidth?: string;
  /**
   * `<t:N>` open pattern from the layout block.
   * `{id}` is the note id, for example `https://example.invalid/view/{id}` or `/view/{id}`.
   */
  noteUri?: string;
  /**
   * Open map pattern for `<t:N>` popovers (0.2.34), `{id}` is the note number.
   * `none` hides the row. Unset: the `noteMapUri` option, then `/notes/{id}/map`.
   */
  noteMapUri?: string;
  /**
   * Open details pattern for `<t:N>` popovers (0.2.34), `{id}` is the note number.
   * `none` hides the row. Unset: the `noteDetailsUri` option, then `/notes/{id}/details`.
   */
  noteDetailsUri?: string;
  /**
   * `autoLock:` in the layout block: idle time in ms before unlocked sealed branches lock
   * (`5m` default, `90s`, `10m`, or `off` = 0). Unset means the 5 min default.
   */
  autoLockMs?: number;
  /**
   * `follow: on|off` in the layout block: the document default for "Follow in text" (editor
   * follows Map/Outline focus). Unset = on. A per-user resume value overrides it.
   */
  followText?: boolean;
}

/**
 * Key-list entry for sealed branches (`--- keys ---` trailer). Public data only:
 * kid (random 128-bit), KDF header (params + salt) and an explicitly public label.
 * Never a key-check value or verifier.
 */
export interface SealKeyEntry {
  kid: string;
  /** Canonical KDF header, e.g. `kdf=argon2id&m=65536&t=3&p=1&salt=…`. */
  kdf: string;
  /** Public label (shown to anyone who can read the document). */
  pub?: string;
}

/**
 * Keyring entry (`--- keyring ---`, of-seal-v2). Holds only the wrapped branch secret:
 * AEAD (a256gcm) under a KEK derived from the passphrase with `kdf` (own salt), key id in AAD.
 */
export interface SealKeyringEntry {
  /** Key id named by `<enc:KEYID>` tags. Not secret. */
  kid: string;
  /** Canonical KEK KDF header (same grammar as SealKeyEntry.kdf). */
  kdf: string;
  /** `a256gcm.<b64u nonce 12B>.<b64u wrapped secret‖tag>`. */
  wrap: string;
  pub?: string;
}

export interface OutlineFoldDoc {
  frontmatter?: OutlineFrontmatter;
  nodes: OutlineNode[];
  /** Sealed-branch key list (public entries only). */
  keys?: SealKeyEntry[];
  /** of-seal-v2 keyring (wrapped entries only). */
  keyring?: SealKeyringEntry[];
  /** 0.5.21: `--- assets ---` entries (thumbnails), kept byte-exact while unchanged. */
  assets?: import('./thumbnails.js').AssetEntry[];
  /** Sealed-branch payloads whose node id vanished from the text (kept; save refuses). */
  sealedOrphans?: Record<string, SealedPayload>;
  /**
   * Trailing blocks in the order they were read. Blocks this package does not parse are
   * carried here as written, and serialize writes them back unchanged.
   */
  trailer?: import('./trailingBlocks.js').TrailerSlot[];
  /** Set when the text declares a format version (of4). Such a document is read-only. */
  of4?: import('./trailingBlocks.js').DocVersion;
}

/** Host-supplied hooks — package does not implement MFA/crypto. */
export interface OutlineViewCallbacks {
  onUnlock?(id: string): void;
  onDecrypt?(id: string, kid?: string): void | Promise<void>;
}

/** Emitted when Map/Outline task SVG is toggled. Host owns persist / side effects. */
export interface TaskToggleEvent {
  id: string;
  from: TaskState;
  to: TaskState;
  node: OutlineNode;
}

export interface ToHtmlOptions {
  callbacks?: OutlineViewCallbacks;
  /** Class prefix for generated elements. Default: "of" */
  classPrefix?: string;
  /** Show locked chrome for private/encrypted nodes. Default true. */
  lockedChrome?: boolean;
  /** Accessible name for role=tree root. Default: "Outline" */
  ariaLabel?: string;
  /**
   * When true, task SVG is a role=checkbox button (interactive). Host still
   * must wire click → onTaskToggle / setDoc. Default true when task present.
   */
  interactiveTasks?: boolean;
  /**
   * Used when the document layout omits `noteUri`.
   * `{id}` is replaced with the `<t:N>` id. http(s) or a root-relative path.
   */
  noteUri?: string;
  /**
   * Moved task pill hover: title and state of the managing task `[>N]`.
   * Host lookup; without it the hover reads `Moved to #N`.
   */
  movedTaskInfo?: (id: string) => { title: string; state?: string } | null | undefined;
}

/** How colon tags were written when not `<name:value>`. See `OutlineNode.tagSpellings`. */
export type TagSpellings = Partial<Record<'id' | 'kind' | 'action' | 'thread' | 'db' | 'color' | 'font', string>>;
