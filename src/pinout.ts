import type { OutlineFoldDoc, OutlineNode } from './types.js';
import type { TagDiagnostic, TagPlugin } from './tagPlugins.js';
import { readDataFields, type DataFields } from './dataBlock.js';
import { removePinAnchor, retargetPinAnchor } from './netEdits.js';
import { wireStroke } from './pinWires.js';
import { indexCircuitRegions, invalidateCircuitRegions, sliceCircuitRegions } from './circuitRegion.js';

/**
 * `<p:…>` pinout tag. Grammar:
 *
 *   <p: item ("," item)* >
 *   item  := (role "=")? pins ("@" place)?
 *   pins  := pin (".." pin)?        p1..4, p1..p4, gnd1
 *   place := edge | cell
 *   edge  := n | e | s | w | ne | nw | se | sw
 *   cell  := column row             A1, c3, AA12
 *
 * A range expands to single pins in source order. An item with no role uses each
 * pin's name as its role. Pin names take letters, digits, `_` and `-`: the dot
 * joins a pin to its owner's anchor (`3bus1.p1`). A lone `-` is a blank cell in a
 * grid. `-@e` (also n, s, w, and the corners) is an empty square on that edge.
 * A plain `-` in edge/face layout is an empty east-face square at its list position.
 *
 * An edge places a pin on a side of a box and is ignored in a grid. A cell names a
 * grid slot, columns as letters (A, B, … Z, AA …) and rows as numbers from 1, as a
 * stripboard is marked. A range with a cell fills consecutive slots along the row from
 * that slot and wraps to the next row. Pins with a cell are placed first; the others
 * take the free slots in reading order.
 */

export type PinEdge = 'n' | 'e' | 's' | 'w' | 'ne' | 'nw' | 'se' | 'sw';
export type PinSide = 'n' | 'e' | 's' | 'w';

export interface PinSpec {
  name: string;
  role: string;
  /** The `@edge` written on the item, if any. */
  edge?: PinEdge;
  /** The `@A2` slot written on the item, if any: the first slot of its range. */
  cell?: GridCell;
  /** Position of the pin within its range, counted from the slot written on the item. */
  cellStep?: number;
  /** Index of the item the pin came from. */
  item: number;
  /** A `-` placeholder. In a grid it takes a cell. On a face it is an empty square. It is not a pin. */
  blank?: true;
}

/** A grid slot, counted from 1: column 1 is A and row 1 is the top row. */
export interface GridCell {
  col: number;
  row: number;
  /** `A2_` names the underside of A2. */
  face?: 'top' | 'bottom';
}

export interface PinoutModel {
  pins: PinSpec[];
}

const PIN_NAME = /^[A-Za-z0-9][A-Za-z0-9_-]*$/;

/** True when `name` is a valid pin name for `<p:>`. */
export function isValidPinName(name: string): boolean {
  return PIN_NAME.test(name.trim());
}
const EDGES: ReadonlySet<string> = new Set(['n', 'e', 's', 'w', 'ne', 'nw', 'se', 'sw']);
/** Longest range one item may expand to. */
export const MAX_PIN_RANGE = 256;

const CELL_ADDRESS = /^([A-Za-z]{1,3})([1-9]\d{0,2})(_)?$/;

/** Column letters for a 1-based column: A…Z, then AA…. */
export function columnLetters(col: number): string {
  let out = '';
  for (let n = col; n > 0; n = Math.floor((n - 1) / 26)) out = String.fromCharCode(65 + ((n - 1) % 26)) + out;
  return out;
}

/** The address of a slot, such as `B3`. */
export function cellAddress(cell: GridCell): string {
  return columnLetters(cell.col) + cell.row;
}

/** Read an address such as `b3` or `AA12`. Edges (`ne`) have no row, so they never match. */
export function parseCellAddress(text: string): GridCell | null {
  const m = CELL_ADDRESS.exec(text.trim());
  if (!m) return null;
  let col = 0;
  for (const ch of m[1]!.toUpperCase()) col = col * 26 + ch.charCodeAt(0) - 64;
  return { col, row: Number(m[2]), ...(m[3] ? { face: 'bottom' as const } : {}) };
}

const warn = (code: string, message: string): TagDiagnostic => ({ severity: 'warning', code, message });

function expandRange(from: string, to: string, out: string[], diags: TagDiagnostic[]): void {
  const a = /^(.*?)(\d+)$/.exec(from);
  const b = /^(.*?)(\d+)$/.exec(to);
  if (!a || !b || (b[1] !== '' && b[1] !== a[1]) || !PIN_NAME.test(from) || !PIN_NAME.test(to)) {
    diags.push(warn('bad-range', `"${from}..${to}" is not a range like p1..4 or p1..p4`));
    return;
  }
  const start = Number(a[2]);
  const end = Number(b[2]);
  const count = Math.abs(end - start) + 1;
  if (count > MAX_PIN_RANGE) {
    diags.push(warn('range-too-long', `"${from}..${to}" has ${count} pins (most is ${MAX_PIN_RANGE})`));
    return;
  }
  const step = end >= start ? 1 : -1;
  const width = a[2]!.length > 1 && a[2]!.startsWith('0') ? a[2]!.length : 0;
  for (let i = start; ; i += step) {
    out.push(a[1]! + String(i).padStart(width, '0'));
    if (i === end) break;
  }
}

