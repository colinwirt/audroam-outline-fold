/**
 * Task checkbox helpers — toggle state, strip markers, action fire policy.
 */
import type { SessionKey } from './ids.js';
import { carryTrailer } from './trailingBlocks.js';
import type { OutlineFoldDoc, OutlineNode, TaskState } from './types.js';

function cloneDoc(doc: OutlineFoldDoc): OutlineFoldDoc {
  return {
    frontmatter: doc.frontmatter ? { ...doc.frontmatter } : undefined,
    nodes: structuredClone(doc.nodes),
    ...(doc.keys ? { keys: doc.keys } : {}),
    ...(doc.keyring ? { keyring: doc.keyring } : {}),
    ...(doc.assets ? { assets: doc.assets } : {}),
    ...(doc.sealedOrphans ? { sealedOrphans: { ...doc.sealedOrphans } } : {}),
    ...carryTrailer(doc),
  };
}

function findMutable(nodes: OutlineNode[], key: SessionKey): OutlineNode | null {
  for (const n of nodes) {
    if (n.sessionKey === key) return n;
    if (n.children?.length) {
      const hit = findMutable(n.children, key);
      if (hit) return hit;
    }
  }
  return null;
}

/**
 * Next state when clicking the task control: open → pending → done → open.
 * A moved `[>]` task is set by writing the marker; a click on it reopens it.
 */
export function nextTaskState(from: TaskState): TaskState {
  if (from === 'moved') return 'open';
  if (from === 'open') return 'pending';
  if (from === 'pending') return 'done';
  return 'open';
}

/**
 * Next Map `t` cycle step.
 * `includeNone` is true only when the node had no checkbox at focus-in:
 * none → open → pending → done → none. Otherwise the loop stays on
 * checkbox states (and a missing box becomes open).
 */
export function nextTaskCycle(
  from: TaskState | null,
  includeNone: boolean,
): TaskState | null {
  if (includeNone) {
    if (from === null) return 'open';
    if (from === 'open') return 'pending';
    if (from === 'pending') return 'done';
    return null;
  }
  if (from === null) return 'open';
  return nextTaskState(from);
}

/**
 * Pure toggle of `node.task`. No-op if node missing or has no task.
 * Returns `{ doc, from, to, node }` or null.
 */
export function toggleTask(
  doc: OutlineFoldDoc,
  id: SessionKey,
): {
  doc: OutlineFoldDoc;
  from: TaskState;
  to: TaskState;
  node: OutlineNode;
} | null {
  const next = cloneDoc(doc);
  const node = findMutable(next.nodes, id);
  if (!node?.task) return null;
  const from = node.task;
  const to = nextTaskState(from);
  node.task = to;
  delete node.movedTo;
  return { doc: next, from, to, node };
}

/**
 * Set `node.task` to `to`, or remove the checkbox when `to` is null.
 * No-op (null) if the node is missing or already in that state.
 */
export function setTask(
  doc: OutlineFoldDoc,
  id: SessionKey,
  to: TaskState | null,
): {
  doc: OutlineFoldDoc;
  from: TaskState | null;
  to: TaskState | null;
  node: OutlineNode;
} | null {
  const next = cloneDoc(doc);
  const node = findMutable(next.nodes, id);
  if (!node) return null;
  const from = node.task ?? null;
  if (from === to) return null;
  if (to === null) delete node.task;
  else node.task = to;
  if (to !== 'moved') delete node.movedTo;
  return { doc: next, from, to, node };
}

/**
 * Whether an action should fire for this transition.
 * v1: open|pending → done only; never on uncheck; never caption https auto-bind.
 */
export function shouldFireAction(from: TaskState, to: TaskState): boolean {
  return to === 'done' && from !== 'done';
}

const STATE_MARK: Record<TaskState, string> = { open: ' ', pending: '-', done: 'x', moved: '>' };
/**
 * `[ ]`, `[]`, `[-]`, `[x]` / `[X]` at the start of a line. A list bullet is optional.
 * The inside may be empty. A space after the box is required, the same rule as parse.
 */
const TASK_MARK = /^(\s*(?:[-*+]\s+)?)\[(?:([ xX-]*)|(>\s*[^\]\s]*\s*))\](?=\s)/;

function stateOfInner(inner: string): TaskState | null {
  if (inner === 'x' || inner === 'X') return 'done';
  if (inner === '-') return 'pending';
  if (inner.trim() === '') return 'open';
  return null;
}

