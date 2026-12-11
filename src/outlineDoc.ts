/**
 * 0.4.8: `createOutlineDoc` — the one owner of a note's text, its parsed root doc and the
 * seal sessions (v1 spec R-1 "doc owner"). Every pane (CodeMirror text, Map, Outline)
 * reads and writes through this handle; there is no `<textarea>` and no host-side copy.
 *
 * Save protocol (host adapter):
 *   doc.on('save-needed', ({ rev }) => …)   debounced (~400 ms) after text / Map / zone edits
 *   const { text, rev } = await doc.serialise()   re-seals dirty zones first (auto-ct, fresh IV)
 *   PUT text → doc.saved(rev) | doc.failed(rev, err)
 * A zone "Save & re-seal" is only `confirmed` in `status()` after `saved(rev)`; a failure keeps
 * the doc dirty, keeps the auto-ct slot in the text, and schedules a retry `save-needed`.
 */
import { parse } from './parse.js';
import { findBySessionKey, setCollapsedAtLines, setExpandLevel as applyExpandLevel, type ExpandLevel } from './fold.js';
import { sessionKeyFromAttribute, type SessionKey } from './ids.js';
import { nextTaskState, setTaskAtLine, toggleTaskAtLine } from './task.js';
import { resolveMapRef, type MapNodeRef } from './mapRef.js';
import type { TaskState } from './types.js';
import { createIdAllocator, type IdDiagnostic, type IdScope } from './idAllocator.js';
import { serialize } from './serialize.js';
import { ReadOnlyDocError } from './readOnly.js';
import type { DocVersion } from './trailingBlocks.js';
import { mergeKeeping, syncPubLines } from './textMerge.js';
import type { OutlineFoldDoc, OutlineNode } from './types.js';
import { createSessionIndex, type SessionIndex } from './sessionIndex.js';
import {
  createSealSessions,
  regionHostsFromSessions,
  type SealSessions,
  type SealSessionsOptions,
  type LockReason,
} from './sealSession.js';
import type { RegionHostSpec } from './regionLayout.js';
import type { RegionId } from './hostApi.js';
import { createRegionFoldStore, bindRegionFoldToSessions, composeOutlineDoc, type RegionFoldStore } from './regionFold.js';
import { createFocusLink, type FocusLink } from './focusLink.js';
import { mountUnlockPrompt } from './sealUi.js';
import { sealBranch } from './sealedBranch.js';
import { parseScopedId } from './scopedId.js';

export type { IdDiagnostic } from './idAllocator.js';
export type SaveReason = 'text' | 'map' | 'zone' | 'seal' | 'host' | 'retry';
export type TextSource = 'text' | 'map' | 'zone' | 'seal' | 'host' | 'load' | 'serialise' | 'ids';

export class SealedStateError extends Error {
  readonly regions: RegionId[];
  constructor(message: string, regions: RegionId[]) {
    super(message);
    this.name = 'SealedStateError';
    this.regions = regions;
  }
}

export interface OutlineDocChange { text: string; rev: number; source: TextSource }
export interface SaveNeeded { rev: number; reason: SaveReason }
export interface RegionStatus { region: RegionId; branchId: string; state: 'dirty' | 'pending' | 'confirmed' | 'clean' }
export interface OutlineDocStatus {
  rev: number;
  savedRev: number;
  dirty: boolean;
  inflight: number | null;
  error: unknown;
  regions: RegionStatus[];
}
export interface RevealRequest { from: number; to: number; select: boolean }

type Events = {
  change: OutlineDocChange;
  'save-needed': SaveNeeded;
  status: OutlineDocStatus;
  caret: { pos: number };
  reveal: RevealRequest;
  seal: { type: string; region?: RegionId; [k: string]: unknown };
  /** 0.4.9: a duplicate id was renumbered or flagged (bug C). */
  ids: IdDiagnostic;
  /** 0.5.15: a Map edit was refused: its row could not be found for certain in the text. */
  refused:
    | { action: 'tick'; id: string; reason: 'not-found' | 'title-mismatch'; title?: string }
    | { action: 'edit'; reason: 'read-only'; version: string };
};

export interface Timers {
  set: (fn: () => void, ms: number) => unknown;
  clear: (t: unknown) => void;
}