export function parsePinout(body: string): { model: PinoutModel; diagnostics: TagDiagnostic[] } {
  const diagnostics: TagDiagnostic[] = [];
  const pins: PinSpec[] = [];
  const seen = new Set<string>();
  if (!body.trim()) {
    diagnostics.push(warn('no-pins', 'the tag lists no pins'));
    return { model: { pins }, diagnostics };
  }
  body.split(',').forEach((raw, item) => {
    let text = raw.trim();
    if (!text) {
      diagnostics.push(warn('empty-item', `item ${item + 1} is empty`));
      return;
    }
    let edge: PinEdge | undefined;
    let cell: GridCell | undefined;
    let placeOk = true;
    const at = text.lastIndexOf('@');
    if (at >= 0) {
      const e = text.slice(at + 1).trim().toLowerCase();
      text = text.slice(0, at).trim();
      if (EDGES.has(e)) edge = e as PinEdge;
      else {
        cell = parseCellAddress(e) ?? undefined;
        if (!cell) {
          placeOk = false;
          diagnostics.push(warn('bad-edge', `"@${e}" is not an edge (n, e, s, w, ne, nw, se, sw) or a cell like A2`));
        }
      }
    }
    let role: string | undefined;
    const eq = text.indexOf('=');
    if (eq >= 0) {
      role = text.slice(0, eq).trim();
      text = text.slice(eq + 1).trim();
      if (!role) diagnostics.push(warn('empty-role', `item ${item + 1} has "=" with no role`));
    }
    if (text === '-' && !role) {
      if (!placeOk) return;
      pins.push({ name: '-', role: '', item, blank: true, ...(edge ? { edge } : {}), ...(cell ? { cell } : {}) });
      return;
    }
    const names: string[] = [];
    const dots = text.indexOf('..');
    if (dots >= 0) expandRange(text.slice(0, dots).trim(), text.slice(dots + 2).trim(), names, diagnostics);
    else if (PIN_NAME.test(text)) names.push(text);
    else diagnostics.push(warn('bad-pin', text ? `"${text}" is not a pin name` : `item ${item + 1} names no pin`));
    names.forEach((name, step) => {
      if (seen.has(name)) {
        diagnostics.push(warn('duplicate-pin', `pin "${name}" is listed twice; the first one is used`));
        return;
      }
      seen.add(name);
      pins.push({ name, role: role || name, ...(edge ? { edge } : {}), ...(cell ? { cell, cellStep: step } : {}), item });
    });
  });
  return { model: { pins }, diagnostics };
}

function summary(model: PinoutModel): string | null {
  const real = model.pins.filter((p) => !p.blank);
  if (!real.length) return null;
  const counts = new Map<string, number>();
  for (const p of real) counts.set(p.role, (counts.get(p.role) ?? 0) + 1);
  const roles = [...counts].map(([role, n]) => (n > 1 ? `${role} ${n}` : role));
  const head = `${real.length} pin${real.length === 1 ? '' : 's'}`;
  return roles.length > 4 ? head : `${head}: ${roles.join(' · ')}`;
}

export const pinoutPlugin: TagPlugin<PinoutModel> = {
  tag: 'p',
  parse: parsePinout,
  summary,
};

/** The `<p:>` model on a node, or null. The first `<p:>` on a line is the one read. */
export function nodePinout(node: OutlineNode): { model: PinoutModel; diagnostics: TagDiagnostic[] } | null {
  const tag = node.tags?.find((t) => t.name === 'p');
  return tag ? parsePinout(tag.body) : null;
}

/** A pin's derived anchor: the owner's written id, a dot, the pin name. */
export function pinAnchor(owner: string, pin: string): string {
  return `${owner}.${pin}`;
}

export interface PinTarget {
  owner: OutlineNode;
  pin: string;
}

function walk(nodes: readonly OutlineNode[] | undefined, fn: (n: OutlineNode) => void): void {
  for (const n of nodes ?? []) {
    fn(n);
    walk(n.children, fn);
  }
}

/**
 * Derived pin anchors (`owner.pin`) of the document. They exist only here: they are
 * not written ids, not nodes, and never written into the text. A written id with the
 * same name wins and the derived one is left out.
 */
export function pinAnchors(doc: Pick<OutlineFoldDoc, 'nodes' | 'trailer'>): Map<string, PinTarget> {
  const out = new Map<string, PinTarget>();
  for (const region of sliceCircuitRegions(doc)) {
    for (const [id, target] of region.anchors) {
      if (!out.has(id)) out.set(id, target);
    }
  }
  return out;
}

/** Diagnostics for every `<p:>` in the document, with the owner's id when it has one. */
export function pinoutDiagnostics(doc: Pick<OutlineFoldDoc, 'nodes'>): (TagDiagnostic & { node: OutlineNode })[] {
  const written = new Set<string>();
  walk(doc.nodes, (n) => {
    if (n.writtenId) written.add(n.writtenId);
  });
  const out: (TagDiagnostic & { node: OutlineNode })[] = [];
  walk(doc.nodes, (n) => {
    const p = nodePinout(n);
    if (!p) return;
    for (const d of p.diagnostics) out.push({ ...d, node: n });
    if (n.tags!.filter((t) => t.name === 'p').length > 1) {
      out.push({ ...warn('extra-tag', 'only the first <p:> on a line is read'), node: n });
    }
    if (!n.writtenId) return;
    for (const pin of p.model.pins) {
      if (pin.blank) continue;
      const id = pinAnchor(n.writtenId, pin.name);
      if (written.has(id)) out.push({ ...warn('derived-anchor-shadowed', `a line written <a:${id}> takes that id from the pin`), node: n });
    }
  });
  return out;
}

// ---- Placement -------------------------------------------------------------------------

/** How a pin box lays out its pins. */
export interface PinBoxOptions {
  /** Owner fields from the data block (`grid`, `rot`). */
  owner?: Record<string, string>;
  /** Per-pin fields from the data block, by pin name (`type`). */
  pins?: Record<string, Record<string, string>>;
  /** Jump targets per pin name, drawn as a chip on the pin. */
  jumps?: Record<string, string[]>;
  /** Wire colour name per pin name, written on the pin. */
  colours?: Record<string, string>;
  /**
   * How a pin writes its colour name. `name` is the pin name only, `colour` writes it
   * on the pin, and anything else follows `labelDefault`.
   */
  labels?: Record<string, string>;
  /** `name` hides the colour name, `always` writes it, `selected` draws it on a second line while the wire is selected. */
  labelDefault?: 'name' | 'selected' | 'always';
}

