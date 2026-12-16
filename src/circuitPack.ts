/**
 * Place the pin boards of one circuit.
 *
 * East and west decide which board is to the right. North and south decide
 * which board is below. The leaving pin wins when the two ends disagree.
 * A board with no wire shares the first column, in outline order. Two boards
 * that land on the same cell stack, later in the outline below.
 */

export type CircuitSide = 'n' | 'e' | 's' | 'w' | 'grid';

export interface CircuitBoard {
  id: string;
  /** Outline order. Lower comes first. */
  order: number;
  w: number;
  h: number;
  bandTop: number;
  bandBottom: number;
}

export interface CircuitLink {
  /** Board whose pin the wire leaves by. */
  a: string;
  /** The other board on that wire. */
  b: string;
  sideA: CircuitSide;
  sideB: CircuitSide;
}

export interface CircuitPlace {
  id: string;
  /** Left edge of the pill. */
  x: number;
  /** Top edge of the pill. Bands sit outside this. */
  y: number;
  w: number;
  h: number;
  col: number;
  row: number;
}

export interface PackedCircuit {
  places: CircuitPlace[];
  top: number;
  bottom: number;
  left: number;
  right: number;
}

type Rel = 'right' | 'left' | 'below' | 'above';

function relation(sideA: CircuitSide, sideB: CircuitSide): Rel | null {
  const fromA: Rel | null =
    sideA === 'e' ? 'right' : sideA === 'w' ? 'left' : sideA === 's' ? 'below' : sideA === 'n' ? 'above' : null;
  const fromB: Rel | null =
    sideB === 'w' ? 'right' : sideB === 'e' ? 'left' : sideB === 'n' ? 'below' : sideB === 's' ? 'above' : null;
  if (fromA && fromB && fromA !== fromB) return fromA;
  return fromA ?? fromB;
}

function reaches(edges: Map<string, string[]>, from: string, goal: string): boolean {
  const seen = new Set<string>();
  const stack = [from];
  while (stack.length) {
    const n = stack.pop()!;
    if (n === goal) return true;
    if (seen.has(n)) continue;
    seen.add(n);
    for (const m of edges.get(n) ?? []) stack.push(m);
  }
  return false;
}

function addEdge(edges: Map<string, string[]>, from: string, to: string): void {
  if (from === to || reaches(edges, to, from)) return;
  const list = edges.get(from) ?? [];
  if (!list.includes(to)) list.push(to);
  edges.set(from, list);
}

function rankOf(ids: string[], edges: Map<string, string[]>): Map<string, number> {
  const rank = new Map<string, number>();
  for (const id of ids) rank.set(id, 0);
  for (let pass = 0; pass < ids.length; pass++) {
    for (const [from, tos] of edges) {
      for (const to of tos) {
        const next = (rank.get(from) ?? 0) + 1;
        if (next > (rank.get(to) ?? 0)) rank.set(to, next);
      }
    }
  }
  const used = [...new Set(rank.values())].sort((a, b) => a - b);
  const compact = new Map(used.map((v, i) => [v, i]));
  for (const [id, v] of rank) rank.set(id, compact.get(v)!);
  return rank;
}

export function packCircuit(
  boards: readonly CircuitBoard[],
  links: readonly CircuitLink[],
  opts: { gapX: number; gapY: number; originX: number; originY: number },
): PackedCircuit {
  const byId = new Map(boards.map((b) => [b.id, b]));
  const ids = boards.map((b) => b.id);
  const colEdges = new Map<string, string[]>();
  const rowEdges = new Map<string, string[]>();
  for (const link of links) {
    if (!byId.has(link.a) || !byId.has(link.b)) continue;
    const rel = relation(link.sideA, link.sideB);
    if (rel === 'right') addEdge(colEdges, link.a, link.b);
    else if (rel === 'left') addEdge(colEdges, link.b, link.a);
    else if (rel === 'below') addEdge(rowEdges, link.a, link.b);
    else if (rel === 'above') addEdge(rowEdges, link.b, link.a);
  }
  const col = rankOf(ids, colEdges);
  const ordered = [...boards].sort((a, b) => a.order - b.order);
  const columns = new Map<number, CircuitBoard[]>();
  for (const b of ordered) {
    const c = col.get(b.id) ?? 0;
    const list = columns.get(c) ?? [];
    list.push(b);
    columns.set(c, list);
  }
  for (const list of columns.values()) {
    for (let i = 0; i < list.length - 1; i++) addEdge(rowEdges, list[i]!.id, list[i + 1]!.id);
  }
  const row = rankOf(ids, rowEdges);

  let cols = 0;
  let rows = 0;
  for (const id of ids) {
    cols = Math.max(cols, (col.get(id) ?? 0) + 1);
    rows = Math.max(rows, (row.get(id) ?? 0) + 1);
  }
  const colW = Array.from({ length: cols }, () => 0);
  const rowH = Array.from({ length: rows }, () => 0);
  for (const b of boards) {
    const c = col.get(b.id) ?? 0;
    const r = row.get(b.id) ?? 0;
    colW[c] = Math.max(colW[c]!, b.w);
    rowH[r] = Math.max(rowH[r]!, b.bandTop + b.h + b.bandBottom);
  }
  const colX: number[] = [];
  let x = opts.originX;
  for (let c = 0; c < cols; c++) {
    colX.push(x);
    x += colW[c]! + (c + 1 < cols ? opts.gapX : 0);
  }
  const rowY: number[] = [];
  let y = opts.originY;
  for (let r = 0; r < rows; r++) {
    rowY.push(y);
    y += rowH[r]! + (r + 1 < rows ? opts.gapY : 0);
  }
  const places: CircuitPlace[] = boards.map((b) => {
    const c = col.get(b.id) ?? 0;
    const r = row.get(b.id) ?? 0;
    return { id: b.id, x: colX[c]!, y: rowY[r]! + b.bandTop, w: b.w, h: b.h, col: c, row: r };
  });
  const top = places.length ? Math.min(...places.map((p) => p.y - byId.get(p.id)!.bandTop)) : opts.originY;
  const bottom = places.length ? Math.max(...places.map((p) => p.y + p.h + byId.get(p.id)!.bandBottom)) : opts.originY;
  const left = places.length ? Math.min(...places.map((p) => p.x)) : opts.originX;
  const right = places.length ? Math.max(...places.map((p) => p.x + p.w)) : opts.originX;
  return { places, top, bottom, left, right };
}
