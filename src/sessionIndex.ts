/**
 * Session index: every node has `sessionKey` (`__sid-N`), including nodes with
 * a `writtenId`. The index carries that key across re-parses and looks nodes up.
 *
 * The index is the one owner of identity (0.7.15). A key is minted once, when a node is
 * first seen, and carried to the node's next object on every re-parse; it is never
 * derived from a node's place. parse() writes a place key so a lone tree works on its
 * own, but the index never keeps a place key: a node it cannot carry gets a fresh one.
 *
 * Carry order: (1) `writtenId`, (2) text alignment between the old and new text
 * (unchanged, moved, then edited lines), (3) caption + depth, for trees with no lines.
 * A carried key is written onto `sessionKey` only.
 * `writtenId` is the authored `<id:>`. Serialize writes that and never the session key.
 * A duplicate written id never shares a key: the first line in document order owns it.
 * Line numbers come from the last parse. A lineless tree keeps the line last
 * recorded for that session key.
 */
import { sessionKey as makeSessionKey, type SessionKey } from './ids.js';
import type { OutlineNode } from './types.js';

const SESSION_PREFIX = '__sid-';

const NODE_LINE = new WeakMap<OutlineNode, number>();
const TREE_LINES = new WeakMap<OutlineNode[], string[]>();

/** Parser hook: 0-based line of `node` in the parsed text. */
export function recordParsedLine(node: OutlineNode, line: number): void {
  NODE_LINE.set(node, line);
}
/** Parser hook: the parsed text's lines for a root list. */
export function recordParsedLines(roots: OutlineNode[], lines: string[]): void {
  TREE_LINES.set(roots, lines);
}
/** 0-based line of the node in the text it was parsed from, or null. */
export function parsedLineOf(node: OutlineNode): number | null {
  const l = NODE_LINE.get(node);
  return typeof l === 'number' ? l : null;
}
/** Lines of the text a root list was parsed from, or null. */
export function parsedLinesOf(roots: OutlineNode[]): string[] | null {
  return TREE_LINES.get(roots) ?? null;
}

/** A blank list line (`- `): no caption and nothing else to draw. Map hides it. */
export function isBlankNode(n: OutlineNode | null | undefined): boolean {
  if (!n) return false;
  if (String(n.title ?? '').trim()) return false;
  return !n.children?.length && !n.task && !n.img && !n.icon && !n.sealed && !n.cloud;
}

export interface SessionIndex {
  /** Bring the index up to the tree (cheap when it is the same tree). */
  sync(tree: { nodes?: OutlineNode[] } | OutlineNode[] | null | undefined): void;
  /** The node's view key (minted on first sight). */
  keyOf(n: OutlineNode): string;
  /** The node's view key when it already has one (never mints). */
  peek(n: OutlineNode): string | null;
  /** Node for a session id or an authored `<id:>`. */
  nodeOf(keyOrRef: string | null | undefined): OutlineNode | null;
  /** View key for a view key or a fixed reference; null when unknown. */
  resolve(keyOrRef: string | null | undefined): string | null;
  /** The node's written id, or its session key when the line has none. */
  refOf(key: string): string | null;
  /** Written id only, or null. */
  fixedOf(key: string): string | null;
  /** Written id when this node owns it, otherwise the session key. */
  publicId(key: string): string;
  /** Authored ids used on more than one line → every view key that carries it. */
  duplicates(): Map<string, string[]>;
  /** 0-based line from the last parse, or null. */
  lineOf(key: string): number | null;
  /** View key of the node on a 0-based line of the last parse, or null. */
  keyAtLine(line: number): string | null;
  /** View keys in document order. */
  order(): string[];
}

function rootsOf(tree: { nodes?: OutlineNode[] } | OutlineNode[] | null | undefined): OutlineNode[] {
  if (!tree) return [];
  if (Array.isArray(tree)) return tree;
  return tree.nodes || [];
}

function preorder(roots: OutlineNode[]): OutlineNode[] {
  const out: OutlineNode[] = [];
  const walk = (list: OutlineNode[] | undefined) => {
    for (const n of list || []) {
      if (!n) continue;
      out.push(n);
      walk(n.children);
    }
  };
  walk(roots);
  return out;
}