export interface PlacedPin {
  name: string;
  role: string;
  /** Cell rectangle in box coordinates. */
  x: number;
  y: number;
  w: number;
  h: number;
  side: PinSide | 'grid';
  /** Where a wire would attach, in box coordinates. */
  port: { x: number; y: number };
  jumps: string[];
  /** The first pin of a grid, marked as pin 1. */
  pin1?: true;
  /** Colour name of the wire on this pin, or empty. */
  colour: string;
  /** `inline` writes the colour on the name line. `active` is a second line while the wire is selected. `off` is the stripe only. */
  colourShow: 'off' | 'active' | 'inline';
  /** Grid address such as `A2`, without the underside mark. */
  cell?: string;
  /** The underside face, from an address such as `@A2_`. */
  face?: 'top' | 'bottom';
}

/** An empty grid cell left by a `-` placeholder, in box coordinates. */
export interface BlankCell {
  x: number;
  y: number;
  w: number;
  h: number;
}

/** An unoccupied slot in a grid box, in box coordinates. */
export interface GridSlot {
  cell: string;
  x: number;
  y: number;
  w: number;
  h: number;
  blank?: true;
}

export interface PinBoxLayout {
  mode: 'edge' | 'grid';
  w: number;
  h: number;
  /** The body rectangle the edge cells sit on, in box coordinates. */
  body: { x: number; y: number; w: number; h: number };
  pins: PlacedPin[];
  /** Pins a grid has no cell for. */
  hidden: string[];
  /** Empty cells in a grid. */
  blanks: BlankCell[];
  diagnostics: TagDiagnostic[];
  /** Cells marked `<owner>.A2/through: yes` in the data block. */
  through: GridCell[];
  /** Grid dimensions when `mode === 'grid'`. */
  grid?: { cols: number; rows: number };
  /** All unoccupied slots in a grid, including `-` blanks. */
  emptySlots?: GridSlot[];
}

export const PIN_CELL_H = 16;
/** An unconnected face mark (`-` or `-@e`) is a square, smaller than a named pin. */
const NC_SQUARE = 10;
export const PIN_GAP = 4;
const PIN_CHAR_W = 6.4;
const PIN_CELL_PAD = 8;
/** Width of the wire-colour stripe on the left edge of a wired pin pill. */
export const PIN_STRIPE_W = 5;
const PIN_CELL_MIN_W = 20;
const BODY_MIN_W = 64;
const BODY_MIN_H = 24;

export function pinCellWidth(label: string): number {
  return Math.max(PIN_CELL_MIN_W, Math.ceil(label.length * PIN_CHAR_W) + PIN_CELL_PAD);
}

const ROTATE: Record<PinSide, PinSide> = { n: 'e', e: 's', s: 'w', w: 'n' };

/**
 * The side a pin with no `@edge` goes on, from its KiCad pin type: power on top, a
 * power pin whose role or name reads as ground on the bottom, inputs left, outputs
 * right, everything else right.
 */
export function defaultSide(pin: PinSpec, type: string | undefined): PinSide {
  const t = (type ?? '').toLowerCase();
  if (t === 'power_in' || t === 'power_out') return /^(gnd|vss|ground)/i.test(pin.role) || /^(gnd|vss)/i.test(pin.name) ? 's' : 'n';
  if (t === 'input') return 'w';
  return 'e';
}

function sideAndOrder(pin: PinSpec, type: string | undefined): { side: PinSide; rank: number } {
  const e = pin.edge;
  if (!e) return { side: defaultSide(pin, type), rank: 1 };
  if (e.length === 1) return { side: e as PinSide, rank: 1 };
  // A corner sits at one end of its top or bottom row: west corners first, east corners last.
  return { side: e[0] as PinSide, rank: e[1] === 'w' ? 0 : 2 };
}

function colourShowOf(name: string, opts: PinBoxOptions): 'off' | 'active' | 'inline' {
  const own = (opts.labels?.[name] ?? '').trim().toLowerCase();
  if (own === 'name') return 'off';
  if (own === 'colour' || own === 'color') return 'inline';
  const def = opts.labelDefault ?? 'selected';
  if (def === 'name') return 'off';
  if (def === 'always') return 'inline';
  return 'active';
}