export interface TaskProgress {
  total: number;
  open: number;
  pending: number;
  done: number;
  /** `[>]` moved tasks, also counted in `closed`. */
  moved: number;
  /** Done plus moved. */
  closed: number;
}

/** Task counts over a list of nodes and their descendants. Moved `[>]` counts as closed. */
export function taskProgress(nodes: readonly OutlineNode[]): TaskProgress {
  const p: TaskProgress = { total: 0, open: 0, pending: 0, done: 0, moved: 0, closed: 0 };
  const walk = (list: readonly OutlineNode[]) => {
    for (const n of list) {
      if (n.task) {
        p.total += 1;
        p[n.task] += 1;
        if (n.task === 'done' || n.task === 'moved') p.closed += 1;
      }
      if (n.children?.length) walk(n.children);
    }
  };
  walk(nodes);
  return p;
}

/**
 * Progress badge for a parent whose descendants include tasks: `4/6`, or
 * `4/6 · 2 moved` when some are moved. Empty when there are no descendant tasks.
 */
export function taskProgressLabel(node: OutlineNode): string {
  if (!node.children?.length) return '';
  const p = taskProgress(node.children);
  if (!p.total) return '';
  const base = `${p.closed}/${p.total}`;
  return p.moved > 0 ? `${base} · ${p.moved} moved` : base;
}

/** The `[ ]` span on a line, or null when the line is not a task. */
export function taskMarkAt(line: string): { from: number; to: number; state: TaskState } | null {
  const m = TASK_MARK.exec(line);
  if (!m) return null;
  const state: TaskState | null = m[3] !== undefined ? 'moved' : stateOfInner(m[2]!);
  if (!state) return null;
  const from = m[1]!.length;
  const inner = m[3] ?? m[2]!;
  return { from, to: from + 2 + inner.length, state };
}

/** Replace the bracket contents with the next mark. Null when the line is not a task. */
export function editTaskMarker(line: string): { line: string; from: TaskState; to: TaskState; innerFrom: number; innerTo: number; mark: string } | null {
  const hit = taskMarkAt(line);
  if (!hit) return null;
  const to = nextTaskState(hit.state);
  const mark = STATE_MARK[to];
  const innerFrom = hit.from + 1;
  const innerTo = hit.to - 1;
  return {
    line: line.slice(0, innerFrom) + mark + line.slice(innerTo),
    from: hit.state,
    to,
    innerFrom,
    innerTo,
    mark,
  };
}

/** A line parse turns into a node: non-blank, and not an empty non-list line. */
function isNodeLine(line: string): boolean {
  if (!line.trim()) return false;
  const trimmedStart = line.trimStart();
  // A lone bullet is a blank list item (same rule as parse).
  if (/^[-*+]\s*$/.test(trimmedStart)) return true;
  const content = trimmedStart.replace(/^[-*+]\s+/, '');
  if (!content.trim() && !/^[-*+]\s+$/.test(trimmedStart)) return false;
  return true;
}

function skipFrontmatter(text: string): number {
  const m = /^---\r?\n[\s\S]*?\r?\n---\r?\n?/.exec(text);
  return m ? m[0].length : 0;
}

/**
 * 0.4.15: cycle the `[ ]` / `[-]` / `[x]` marker on the outline line tagged `<id:id>` (or `<a:id>`), as a text
 * edit. Only the marker changes: no re-serialise, so a toggle can never trip the sealed-save
 * guard on unrelated lines. `[]` is open. Null when the line or marker is not found.
 */
export function toggleTaskLine(text: string, id: string): { text: string; from: TaskState; to: TaskState } | null {
  const tag = `<(?:id|a):${id.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}>`;
  let at = 0;
  while (at <= text.length) {
    const nl = text.indexOf('\n', at);
    const end = nl < 0 ? text.length : nl;
    const line = text.slice(at, end);
    if (/^--- /.test(line)) return null; // payloads / keyring / layout blocks
    if (new RegExp(`(^|\\s)${tag}(\\s|$)`).test(line)) {
      const edited = editTaskMarker(line);
      if (!edited) return null;
      return { text: text.slice(0, at) + edited.line + text.slice(end), from: edited.from, to: edited.to };
    }
    if (nl < 0) break;
    at = nl + 1;
  }
  return null;
}