/**
 * 0.7.15: parse() gives every node a key so a lone tree can be used on its own, but that
 * key is only the node's preorder place in that one parse. It is never an identity: the
 * session index mints identities and carries them; a node it has not carried or minted
 * never keeps a key it got from parse. (Before 0.7.15 the index trusted that key, so a
 * line typed above a node took the node's key: two pills on one key, the wrong fold.)
 */
const PARSE_PLACE = new WeakSet<OutlineNode>();
/** Parser hook: `node.sessionKey` is its place in this parse, not an identity. */
export function markParsePlaceKey(node: OutlineNode): void {
  PARSE_PLACE.add(node);
}

/** Caption of a source line: no indent, no bullet. */
const lineCaption = (line: string): string => line.trim().replace(/^[-*+](?:\s+|$)/, '').trim();
const lineIndent = (line: string): number => line.length - line.trimStart().length;

/** How alike two edited lines are: shared caption prefix + suffix, +1 for the same indent. 0 = unrelated. */
function likeness(x: string, y: string): number {
  const cx = lineCaption(x);
  const cy = lineCaption(y);
  const n = Math.min(cx.length, cy.length);
  let pre = 0;
  while (pre < n && cx[pre] === cy[pre]) pre++;
  let suf = 0;
  while (suf < n - pre && cx[cx.length - 1 - suf] === cy[cy.length - 1 - suf]) suf++;
  if (!pre && !suf) return 0;
  return pre + suf + (lineIndent(x) === lineIndent(y) ? 1 : 0);
}

/** Longest common subsequence of equal lines: pairs [i, j] in order (indices into xs / ys). */
function equalRuns(xs: string[], ys: string[]): [number, number][] {
  const n = xs.length;
  const m = ys.length;
  if (!n || !m) return [];
  if (n * m > 4_000_000) {
    // Very large paste: pair lines that occur once on each side, in order.
    const count = (l: string[]) => { const c = new Map<string, number>(); for (const s of l) c.set(s, (c.get(s) ?? 0) + 1); return c; };
    const cx = count(xs);
    const cy = count(ys);
    const at = new Map<string, number>();
    ys.forEach((s, j) => { if (cy.get(s) === 1) at.set(s, j); });
    const out: [number, number][] = [];
    let last = -1;
    xs.forEach((s, i) => {
      const j = cx.get(s) === 1 ? at.get(s) : undefined;
      if (j !== undefined && j > last) { out.push([i, j]); last = j; }
    });
    return out;
  }
  const dp: Uint32Array[] = [];
  for (let i = 0; i <= n; i++) dp.push(new Uint32Array(m + 1));
  for (let i = n - 1; i >= 0; i--) {
    for (let j = m - 1; j >= 0; j--) {
      dp[i]![j] = xs[i] === ys[j] ? dp[i + 1]![j + 1]! + 1 : Math.max(dp[i + 1]![j]!, dp[i]![j + 1]!);
    }
  }
  const out: [number, number][] = [];
  let i = 0;
  let j = 0;
  while (i < n && j < m) {
    if (xs[i] === ys[j]) { out.push([i, j]); i++; j++; }
    else if (dp[i + 1]![j]! >= dp[i]![j + 1]!) i++;
    else j++;
  }
  return out;
}

/** Edited lines inside one gap, paired in order by likeness (no pair below 1). */
function pairEdited(xs: string[], ys: string[]): [number, number][] {
  const n = xs.length;
  const m = ys.length;
  if (!n || !m) return [];
  // One run of lines replaced by as many lines between unchanged neighbours: the same lines, edited.
  if (n === m) return xs.map((_, i) => [i, i] as [number, number]);
  const best: Float64Array[] = [];
  for (let i = 0; i <= n; i++) best.push(new Float64Array(m + 1));
  for (let i = n - 1; i >= 0; i--) {
    for (let j = m - 1; j >= 0; j--) {
      const w = likeness(xs[i]!, ys[j]!);
      best[i]![j] = Math.max(best[i + 1]![j]!, best[i]![j + 1]!, w > 0 ? w + best[i + 1]![j + 1]! : 0);
    }
  }
  const out: [number, number][] = [];
  let i = 0;
  let j = 0;
  while (i < n && j < m) {
    const w = likeness(xs[i]!, ys[j]!);
    if (w > 0 && best[i]![j] === w + best[i + 1]![j + 1]!) { out.push([i, j]); i++; j++; }
    else if (best[i + 1]![j]! >= best[i]![j + 1]!) i++;
    else j++;
  }
  return out;
}