/** Lay out a pin box. Pure: the same model and options give the same boxes. */
export function layoutPinBox(model: PinoutModel, opts: PinBoxOptions = {}): PinBoxLayout {
  const diagnostics: TagDiagnostic[] = [];
  const jumpsOf = (name: string) => opts.jumps?.[name] ?? [];
  const colourOf = (name: string) => opts.colours?.[name] ?? '';
  const showOf = (name: string) => colourShowOf(name, opts);
  const labelOf = (name: string) => `${name}${jumpsOf(name).length ? ' →' : ''}${showOf(name) === 'inline' && colourOf(name) ? ` ${colourOf(name)}` : ''}`;
  const widthOf = (name: string) => pinCellWidth(labelOf(name)) + (colourOf(name) ? PIN_STRIPE_W : 0);
  const grid = opts.owner?.grid?.trim();
  if (grid) {
    const size = parseGridSize(grid);
    if (size) return layoutGrid(model, size.cols, size.rows, widthOf, jumpsOf, diagnostics, colourOf, showOf);
    diagnostics.push(warn('bad-grid', `grid "${grid}" is not columns x rows, e.g. 2x8`));
  }
  if (model.pins.some((p) => p.cell)) diagnostics.push(warn('cell-without-grid', 'a cell like @A2 needs a grid; set the owner\'s grid to columns x rows, e.g. 8x4'));
  let turns = 0;
  const rot = opts.owner?.rot?.trim();
  if (rot) {
    const deg = Number(rot.replace(/°$/, ''));
    if ([0, 90, 180, 270].includes(deg)) turns = deg / 90;
    else diagnostics.push(warn('bad-rot', `rot "${rot}" is not 0, 90, 180 or 270`));
  }
  const sides: Record<PinSide, { pin: PinSpec; rank: number; order: number }[]> = { n: [], e: [], s: [], w: [] };
  model.pins.forEach((pin, order) => {
    const placed = sideAndOrder(pin, pin.blank ? undefined : opts.pins?.[pin.name]?.type);
    let side = placed.side;
    for (let i = 0; i < turns; i++) side = ROTATE[side];
    sides[side].push({ pin, rank: placed.rank, order });
  });
  for (const list of Object.values(sides)) list.sort((a, b) => a.rank - b.rank || a.order - b.order);

  const seatW = (pin: PinSpec) => (pin.blank ? NC_SQUARE : widthOf(pin.name));
  const rowW = (list: { pin: PinSpec }[]) =>
    list.reduce((sum, p) => sum + seatW(p.pin), 0) + Math.max(0, list.length - 1) * PIN_GAP;
  const colW = (list: { pin: PinSpec }[]) => list.reduce((max, p) => Math.max(max, seatW(p.pin)), 0);
  const colH = (list: unknown[]) => list.length * PIN_CELL_H + Math.max(0, list.length - 1) * PIN_GAP;

  const half = PIN_CELL_H / 2;
  const leftW = colW(sides.w);
  const rightW = colW(sides.e);
  // Edge cells straddle the body outline, half in and half out.
  const insetL = sides.w.length ? leftW / 2 : 0;
  const insetR = sides.e.length ? rightW / 2 : 0;
  const insetT = sides.n.length ? half : 0;
  const insetB = sides.s.length ? half : 0;
  const bodyW = Math.max(BODY_MIN_W, rowW(sides.n) + 2 * PIN_GAP, rowW(sides.s) + 2 * PIN_GAP, leftW / 2 + rightW / 2 + 2 * PIN_GAP + 24);
  const bodyH = Math.max(BODY_MIN_H, colH(sides.w) + 2 * PIN_GAP + 2 * half, colH(sides.e) + 2 * PIN_GAP + 2 * half);
  const body = { x: insetL, y: insetT, w: bodyW, h: bodyH };
  const pins: PlacedPin[] = [];
  const blanks: BlankCell[] = [];
  const putBlank = (x: number, y: number) => blanks.push({ x, y, w: NC_SQUARE, h: NC_SQUARE });
  const put = (pin: PinSpec, side: PinSide, x: number, y: number, w: number) => {
    const port =
      side === 'n' ? { x: x + w / 2, y } : side === 's' ? { x: x + w / 2, y: y + PIN_CELL_H } : side === 'w' ? { x, y: y + half } : { x: x + w, y: y + half };
    pins.push({ name: pin.name, role: pin.role, x, y, w, h: PIN_CELL_H, side, port, jumps: jumpsOf(pin.name), colour: colourOf(pin.name), colourShow: showOf(pin.name) });
  };
  for (const side of ['n', 's'] as const) {
    let x = body.x + (bodyW - rowW(sides[side])) / 2;
    const y = side === 'n' ? body.y - half : body.y + bodyH - half;
    for (const { pin } of sides[side]) {
      const w = seatW(pin);
      if (pin.blank) putBlank(x, (side === 'n' ? body.y : body.y + bodyH) - NC_SQUARE / 2);
      else put(pin, side, x, y, w);
      x += w + PIN_GAP;
    }
  }
  for (const side of ['w', 'e'] as const) {
    let y = body.y + (bodyH - colH(sides[side])) / 2;
    for (const { pin } of sides[side]) {
      const w = seatW(pin);
      const x = side === 'w' ? body.x - w / 2 : body.x + bodyW - w / 2;
      if (pin.blank) putBlank(x, y + (PIN_CELL_H - NC_SQUARE) / 2);
      else put(pin, side, x, y, w);
      y += PIN_CELL_H + PIN_GAP;
    }
  }
  const order = new Map(model.pins.filter((p) => !p.blank).map((p, i) => [p.name, i]));
  pins.sort((a, b) => order.get(a.name)! - order.get(b.name)!);
  return { mode: 'edge', w: insetL + bodyW + insetR, h: insetT + bodyH + insetB, body, pins, hidden: [], blanks, diagnostics, through: [] };
}

/** Columns and rows of a `grid` value such as `2x8`, or null. */
export function parseGridSize(grid: string): { cols: number; rows: number } | null {
  const m = /^(\d{1,3})\s*[x×]\s*(\d{1,3})$/i.exec(grid.trim());
  return m && Number(m[1]) > 0 && Number(m[2]) > 0 ? { cols: Number(m[1]), rows: Number(m[2]) } : null;
}

interface GridPlacement {
  /** Index into the pin list for each cell in reading order, or -1 for a free cell. */
  cells: number[];
  /** Pins with no cell, in source order. */
  unplaced: number[];
  diagnostics: TagDiagnostic[];
}

/**
 * Give each pin of a grid a cell. Pins with an address take theirs first, in source
 * order. A pin whose cell is already taken, or lies outside the grid, is treated as
 * having no address. Then the pins and blanks without one take the free cells in
 * reading order.
 */