/**
 * Same one-line edit at the ordinal-th outline node. Used when the id is a session id that
 * was never written on the line. The ordinal is the node's place in the current parse, so a
 * line inserted above moves it. Null when that line is not a task.
 */
export function toggleTaskAtLine(text: string, ordinal: number): { text: string; from: TaskState; to: TaskState } | null {
  if (ordinal < 0) return null;
  let at = skipFrontmatter(text);
  let seen = 0;
  while (at <= text.length) {
    const nl = text.indexOf('\n', at);
    const end = nl < 0 ? text.length : nl;
    let line = text.slice(at, end);
    const cr = line.endsWith('\r');
    if (cr) line = line.slice(0, -1);
    if (/^---(\s|$)/.test(line)) return null;
    if (isNodeLine(line)) {
      if (seen === ordinal) {
        const edited = editTaskMarker(line);
        if (!edited) return null;
        const next = edited.line + (cr ? '\r' : '');
        return { text: text.slice(0, at) + next + text.slice(end), from: edited.from, to: edited.to };
      }
      seen += 1;
    }
    if (nl < 0) break;
    at = nl + 1;
  }
  return null;
}

/** Insert, replace, or remove the leading task mark on a line. Null when unchanged or impossible. */
export function setTaskMark(
  line: string,
  to: TaskState | null,
): { line: string; from: TaskState | null; to: TaskState | null } | null {
  const hit = taskMarkAt(line);
  const from = hit?.state ?? null;
  if (from === to) return null;
  if (to === null) {
    if (!hit) return null;
    let end = hit.to;
    if (line[end] === ' ' || line[end] === '\t') end += 1;
    return { line: line.slice(0, hit.from) + line.slice(end), from, to };
  }
  if (!hit) {
    const m = /^(\s*(?:[-*+]\s+)?)/.exec(line);
    const prefix = m?.[1] ?? '';
    const mark = `[${STATE_MARK[to]}] `;
    return { line: prefix + mark + line.slice(prefix.length), from: null, to };
  }
  const mark = STATE_MARK[to];
  const innerFrom = hit.from + 1;
  const innerTo = hit.to - 1;
  return { line: line.slice(0, innerFrom) + mark + line.slice(innerTo), from, to };
}

function applyMarkOnNodeLine(
  text: string,
  at: number,
  end: number,
  line: string,
  to: TaskState | null,
  cr = false,
): { text: string; from: TaskState | null; to: TaskState | null } | null {
  const edited = setTaskMark(line, to);
  if (!edited) return null;
  const next = edited.line + (cr ? '\r' : '');
  return { text: text.slice(0, at) + next + text.slice(end), from: edited.from, to: edited.to };
}

/** Set or remove the `[ ]` marker on the outline line tagged `<id:id>` (or `<a:id>`). */
export function setTaskLine(
  text: string,
  id: string,
  to: TaskState | null,
): { text: string; from: TaskState | null; to: TaskState | null } | null {
  const tag = `<(?:id|a):${id.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}>`;
  let at = 0;
  while (at <= text.length) {
    const nl = text.indexOf('\n', at);
    const end = nl < 0 ? text.length : nl;
    const line = text.slice(at, end);
    if (/^--- /.test(line)) return null;
    if (new RegExp(`(^|\\s)${tag}(\\s|$)`).test(line)) {
      return applyMarkOnNodeLine(text, at, end, line, to);
    }
    if (nl < 0) break;
    at = nl + 1;
  }
  return null;
}

/** Same one-line set/remove at the ordinal-th outline node. */
export function setTaskAtLine(
  text: string,
  ordinal: number,
  to: TaskState | null,
): { text: string; from: TaskState | null; to: TaskState | null } | null {
  if (ordinal < 0) return null;
  let at = skipFrontmatter(text);
  let seen = 0;
  while (at <= text.length) {
    const nl = text.indexOf('\n', at);
    const end = nl < 0 ? text.length : nl;
    let line = text.slice(at, end);
    const cr = line.endsWith('\r');
    if (cr) line = line.slice(0, -1);
    if (/^---(\s|$)/.test(line)) return null;
    if (isNodeLine(line)) {
      if (seen === ordinal) return applyMarkOnNodeLine(text, at, end, line, to, cr);
      seen += 1;
    }
    if (nl < 0) break;
    at = nl + 1;
  }
  return null;
}