/**
 * Old line → new line, by text alignment (never by index alone): the unchanged head and
 * tail, then the longest run of equal lines inside the edit, then lines that moved
 * (same text, not blank), then edited lines between those anchors, paired by likeness.
 * A line with no partner is new (it gets a fresh key) or gone (its key is dropped).
 */
export function alignLines(a: string[], b: string[]): Map<number, number> {
  const m = new Map<number, number>();
  let p = 0;
  while (p < a.length && p < b.length && a[p] === b[p]) p++;
  let s = 0;
  while (s < a.length - p && s < b.length - p && a[a.length - 1 - s] === b[b.length - 1 - s]) s++;
  for (let i = 0; i < p; i++) m.set(i, i);
  for (let i = 0; i < s; i++) m.set(a.length - 1 - i, b.length - 1 - i);
  const A = a.slice(p, a.length - s);
  const B = b.slice(p, b.length - s);
  if (!A.length || !B.length) return m;
  const pairs = equalRuns(A, B);
  const usedA = new Set(pairs.map(([i]) => i));
  const usedB = new Set(pairs.map(([, j]) => j));
  // Moved lines: same text elsewhere in the edit (Alt+Up / Alt+Down, cut and paste).
  const free = new Map<string, number[]>();
  A.forEach((line, i) => {
    if (usedA.has(i) || !lineCaption(line)) return;
    (free.get(line) ?? free.set(line, []).get(line)!).push(i);
  });
  const moved: [number, number][] = [];
  B.forEach((line, j) => {
    if (usedB.has(j)) return;
    const i = free.get(line)?.shift();
    if (i === undefined) return;
    moved.push([i, j]);
    usedA.add(i);
    usedB.add(j);
  });
  // Edited lines: within each gap between equal anchors, pair what is left.
  const anchors = [[-1, -1] as [number, number], ...pairs, [A.length, B.length] as [number, number]];
  const edited: [number, number][] = [];
  for (let k = 0; k + 1 < anchors.length; k++) {
    const [i0, j0] = anchors[k]!;
    const [i1, j1] = anchors[k + 1]!;
    const gi: number[] = [];
    const gj: number[] = [];
    for (let i = i0 + 1; i < i1; i++) if (!usedA.has(i)) gi.push(i);
    for (let j = j0 + 1; j < j1; j++) if (!usedB.has(j)) gj.push(j);
    for (const [x, y] of pairEdited(gi.map((i) => A[i]!), gj.map((j) => B[j]!))) edited.push([gi[x]!, gj[y]!]);
  }
  for (const [i, j] of [...pairs, ...moved, ...edited]) m.set(p + i, p + j);
  return m;
}