function placeInGrid(pins: readonly PinSpec[], cols: number, rows: number): GridPlacement {
  const total = cols * rows;
  const cells: number[] = new Array(total).fill(-1);
  const diagnostics: TagDiagnostic[] = [];
  const floating: number[] = [];
  const label = (p: PinSpec) => (p.blank ? '-' : p.name);
  pins.forEach((p, i) => {
    if (p.blank && p.edge && !p.cell) return;
    if (!p.cell) {
      floating.push(i);
      return;
    }
    const at = (p.cell.row - 1) * cols + (p.cell.col - 1) + (p.cellStep ?? 0);
    if (p.cell.col > cols || at >= total) {
      const where = p.cell.col > cols ? cellAddress(p.cell) : cellAddress({ col: (at % cols) + 1, row: Math.floor(at / cols) + 1 });
      diagnostics.push(warn('cell-outside-grid', `"${label(p)}" is placed at ${where}, outside the ${cols}x${rows} grid; it takes the next free cell`));
      floating.push(i);
    } else if (cells[at] >= 0) {
      const other = pins[cells[at]!]!;
      diagnostics.push(warn('cell-taken', `"${label(p)}" and "${label(other)}" both name cell ${cellAddress({ col: (at % cols) + 1, row: Math.floor(at / cols) + 1 })}; "${label(p)}" takes the next free cell`));
      floating.push(i);
    } else {
      cells[at] = i;
    }
  });
  const unplaced: number[] = [];
  let next = 0;
  for (const i of floating) {
    while (next < total && cells[next]! >= 0) next++;
    if (next < total) cells[next++] = i;
    else unplaced.push(i);
  }
  return { cells, unplaced, diagnostics };
}

function layoutGrid(
  model: PinoutModel,
  cols: number,
  rows: number,
  widthOf: (name: string) => number,
  jumpsOf: (name: string) => string[],
  diagnostics: TagDiagnostic[],
  colourOf: (name: string) => string,
  showOf: (name: string) => 'off' | 'active' | 'inline',
): PinBoxLayout {
  const placement = placeInGrid(model.pins, cols, rows);
  diagnostics.push(...placement.diagnostics);
  const hidden = placement.unplaced.map((i) => model.pins[i]!).filter((p) => !p.blank).map((p) => p.name);
  if (hidden.length) diagnostics.push(warn('grid-full', `grid ${cols}x${rows} has no cell for ${hidden.length} pin${hidden.length === 1 ? '' : 's'}`));
  const cellW = placement.cells.reduce((max, i) => (i < 0 || model.pins[i]!.blank ? max : Math.max(max, widthOf(model.pins[i]!.name))), PIN_CELL_MIN_W);
  const w = PIN_GAP + cols * (cellW + PIN_GAP);
  const h = PIN_GAP + rows * (PIN_CELL_H + PIN_GAP);
  const placed: { pin: number; pos: PlacedPin }[] = [];
  const blanks: BlankCell[] = [];
  const emptySlots: GridSlot[] = [];
  placement.cells.forEach((i, at) => {
    const col = (at % cols) + 1;
    const row = Math.floor(at / cols) + 1;
    const x = PIN_GAP + (col - 1) * (cellW + PIN_GAP);
    const y = PIN_GAP + (row - 1) * (PIN_CELL_H + PIN_GAP);
    const addr = cellAddress({ col, row });
    if (i < 0) {
      emptySlots.push({ cell: addr, x, y, w: cellW, h: PIN_CELL_H });
      return;
    }
    const p = model.pins[i]!;
    if (p.blank) {
      blanks.push({ x, y, w: cellW, h: PIN_CELL_H });
      emptySlots.push({ cell: addr, x, y, w: cellW, h: PIN_CELL_H, blank: true });
      return;
    }
    placed.push({ pin: i, pos: { name: p.name, role: p.role, x, y, w: cellW, h: PIN_CELL_H, side: 'grid', port: { x: x + cellW / 2, y: y + PIN_CELL_H / 2 }, jumps: jumpsOf(p.name), colour: colourOf(p.name), colourShow: showOf(p.name), cell: addr, ...(p.cell?.face ? { face: p.cell.face } : {}) } });
  });
  placed.sort((a, b) => a.pin - b.pin);
  const pins = placed.map((p) => p.pos);
  if (pins[0]) pins[0].pin1 = true;
  return { mode: 'grid', w, h, body: { x: 0, y: 0, w, h }, pins, hidden, blanks, diagnostics, through: [], grid: { cols, rows }, emptySlots };
}

/**
 * Rewrite the first `<p:…>` on a line for a grid of `cols` x `rows`: every pin gets the
 * address of the cell it sits in now, and the pins are listed in reading order. Blank
 * cells are left out, since every pin names its own cell. A pin the grid has no cell
 * for stays at the end with no address, and an item that does not parse is dropped.
 * Returns the line unchanged when it has no `<p:…>`.
 */
export function addressPinoutLine(line: string, cols: number, rows: number): string {
  const m = /<p:([^>]*)>/.exec(line);
  if (!m) return line;
  const { model } = parsePinout(m[1]!);
  const placement = placeInGrid(model.pins, cols, rows);
  const item = (p: PinSpec, address: string) => `${p.role === p.name ? '' : p.role + '='}${p.name}${address}${address && p.cell?.face === 'bottom' ? '_' : ''}`;
  const items: string[] = [];
  placement.cells.forEach((i, at) => {
    const p = model.pins[i];
    if (p && !p.blank) items.push(item(p, '@' + cellAddress({ col: (at % cols) + 1, row: Math.floor(at / cols) + 1 })));
  });
  for (const i of placement.unplaced) {
    const p = model.pins[i]!;
    if (!p.blank) items.push(item(p, ''));
  }
  return line.slice(0, m.index) + '<p:' + items.join(',') + '>' + line.slice(m.index + m[0].length);
}

/** The `<p:>` body with one pin's cell face set. Null when that pin has no cell address. */
export function pinFaceBody(body: string, pin: string, face: 'top' | 'bottom'): string | null {
  let found = false;
  const items = body.split(',').map((raw) => {
    const text = raw.trim();
    const at = text.lastIndexOf('@');
    if (at < 0) return raw;
    const head = text.slice(0, at).trim();
    const addr = text.slice(at + 1).trim();
    const eq = head.indexOf('=');
    const name = (eq >= 0 ? head.slice(eq + 1) : head).trim();
    if (name !== pin || !addr || /^[nesw]+$/i.test(addr)) return raw;
    found = true;
    const base = addr.replace(/_+$/g, '');
    const next = face === 'bottom' ? `${base}_` : base;
    return raw.replace(text, `${head}@${next}`);
  });
  return found ? items.join(',') : null;
}