export interface OutlineDocOptions {
  text: string;
  /**
   * `{ noteId, ownerId }` for opening legacy v1/v2 branches, which bound them in their AAD.
   * New seals (of-seal-v3) bind no host ids, so this is optional.
   */
  ctx?: () => { noteId?: string | number; ownerId?: string | number };
  /** Root doc → text. Default `serialize`. Hosts keep their own tags / width here. */
  serializeRoot?: (root: OutlineFoldDoc, prevText: string) => string;
  /** Text → root doc. Default `parse`. */
  parseText?: (text: string) => OutlineFoldDoc;
  /** Debounce for `save-needed` (default 400 ms). */
  debounceMs?: number;
  timers?: Timers;
  autoLockMs?: number;
  wipeOnPagehide?: boolean;
  backoffMs?: SealSessionsOptions['backoffMs'];
  confirmLockDirty?: SealSessionsOptions['confirmLockDirty'];
  confirmUnlockToo?: SealSessionsOptions['confirmUnlockToo'];
  onFocus?: (id: string) => void;
  /** Seal cipher for `sealNode` (default a256gcm). */
  sealCipher?: string;
}

export interface OutlineDocHandle {
  getText(): string;
  /** 0.4.9: a fresh id unique across the root, every open region and the anchors. */
  mintId(): string;
  /** 0.4.9: every id in use (root, open regions, anchors). */
  idsInUse(): Set<string>;
  /** Replace the text. `source: 'load'` resets the clean baseline and locks open zones. */
  setText(text: string, o?: { source?: TextSource; reason?: SaveReason }): void;
  readonly rev: number;
  /** True when the note was loaded as a versioned (of4) document: it is shown, never edited or saved. */
  readonly readOnly: boolean;
  /** The version marker the note was loaded with; null for an of-3 note. */
  readonly of4: DocVersion | null;
  serialise(): Promise<{ text: string; rev: number }>;
  saved(rev: number): void;
  failed(rev: number, err?: unknown): void;
  status(): OutlineDocStatus;
  on<K extends keyof Events>(type: K, fn: (e: Events[K]) => void): () => void;
  /** Caret offset last reported by the text editor (no doc change, no rev bump). */
  caret(): number;
  setCaret(pos: number): void;
  /** Ask the text editor to show (and optionally select) a range: Follow / Show in text. */
  reveal(from: number, to: number, o?: { select?: boolean }): void;
  /** Editor hook: unlocked regions the Text pane cannot show. serialise() refuses while non-empty. */
  setZoneProbe(fn: (() => RegionId[]) | null): void;
  root(): OutlineFoldDoc;
  /**
   * 0.6.6: the session index for this text (view key per line, fixed ref ↔ view key),
   * re-synced on every re-parse so keys follow their lines through edits. Shared
   * with a Map mounted with `mapOptions()`.
   */
  sessionIndex(): SessionIndex;
  /** 0-based text line of a view key or fixed reference, from the current parse; null if unknown. */
  lineOf(keyOrRef: string): number | null;
  /** View key of the node on a 0-based text line of the current parse, or null. */
  keyAtLine(line: number): string | null;
  readonly sessions: SealSessions;
  readonly store: RegionFoldStore;
  readonly focusLink: FocusLink;
  regionFor(branchId: string): RegionId;
  branchOf(region: RegionId): string;
  isOpen(branchId: string): boolean;
  openRegions(): { region: RegionId; branchId: string; kid: string | null; dirty: boolean }[];
  regionHosts(): RegionHostSpec[];
  outlineDoc(view?: OutlineFoldDoc | null): OutlineFoldDoc;
  scoped(id: string): { region: string; id: string };
  regionNode(id: string): OutlineNode | null;
  hasRegionChildren(id: string): boolean;
  toggleRegionFold(id: string): boolean;
  toggleRegionTask(id: string, to?: TaskState | null): boolean;
  /** 0.4.15: cycle a main-doc task marker as a one-line text edit (never re-serialises). Pass `to` to set or remove (`null`) the marker. */
  toggleTask(id: string, ref?: MapNodeRef | number, to?: TaskState | null): { from: TaskState | null; to: TaskState | null } | null;
  /**
   * Flip one node's collapsed marker as a text edit. The key is a session key.
   * A leaf is left alone. Null when the line was not edited.
   */
  toggleFold(id: string): { collapsed: boolean } | null;
  /**
   * Write `collapsed` for a level command into the text. `under` is a session key.
   * False when no line changed.
   */
  setFoldLevel(level: ExpandLevel | number | string, under?: string): boolean;
  mapOptions(onUnlock?: (region: RegionId) => void, onMore?: (branchId: string, rect: DOMRect) => void): {
    sessionIndex: SessionIndex;
    getRegionHosts: () => RegionHostSpec[];
    regionFold: RegionFoldStore;
    onRegionUnlock: (region: RegionId) => void;
    onRegionLock: (region: RegionId) => void;
    onRegionMore: (region: RegionId, rect: DOMRect) => void;
    onRegionTaskToggle: (id: string, to?: TaskState | null) => boolean;
    onRegionWidth: (id: string, w: number | null, wAuto?: string | null) => void;
    onRegionStyle: (id: string) => void;
    onRegionFoldSync: (region: string) => void;
    onMainTaskToggle: (id: string, ref?: MapNodeRef | number, to?: TaskState | null) => { from: TaskState | null; to: TaskState | null } | null;
    onMainFoldToggle: (id: string) => { collapsed: boolean } | null;
    onMainFoldLevel: (level: ExpandLevel | number | string, under?: string) => boolean;
  };
  unlock(branchId: string, anchorEl?: HTMLElement | null, o?: { label?: string; container?: HTMLElement; inline?: boolean }): Promise<boolean>;
  lock(branchId: string | 'all', reason?: LockReason): Promise<void>;
  saveRegion(region: RegionId): Promise<void>;
  removeSeal(branchId: string, passphrase: string): Promise<boolean>;
  /** Seal a plain branch of `view` (default the root) with an unlocked key, then write the text. */
  sealNode(node: OutlineNode, kid: string, view?: OutlineFoldDoc): Promise<void>;
  touch(): void;
  idleRemainingMs(): number | null;
  destroy(): void;
}