export function createSessionIndex(): SessionIndex {
  let seq = 0;
  const keyByNode = new WeakMap<OutlineNode, SessionKey>();
  let roots: OutlineNode[] | null = null;
  let nodeByKey = new Map<string, OutlineNode>();
  let keyByRef = new Map<string, string>();
  let dups = new Map<string, string[]>();
  let ordered: string[] = [];
  let keyByLine = new Map<number, string>();
  /** Last source line seen for a view key. A lineless tree (fold clone) does not clear it. */
  let lineByKey = new Map<string, number>();

  const mint = (): SessionKey => makeSessionKey(++seq);

  const claim = (id: SessionKey): void => {
    if (!id.startsWith(SESSION_PREFIX)) return;
    const n = Number(id.slice(SESSION_PREFIX.length));
    if (Number.isFinite(n) && n > seq) seq = n;
  };

  /** Session key `k` now names `n` (and only `n`). */
  const bind = (n: OutlineNode, k: SessionKey): void => {
    keyByNode.set(n, k);
    nodeByKey.set(k, n);
    n.sessionKey = k;
    PARSE_PLACE.delete(n);
  };

  /**
   * A key `n` brought with it that the index may keep: written by an index (a fold clone,
   * a host copy), not a parse place, not `__sid-0`, and not another node's key.
   */
  const ownKey = (n: OutlineNode): SessionKey | null => {
    const k = n.sessionKey;
    if (!k || PARSE_PLACE.has(n) || k === makeSessionKey(0)) return null;
    const holder = nodeByKey.get(k);
    return holder && holder !== n ? null : k;
  };

  const keyOf = (n: OutlineNode): string => {
    let k = keyByNode.get(n);
    if (!k) {
      const own = ownKey(n);
      if (own) claim(own);
      k = own ?? mint();
      bind(n, k);
    }
    return k;
  };

  /**
   * Re-read maps from the current tree. Nodes that already have a key are bound first,
   * so a node seen for the first time can never take a key that belongs to another
   * node later in the tree (document order does not decide identity).
   */
  const rebuild = (): void => {
    nodeByKey = new Map();
    keyByRef = new Map();
    dups = new Map();
    ordered = [];
    keyByLine = new Map();
    const all = preorder(roots || []);
    for (const n of all) {
      const carried = keyByNode.get(n);
      if (!carried) continue;
      claim(carried);
      if (nodeByKey.has(carried)) keyByNode.delete(n); // one node object per key
      else nodeByKey.set(carried, n);
    }
    for (const n of all) {
      if (keyByNode.has(n)) continue;
      const own = ownKey(n);
      if (own) { claim(own); bind(n, own); }
    }
    for (const n of all) {
      const k = keyOf(n);
      ordered.push(k);
      const line = parsedLineOf(n);
      if (line !== null) lineByKey.set(k, line);
      const known = line !== null ? line : lineByKey.get(k);
      if (known !== undefined) keyByLine.set(known, k);
      if (!n.writtenId) continue;
      const first = keyByRef.get(n.writtenId);
      if (first === undefined) keyByRef.set(n.writtenId, k);
      else if (first !== k) {
        const list = dups.get(n.writtenId) ?? [first];
        list.push(k);
        dups.set(n.writtenId, list);
      }
    }
    for (const k of [...lineByKey.keys()]) if (!nodeByKey.has(k)) lineByKey.delete(k);
  };

  /** A new tree replaced `prev`: carry view keys over to the new node objects. */
  const carry = (prev: OutlineNode[], next: OutlineNode[]): void => {
    const oldNodes = preorder(prev);
    const newNodes = preorder(next).filter((n) => !keyByNode.has(n));
    if (!newNodes.length) return;
    const taken = new Set<string>();
    for (const n of preorder(next)) {
      const k = keyByNode.get(n);
      if (k) taken.add(k);
    }
    const adopt = (n: OutlineNode, k: string | undefined): boolean => {
      if (!k || taken.has(k) || keyByNode.has(n)) return false;
      const sk = k as SessionKey;
      keyByNode.set(n, sk);
      n.sessionKey = sk;
      PARSE_PLACE.delete(n);
      taken.add(k);
      return true;
    };
    // (1) Written ids. The carried key is written onto sessionKey only.
    const oldByFixed = new Map<string, string>();
    for (const o of oldNodes) {
      if (o.writtenId && !oldByFixed.has(o.writtenId)) oldByFixed.set(o.writtenId, keyByNode.get(o)!);
    }
    const seenFixed = new Set<string>();
    for (const n of newNodes) {
      if (!n.writtenId || seenFixed.has(n.writtenId)) continue;
      seenFixed.add(n.writtenId);
      adopt(n, oldByFixed.get(n.writtenId));
    }
    // (2) Text alignment between the two parses (unchanged, moved and edited lines).
    const a = parsedLinesOf(prev);
    const b = parsedLinesOf(next);
    if (a && b) {
      const map = alignLines(a, b);
      const oldAt = new Map<number, string>();
      for (const o of oldNodes) {
        const l = parsedLineOf(o);
        if (l !== null && keyByNode.has(o)) oldAt.set(l, keyByNode.get(o)!);
      }
      const newLineToOld = new Map<number, number>();
      for (const [ol, nl] of map) newLineToOld.set(nl, ol);
      for (const n of newNodes) {
        const l = parsedLineOf(n);
        if (l === null) continue;
        const ol = newLineToOld.get(l);
        if (ol !== undefined) adopt(n, oldAt.get(ol));
      }
    }
    // (3) Caption + depth, in order: only for trees with no line information (fold
    // clones, composed docs). With lines, a node the alignment left unpaired is new.
    if (a && b) return;
    const pool = new Map<string, string[]>();
    for (const o of oldNodes) {
      const k = keyByNode.get(o);
      if (!k || taken.has(k)) continue;
      const sig = `${o.depth}\u0000${o.title}`;
      (pool.get(sig) ?? pool.set(sig, []).get(sig)!).push(k);
    }
    for (const n of newNodes) {
      if (keyByNode.has(n)) continue;
      const list = pool.get(`${n.depth}\u0000${n.title}`);
      while (list?.length && !adopt(n, list.shift())) { /* next */ }
    }
  };

  const sync: SessionIndex['sync'] = (tree) => {
    const next = rootsOf(tree);
    if (next !== roots) {
      if (roots) carry(roots, next);
      roots = next;
      rebuild();
    }
  };

  const resolve = (ref: string | null | undefined): string | null => {
    if (!ref) return null;
    const hit = (): string | null => {
      if (nodeByKey.has(ref)) return ref;
      const k = keyByRef.get(ref);
      if (k && nodeByKey.get(k)?.writtenId === ref) return k;
      return null;
    };
    const k = hit();
    if (k) return k;
    // A scoped id (`region:local`) is never in the main tree: no re-walk for it.
    if (ref.includes(':')) return null;
    if (roots) rebuild();
    return hit();
  };

  return {
    sync,
    keyOf,
    peek: (n) => keyByNode.get(n) ?? null,
    resolve,
    nodeOf: (ref) => {
      const k = resolve(ref);
      return k ? nodeByKey.get(k) ?? null : null;
    },
    refOf: (key) => {
      const n = nodeByKey.get(key) ?? (resolve(key) ? nodeByKey.get(resolve(key)!) : undefined);
      return n?.writtenId ?? n?.sessionKey ?? null;
    },
    fixedOf: (key) => {
      const n = nodeByKey.get(key);
      return n?.writtenId ?? null;
    },
    publicId: (key) => {
      const k = resolve(key);
      const n = k ? nodeByKey.get(k) : undefined;
      // A later duplicate of a written id is not that id's owner: it stays a session key.
      return n?.writtenId && keyByRef.get(n.writtenId) === k ? n.writtenId : (k ?? key);
    },
    duplicates: () => { rebuild(); return new Map(dups); },
    lineOf: (key) => {
      if (!nodeByKey.has(key)) return null;
      const live = parsedLineOf(nodeByKey.get(key)!);
      if (live !== null) return live;
      return lineByKey.get(key) ?? null;
    },
    keyAtLine: (line) => { rebuild(); return keyByLine.get(line) ?? null; },
    order: () => { rebuild(); return [...ordered]; },
  };
}