/** Sets the top or bottom face of one grid pin on its `<p:>` tag. */
export function setPinFace(doc: OutlineFoldDoc, owner: string, pin: string, face: 'top' | 'bottom'): boolean {
  let changed = false;
  const visit = (nodes: OutlineNode[] | undefined): void => {
    for (const n of nodes ?? []) {
      if (n.writtenId === owner) {
        const tag = n.tags?.find((t) => t.name === 'p');
        const next = tag ? pinFaceBody(tag.body, pin, face) : null;
        if (tag && next && next !== tag.body) {
          tag.body = next;
          tag.source = `<p:${next}>`;
          changed = true;
        }
      }
      visit(n.children);
    }
  };
  visit(doc.nodes);
  if (changed) invalidateCircuitRegions(doc);
  return changed;
}

function findOwnerNode(nodes: readonly OutlineNode[] | undefined, owner: string): OutlineNode | null {
  for (const n of nodes ?? []) {
    if (n.writtenId === owner) return n;
    const hit = findOwnerNode(n.children, owner);
    if (hit) return hit;
  }
  return null;
}

function findGridOwner(doc: OutlineFoldDoc, owner: string): { node: OutlineNode; tag: NonNullable<OutlineNode['tags']>[number]; cols: number; rows: number } | null {
  const node = findOwnerNode(doc.nodes, owner);
  if (!node) return null;
  const tag = node.tags?.find((t) => t.name === 'p');
  if (!tag) return null;
  const fields = readDataFields(doc);
  const size = parseGridSize(fields.get(owner)?.grid ?? '');
  if (!size) return null;
  return { node, tag, cols: size.cols, rows: size.rows };
}

function formatGridSlots(slots: readonly (PinSpec | null)[], unplaced: readonly PinSpec[], cols: number): string {
  const item = (p: PinSpec, address: string) =>
    `${p.role === p.name ? '' : p.role + '='}${p.name}${address}${address && p.cell?.face === 'bottom' ? '_' : ''}`;
  const items: string[] = [];
  slots.forEach((p, at) => {
    if (!p || p.blank) return;
    items.push(item(p, '@' + cellAddress({ col: (at % cols) + 1, row: Math.floor(at / cols) + 1 })));
  });
  for (const p of unplaced) {
    if (!p.blank) items.push(item(p, ''));
  }
  return items.join(',');
}

function gridSlotState(body: string, cols: number, rows: number): { slots: (PinSpec | null)[]; unplaced: PinSpec[] } {
  const { model } = parsePinout(body);
  const placement = placeInGrid(model.pins, cols, rows);
  const slots: (PinSpec | null)[] = placement.cells.map((i) => (i >= 0 && !model.pins[i]!.blank ? model.pins[i]! : null));
  const unplaced = placement.unplaced.map((i) => model.pins[i]!).filter((p) => !p.blank);
  return { slots, unplaced };
}

function cellIndex(cell: string, cols: number, rows: number): number {
  const parsed = parseCellAddress(cell);
  if (!parsed || parsed.col < 1 || parsed.col > cols || parsed.row < 1 || parsed.row > rows) return -1;
  return (parsed.row - 1) * cols + (parsed.col - 1);
}

/** Reads the raw `<p:>` body of `owner`, or null when absent. */
export function gridPinTagBody(doc: OutlineFoldDoc, owner: string): string | null {
  const node = findOwnerNode(doc.nodes, owner);
  const tag = node?.tags?.find((t) => t.name === 'p');
  return tag ? tag.body : null;
}

/** Restores the raw `<p:>` body of `owner` (used by undo/redo). */
export function setGridPinTagBody(doc: OutlineFoldDoc, owner: string, body: string): boolean {
  const node = findOwnerNode(doc.nodes, owner);
  const tag = node?.tags?.find((t) => t.name === 'p');
  if (!tag || tag.body === body) return false;
  tag.body = body;
  tag.source = `<p:${body}>`;
  invalidateCircuitRegions(doc);
  return true;
}

/** Adds a pin at an empty grid slot and rewrites `<p:>` addressed in row order. */
export function addGridPin(doc: OutlineFoldDoc, owner: string, cell: string, rawName: string): boolean {
  const name = rawName.trim();
  if (!PIN_NAME.test(name)) return false;
  const ctx = findGridOwner(doc, owner);
  if (!ctx) return false;
  const at = cellIndex(cell, ctx.cols, ctx.rows);
  if (at < 0) return false;
  const { slots, unplaced } = gridSlotState(ctx.tag.body, ctx.cols, ctx.rows);
  if (slots[at]) return false;
  if (slots.some((p) => p?.name === name) || unplaced.some((p) => p.name === name)) return false;
  slots[at] = { name, role: name, item: 0 };
  const next = formatGridSlots(slots, unplaced, ctx.cols);
  ctx.tag.body = next;
  ctx.tag.source = `<p:${next}>`;
  invalidateCircuitRegions(doc);
  return true;
}

/** Renames a grid pin, rewrites `<p:>` addressed in row order, and updates data-block references. */
export function renameGridPin(doc: OutlineFoldDoc, owner: string, oldName: string, rawNewName: string): boolean {
  const newName = rawNewName.trim();
  if (!PIN_NAME.test(newName) || oldName === newName) return false;
  const ctx = findGridOwner(doc, owner);
  if (!ctx) return false;
  const { slots, unplaced } = gridSlotState(ctx.tag.body, ctx.cols, ctx.rows);
  if (slots.some((p) => p?.name === newName) || unplaced.some((p) => p.name === newName)) return false;
  let found = false;
  for (let i = 0; i < slots.length; i++) {
    const p = slots[i];
    if (p?.name === oldName) {
      slots[i] = { ...p, name: newName, role: p.role === oldName ? newName : p.role };
      found = true;
    }
  }
  for (let i = 0; i < unplaced.length; i++) {
    const p = unplaced[i]!;
    if (p.name === oldName) {
      unplaced[i] = { ...p, name: newName, role: p.role === oldName ? newName : p.role };
      found = true;
    }
  }
  if (!found) return false;
  const next = formatGridSlots(slots, unplaced, ctx.cols);
  ctx.tag.body = next;
  ctx.tag.source = `<p:${next}>`;
  retargetPinAnchor(doc, pinAnchor(owner, oldName), pinAnchor(owner, newName));
  invalidateCircuitRegions(doc);
  return true;
}