function walk(nodes: OutlineNode[] | undefined, fn: (n: OutlineNode) => void): void {
  for (const n of nodes || []) { if (!n) continue; fn(n); walk(n.children, fn); }
}
function find(nodes: OutlineNode[] | undefined, id: string): OutlineNode | null {
  let hit: OutlineNode | null = null;
  walk(nodes, (n) => { if (!hit && (n.sessionKey === id || n.writtenId === id)) hit = n; });
  return hit;
}
function replace(nodes: OutlineNode[] | undefined, from: OutlineNode, to: OutlineNode): boolean {
  if (!nodes) return false;
  const i = nodes.indexOf(from);
  if (i >= 0) { nodes[i] = to; return true; }
  return nodes.some((n) => n && replace(n.children, from, to));
}
const defaultTimers: Timers = {
  set: (fn, ms) => setTimeout(fn, ms),
  clear: (t) => clearTimeout(t as ReturnType<typeof setTimeout>),
};

export function createOutlineDoc(o: OutlineDocOptions): OutlineDocHandle {
  const timers = o.timers ?? defaultTimers;
  const debounceMs = o.debounceMs ?? 400;
  const parseText = o.parseText ?? ((t: string) => parse(t));
  const serializeRoot = o.serializeRoot ?? ((r: OutlineFoldDoc) => serialize(r));
  let text = String(o.text ?? '');
  let loaded: DocVersion | null = null;
  let rev = 0;
  let savedRev = 0;
  let inflight: number | null = null;
  let lastError: unknown = null;
  let caretPos = 0;
  let parsed: OutlineFoldDoc | null = null;
  let parsedText: string | null = null;
  let zoneProbe: (() => RegionId[]) | null = null;
  let saveTimer: unknown = null;
  let pendingReason: SaveReason | null = null;
  let destroyed = false;
  /** Zone re-seals waiting for the host ack: region → rev that carries the new ct. */
  const pendingSeal = new Map<RegionId, number>();
  const confirmed = new Set<RegionId>();
  const listeners = new Map<string, Set<(e: unknown) => void>>();

  const emit = <K extends keyof Events>(type: K, e: Events[K]): void => {
    for (const fn of [...(listeners.get(type) ?? [])]) {
      try { fn(e); } catch { /* a broken listener must not break the doc */ }
    }
  };

  const index = createSessionIndex();
  const versionOf = (t: string): DocVersion | null => {
    try { return parseText(t).of4 ?? null; } catch { return null; }
  };
  loaded = versionOf(text);
  /** An edit to a read-only note is refused and reported; the text is not touched. */
  const refuseEdit = (): boolean => {
    if (!loaded) return false;
    emit('refused', { action: 'edit', reason: 'read-only', version: loaded.version });
    return true;
  };
  const pinned = new Map<RegionId, OutlineNode>();
  const rootNow = (): OutlineFoldDoc => {
    if (parsedText !== text || !parsed) {
      try { parsed = parseText(text); } catch { parsed = { nodes: [] }; }
      parsedText = text;
      // Every re-parse: carry view keys onto the new nodes (id, then line map), refresh lines.
      index.sync(parsed);
      rebind();
    }
    return parsed!;
  };
  // Viewers keep their host doc; the proxy keeps that pointing at the live root.
  const live = new Proxy({} as OutlineFoldDoc, {
    get: (_t, k) => (rootNow() as unknown as Record<PropertyKey, unknown>)[k],
    set: (_t, k, v) => { (rootNow() as unknown as Record<PropertyKey, unknown>)[k] = v; return true; },
    has: (_t, k) => k in rootNow(),
    ownKeys: () => Reflect.ownKeys(rootNow()),
    getOwnPropertyDescriptor: (_t, k) => {
      const d = Reflect.getOwnPropertyDescriptor(rootNow(), k);
      return d ? { ...d, configurable: true } : undefined;
    },
  });
  const ctx = {
    get noteId() { return String(o.ctx?.().noteId ?? ''); },
    get ownerId() { return String(o.ctx?.().ownerId ?? ''); },
  };
  const sessions = createSealSessions({
    getDoc: () => live,
    ctx,
    autoLockMs: o.autoLockMs,
    wipeOnPagehide: o.wipeOnPagehide,
    backoffMs: o.backoffMs,
    confirmUnlockToo: o.confirmUnlockToo,
    onFocusCommand: (id) => o.onFocus?.(id),
    confirmLockDirty: o.confirmLockDirty ?? (() => 'save'),
  });
  const store = createRegionFoldStore();
  const focusLink = createFocusLink();
  const offFold = bindRegionFoldToSessions(store, sessions);
  const branchOf = (region: RegionId) => sessions.get(region).branchId;

  function rebind(): void {
    if (!parsed) return;
    for (const [region, node] of [...pinned]) {
      const cur = find(parsed.nodes, branchOf(region));
      if (cur === node) continue;
      if (!cur || !cur.sealed || !node) { pinned.delete(region); void sessions.lock(region, 'user'); continue; }
      replace(parsed.nodes, cur, node);
    }
  }

  const status = (): OutlineDocStatus => {
    const regions: RegionStatus[] = [];
    for (const s of sessions.list()) {
      if (s.parent) continue;
      const state: RegionStatus['state'] = s.dirty ? 'dirty'
        : pendingSeal.has(s.region) ? 'pending'
          : confirmed.has(s.region) ? 'confirmed' : 'clean';
      regions.push({ region: s.region, branchId: s.branchId, state });
    }
    for (const [region] of pendingSeal) if (!regions.some((r) => r.region === region)) regions.push({ region, branchId: branchOf(region), state: 'pending' });
    return { rev, savedRev, dirty: rev > savedRev, inflight, error: lastError, regions };
  };
  const emitStatus = () => emit('status', status());

  const schedule = (reason: SaveReason, ms = debounceMs): void => {
    if (destroyed) return;
    pendingReason = reason;
    if (saveTimer != null) timers.clear(saveTimer);
    saveTimer = timers.set(() => {
      saveTimer = null;
      const r = pendingReason ?? reason;
      pendingReason = null;
      emit('save-needed', { rev, reason: r });
    }, ms);
  };

  /** Write the root doc back into the text (seal / zone / remove seal). */
  const writeRoot = (source: TextSource): boolean => {
    const root = rootNow();
    let next: string;
    // 0.4.15: a refused serialise (e.g. the strict sealed-save guard on a re-captioned sealed
    // line) is a reported save failure, never a throw into the caller (Map click, zone save).
    // The text stays as the user left it.
    if (loaded) { lastError = new ReadOnlyDocError(loaded.version); emitStatus(); return false; }
    try { next = serializeRoot(root, text); } catch (err) { lastError = err; emitStatus(); return false; }
    if (next === text) return false;
    // 0.4.11 (bugs D/E): replace only the lines the root change touched; the user's empty
    // nodes and whitespace elsewhere stay byte for byte.
    let norm = next;
    try { norm = serializeRoot(parseText(text), text); } catch { /* unparsable: take next */ }
    // 0.4.18: parse already reads a typed caption as the label, so norm == next on the pub line;
    // on save, carry next's pub lines into the text so the stored payload matches the caption.
    const kept = mergeKeeping(text, norm, next);
    const merged = source === 'serialise' ? syncPubLines(kept, next) : kept;
    if (merged === text) return false;
    text = merged;
    parsedText = text; // the parsed root is this text (up to whitespace): keep pinned node objects
    emit('change', { text, rev, source });
    return true;
  };

  // 0.4.9 (bug C): one allocator for every id in the note.
  const ids = createIdAllocator();
  const scopes = (): IdScope[] => {
    const out: IdScope[] = [{ region: '', doc: rootNow() }];
    for (const s of sessions.list()) if (!s.locked && s.doc) out.push({ region: s.region, doc: s.doc, anchorId: s.branchId });
    return out;
  };
  let checking = false;
  /** Renumber newer duplicates (or flag linked ones) and write the fixes back. */
  const checkIds = (): void => {
    if (checking) return;
    checking = true;
    try {
      const sc = scopes();
      const links = [text, ...sc.slice(1).map((x) => { try { return serialize(x.doc!); } catch { return ''; } })].join('\n');
      const { changed, diagnostics } = ids.reconcile(sc, links);
      if (changed.has('')) { rev++; if (writeRoot('ids')) schedule('text'); else rev--; }
      for (const r of changed) if (r) { sessions.markChanged(r); }
      for (const d of diagnostics) emit('ids', d);
    } finally { checking = false; }
  };

  const offs: (() => void)[] = [];
  offs.push(sessions.api.on('unlock', (e) => {
    const s = sessions.get(e.region);
    if (!s.parent) { const n = find(rootNow().nodes, s.branchId); if (n) pinned.set(e.region, n); }
    checkIds();
    emit('seal', e as Events['seal']);
  }));
  offs.push(sessions.api.on('lock', (e) => { pinned.delete(e.region); emit('seal', e as Events['seal']); }));
  offs.push(sessions.api.on('error', (e) => emit('seal', e as Events['seal'])));
  offs.push(sessions.api.on('save', (e) => {
    // A confirmed zone re-seal (Save & re-seal, lock-while-dirty, serialise): the new ct is in
    // the root; it reaches the text now and is `pending` until the host acks this rev.
    rev++;
    writeRoot('seal');
    confirmed.delete(e.region);
    pendingSeal.set(e.region, rev);
    emit('seal', e as Events['seal']);
    schedule('seal', 0);
    emitStatus();
  }));
  offs.push(sessions.api.on('change', (e) => {
    emit('seal', e as Events['seal']);
    if (!e.dirty) return;
    if (e.region === '') {
      // Root changed under the sessions (remove seal): text follows.
      rev++;
      writeRoot('seal');
      schedule('seal');
    } else {
      rev++;
      const top = e.region.split('/')[0]!;
      confirmed.delete(top);
      schedule('zone');
      checkIds();
    }
    emitStatus();
  }));

  /**
   * A fold inside a sealed submap is part of that branch's text, the same `(+)` the main map
   * writes. The store is what the cloud paints; this copies it onto the viewer so the next
   * re-seal keeps it. The cloud's own fold (the pill) is not a line of the inner text.
   */
  function writeInnerFold(region: string): void {
    if (!region.startsWith('s:')) return;
    const s = sessions.get(region);
    const inner = s.doc;
    if (!inner) return;
    const top = inner.nodes.length === 1 && inner.nodes[0]?.writtenId === s.branchId ? inner.nodes[0].children : inner.nodes;
    let changed = false;
    const walkFold = (list?: OutlineNode[]) => {
      for (const n of list ?? []) {
        if (n.children?.length) {
          const want = store.isNodeCollapsed(region, inner, n.writtenId ?? n.sessionKey);
          if (n.collapsed !== want) { n.collapsed = want; changed = true; }
          walkFold(n.children);
        } else if (n.collapsed) {
          n.collapsed = false;
          changed = true;
        }
      }
    };
    walkFold(top);
    if (changed) sessions.markChanged(region);
  }

  /** One text edit: collapsed markers on the given lines, nothing else. */
  function writeCollapsed(current: OutlineFoldDoc, edits: ReadonlyMap<number, boolean>): string | null {
    const marker = current.frontmatter?.collapsedMarker ?? '(+)';
    return setCollapsedAtLines(text, edits, marker, current.frontmatter?.expandedMarker);
  }

  const handle: OutlineDocHandle = {
    getText: () => text,
    mintId: () => ids.mint(scopes()),
    idsInUse: () => ids.inUse(scopes()),
    get rev() { return rev; },
    get readOnly() { return loaded !== null; },
    get of4() { return loaded; },
    setText(next, opt = {}) {
      const value = next == null ? '' : String(next);
      const source = opt.source ?? 'host';
      if (source !== 'load' && refuseEdit()) return;
      if (source === 'load') {
        loaded = versionOf(value);
        void sessions.lock('all', 'close');
        pinned.clear();
        pendingSeal.clear();
        confirmed.clear();
        if (saveTimer != null) { timers.clear(saveTimer); saveTimer = null; }
        text = value;
        rev++;
        savedRev = rev;
        lastError = null;
        emit('change', { text, rev, source });
        emitStatus();
        checkIds();
        return;
      }
      if (value === text) return;
      text = value;
      rev++;
      emit('change', { text, rev, source });
      schedule(opt.reason ?? (source === 'map' ? 'map' : source === 'zone' ? 'zone' : 'text'));
      emitStatus();
      checkIds();
    },
    async serialise() {
      if (loaded) throw new ReadOnlyDocError(loaded.version);
      const problems = zoneProbe?.() ?? [];
      if (problems.length) throw new SealedStateError('A sealed branch is open but not shown in Text.', problems);
      const bad: RegionId[] = [];
      // Deepest first: an inner autosave changes its parent's child doc.
      const open = sessions.list().filter((s) => !s.locked).sort((a, b) => b.region.length - a.region.length);
      for (const s of open) {
        if (s.state === 'error') { bad.push(s.region); continue; }
        if (!sessions.get(s.region).dirty) continue;
        try { await sessions.autosave(s.region); } catch { bad.push(s.region); }
      }
      if (bad.length) throw new SealedStateError('A sealed branch could not be re-sealed.', bad);
      // 0.4.18: always (a no-op unless a sealed caption typed in the text left its pub line stale).
      writeRoot('serialise');
      inflight = rev;
      emitStatus();
      return { text, rev };
    },
    saved(r) {
      if (r > savedRev) savedRev = Math.min(r, rev);
      if (inflight != null && r >= inflight) inflight = null;
      lastError = null;
      for (const [region, at] of [...pendingSeal]) if (at <= r) { pendingSeal.delete(region); confirmed.add(region); }
      emitStatus();
    },
    failed(r, err) {
      if (inflight === r) inflight = null;
      lastError = err ?? new Error('save failed');
      // The re-sealed text (auto-ct and new ct alike) stays in the text; nothing is dropped.
      schedule('retry');
      emitStatus();
    },
    status,
    on(type, fn) {
      let set = listeners.get(type);
      if (!set) listeners.set(type, (set = new Set()));
      set.add(fn as (e: unknown) => void);
      return () => void set!.delete(fn as (e: unknown) => void);
    },
    caret: () => caretPos,
    setCaret(pos) {
      if (pos === caretPos) return;
      caretPos = pos;
      emit('caret', { pos });
    },
    reveal(from, to, opt = {}) { emit('reveal', { from, to, select: !!opt.select }); },
    setZoneProbe(fn) { zoneProbe = fn; },
    root: () => rootNow(),
    sessions,
    store,
    focusLink,
    regionFor: (b) => sessions.regionFor(String(b)),
    branchOf,
    isOpen: (b) => !sessions.get(sessions.regionFor(String(b))).locked,
    openRegions: () => sessions.list().filter((s) => !s.locked && !s.parent)
      .map((s) => ({ region: s.region, branchId: s.branchId, kid: s.kid, dirty: s.dirty })),
    regionHosts: () => regionHostsFromSessions(sessions, rootNow(), store),
    outlineDoc(view) {
      const base = view || rootNow();
      const h = regionHostsFromSessions(sessions, base, store);
      return h.some((x) => x.doc) ? composeOutlineDoc(base, h, store) : base;
    },
    scoped(id) {
      const p = parseScopedId(String(id || ''));
      if (p.region) return { region: p.region, id: p.id };
      if (/^s:/.test(String(id))) return { region: String(id), id: '' };
      return { region: '', id: p.id };
    },
    regionNode(id) {
      const p = handle.scoped(id);
      if (!p.region) return null;
      const s = sessions.get(p.region);
      return s.doc ? (p.id ? find(s.doc.nodes, p.id) : s.doc.nodes[0] || null) : null;
    },
    hasRegionChildren(id) {
      const p = handle.scoped(id);
      if (!p.region) {
        const s = sessions.get(sessions.regionFor(String(id)));
        return !!(s.doc && s.doc.nodes.length);
      }
      const n = handle.regionNode(id);
      return !!(n && n.children && n.children.length) || (!p.id && !!sessions.get(p.region).doc);
    },
    toggleRegionFold(id) {
      const p = handle.scoped(id);
      if (!p.region) return false;
      const s = sessions.get(p.region);
      if (!s.doc) return false;
      if (!p.id) store.setRegionFolded(p.region, !store.isRegionFolded(p.region));
      else {
        store.setNodeCollapsed(p.region, p.id, !store.isNodeCollapsed(p.region, s.doc, p.id));
        writeInnerFold(p.region);
      }
      sessions.touch();
      return true;
    },
    toggleRegionTask(id, to) {
      if (refuseEdit()) return false;
      const n = handle.regionNode(id);
      if (!n) return false;
      const from = n.task ?? null;
      const next = to === undefined ? (from ? nextTaskState(from) : null) : to;
      if (next === null && !from) return false;
      if (from === next) return false;
      if (next === null) delete n.task;
      else n.task = next;
      sessions.markChanged(handle.scoped(id).region);
      return true;
    },
    toggleTask(id, ref, to) {
      if (refuseEdit()) return null;
      const raw = handle.getText();
      const key = String(id);
      // 0.5.15: resolve the row for certain against the whole text: written <id:N> or __sid-N
      // session id first, then the path from the shown top row, then the ordinal, each behind
      // a title check. A row that cannot be found for certain is refused and reported.
      const r0: MapNodeRef = typeof ref === 'number' ? { id: key, ordinal: ref } : ref ?? { id: key };
      const hit = resolveMapRef(raw, { ...r0, id: key });
      if (!hit.ok) {
        emit('refused', { action: 'tick', id: key, reason: hit.reason, ...(r0.title !== undefined ? { title: r0.title } : {}) });
        return null;
      }
      const r = to === undefined ? toggleTaskAtLine(raw, hit.ordinal) : setTaskAtLine(raw, hit.ordinal, to);
      if (!r) return null;
      // One line, same session keys. source 'map' is the host's "do not re-parse"
      // gate: a re-parse runs keepViewAfterParse, which can drop an authored (+)
      // and open the branch. The map stamps this task onto its own view node.
      // reason stays 'text' so the save debounce matches the previous host edit.
      handle.setText(r.text, { source: 'map', reason: 'text' });
      return { from: r.from, to: r.to };
    },
    toggleFold(id) {
      if (refuseEdit()) return null;
      const current = rootNow();
      const node = findBySessionKey(current.nodes, sessionKeyFromAttribute(id));
      if (!node?.children?.length) return null;
      const line = index.lineOf(node.sessionKey);
      if (line == null) return null;
      const collapsed = !node.collapsed;
      const next = writeCollapsed(current, new Map([[line, collapsed]]));
      if (next == null) return null;
      // Same gate as a tick: source 'map' is one text edit. A host that
      // re-reads the text still sees the marker on this line.
      handle.setText(next, { source: 'map', reason: 'text' });
      return { collapsed };
    },
    setFoldLevel(level, under) {
      if (refuseEdit()) return false;
      const current = rootNow();
      let underKey: SessionKey | undefined;
      if (under) {
        const anchor = findBySessionKey(current.nodes, sessionKeyFromAttribute(under));
        if (!anchor) return false;
        underKey = anchor.sessionKey;
      }
      const desired = applyExpandLevel(current, level, underKey ? { under: underKey } : {});
      const edits = new Map<number, boolean>();
      const walk = (list?: OutlineNode[]) => {
        for (const n of list ?? []) {
          if (!n.children?.length) continue;
          const want = findBySessionKey(desired.nodes, n.sessionKey);
          if (want && want.collapsed !== n.collapsed) {
            const line = index.lineOf(n.sessionKey);
            if (line != null) edits.set(line, want.collapsed);
          }
          walk(n.children);
        }
      };
      walk(current.nodes);
      const next = writeCollapsed(current, edits);
      if (next == null) return false;
      handle.setText(next, { source: 'map', reason: 'text' });
      return true;
    },
    sessionIndex: () => { rootNow(); return index; },
    lineOf: (k) => { rootNow(); const key = index.resolve(k); return key ? index.lineOf(key) : null; },
    keyAtLine: (line) => { rootNow(); return index.keyAtLine(line); },
    mapOptions(onUnlock, onMore) {
      return {
        sessionIndex: index,
        getRegionHosts: () => handle.regionHosts(),
        regionFold: store,
        onRegionUnlock: (region) => onUnlock?.(region),
        onRegionLock: (region) => { rootNow(); void sessions.lock(region, 'user'); },
        onRegionMore: (region, rect) => onMore?.(branchOf(region), rect),
        onRegionTaskToggle: (id, to) => handle.toggleRegionTask(id, to),
        onRegionWidth: (id, w, wAuto) => {
          if (refuseEdit()) return;
          const n = handle.regionNode(id);
          if (!n) return;
          if (w == null) {
            if (n.layout) {
              delete n.layout.w;
              delete n.layout.wAuto;
              if (!Object.keys(n.layout).length) delete n.layout;
            }
          } else {
            const nl: NonNullable<OutlineNode['layout']> = { ...(n.layout || {}), w: Math.round(w) };
            if (wAuto) nl.wAuto = wAuto;
            else if (wAuto === null) delete nl.wAuto;
            n.layout = nl;
          }
          sessions.markChanged(handle.scoped(id).region);
        },
        // 0.5.28: zone style is inline in the child doc already; mark the region for re-seal.
        onRegionStyle: (id) => { if (handle.regionNode(id)) sessions.markChanged(handle.scoped(id).region); },
        onRegionFoldSync: (region) => writeInnerFold(region),
        onMainTaskToggle: (id, ref, to) => handle.toggleTask(id, ref, to),
        onMainFoldToggle: (id) => handle.toggleFold(id),
        onMainFoldLevel: (level, under) => handle.setFoldLevel(level, under),
      };
    },
    unlock(branchId, anchorEl, opt = {}) {
      const region = sessions.regionFor(String(branchId));
      if (!sessions.get(region).locked) return Promise.resolve(true);
      return mountUnlockPrompt({ sessions, region, anchorEl: anchorEl ?? undefined, label: opt.label, container: opt.container, inline: !!opt.inline } as Parameters<typeof mountUnlockPrompt>[0]).done;
    },
    lock(branchId, reason = 'user') {
      rootNow();
      return sessions.lock(branchId === 'all' ? 'all' : sessions.regionFor(String(branchId)), reason);
    },
    async saveRegion(region) {
      rootNow();
      const s = sessions.get(region);
      if (s.locked || !s.dirty) return;
      await sessions.save(region);
    },
    async removeSeal(branchId, passphrase) {
      if (loaded) throw new ReadOnlyDocError(loaded.version);
      rootNow();
      const region = sessions.regionFor(String(branchId));
      await sessions.removeSeal(region, passphrase);
      pinned.delete(region);
      // The sessions' save event already wrote the plain branch into the text (source 'seal').
      return !find(rootNow().nodes, String(branchId))?.sealed;
    },
    async sealNode(node, kid, view) {
      if (loaded && !view) throw new ReadOnlyDocError(loaded.version);
      const target = view ?? rootNow();
      await sealBranch(target, node, kid, ctx, { cipher: (o.sealCipher ?? 'a256gcm') as 'a256gcm' });
      if (!view) { rev++; writeRoot('seal'); schedule('seal'); emitStatus(); }
    },
    touch: () => sessions.touch(),
    idleRemainingMs: () => sessions.idleRemainingMs(),
    destroy() {
      destroyed = true;
      if (saveTimer != null) timers.clear(saveTimer);
      offs.forEach((f) => f());
      offFold();
      try { sessions.destroy(); } catch { /* already gone */ }
      pinned.clear();
      listeners.clear();
    },
  };
  return handle;
}