type NodesRecord<V> = Record<string, V>;
const SESSION_STORE = new WeakMap<object, Map<string, unknown>>();
const VIEW_CACHE = new WeakMap<object, { idx: SessionIndex; proxy: object }>();

/**
 * View of a host layout keyed by view keys (0.6.6). Reads and writes by view key
 * land on the host's `nodes` under the node's written id, so a
 * saved sidecar, resume nudges and host code keep their ids. A node with no fixed
 * reference keeps its entry in a session-only store (never written into the host
 * object, so `__sid-` cannot reach a saved layout). Keys the index does not know
 * (secure-zone scoped ids, stale entries) pass through unchanged.
 */
export function viewLayout<L extends { nodes?: NodesRecord<V> }, V = unknown>(layout: L, idx: SessionIndex): L {
  if (!layout || typeof layout !== 'object') return layout;
  const hit = VIEW_CACHE.get(layout);
  if (hit && hit.idx === idx) return hit.proxy as L;
  const session = (): Map<string, unknown> => {
    let m = SESSION_STORE.get(layout);
    if (!m) SESSION_STORE.set(layout, (m = new Map()));
    return m;
  };
  const canon = (k: string): { raw?: string; sk?: string } => {
    const key = idx.resolve(k);
    if (!key) return { raw: k };
    const ref = idx.publicId(key);
    return ref !== key ? { raw: ref, sk: key } : { sk: key };
  };
  const nodesCache = new WeakMap<object, object>();
  const wrapNodes = (raw: NodesRecord<V>): NodesRecord<V> => {
    const cached = nodesCache.get(raw);
    if (cached) return cached as NodesRecord<V>;
    const get = (k: string): V | undefined => {
      const c = canon(k);
      if (c.raw !== undefined) {
        let v = raw[c.raw];
        if (v === undefined && c.sk && session().has(c.sk)) {
          // The node has a fixed reference now (minted id): move its entry to the host.
          v = session().get(c.sk) as V;
          raw[c.raw] = v;
          session().delete(c.sk);
        }
        return v;
      }
      return session().get(c.sk!) as V | undefined;
    };
    const proxy = new Proxy(raw, {
      get: (t, k) => (typeof k === 'string' ? get(k) : Reflect.get(t, k)),
      set: (t, k, v) => {
        if (typeof k !== 'string') return Reflect.set(t, k, v);
        const c = canon(k);
        if (c.raw !== undefined) {
          raw[c.raw] = v;
          if (c.sk) session().delete(c.sk);
        } else session().set(c.sk!, v);
        return true;
      },
      deleteProperty: (t, k) => {
        if (typeof k !== 'string') return Reflect.deleteProperty(t, k);
        const c = canon(k);
        if (c.raw !== undefined) delete raw[c.raw];
        if (c.sk) session().delete(c.sk);
        return true;
      },
      has: (t, k) => (typeof k === 'string' ? get(k) !== undefined : Reflect.has(t, k)),
      ownKeys: () => {
        const out: string[] = [];
        const seen = new Set<string>();
        for (const k of Object.keys(raw)) {
          const key = idx.resolve(k) ?? k;
          if (!seen.has(key)) { seen.add(key); out.push(key); }
        }
        for (const k of session().keys()) {
          if (!seen.has(k) && idx.nodeOf(k)) { seen.add(k); out.push(k); }
        }
        return out;
      },
      getOwnPropertyDescriptor: (_t, k) => {
        if (typeof k !== 'string') return undefined;
        const v = get(k);
        return v === undefined ? undefined : { value: v, writable: true, enumerable: true, configurable: true };
      },
    });
    nodesCache.set(raw, proxy);
    return proxy as NodesRecord<V>;
  };
  const proxy = new Proxy(layout, {
    get: (t, k) => {
      if (k === 'nodes') {
        const raw = t.nodes;
        return raw && typeof raw === 'object' ? wrapNodes(raw) : raw;
      }
      return Reflect.get(t, k);
    },
    set: (t, k, v) => {
      if (k !== 'nodes' || !v || typeof v !== 'object') return Reflect.set(t, k, v);
      // Whole-map replace (auto-pack): split into host refs and session entries.
      const next: NodesRecord<V> = {};
      session().clear();
      for (const [key, val] of Object.entries(v as NodesRecord<V>)) {
        const c = canon(key);
        if (c.raw !== undefined) next[c.raw] = val;
        else session().set(c.sk!, val);
      }
      t.nodes = next;
      return true;
    },
  });
  VIEW_CACHE.set(layout, { idx, proxy });
  return proxy;
}