/** Moves a grid pin to another slot (swapping if occupied) and rewrites `<p:>` addressed in row order. */
export function moveGridPin(doc: OutlineFoldDoc, owner: string, pinName: string, targetCell: string): boolean {
  const ctx = findGridOwner(doc, owner);
  if (!ctx) return false;
  const to = cellIndex(targetCell, ctx.cols, ctx.rows);
  if (to < 0) return false;
  const { slots, unplaced } = gridSlotState(ctx.tag.body, ctx.cols, ctx.rows);
  const from = slots.findIndex((p) => p?.name === pinName);
  if (from < 0 || from === to) return false;
  const moving = slots[from]!;
  slots[from] = slots[to] ?? null;
  slots[to] = moving;
  const next = formatGridSlots(slots, unplaced, ctx.cols);
  ctx.tag.body = next;
  ctx.tag.source = `<p:${next}>`;
  invalidateCircuitRegions(doc);
  return true;
}

/** Clears a grid pin from its slot, rewrites `<p:>` addressed in row order, and removes its data-block references. */
export function clearGridPin(doc: OutlineFoldDoc, owner: string, pinName: string): boolean {
  const ctx = findGridOwner(doc, owner);
  if (!ctx) return false;
  const { slots, unplaced } = gridSlotState(ctx.tag.body, ctx.cols, ctx.rows);
  let found = false;
  for (let i = 0; i < slots.length; i++) {
    if (slots[i]?.name === pinName) {
      slots[i] = null;
      found = true;
    }
  }
  const keptUnplaced = unplaced.filter((p) => {
    if (p.name === pinName) { found = true; return false; }
    return true;
  });
  if (!found) return false;
  const next = formatGridSlots(slots, keptUnplaced, ctx.cols);
  ctx.tag.body = next;
  ctx.tag.source = `<p:${next}>`;
  removePinAnchor(doc, pinAnchor(owner, pinName));
  invalidateCircuitRegions(doc);
  return true;
}

/**
 * Data-block fields and pin jumps for a pin box owner. Jumps come from the owner's
 * written child lines whose caption is a pin name or whose id is `owner.pin`.
 */
export function pinBoxOptions(node: OutlineNode, model: PinoutModel, data: DataFields, colourNames?: ReadonlyMap<string, string>): PinBoxOptions {
  const owner = node.writtenId ? data.get(node.writtenId) : undefined;
  const pins: Record<string, Record<string, string>> = {};
  const jumps: Record<string, string[]> = {};
  const names = new Set(model.pins.filter((p) => !p.blank).map((p) => p.name));
  for (const pin of model.pins) {
    const rec = node.writtenId ? data.get(pinAnchor(node.writtenId, pin.name)) : undefined;
    if (rec) pins[pin.name] = rec;
  }
  for (const c of node.children ?? []) {
    const byId = node.writtenId && c.writtenId?.startsWith(`${node.writtenId}.`) ? c.writtenId.slice(node.writtenId.length + 1) : null;
    const pin = byId && names.has(byId) ? byId : names.has(c.title.trim()) ? c.title.trim() : null;
    if (!pin) continue;
    const targets = (c.links ?? []).filter((l) => l.kind === 'jump').map((l) => l.target);
    if (targets.length) jumps[pin] = [...(jumps[pin] ?? []), ...targets];
  }
  const colours: Record<string, string> = {};
  if (node.writtenId && colourNames) {
    for (const pin of names) {
      const c = colourNames.get(pinAnchor(node.writtenId, pin));
      if (c) colours[pin] = c;
    }
  }
  const raw = (data.get('view')?.['pin-label'] ?? '').trim().toLowerCase();
  const labelDefault: 'name' | 'selected' | 'always' = raw === 'name' || raw === 'always' ? raw : 'selected';
  const labels: Record<string, string> = {};
  for (const pin of names) {
    const v = (pins[pin]?.label ?? '').trim().toLowerCase();
    if (v === 'name' || v === 'colour' || v === 'color') labels[pin] = v === 'color' ? 'colour' : v;
  }
  return { ...(owner ? { owner } : {}), pins, jumps, colours, labelDefault, labels };
}

/** The laid-out pin box for a node with `<p:>`, or null. */
export function nodePinBox(node: OutlineNode, doc: Pick<OutlineFoldDoc, 'nodes' | 'trailer'>, data?: DataFields): PinBoxLayout | null {
  return indexCircuitRegions(doc, data).boardFor(node)?.pinBox ?? null;
}

const escXml = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

/**
 * SVG for a pin box with its top-left corner at (x, y). A pin with jump targets is a
 * `map-jump-hit` chip for its first target, so the Map's jump click handles it.
 * `hot` marks a pin a jump has just landed on.
 */
export function pinBoxSvg(box: PinBoxLayout, x: number, y: number, opts: { owner?: string | null; hot?: string | null; warnings?: TagDiagnostic[]; seats?: ReadonlyMap<string, ReadonlySet<'top' | 'pad' | 'bottom'>> } = {}): string {
  const parts: string[] = [];
  const warnings = [...box.diagnostics];
  for (const w of opts.warnings ?? []) if (!warnings.some((d) => d.message === w.message)) warnings.push(w);
  parts.push(`<g class="map-pin-box map-pin-${box.mode}${warnings.length ? ' has-warn' : ''}" transform="translate(${x} ${y})">`);
  parts.push(`<rect class="map-pin-body" x="${box.body.x}" y="${box.body.y}" width="${box.body.w}" height="${box.body.h}" rx="3" ry="3"/>`);
  if (box.mode === 'grid') {
    const cellW = box.pins[0]?.w ?? PIN_CELL_MIN_W;
    for (const cell of box.through) {
      const cx = PIN_GAP + (cell.col - 1) * (cellW + PIN_GAP);
      const cy = PIN_GAP + (cell.row - 1) * (PIN_CELL_H + PIN_GAP);
      parts.push(`<rect class="map-pin-through" x="${cx - 2}" y="${cy - 2}" width="${cellW + 4}" height="${PIN_CELL_H + 4}" rx="3" ry="3"/>`);
    }
  }
  if (box.mode === 'grid' && box.emptySlots) {
    for (const s of box.emptySlots) {
      const cls = s.blank ? 'map-pin-blank' : 'map-pin-slot';
      const ownerAttr = opts.owner ? ` data-pin-owner="${escXml(opts.owner)}"` : '';
      parts.push(`<rect class="${cls}"${ownerAttr} data-pin-slot="${s.cell}" x="${s.x}" y="${s.y}" width="${s.w}" height="${s.h}" rx="2" ry="2"><title>${s.cell}</title></rect>`);
    }
  } else {
    for (const b of box.blanks) {
      parts.push(`<rect class="map-pin-blank" x="${b.x}" y="${b.y}" width="${b.w}" height="${b.h}" rx="2" ry="2"/>`);
    }
  }
  for (const p of box.pins) {
    const anchor = opts.owner ? pinAnchor(opts.owner, p.name) : '';
    const hot = !!anchor && anchor === opts.hot;
    const inline = p.colourShow === 'inline' && p.colour ? ` ${p.colour}` : '';
    const label = `${p.name}${p.jumps.length ? ' →' : ''}${inline}`;
    const tip = [anchor || p.name, p.role !== p.name ? p.role : '', p.colour, ...p.jumps.map((j) => `→ ${j}`)].filter(Boolean).join('\n');
    const cls = `map-pin map-pin-${p.side}${p.jumps.length ? ' is-wired' : ''}${hot ? ' is-hot' : ''}${p.face === 'bottom' ? ' is-underside' : ''}`;
    const one = p.pin1 ? `<circle class="map-pin-one" cx="${p.x + 4}" cy="${p.y + 4}" r="1.8"/>` : '';
    const stripe = p.colour
      ? `<rect class="map-pin-stripe" x="${p.x}" y="${p.y}" width="${PIN_STRIPE_W}" height="${p.h}" rx="2" ry="2" style="fill:${wireStroke(p.colour)}"/>`
      : '';
    const labelX = p.colour ? p.x + PIN_STRIPE_W + (p.w - PIN_STRIPE_W) / 2 : p.x + p.w / 2;
    const colourLine = p.colourShow === 'active' && p.colour
      ? `<text class="map-pin-colour" x="${labelX}" y="${p.y + p.h - 1.5}" text-anchor="middle">${escXml(p.colour)}</text>`
      : '';
    const used = anchor ? opts.seats?.get(anchor) : undefined;
    const bands = p.side === 'grid'
      ? (['top', 'pad', 'bottom'] as const).map((seat, i) => {
          const by = p.y + (p.h / 3) * i;
          const bandH = p.h / 3;
          const mark = seat === 'top' ? '^' : seat === 'pad' ? '−' : 'v';
          const place = seat === 'top' ? 'Top' : seat === 'pad' ? 'Pad' : 'Bottom';
          const on = used?.has(seat) ? ' is-used' : '';
          return `<rect class="map-pin-seat${on}" data-pin-seat="${seat}" x="${p.x}" y="${by}" width="${p.w}" height="${bandH}" rx="1"><title>${place}</title></rect>` +
            `<text class="map-pin-seat-mark" x="${p.x + p.w - 6}" y="${by + bandH / 2 + 2.5}" text-anchor="middle">${mark}</text>`;
        }).join('')
      : '';
    const cell = `<rect class="map-pin-cell" x="${p.x}" y="${p.y}" width="${p.w}" height="${p.h}" rx="2" ry="2"/>${stripe}${one}<text class="map-pin-label" x="${labelX}" y="${p.y + p.h / 2 + 3.5}" text-anchor="middle">${escXml(label)}</text>${colourLine}${bands}`;
    const attrs = `data-pin="${escXml(p.name)}"${anchor ? ` data-pin-anchor="${escXml(anchor)}"` : ''}${p.cell ? ` data-pin-cell="${escXml(p.cell)}"` : ''}${opts.owner ? ` data-pin-owner="${escXml(opts.owner)}"` : ''}${p.face ? ` data-pin-face="${p.face}"` : ''}${p.colour ? ` data-pin-colour="${escXml(p.colour)}"` : ''}`;
    if (p.jumps.length) {
      parts.push(`<g class="${cls} map-jump-hit" ${attrs} data-jump="${escXml(p.jumps[0]!)}" cursor="pointer"><title>${escXml(tip)}</title>${cell}</g>`);
    } else {
      parts.push(`<g class="${cls}" ${attrs}><title>${escXml(tip)}</title>${cell}</g>`);
    }
  }
  if (warnings.length) {
    const tip = warnings.map((d) => d.message).join('\n');
    const cx = box.body.x + box.body.w - 8;
    const cy = box.body.y + 8;
    parts.push(`<g class="map-pin-warn" aria-label="${warnings.length} pin warning${warnings.length === 1 ? '' : 's'}"><title>${escXml(tip)}</title><circle cx="${cx}" cy="${cy}" r="6"/><text x="${cx}" y="${cy + 3}" text-anchor="middle">!</text></g>`);
  }
  parts.push('</g>');
  return parts.join('');
}
