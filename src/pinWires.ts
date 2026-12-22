import type { OutlineFoldDoc, OutlineNode } from './types.js';
import { readDataFields, type DataFields } from './dataBlock.js';
import type { TagDiagnostic } from './tagPlugins.js';
import { PIN_CELL_H, PIN_GAP, layoutPinBox, nodePinout, pinAnchor, pinBoxOptions, parseCellAddress, type GridCell } from './pinout.js';
import { sliceCircuitRegions } from './circuitRegion.js';

/** A coloured connection on the Map: one net from the data block, or one <r:> jump between pins. */
export interface PinWire {
  /** Net name, or null for a jump that is on no net. */
  net: string | null;
  /** Colour name as written, lower case; empty when none is given. */
  colour: string;
  /** Pin anchors in path order. */
  pins: string[];
  /** Side the wire passes what is in its way, from `net.<name>/route`; unset for the default. */
  route?: BypassSide;
  /** Side a pin leaves its cell by, by pin anchor, from `net.<name>/exit`. */
  exits?: Record<string, ExitHint>;
  /** At least one end names the underside face. */
  underside?: true;
}

export type BypassSide = 'top' | 'bottom';
export type ExitHint = 'left' | 'right' | 'up' | 'down';
const EXIT_HINTS: ReadonlySet<string> = new Set(['left', 'right', 'up', 'down']);

export interface PinJump {
  from: string;
  to: string;
}

function walk(nodes: readonly OutlineNode[] | undefined, fn: (n: OutlineNode) => void): void {
  for (const n of nodes ?? []) {
    fn(n);
    walk(n.children, fn);
  }
}

/** Pin-to-pin <r:> jumps written on child lines named after a pin of their parent. */
export function pinJumps(doc: Pick<OutlineFoldDoc, 'nodes' | 'trailer'>): PinJump[] {
  const out: PinJump[] = [];
  for (const region of sliceCircuitRegions(doc)) {
    const ownerIds = new Set(region.boards.map((b) => b.writtenId).filter((id): id is string => !!id));
    for (const b of region.boards) {
      const owner = b.writtenId;
      if (!owner) continue;
      const names = new Set(b.pinout.pins.filter((pin) => !pin.blank).map((pin) => pin.name));
      for (const c of b.node.children ?? []) {
        if (c.circuit !== undefined) continue;
        const byId = c.writtenId?.startsWith(`${owner}.`) ? c.writtenId.slice(owner.length + 1) : null;
        const pin = byId && names.has(byId) ? byId : names.has(c.title.trim()) ? c.title.trim() : null;
        if (!pin) continue;
        for (const l of c.links ?? []) {
          if (l.kind !== 'jump') continue;
          const base = l.target.endsWith('_') ? l.target.slice(0, -1) : l.target;
          const dot = base.lastIndexOf('.');
          const targetOwner = dot > 0 ? base.slice(0, dot) : null;
          if (targetOwner && !ownerIds.has(targetOwner)) continue;
          out.push({ from: pinAnchor(owner, pin), to: l.target });
        }
      }
    }
  }
  return out;
}

const NET_ID = /^net\.(.+)$/;

export interface PinBus {
  net: string;
  colour: string;
  owner: string;
  from: GridCell;
  to: GridCell;
  range: string;
}

const BUS_RANGE = /^([A-Za-z0-9][A-Za-z0-9_.-]*)\.([A-Za-z]{1,3}[1-9]\d{0,2})\.{2}([A-Za-z]{1,3}[1-9]\d{0,2})$/;

/** A stripboard-style bus claimed by `net.<name>/bus: owner.A1..H1`. */
export function readBuses(data: DataFields): PinBus[] {
  const out: PinBus[] = [];
  for (const [id, rec] of data) {
    const m = NET_ID.exec(id);
    if (!m) continue;
    const text = (rec.bus ?? '').trim();
    const range = BUS_RANGE.exec(text);
    if (!range) continue;
    const from = parseCellAddress(range[2]!);
    const to = parseCellAddress(range[3]!);
    if (!from || !to) continue;
    out.push({ net: m[1]!, colour: (rec.colour ?? '').trim().toLowerCase(), owner: range[1]!, from, to, range: text });
  }
  return out;
}

function routeOf(rec: Record<string, string>): BypassSide | undefined {
  const v = (rec.route ?? '').trim().toLowerCase();
  return v === 'top' || v === 'bottom' ? v : undefined;
}

/** The `<pin> <side>` pairs of an exit line, as written. */
function exitPairs(text: string): { pin: string; side: string; raw: string }[] {
  return text.split(',').map((t) => t.trim()).filter(Boolean).map((raw) => {
    const [pin = '', side = ''] = raw.split(/\s+/);
    return { pin, side: side.toLowerCase(), raw };
  });
}

function exitsOf(rec: Record<string, string>, pins: readonly string[]): Record<string, ExitHint> | undefined {
  if (rec.exit === undefined) return undefined;
  const out: Record<string, ExitHint> = {};
  for (const e of exitPairs(rec.exit)) if (pins.includes(e.pin) && EXIT_HINTS.has(e.side)) out[e.pin] = e.side as ExitHint;
  return Object.keys(out).length ? out : undefined;
}

/** Nets written as `net.<name>/pins` and `net.<name>/colour`, with `net.<name>/route` and `net.<name>/exit`, in data-block order. */
export function readNets(data: DataFields): PinWire[] {
  const out: PinWire[] = [];
  for (const [id, rec] of data) {
    const m = NET_ID.exec(id);
    if (!m || (!rec.pins && !rec.bus)) continue;
    const pins = (rec.pins ?? '').split(/[\s,]+/).filter(Boolean);
    if (pins.length < 2 && !rec.bus) continue;
    const route = routeOf(rec);
    const exits = exitsOf(rec, pins);
    const bottoms = new Set<string>();
    for (const part of (rec.face ?? '').split(',')) {
      const [pin, side] = part.trim().split(/\s+/);
      if (pin && side?.toLowerCase() === 'bottom') bottoms.add(pin);
    }
    const underside = pins.some((pin) => pin.endsWith('_') || bottoms.has(pin) || bottoms.has(pin.replace(/_+$/, '')));
    out.push({ net: m[1]!, colour: (rec.colour ?? '').trim().toLowerCase(), pins, ...(route ? { route } : {}), ...(exits ? { exits } : {}), ...(underside ? { underside: true as const } : {}) });
  }
  return out;
}

/** Grid address of each named pin (`owner.pin` → `A1`), from the same placement the Map draws. */
function gridCellsByPin(doc: Pick<OutlineFoldDoc, 'nodes'>, data: DataFields): Map<string, string> {
  const out = new Map<string, string>();
  walk(doc.nodes, (n) => {
    if (!n.writtenId) return;
    const pinout = nodePinout(n);
    if (!pinout) return;
    const box = layoutPinBox(pinout.model, { owner: data.get(n.writtenId) });
    if (box.mode !== 'grid') return;
    for (const pin of box.pins) if (pin.cell) out.set(pinAnchor(n.writtenId, pin.name), pin.cell);
  });
  return out;
}

function markedThrough(data: DataFields, pinKey: string, cells: ReadonlyMap<string, string>): boolean {
  if (data.get(pinKey)?.through?.trim().toLowerCase() === 'yes') return true;
  const laid = cells.get(pinKey);
  const dot = pinKey.lastIndexOf('.');
  return !!laid && dot > 0 && data.get(`${pinKey.slice(0, dot)}.${laid}`)?.through?.trim().toLowerCase() === 'yes';
}

/**
 * Pins of `other` that stay when a bus takes `taken`. A through-hole pin keeps the wire
 * already on it: the bus is the jumper, and each face can still hold a wire.
 */
export function pinsKeptBesideBus(other: readonly string[], taken: readonly string[], through: ReadonlySet<string>): string[] {
  const claim = new Set(taken);
  return other.filter((pin) => {
    if (!claim.has(pin)) return true;
    const base = pin.endsWith('_') ? pin.slice(0, -1) : pin;
    return through.has(base);
  });
}

/** Anchors in `anchors` whose cell is `<owner>.A1/through: yes`, including a named pin that sits on that cell. */
export function throughPinAnchors(doc: Pick<OutlineFoldDoc, 'nodes'>, data: DataFields, anchors: readonly string[]): Set<string> {
  const cells = gridCellsByPin(doc, data);
  const out = new Set<string>();
  for (const anchor of anchors) {
    const base = anchor.endsWith('_') ? anchor.slice(0, -1) : anchor;
    if (markedThrough(data, base, cells)) out.add(base);
  }
  return out;
}

/**
 * Warnings for `net.<name>/route` values other than `top` or `bottom`, and for `net.<name>/exit`
 * pairs that name a pin not on the net or a side other than left, right, up or down. Each is ignored.
 * `doc` resolves a named pin to its grid cell, so `<owner>.A1/through: yes` covers that pin.
 */
export function pinWireDiagnostics(data: DataFields, doc?: Pick<OutlineFoldDoc, 'nodes'>): TagDiagnostic[] {
  const cells = doc ? gridCellsByPin(doc, data) : new Map<string, string>();
  const out: TagDiagnostic[] = [];
  const faceNets = new Map<string, string[]>();
  for (const [id, rec] of data) {
    const m = NET_ID.exec(id);
    if (!m) continue;
    const net = m[1]!;
    for (const pin of (rec.pins ?? '').split(/[\s,]+/).filter(Boolean)) {
      const dot = pin.lastIndexOf('.');
      if (dot < 1) continue;
      const bare = pin.endsWith('_') ? pin.slice(0, -1) : pin;
      let named: string | undefined;
      for (const part of (rec.face ?? '').split(',')) {
        const [p, side] = part.trim().split(/\s+/);
        if (p === pin || p === bare) named = side?.toLowerCase();
      }
      const face = pin.endsWith('_') || named === 'bottom' ? 'bottom' : named === 'pad' ? 'pad' : 'top';
      const key = bare.slice(0, bare.lastIndexOf('.')) + '.' + bare.slice(bare.lastIndexOf('.') + 1) + ':' + face;
      const nets = faceNets.get(key) ?? [];
      if (!nets.includes(net)) nets.push(net);
      faceNets.set(key, nets);
    }
    if (rec.route !== undefined) {
      const v = rec.route.trim().toLowerCase();
      if (v !== 'top' && v !== 'bottom') out.push({ severity: 'warning', code: 'bad-route', message: `${id}/route "${rec.route.trim()}" is not top or bottom; it is ignored` });
    }
    if (rec.exit !== undefined) {
      const pins = (rec.pins ?? '').split(/[\s,]+/).filter(Boolean);
      for (const e of exitPairs(rec.exit)) {
        if (!pins.includes(e.pin)) out.push({ severity: 'warning', code: 'bad-exit-pin', message: `${id}/exit "${e.raw}": ${e.pin || 'no pin'} is not on the net; it is ignored` });
        else if (!EXIT_HINTS.has(e.side)) out.push({ severity: 'warning', code: 'bad-exit-side', message: `${id}/exit "${e.raw}": "${e.side}" is not left, right, up or down; it is ignored` });
      }
    }
    if (rec.bus !== undefined) {
      const range = /^([A-Za-z0-9][A-Za-z0-9_.-]*)\.([A-Za-z]{1,3}[1-9]\d{0,2})\.{2}([A-Za-z]{1,3}[1-9]\d{0,2})$/.exec(rec.bus.trim());
      if (!range) out.push({ severity: 'warning', code: 'bad-bus-range', message: `${id}/bus "${rec.bus.trim()}": expected owner.A1..H1 or owner.A1..A4; it is ignored` });
    }
  }
  for (const [key, nets] of faceNets) {
    if (nets.length < 2) continue;
    const colon = key.lastIndexOf(':');
    const cell = key.slice(0, colon);
    const face = key.slice(colon + 1);
    if (markedThrough(data, cell, cells)) continue;
    out.push({ severity: 'warning', code: 'face-net-conflict', message: `${cell} ${face} face names different nets: ${nets.join(', ')}; inspect the connection` });
  }
  return out;
}

/** Wire warnings that belong on this part: they name it, or they name a net that uses one of its pins. */
export function pinWarningsFor(owner: string, data: DataFields, doc?: Pick<OutlineFoldDoc, 'nodes'>): TagDiagnostic[] {
  const mine = new Set(
    readNets(data).filter((w) => w.net && w.pins.some((p) => p === owner || p.startsWith(owner + '.'))).map((w) => w.net as string),
  );
  return pinWireDiagnostics(data, doc).filter((d) => {
    if (d.message.includes(owner + '.') || d.message.includes(owner + '/')) return true;
    const net = /^net\.([^/\s]+)/.exec(d.message)?.[1];
    return !!net && mine.has(net);
  });
}

const pairKey = (a: string, b: string) => (a < b ? `${a}\n${b}` : `${b}\n${a}`);

function inBusRange(col: number, row: number, from: GridCell, to: GridCell): boolean {
  const c1 = Math.min(from.col, to.col);
  const c2 = Math.max(from.col, to.col);
  const r1 = Math.min(from.row, to.row);
  const r2 = Math.max(from.row, to.row);
  return col >= c1 && col <= c2 && row >= r1 && row <= r2;
}

/** Expand bus ranges and cell-face references into the same pin anchors used by nets. */
function expandedNetPins(doc: Pick<OutlineFoldDoc, 'nodes' | 'trailer'>, data: DataFields, explicit: readonly string[]): string[] {
  const nodes: OutlineNode[] = [];
  walk(doc.nodes, (n) => nodes.push(n));
  const out = [...explicit];
  const seen = new Set(out);

  for (const bus of readBuses(data)) {
    const owner = nodes.find((n) => n.writtenId === bus.owner);
    if (!owner) continue;
    const pinout = nodePinout(owner);
    if (!pinout) continue;
    const box = layoutPinBox(pinout.model, pinBoxOptions(owner, pinout.model, data));
    if (box.mode !== 'grid') continue;
    for (const pin of box.pins) {
      const col = Math.round((pin.x - PIN_GAP) / (pin.w + PIN_GAP)) + 1;
      const row = Math.round((pin.y - PIN_GAP) / (PIN_CELL_H + PIN_GAP)) + 1;
      if (!inBusRange(col, row, bus.from, bus.to)) continue;
      const anchor = pinAnchor(bus.owner, pin.name);
      if (!seen.has(anchor)) {
        out.push(anchor);
        seen.add(anchor);
      }
    }
  }

  for (let i = 0; i < out.length; i++) {
    const token = out[i]!;
    const face = token.endsWith('_');
    const base = face ? token.slice(0, -1) : token;
    const dot = base.lastIndexOf('.');
    if (dot < 1) continue;
    const owner = base.slice(0, dot);
    const pinName = base.slice(dot + 1);
    const node = nodes.find((n) => n.writtenId === owner);
    if (!node) continue;
    const pinout = nodePinout(node);
    if (!pinout) continue;
    const box = layoutPinBox(pinout.model, pinBoxOptions(node, pinout.model, data));
    if (box.mode !== 'grid') continue;
    const named = box.pins.some((pin) => pin.name === pinName);
    const cell = named ? null : parseCellAddress(pinName);
    if (cell) {
      for (const pin of box.pins) {
        const col = Math.round((pin.x - PIN_GAP) / (pin.w + PIN_GAP)) + 1;
        const row = Math.round((pin.y - PIN_GAP) / (PIN_CELL_H + PIN_GAP)) + 1;
        if (col === cell.col && row === cell.row && pin.face === (face ? 'bottom' : pin.face ?? 'top')) {
          out[i] = pinAnchor(owner, pin.name);
          break;
        }
      }
    }
  }
  return [...new Set(out)];
}

/**
 * Wires to draw: every net, then every pin jump whose two pins are not already
 * joined by a net. A jump takes the colour of a net that holds both of its pins.
 */
export function pinWires(doc: Pick<OutlineFoldDoc, 'nodes' | 'trailer'>, data?: DataFields): PinWire[] {
  return sliceCircuitRegions(doc, data).flatMap((r) => r.wires);
}

/** Colour name for each pin anchor that is on a coloured net or wire. */
export function pinColours(wires: readonly PinWire[]): Map<string, string> {
  const out = new Map<string, string>();
  for (const w of wires) {
    if (!w.colour) continue;
    for (const p of w.pins) if (!out.has(p)) out.set(p, w.colour);
  }
  return out;
}

export const WIRE_COLOURS: Record<string, string> = {
  red: '#e0302f',
  black: '#151515',
  green: '#2faa3f',
  yellow: '#e6bc00',
  orange: '#f0801a',
  blue: '#3b82f6',
  white: '#f5f5f5',
  grey: '#8a949e',
  gray: '#8a949e',
  purple: '#9b59d0',
  brown: '#9a6232',
};

export function wireStroke(colour: string): string {
  if (WIRE_COLOURS[colour]) return WIRE_COLOURS[colour]!;
  if (/^#[0-9a-f]{3}([0-9a-f]{3})?$/i.test(colour)) return colour;
  return 'var(--connector)';
}

export interface WirePort {
  anchor: string;
  x: number;
  y: number;
  side: 'n' | 'e' | 's' | 'w' | 'grid';
  cell: { x: number; y: number; w: number; h: number };
  grid: { x: number; y: number; w: number; h: number };
  pill: { x: number; y: number; w: number; h: number };
}

interface Pt {
  x: number;
  y: number;
}

type Rect = { x: number; y: number; w: number; h: number };
type Facing = 'r' | 'l';

/**
 * A wire leaves each pin, then meets in the gap between those two columns.
 * Auto across one open gap is one line when the pins are within a lane, or one
 * square step in that gap when they are not. A grid pin on the next board takes
 * that same step, then runs along its row into the pin. A contact that faces
 * away exits cleanly outside its own edge and routes around the pill. A north or south pin steps just clear of that
 * edge, then uses the same gap. route top or bottom sends the meeting run over
 * or under the boards in between. A hint moves only the pin it names. Up or
 * down on an east or west pin that already faces its partner is one lane along
 * that edge. A side hint that goes round its board takes the shorter edge.
 */


const STUB = 8;
const LANE = 16;
/** How far left of a pill the east-outlet check still calls a lane. */
const OUTLET_WINDOW = 80;
const LEFT_CHANNEL = 75;
const CORNER = 5;
const LABEL_H = 13;
const LABEL_CHAR_W = 5.6;
const ROW_GAP = 2;

type Exit = 'up' | 'down' | null;

function onOuterColumn(p: WirePort, facing: Facing): boolean {
  return facing === 'r' ? p.cell.x + p.cell.w >= p.grid.x + p.grid.w - 6 : p.cell.x <= p.grid.x + 6;
}

/**
 * Whether a pin leaves over the top or under the bottom of its pill, or straight out of
 * its side. A net with `route` set sends every pin of the net the way it names.
 * On Auto, an east or west pin stays at pin height. A grid pin leaves toward the other
 * pin, including one in the top or bottom row.
 */
function exitOf(p: WirePort, _facing: Facing, route?: BypassSide): Exit {
  if (route) return route === 'top' ? 'up' : 'down';
  if (p.side === 'n') return 'up';
  if (p.side === 's') return 'down';
  return null;
}

/** A pin that leaves straight out of its side into the column gap the wire runs down. */
function facesChannel(p: WirePort, facing: Facing): boolean {
  return exitOf(p, facing) === null && (p.side !== 'grid' || onOuterColumn(p, facing));
}

/**
 * The route each end of a routed segment leaves by. The route names the side the wire
 * passes whatever is in its way: the other end's own pill, or the boards a column-skipping
 * wire passes. An end that faces the channel reaches that pass sideways, so it leaves
 * sideways. When neither end has to go round anything, both ends leave the way the route names.
 */
function endRoutes(s: Segment): [BypassSide | undefined, BypassSide | undefined] {
  const r = s.wire.route;
  if (!r) return [undefined, undefined];
  const fa = facesChannel(s.a, faceA(s));
  const fb = facesChannel(s.b, faceB(s));
  if (fa && fb && s.colB <= s.colA + 1) return [r, r];
  return [fa ? undefined : r, fb ? undefined : r];
}

interface EndPlan {
  route?: BypassSide;
  /** Side a grid pin leaves its cell by before it turns up or down. */
  leave?: Facing;
  /** One lane along the edge, for an east or west pin that already faces its partner. */
  step?: 'up' | 'down';
}

/**
 * How one end leaves, with its exit hint applied. Up and down on a grid pin, or on
 * a pin that faces away from its partner, go over or under that board. Up or down
 * on an east or west pin that already faces its partner is one lane along that edge.
 * A side hint toward the gap leaves straight out when nothing is in the way; any
 * other side hint leaves that way and goes round its board, by the edge that
 * is closer to both pins. Which half of the board the pin sits in does not decide.
 */
function nearerEdge(p: WirePort, otherY: number): BypassSide {
  const top = p.pill.y - STUB;
  const bottom = p.pill.y + p.pill.h + STUB;
  const cost = (y: number) => Math.abs(p.y - y) + Math.abs(otherY - y);
  return cost(top) <= cost(bottom) ? 'top' : 'bottom';
}

function endPlan(p: WirePort, other: WirePort, facing: Facing, route: BypassSide | undefined, wire: PinWire): EndPlan {
  const hint = wire.exits?.[p.anchor];
  if (!hint) return route ? { route } : {};
  if (hint === 'up' || hint === 'down') {
    const facesPartner = (p.side === 'e' && facing === 'r') || (p.side === 'w' && facing === 'l');
    if (facesPartner) return { step: hint };
    return { route: hint === 'up' ? 'top' : 'bottom' };
  }
  const side: Facing = hint === 'right' ? 'r' : 'l';
  if (side === facing && facesChannel(p, facing)) return {};
  return { route: wire.route ?? nearerEdge(p, other.y), leave: side };
}

const columnFaceA = (s: Segment): Facing => (s.back ? 'l' : 'r');
const columnFaceB = (s: Segment): Facing => (s.back ? 'l' : s.colA === s.colB ? 'r' : 'l');

/**
 * The side a pin leaves on Auto. A column face that points away from the other pin is
 * turned around, so a pin does not set off left when the pin it is going to is on its right.
 * An outlet the net names, and a wire kept in one column, stay on the column face.
 */
function faceToward(s: Segment, from: WirePort, to: WirePort, columnFace: Facing): Facing {
  if (s.colA === s.colB) return columnFace;
  const hint = s.wire.exits?.[from.anchor];
  if (hint) return columnFace;
  if (to.x > from.x + 0.5 && columnFace === 'l') return 'r';
  if (to.x < from.x - 0.5 && columnFace === 'r') return 'l';
  return columnFace;
}

const faceA = (s: Segment): Facing => faceToward(s, s.a, s.b, columnFaceA(s));
const faceB = (s: Segment): Facing => faceToward(s, s.b, s.a, columnFaceB(s));
/** The column gap on the side a pin is leaving: the gap to its right, or the one to its left. */
const gapFor = (col: number, facing: Facing) => (facing === 'r' ? col : col - 1);
const gapOf = (s: Segment) => gapFor(s.colA, faceA(s));

/** Whether a wire between two pins of one column runs down the gap on the column's left. */
function sentLeft(wire: PinWire, a: WirePort, b: WirePort): boolean {
  const hints = wire.exits;
  if (!hints || (hints[a.anchor] !== 'left' && hints[b.anchor] !== 'left')) return false;
  const left = (p: WirePort) => hints[p.anchor] === 'left' || (!hints[p.anchor] && facesChannel(p, 'l'));
  return left(a) && left(b);
}

/**
 * The side of the pill a lead actually runs along. A pin sent the long way round
 * travels the side it leaves from, so it shares lanes with the wires already there.
 */
function bandOf(port: WirePort, facing: Facing, route: BypassSide | undefined): Exit {
  const kind = exitOf(port, facing, route);
  if (!route && port.side === 'grid' && isTopRow(port)) return 'up';
  if (!kind || !route || port.side === 'grid' || port.side === 'e' || port.side === 'w') return kind;
  const own = (kind === 'up' && port.side === 'n') || (kind === 'down' && port.side === 's');
  return own ? kind : kind === 'down' ? 'up' : 'down';
}

const isTopRow = (p: WirePort) => p.cell.y <= p.grid.y + 6;
const isBottomRow = (p: WirePort) => p.cell.y + p.cell.h >= p.grid.y + p.grid.h - 6;

/** A grid pin that must cross other rows to reach the top or bottom of its pill. */
function crossesRows(p: WirePort, kind: Exit): boolean {
  return p.side === 'grid' && ((kind === 'up' && !isTopRow(p)) || (kind === 'down' && !isBottomRow(p)));
}

/**
 * An east or west pin leaves on the side the wire is going. When that side is its own
 * port, it steps straight out. When the route sends it the other way, it exits cleanly
 * outward past its pin cell and pill edge, then goes around the top or bottom.
 */
function edgeLead(p: WirePort, facing: Facing, kind: Exit, out: number, top: number, bottom: number, start: Pt): Pt[] {
  const portSide: Facing = p.side === 'e' ? 'r' : 'l';
  const y = kind === 'up' ? top : bottom;
  const sideX = facing === 'r' ? p.pill.x + p.pill.w + out : p.pill.x - out;
  if (portSide === facing) return [start, { x: sideX, y: p.y }, { x: sideX, y }];
  const portOut = portSide === 'r'
    ? Math.max(p.pill.x + p.pill.w, p.cell.x + p.cell.w) + out
    : Math.min(p.pill.x, p.cell.x) - out;
  return [start, { x: portOut, y: p.y }, { x: portOut, y }, { x: sideX, y }];
}

/**
 * Rise to the lane above the pill. A north pin rises at its own x, so each outlet
 * has its own lane. A grid pin under the caption goes out to the pill side first.
 */
function riseClear(p: WirePort, facing: Facing, lane: number, top: number, outX: number, x: number, y: number): Pt[] {
  const pill = p.pill;
  if (p.side !== 'grid' || y <= pill.y + 6) return [{ x, y }, { x, y: top }, { x: outX, y: top }];
  const out = STUB + lane * LANE;
  const sideX = facing === 'r' ? pill.x + pill.w + out : pill.x - out;
  const along = Math.min(y, p.grid.y);
  return [{ x, y }, { x, y: along }, { x: sideX, y: along }, { x: sideX, y: top }];
}

/**
 * Points from a pin out to the column gap on one side of its owner pill. The last
 * point sits just outside the pill on that side. Pins that leave over the top or
 * under the bottom run along a lane that is `lane` steps further out. A grid pin in
 * a middle row, away from the outer columns, leaves along the gap above its row.
 * With `route`, the pin leaves that way whatever its place: a grid pin steps into the
 * row gap, runs along the column gap at `vx` to the top or bottom lane, and a pin on a
 * box edge goes round the side of its box when the route points away from it.
 */
function lead(p: WirePort, facing: Facing, lane: number, route?: BypassSide, vx?: number, leave?: Facing, step?: 'up' | 'down'): Pt[] {
  const pill = p.pill;
  const outX = facing === 'r' ? pill.x + pill.w + STUB : pill.x - STUB;
  const top = pill.y - STUB - lane * LANE;
  const bottom = pill.y + pill.h + STUB + lane * LANE;
  const kind = exitOf(p, facing, route);
  const start = { x: p.x, y: p.y };
  if (step) {
    const y = p.y + (step === 'down' ? 1 : -1) * LANE;
    return [start, { x: p.x, y }, { x: outX, y }];
  }
  if (leave && kind && (p.side === 'e' || p.side === 'w')) {
    const y = kind === 'up' ? top : bottom;
    const out = STUB + lane * LANE;
    const portSide: Facing = p.side === 'e' ? 'r' : 'l';
    const leaveX = leave === 'r' ? pill.x + pill.w + out : pill.x - out;
    if (leave === portSide) return leave === facing ? [start, { x: leaveX, y: p.y }, { x: leaveX, y }] : [start, { x: leaveX, y: p.y }, { x: leaveX, y }, { x: outX, y }];
    // Come back one lane further out. A there-and-back on one line is drawn straight,
    // so the named side would disappear.
    const past = kind === 'down' ? y + LANE : y - LANE;
    return [start, { x: p.x, y }, { x: leaveX, y }, { x: leaveX, y: past }, { x: outX, y: past }, { x: outX, y }];
  }
  if (leave && kind && p.side === 'grid') {
    const y = kind === 'up' ? top : bottom;
    const cy = p.cell.y + p.cell.h / 2;
    const edgeX = leave === 'r' ? p.cell.x + p.cell.w : p.cell.x;
    const out = STUB + lane * LANE;
    const gx = onOuterColumn(p, leave) ? (leave === 'r' ? pill.x + pill.w + out : pill.x - out) : edgeX + (leave === 'r' ? 1 : -1) * (PIN_GAP / 2);
    const pastOut = facing === 'r' ? gx >= outX - 0.5 : gx <= outX + 0.5;
    return pastOut ? [{ x: edgeX, y: cy }, { x: gx, y: cy }, { x: gx, y }] : [{ x: edgeX, y: cy }, { x: gx, y: cy }, { x: gx, y }, { x: outX, y }];
  }
  if (route && p.side !== 'grid' && kind) {
    const y = kind === 'up' ? top : bottom;
    const own = (kind === 'up' && p.side === 'n') || (kind === 'down' && p.side === 's');
    if (own) return p.side === 'n' ? riseClear(p, facing, lane, y, outX, start.x, start.y) : [start, { x: p.x, y }, { x: outX, y }];
    const out = STUB + lane * LANE;
    if (p.side === 'e' || p.side === 'w') return edgeLead(p, facing, kind, out, top, bottom, start);
    const near = p.side === 'n' ? pill.y - out : pill.y + pill.h + out;
    const side = facing === 'r' ? pill.x + pill.w + out : pill.x - out;
    if (p.side === 'n' && start.y > pill.y + 6) return [start, { x: side, y: start.y }, { x: side, y }];
    return [start, { x: p.x, y: near }, { x: side, y: near }, { x: side, y }];
  }
  if (p.side === 'grid') {
    const cy = p.cell.y + p.cell.h / 2;
    const cx = p.cell.x + p.cell.w / 2;
    if (route && vx !== undefined && crossesRows(p, kind)) {
      const above = kind === 'up';
      const gy = above ? p.cell.y - ROW_GAP : p.cell.y + p.cell.h + ROW_GAP;
      const y = above ? top : bottom;
      const startY = above ? p.cell.y : p.cell.y + p.cell.h;
      const outside = vx < p.grid.x - 0.5 || vx > p.grid.x + p.grid.w + 0.5;
      const gridSide = vx > p.grid.x ? p.grid.x + p.grid.w + ROW_GAP : p.grid.x - ROW_GAP;
      const out = STUB + lane * LANE;
      const pillSide = facing === 'r' ? pill.x + pill.w + out : pill.x - out;
      // Stay in the column gap until the top of the grid, then leave beside the pill.
      const cutsCaption = above && vx > pill.x + 0.5 && vx < pill.x + pill.w - 0.5 && y < p.grid.y - 0.5;
      const pts: Pt[] = [{ x: cx, y: startY }, { x: cx, y: gy }];
      if (outside) pts.push({ x: gridSide, y: gy });
      pts.push({ x: vx, y: gy });
      if (cutsCaption) pts.push({ x: vx, y: p.grid.y }, { x: pillSide, y: p.grid.y }, { x: pillSide, y });
      else pts.push({ x: vx, y }, { x: outX, y });
      return pts;
    }
    if (kind === 'up') return riseClear(p, facing, lane, top, outX, cx, p.cell.y);
    if (kind === 'down') return [{ x: cx, y: p.cell.y + p.cell.h }, { x: cx, y: bottom }, { x: outX, y: bottom }];
    // A top-row pad meets the wire in the channel under the caption: one right angle,
    // horizontal in that channel, then straight down onto the pad.
    if (isTopRow(p)) {
      const spread = LANE + lane * LANE;
      const sideX = facing === 'r' ? pill.x + pill.w + spread : pill.x - spread;
      const runY = Math.max(pill.y + 16, p.grid.y - 8 - lane * 6);
      return [{ x: cx, y: p.cell.y }, { x: cx, y: runY }, { x: sideX, y: runY }];
    }
    if (onOuterColumn(p, facing)) {
      const edgeX = facing === 'r' ? p.cell.x + p.cell.w : p.cell.x;
      const sideX = facing === 'r' ? pill.x + pill.w + LANE + lane * LANE : pill.x - LANE - lane * LANE;
      return [{ x: edgeX, y: cy }, { x: sideX, y: cy }];
    }
    const gy = p.cell.y - ROW_GAP;
    return [{ x: cx, y: p.cell.y }, { x: cx, y: gy }, { x: outX, y: gy }];
  }
  if (kind === 'up' && p.side === 'n') return riseClear(p, facing, lane, top, outX, start.x, start.y);
  if ((kind === 'up' || kind === 'down') && ((p.side === 'e' && facing === 'l') || (p.side === 'w' && facing === 'r'))) {
    return edgeLead(p, facing, kind, STUB + lane * LANE, top, bottom, start);
  }
  if (kind === 'down') return [start, { x: p.x, y: bottom }, { x: outX, y: bottom }];
  if ((p.side === 'e' && facing === 'l') || (p.side === 'w' && facing === 'r')) {
    const side: Exit = p.y <= pill.y + pill.h / 2 ? 'up' : 'down';
    return edgeLead(p, facing, side, STUB + lane * LANE, top, bottom, start);
  }
  return [start, { x: outX, y: p.y }];
}

const HANDLE_CLEAR = 13;

/**
 * Side a column-skipping wire passes the boards between its ends. `net.<name>/route`
 * decides when written. Otherwise it is the nearer of the first clear gaps above and
 * below the pins, not the far side of the tallest or lowest board in the span.
 */
function bypassSide(s: Segment, ya: number, yb: number, between: readonly Rect[]): BypassSide {
  if (s.wire.route) return s.wire.route;
  const cost = (y: number) => Math.abs(ya - y) + Math.abs(yb - y);
  const top = nearestPass('top', ya, yb, between, 0);
  const bottom = nearestPass('bottom', ya, yb, between, 0);
  return cost(top) <= cost(bottom) ? 'top' : 'bottom';
}

const HANDLE_JOG = 4;

/**
 * Steps a horizontal run around each fold handle it would cross, above or below the
 * ring on the side the run is already on, so the see-through handle stays clear.
 */
function clearHandles(points: readonly Pt[], handles: readonly Pt[]): Pt[] {
  if (!handles.length) return [...points];
  const out: Pt[] = [points[0]!];
  for (let i = 1; i < points.length; i++) {
    const a = out[out.length - 1]!;
    const b = points[i]!;
    if (Math.abs(a.y - b.y) < 0.01 && Math.abs(a.x - b.x) > 0.01) {
      const dir = Math.sign(b.x - a.x);
      const hit = handles
        .filter((h) => Math.abs(h.y - a.y) < HANDLE_CLEAR && (h.x - a.x) * dir > 0 && (b.x - h.x) * dir > HANDLE_CLEAR)
        .sort((p, q) => (p.x - q.x) * dir);
      let from = a;
      for (const h of hit) {
        const y = h.y + (a.y >= h.y ? 1 : -1) * (HANDLE_CLEAR + HANDLE_JOG);
        const x1 = (h.x - dir * HANDLE_CLEAR - from.x) * dir < 0 ? from.x : h.x - dir * HANDLE_CLEAR;
        const x2 = h.x + dir * HANDLE_CLEAR;
        if ((b.x - x2) * dir < 0) continue;
        out.push({ x: x1, y: a.y }, { x: x1, y }, { x: x2, y });
        from = { x: x2, y };
      }
      if (from !== a) out.push({ x: from.x, y: a.y });
    }
    out.push(b);
  }
  return out;
}

const fmt = (n: number) => String(Math.round(n * 10) / 10);

const LOOP_EPS = 0.05;

function loopCross(a: Pt, b: Pt, c: Pt): number {
  return (b.x - a.x) * (c.y - a.y) - (b.y - a.y) * (c.x - a.x);
}

function loopSpan(a: number, b: number, p: number): boolean {
  return p >= Math.min(a, b) - LOOP_EPS && p <= Math.max(a, b) + LOOP_EPS;
}

/** How far two collinear segments overlap. A shared endpoint alone is 0. */
function loopOverlap(a: Pt, b: Pt, c: Pt, d: Pt): number {
  const useX = Math.abs(b.x - a.x) >= Math.abs(b.y - a.y);
  const p0 = useX ? a.x : a.y;
  const p1 = useX ? b.x : b.y;
  const q0 = useX ? c.x : c.y;
  const q1 = useX ? d.x : d.y;
  return Math.min(Math.max(p0, p1), Math.max(q0, q1)) - Math.max(Math.min(p0, p1), Math.min(q0, q1));
}

/**
 * Where a wire runs back over itself. Consecutive corners may meet. Any other
 * crossing, touch, or stretch that lies on an earlier stretch is a loop.
 * Returns a short description, or null when the stroke does not meet itself.
 */
export function wireSelfLoop(points: readonly Pt[]): string | null {
  const pts: Pt[] = [];
  for (const p of points) {
    const last = pts[pts.length - 1];
    if (last && Math.abs(last.x - p.x) <= LOOP_EPS && Math.abs(last.y - p.y) <= LOOP_EPS) continue;
    pts.push(p);
  }
  const seg = (i: number) => [pts[i]!, pts[i + 1]!] as const;
  for (let i = 0; i < pts.length - 1; i++) {
    const [a, b] = seg(i);
    for (let j = i + 1; j < pts.length - 1; j++) {
      const [c, d] = seg(j);
      const ab = loopCross(a, b, c);
      const ab2 = loopCross(a, b, d);
      const cd = loopCross(c, d, a);
      const cd2 = loopCross(c, d, b);
      const collinear = Math.abs(ab) <= LOOP_EPS && Math.abs(ab2) <= LOOP_EPS && Math.abs(cd) <= LOOP_EPS && Math.abs(cd2) <= LOOP_EPS;
      if (collinear) {
        if (loopOverlap(a, b, c, d) > LOOP_EPS) {
          return 'segments ' + i + ' and ' + j + ' run along the same line (' + fmt(a.x) + ',' + fmt(a.y) + '–' + fmt(b.x) + ',' + fmt(b.y) + ' and ' + fmt(c.x) + ',' + fmt(c.y) + '–' + fmt(d.x) + ',' + fmt(d.y) + ')';
        }
        continue;
      }
      if (j === i + 1) continue;
      const proper = ab * ab2 < 0 && cd * cd2 < 0;
      const touch = (Math.abs(ab) <= LOOP_EPS && loopSpan(a.x, b.x, c.x) && loopSpan(a.y, b.y, c.y))
        || (Math.abs(ab2) <= LOOP_EPS && loopSpan(a.x, b.x, d.x) && loopSpan(a.y, b.y, d.y))
        || (Math.abs(cd) <= LOOP_EPS && loopSpan(c.x, d.x, a.x) && loopSpan(c.y, d.y, a.y))
        || (Math.abs(cd2) <= LOOP_EPS && loopSpan(c.x, d.x, b.x) && loopSpan(c.y, d.y, b.y));
      if (proper || touch) {
        return 'segments ' + i + ' and ' + j + ' cross (' + fmt(a.x) + ',' + fmt(a.y) + '–' + fmt(b.x) + ',' + fmt(b.y) + ' and ' + fmt(c.x) + ',' + fmt(c.y) + '–' + fmt(d.x) + ',' + fmt(d.y) + ')';
      }
    }
  }
  return null;
}

/** Drop points that sit on the straight line between their neighbours, so a label uses the run that is drawn. */
function straightRun(points: readonly Pt[]): Pt[] {
  const pts: Pt[] = [];
  for (const p of points) {
    const last = pts[pts.length - 1];
    if (last && Math.abs(last.x - p.x) < 0.01 && Math.abs(last.y - p.y) < 0.01) continue;
    const prev = pts[pts.length - 2];
    const straight = prev && last && ((Math.abs(prev.x - last.x) < 0.01 && Math.abs(last.x - p.x) < 0.01) || (Math.abs(prev.y - last.y) < 0.01 && Math.abs(last.y - p.y) < 0.01));
    if (straight) pts[pts.length - 1] = p;
    else pts.push(p);
  }
  return pts;
}

/** A polyline with every corner rounded by up to CORNER. */
export function roundedPath(points: readonly Pt[]): string {
  const pts: Pt[] = [];
  for (const p of points) {
    const last = pts[pts.length - 1];
    if (last && Math.abs(last.x - p.x) < 0.01 && Math.abs(last.y - p.y) < 0.01) continue;
    pts.push(p);
  }
  const kept: Pt[] = [];
  for (let i = 0; i < pts.length; i++) {
    const a = kept[kept.length - 1];
    const b = pts[i]!;
    const c = pts[i + 1];
    const straight = a && c && ((Math.abs(a.x - b.x) < 0.01 && Math.abs(b.x - c.x) < 0.01) || (Math.abs(a.y - b.y) < 0.01 && Math.abs(b.y - c.y) < 0.01));
    if (!straight) kept.push(b);
  }
  if (kept.length < 2) return '';
  let d = 'M ' + fmt(kept[0]!.x) + ' ' + fmt(kept[0]!.y);
  for (let i = 1; i < kept.length; i++) {
    const prev = kept[i - 1]!;
    const cur = kept[i]!;
    const next = kept[i + 1];
    if (!next) {
      d += ' L ' + fmt(cur.x) + ' ' + fmt(cur.y);
      continue;
    }
    const inLen = Math.abs(cur.x - prev.x) + Math.abs(cur.y - prev.y);
    const outLen = Math.abs(next.x - cur.x) + Math.abs(next.y - cur.y);
    // A step shorter than one lane stays square.
    const r = Math.min(inLen, outLen) >= LANE ? Math.min(CORNER, inLen / 2, outLen / 2) : 0;
    if (r < 0.5) {
      d += ' L ' + fmt(cur.x) + ' ' + fmt(cur.y);
      continue;
    }
    const ux = Math.sign(cur.x - prev.x);
    const uy = Math.sign(cur.y - prev.y);
    const vx = Math.sign(next.x - cur.x);
    const vy = Math.sign(next.y - cur.y);
    d += ' L ' + fmt(cur.x - ux * r) + ' ' + fmt(cur.y - uy * r) + ' Q ' + fmt(cur.x) + ' ' + fmt(cur.y) + ' ' + fmt(cur.x + vx * r) + ' ' + fmt(cur.y + vy * r);
  }
  return d;
}

const escXml = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

interface Segment {
  wire: PinWire;
  a: WirePort;
  b: WirePort;
  colA: number;
  colB: number;
  /** Both pins are in one column and the wire runs down the gap on its left. */
  back?: true;
}

interface Routed {
  wire: PinWire;
  points: Pt[];
}

const LINK_THICK = 8;
const LINK_TUCK = 2;

const near = (a: number, b: number) => Math.abs(a - b) < 0.5;

/** A capsule in the gap between two pins that share a row or a column. */
function linkRect(a: WirePort, b: WirePort): { x: number; y: number; w: number; h: number } | null {
  const ac = a.cell;
  const bc = b.cell;
  const row = near(ac.y, bc.y) && near(ac.h, bc.h);
  const col = near(ac.x, bc.x) && near(ac.w, bc.w);
  if (row === col) return null;
  if (row) {
    const left = ac.x <= bc.x ? ac : bc;
    const right = left === ac ? bc : ac;
    if (right.x < left.x + left.w - 0.5) return null;
    const x = left.x + left.w - LINK_TUCK;
    const w = right.x + LINK_TUCK - x;
    const y = left.y + left.h / 2 - LINK_THICK / 2;
    return w > LINK_TUCK ? { x, y, w, h: LINK_THICK } : null;
  }
  const top = ac.y <= bc.y ? ac : bc;
  const bot = top === ac ? bc : ac;
  if (bot.y < top.y + top.h - 0.5) return null;
  const y = top.y + top.h - LINK_TUCK;
  const h = bot.y + LINK_TUCK - y;
  const x = top.x + top.w / 2 - LINK_THICK / 2;
  return h > LINK_TUCK ? { x, y, w: LINK_THICK, h } : null;
}

function liesBetween(a: WirePort, b: WirePort, mid: WirePort): boolean {
  const row = near(a.cell.y, b.cell.y) && near(a.cell.y, mid.cell.y);
  const col = near(a.cell.x, b.cell.x) && near(a.cell.x, mid.cell.x);
  if (row === col) return false;
  if (row) {
    const x1 = Math.min(a.cell.x, b.cell.x);
    const x2 = Math.max(a.cell.x, b.cell.x);
    return mid.cell.x > x1 + 0.5 && mid.cell.x < x2 - 0.5;
  }
  const y1 = Math.min(a.cell.y, b.cell.y);
  const y2 = Math.max(a.cell.y, b.cell.y);
  return mid.cell.y > y1 + 0.5 && mid.cell.y < y2 - 0.5;
}

/** One link between each neighbouring pair. A pin in between splits the run. */
function neighbourLinks(list: readonly WirePort[]): { x: number; y: number; w: number; h: number }[] {
  const out: { x: number; y: number; w: number; h: number }[] = [];
  for (let i = 0; i < list.length; i++) {
    for (let j = i + 1; j < list.length; j++) {
      const a = list[i]!;
      const b = list[j]!;
      if (list.some((p, k) => k !== i && k !== j && liesBetween(a, b, p))) continue;
      const rect = linkRect(a, b);
      if (rect) out.push(rect);
    }
  }
  return out;
}

/**
 * Links between pins that share a net. An explicit `net.<name>/bus` range joins the pins
 * in that run. Grid pins of one net on one board join their neighbours in the same row or
 * column. The link sits in the gap, so the pin name stays visible.
 */
export function pinBusBandsSvg(buses: readonly PinBus[], ports: ReadonlyMap<string, WirePort>, wires: readonly PinWire[] = []): string {
  if (!buses.length && !wires.length) return '';
  const parts: string[] = [];
  const seen = new Set<string>();
  const paint = (net: string, colour: string, blob: { x: number; y: number; w: number; h: number }) => {
    const key = [net, Math.round(blob.x), Math.round(blob.y), Math.round(blob.w), Math.round(blob.h)].join(':');
    if (seen.has(key)) return;
    seen.add(key);
    parts.push(
      `<rect class="map-pin-bus" data-net="${escXml(net)}" data-colour="${escXml(colour)}"` +
      ` x="${fmt(blob.x)}" y="${fmt(blob.y)}" width="${fmt(blob.w)}" height="${fmt(blob.h)}"` +
      ` rx="${fmt(Math.min(blob.w, blob.h) / 2)}" style="fill:${wireStroke(colour)}"/>`,
    );
  };
  for (const wire of wires) {
    if (!wire.net) continue;
    const onPill = new Map<string, WirePort[]>();
    for (const anchor of wire.pins) {
      const p = portFor(ports, anchor);
      if (!p || p.side !== 'grid') continue;
      const k = [Math.round(p.pill.x), Math.round(p.pill.y), Math.round(p.pill.w), Math.round(p.pill.h)].join(':');
      onPill.set(k, [...(onPill.get(k) ?? []), p]);
    }
    for (const list of onPill.values()) {
      for (const blob of neighbourLinks(list)) paint(wire.net, wire.colour, blob);
    }
  }
  for (const bus of buses) {
    const inRange: WirePort[] = [];
    for (const p of ports.values()) {
      if (!p.anchor.startsWith(bus.owner + '.')) continue;
      const col = Math.round((p.cell.x - p.grid.x - PIN_GAP) / (p.cell.w + PIN_GAP)) + 1;
      const row = Math.round((p.cell.y - p.grid.y - PIN_GAP) / (PIN_CELL_H + PIN_GAP)) + 1;
      if (!inBusRange(col, row, bus.from, bus.to)) continue;
      inRange.push(p);
    }
    for (const blob of neighbourLinks(inRange)) paint(bus.net, bus.colour, blob);
  }
  return parts.length ? '<g class="map-pin-buses" pointer-events="none">' + parts.join('') + '</g>' : '';
}

function samePill(a: Rect, b: Rect): boolean {
  return a.x === b.x && a.y === b.y;
}

/**
 * The x of the vertical run for each wire end that crosses the rows of a grid to reach
 * the top or bottom of its pill, keyed by segment index and end. The run sits in the
 * column gap on the side the wire leaves by, so it passes between cells, not over
 * their labels. One run stays in that gap. Further runs leave the grid on the side
 * the wire is going, one lane apart.
 */
function runsThroughGaps(ends: readonly { i: number; side: 'a' | 'b'; port: WirePort; facing: Facing; route: BypassSide | undefined; leave?: Facing | undefined }[]): Map<string, number> {
  const gaps = new Map<string, { facing: Facing; edge: number; kind: 'up' | 'down'; port: WirePort; keys: string[] }[]>();
  for (const e of ends) {
    const kind = exitOf(e.port, e.facing, e.route);
    if (!e.route || e.leave || !kind || !crossesRows(e.port, kind)) continue;
    const edge = e.facing === 'r' ? e.port.cell.x + e.port.cell.w : e.port.cell.x;
    const key = [Math.round(e.port.pill.x), Math.round(e.port.pill.y), e.facing, Math.round(edge)].join(':');
    const list = gaps.get(key) ?? [];
    const same = list.find((m) => m.port.anchor === e.port.anchor && m.kind === kind);
    if (same) same.keys.push(e.i + e.side);
    else list.push({ facing: e.facing, edge, kind, port: e.port, keys: [e.i + e.side] });
    gaps.set(key, list);
  }
  const out = new Map<string, number>();
  for (const list of gaps.values()) {
    const ups = list.filter((m) => m.kind === 'up').sort((p, q) => p.port.cell.y - q.port.cell.y);
    const downs = list.filter((m) => m.kind === 'down').sort((p, q) => q.port.cell.y - p.port.cell.y);
    const ordered = [...ups, ...downs];
    ordered.forEach((m, k) => {
      const sign = m.facing === 'r' ? 1 : -1;
      const x = ordered.length === 1
        ? m.edge + sign * (PIN_GAP / 2)
        : (m.facing === 'r' ? m.port.grid.x + m.port.grid.w : m.port.grid.x) + sign * (STUB + k * LANE);
      for (const key of m.keys) out.set(key, x);
    });
  }
  return out;
}

/**
 * Order of two wires across a column gap, left to right, so their runs cross as little
 * as they can. A wire that comes back to the column it left keeps next to that column,
 * the shorter inside the longer. Between them, the wires that climb to the right come
 * first, the one that ends highest first, then the ones that fall, the one that ends
 * lowest first. A wire passing over or under boards counts as ending at the top or the bottom.
 */
function channelOrder(segments: readonly Segment[], leads: readonly { a: Pt[]; b: Pt[] }[], sideOf: readonly (BypassSide | null)[], g: number, p: number, q: number): number {
  const ends = (i: number): { back: boolean; from: number; to: number } => {
    const s = segments[i]!;
    const ya = leads[i]!.a.at(-1)!.y;
    const yb = leads[i]!.b.at(-1)!.y;
    if (s.colA === s.colB) return { back: true, from: ya, to: yb };
    const pass = sideOf[i] === 'top' ? -Infinity : sideOf[i] === 'bottom' ? Infinity : null;
    if (pass === null) return { back: false, from: ya, to: yb };
    return g === s.colA ? { back: false, from: ya, to: pass } : { back: false, from: pass, to: yb };
  };
  const rank = (i: number, e: ReturnType<typeof ends>) => (e.back ? (segments[i]!.back ? 3 : 0) : e.to < e.from ? 1 : 2);
  const a = ends(p);
  const b = ends(q);
  if (rank(p, a) !== rank(q, b)) return rank(p, a) - rank(q, b);
  if (a.back) return (segments[p]!.back ? -1 : 1) * (Math.abs(a.to - a.from) - Math.abs(b.to - b.from)) || p - q;
  if (rank(p, a) === 1) return a.to - b.to || b.from - a.from || p - q;
  return b.to - a.to || b.from - a.from || p - q;
}

/** Pixels to keep clear of a pill so its wires, and one label, are not on the next board. */
export interface WireRoom {
  around: { x: number; y: number; w: number; h: number; top: number; right: number; bottom: number; left: number }[];
  /** Clear space between column i and column i + 1, pill edge to pill edge. */
  columnGap: number[];
  /** Space to the left of the first column. */
  outerLeft: number;
  /** Space to the right of the last column. */
  outerRight: number;
}

const WIRE_AIR = 6;

interface WireHalo {
  top: number;
  right: number;
  bottom: number;
  left: number;
}

/**
 * How far the wires stand off each board, and how wide each column gap has to be
 * for the channel and the lanes beside the boards. The map pack uses this so a
 * board is not drawn on top of the wires of the board next to it.
 */
export function pinWireRoom(wires: readonly PinWire[], ports: ReadonlyMap<string, WirePort>, pills: readonly Rect[]): WireRoom {
  return planPinWires(wires, ports, pills)?.room ?? { around: [], columnGap: [], outerLeft: 0, outerRight: 0 };
}

/**
 * SVG for the wires whose pins are on drawn pin boxes. Boards are grouped into
 * columns by their left edge. A wire between two columns leaves its pin for the
 * gap beside the board, runs down its own channel in the gap and enters the other
 * pin from the gap on that side. A wire that skips a column passes over the top of
 * the boards in between. Each wire carries a label of its colour and net name.
 */
export function pinWiresSvg(wires: readonly PinWire[], ports: ReadonlyMap<string, WirePort>, pills: readonly Rect[], handles: readonly Pt[] = []): string {
  const plan = planPinWires(wires, ports, pills, handles);
  if (!plan) return '';
  const { routed } = plan;
  const lines = routed.flatMap(({ wire, points }) => points.slice(1).map((b, k) => ({ wire, a: points[k]!, b })));
  const placed: Rect[] = [];
  const labelled = new Set<string>();
  const parts: string[] = ['<g class="map-pin-wires" pointer-events="none">'];
  const hits: string[] = [];
  const labels: string[] = [];
  routed.forEach(({ wire, points }) => {
    const d = roundedPath(points);
    if (!d) return;
    const halo = wire.colour === 'white' ? 'map-pin-wire-halo is-dark' : wire.colour === 'black' ? 'map-pin-wire-halo is-light' : 'map-pin-wire-halo';
    parts.push('<path class="' + halo + '" d="' + d + '"/>');
    const dash = wire.underside ? ' stroke-dasharray="7 5"' : '';
    parts.push('<path class="map-pin-wire" data-net="' + escXml(wire.net ?? '') + '" data-colour="' + escXml(wire.colour) + '" d="' + d + '"' + dash + ' style="stroke:' + wireStroke(wire.colour) + '"/>');
    if (wire.net) hits.push('<path class="map-pin-wire-hit" data-net="' + escXml(wire.net) + '" d="' + d + '"/>');
    const text = [wire.colour, wire.net && wire.net !== wire.colour ? wire.net : ''].filter(Boolean).join(' ');
    if (!text) return;
    const w = Math.ceil(text.length * LABEL_CHAR_W) + 10;
    const others = lines.filter((l) => l.wire !== wire && (wire.net === null || l.wire.net !== wire.net));
    const spot = labelSpot(straightRun(points), w, [...placed, ...pills, ...handles.map((h) => ({ x: h.x - 170, y: h.y - 2, w: 340, h: 4 }))], others);
    if (!spot || (spot.crossed && wire.net && labelled.has(wire.net))) return;
    if (wire.net) labelled.add(wire.net);
    placed.push({ x: spot.x - w / 2, y: spot.y - LABEL_H / 2, w, h: LABEL_H });
    labels.push(
      '<g class="map-pin-wire-tag"><rect x="' + fmt(spot.x - w / 2) + '" y="' + fmt(spot.y - LABEL_H / 2) + '" width="' + w + '" height="' + LABEL_H +
        '" rx="6" ry="6" style="stroke:' + wireStroke(wire.colour) + '"/><text x="' + fmt(spot.x) + '" y="' + fmt(spot.y + 3.5) + '" text-anchor="middle">' + escXml(text) + '</text></g>',
    );
  });
  parts.push(...labels);
  if (hits.length) parts.push('<g class="map-pin-wire-hits">' + hits.join('') + '</g>');
  parts.push('</g>');
  return parts.join('');
}

/** The drawn port for a pin token. `owner.pin_` is the underside of the same hole as `owner.pin`. */
function portFor(ports: ReadonlyMap<string, WirePort>, token: string): WirePort | undefined {
  const hit = ports.get(token);
  if (hit) return hit;
  if (!token.endsWith('_')) return undefined;
  const base = ports.get(token.slice(0, -1));
  return base ? { ...base, anchor: token } : undefined;
}

function planPinWires(wires: readonly PinWire[], ports: ReadonlyMap<string, WirePort>, pills: readonly Rect[], handles: readonly Pt[] = []): { routed: Routed[]; room: WireRoom } | null {
  // Cluster pills into columns by overlapping x-intervals so siblings whose parents had
  // slightly different widths still share one logical column.
  const portPills: Rect[] = [];
  for (const p of ports.values()) {
    if (!portPills.some((q) => samePill(q, p.pill))) portPills.push(p.pill);
  }
  portPills.sort((a, b) => a.x - b.x || a.w - b.w);
  const colBounds: { left: number; right: number; pills: Rect[] }[] = [];
  for (const p of portPills) {
    const cur = colBounds[colBounds.length - 1];
    if (cur && p.x < cur.right - 1) {
      cur.right = Math.max(cur.right, p.x + p.w);
      cur.pills.push(p);
    } else {
      colBounds.push({ left: p.x, right: p.x + p.w, pills: [p] });
    }
  }
  const lefts = colBounds.map((c) => Math.round(c.left));
  const colOfRect = (r: Rect) => {
    const hit = colBounds.findIndex((c) => c.pills.some((q) => samePill(q, r)));
    if (hit >= 0) return hit;
    const mid = r.x + r.w / 2;
    const bySpan = colBounds.findIndex((c) => mid >= c.left - 1 && mid <= c.right + 1);
    if (bySpan >= 0) return bySpan;
    let best = 0;
    let bestDist = Infinity;
    for (let i = 0; i < colBounds.length; i++) {
      const d = Math.abs(r.x - colBounds[i]!.left);
      if (d < bestDist) { bestDist = d; best = i; }
    }
    return best;
  };
  const colOf = (p: WirePort) => colOfRect(p.pill);
  const segments: Segment[] = [];
  for (const wire of wires) {
    for (let i = 0; i + 1 < wire.pins.length; i++) {
      let a = portFor(ports, wire.pins[i]!);
      let b = portFor(ports, wire.pins[i + 1]!);
      if (!a || !b || samePill(a.pill, b.pill)) continue;
      if (colOf(a) > colOf(b)) [a, b] = [b, a];
      const back = colOf(a) === colOf(b) && sentLeft(wire, a, b);
      segments.push({ wire, a, b, colA: colOf(a), colB: colOf(b), ...(back ? { back: true as const } : {}) });
    }
  }
  if (!segments.length) return null;

  const rightEdge = (col: number) => {
    const b = colBounds[col];
    const extra = pills.filter((p) => colOfRect(p) === col).map((p) => p.x + p.w);
    return Math.max(b ? b.right : 0, ...extra);
  };
  const gapCentre = (g: number) => (g < 0 ? lefts[0]! - LEFT_CHANNEL : (rightEdge(g) + (lefts[g + 1] ?? rightEdge(g) + 120)) / 2);

  const plans = segments.map((s) => {
    const [ra, rb] = endRoutes(s);
    return [endPlan(s.a, s.b, faceA(s), ra, s.wire), endPlan(s.b, s.a, faceB(s), rb, s.wire)] as const;
  });
  const ends = segments.flatMap((s, i) => [
    { i, side: 'a' as const, port: s.a, facing: faceA(s), route: plans[i]![0].route, leave: plans[i]![0].leave },
    { i, side: 'b' as const, port: s.b, facing: faceB(s), route: plans[i]![1].route, leave: plans[i]![1].leave },
  ]);
  const vxOf = runsThroughGaps(ends);
  const sortX = (e: (typeof ends)[number]) => vxOf.get(e.i + e.side) ?? e.port.x;
  const laneOf = new Map<string, number>();
  const groups = new Map<string, typeof ends>();
  for (const e of ends) {
    const band = bandOf(e.port, e.facing, e.route);
    const away = (e.port.side === 'e' && e.facing === 'l') || (e.port.side === 'w' && e.facing === 'r');
    const awayBand = away ? (e.port.y <= e.port.pill.y + e.port.pill.h / 2 ? 'up' : 'down') : null;
    const slot = band ?? awayBand;
    if (!slot) continue;
    const key = [Math.round(e.port.pill.x), Math.round(e.port.pill.y), slot, e.facing].join(':');
    groups.set(key, [...(groups.get(key) ?? []), e]);
  }
  for (const [key, list] of groups) {
    const parts = key.split(':');
    const facing = parts[3];
    const stub = parts[2] === 'stub';
    list.sort((p, q) => (stub ? p.port.y - q.port.y || p.port.x - q.port.x : sortX(p) - sortX(q)));
    list.forEach((e, idx) => {
      const outward = facing === 'r' ? list.length - 1 - idx : idx;
      laneOf.set(e.i + e.side, outward);
    });
  }
  // Runs over or under one pill that leave for opposite gaps share lanes only when they cannot meet.
  for (const [key, left] of groups) {
    const [x, y, kind, facing] = key.split(':');
    if (facing !== 'l' || kind === 'stub') continue;
    const right = groups.get([x, y, kind, 'r'].join(':'));
    if (!right) continue;
    if (Math.min(...right.map(sortX)) >= Math.max(...left.map(sortX))) continue;
    for (const e of right) laneOf.set(e.i + e.side, laneOf.get(e.i + e.side)! + left.length);
  }
  const leads = segments.map((s, i) => ({
    a: lead(s.a, faceA(s), laneOf.get(i + 'a') ?? 0, plans[i]![0].route, vxOf.get(i + 'a'), plans[i]![0].leave, plans[i]![0].step),
    b: lead(s.b, faceB(s), laneOf.get(i + 'b') ?? 0, plans[i]![1].route, vxOf.get(i + 'b'), plans[i]![1].leave, plans[i]![1].step),
  }));
  const haloKey = (p: Rect) => [Math.round(p.x), Math.round(p.y), Math.round(p.w), Math.round(p.h)].join(':');
  const halos = new Map<string, WireHalo>();
  const haloOf = (p: Rect): WireHalo => {
    const k = haloKey(p);
    let h = halos.get(k);
    if (!h) {
      h = { top: 0, right: 0, bottom: 0, left: 0 };
      halos.set(k, h);
    }
    return h;
  };
  const grow = (p: Rect, pt: Pt) => {
    const h = haloOf(p);
    h.top = Math.max(h.top, p.y - pt.y);
    h.bottom = Math.max(h.bottom, pt.y - (p.y + p.h));
    h.right = Math.max(h.right, pt.x - (p.x + p.w));
    h.left = Math.max(h.left, p.x - pt.x);
  };
  segments.forEach((s, i) => {
    for (const pt of leads[i]!.a) grow(s.a.pill, pt);
    for (const pt of leads[i]!.b) grow(s.b.pill, pt);
  });

  const sameGap = (s: Segment) => gapFor(s.colA, faceA(s)) === gapFor(s.colB, faceB(s));
  const sideOf = segments.map((s, i) => {
    if (s.colB <= s.colA + 1 && sameGap(s)) return null;
    const between = pills.filter((p) => { const c = colOfRect(p); return c > s.colA && c < s.colB; });
    return bypassSide(s, leads[i]!.a.at(-1)!.y, leads[i]!.b.at(-1)!.y, between);
  });
  const laneIn = new Map<number, number[]>();
  segments.forEach((s, i) => {
    const gaps = sameGap(s) ? [gapOf(s)] : [gapFor(s.colA, faceA(s)), gapFor(s.colB, faceB(s))];
    for (const g of new Set(gaps)) laneIn.set(g, [...(laneIn.get(g) ?? []), i]);
  });

  // Collect fixed vertical segments from pill-local leads and their per-column overhang.
  interface VertRun { x: number; y0: number; y1: number; segIdx: number; }
  interface HorizRun { y: number; x0: number; x1: number; segIdx: number; }
  const fixedVerts: VertRun[] = [];
  const placedHoriz: HorizRun[] = [];
  const leadRightExtent = new Array<number>(lefts.length).fill(0);
  const leadLeftExtent = new Array<number>(lefts.length).fill(0);

  const recordLeadSegments = (pts: readonly Pt[], col: number, segIdx: number) => {
    for (let k = 1; k < pts.length; k++) {
      const p0 = pts[k - 1]!;
      const p1 = pts[k]!;
      if (Math.abs(p0.x - p1.x) < 0.5 && Math.abs(p0.y - p1.y) > 0.5) {
        const y0 = Math.min(p0.y, p1.y);
        const y1 = Math.max(p0.y, p1.y);
        fixedVerts.push({ x: p0.x, y0, y1, segIdx });
        if (col >= 0 && col < lefts.length) {
          const re = rightEdge(col);
          if (p0.x > re + 0.5) leadRightExtent[col] = Math.max(leadRightExtent[col]!, p0.x - re);
          if (p0.x < lefts[col]! - 0.5) leadLeftExtent[col] = Math.max(leadLeftExtent[col]!, lefts[col]! - p0.x);
        }
      } else if (Math.abs(p0.y - p1.y) < 0.5 && Math.abs(p0.x - p1.x) > 0.5) {
        placedHoriz.push({ y: p0.y, x0: Math.min(p0.x, p1.x), x1: Math.max(p0.x, p1.x), segIdx });
      }
    }
  };
  segments.forEach((s, i) => {
    recordLeadSegments(leads[i]!.a, s.colA, i);
    recordLeadSegments(leads[i]!.b, s.colB, i);
  });

  const bypassRank = (i: number, side: BypassSide) => {
    const s = segments[i]!;
    let rank = 0;
    for (let j = 0; j < segments.length; j++) {
      if (j === i || sideOf[j] !== side) continue;
      const o = segments[j]!;
      if (o.colB <= o.colA + 1) continue;
      const contains = s.colA <= o.colA && s.colB >= o.colB && (s.colA !== o.colA || s.colB !== o.colB);
      const overlap = s.colA < o.colB && o.colA < s.colB;
      if (contains || (overlap && j < i)) rank++;
    }
    return rank;
  };

  // Pre-compute non-overlapping bypass y for multi-column / opposite-gap segments.
  const passY: (number | null)[] = new Array(segments.length).fill(null);
  const bypassSpans: { colA: number; colB: number; y: number }[] = [];
  segments.forEach((s, i) => {
    if (sideOf[i] === null) return;
    const side = sideOf[i]!;
    const ya = leads[i]!.a.at(-1)!.y;
    const yb = leads[i]!.b.at(-1)!.y;
    const between = pills.filter((p) => { const c = colOfRect(p); return c > s.colA && c < s.colB; });
    let y = nearestPass(side, ya, yb, between, bypassRank(i, side));
    const dir = side === 'top' ? -1 : 1;
    for (let guard = 0; guard < 32; guard++) {
      const hitPill = between.some((p) => y > p.y - STUB && y < p.y + p.h + STUB);
      const hitBypass = bypassSpans.some((b) => b.colA < s.colB && s.colA < b.colB && Math.abs(b.y - y) < LANE - 1);
      if (!hitPill && !hitBypass) break;
      y += dir * LANE;
    }
    passY[i] = y;
    bypassSpans.push({ colA: s.colA, colB: s.colB, y });
  });

  const sideExit = (p: WirePort, facing: Facing) => exitOf(p, facing) === null || p.side === 'n' || p.side === 's';
  const openSpan = (s: Segment, i: number) => {
    const ya = leads[i]!.a.at(-1)!.y;
    const yb = leads[i]!.b.at(-1)!.y;
    const gapOpen = s.b.pill.x >= s.a.pill.x + s.a.pill.w + 4;
    const y0 = Math.min(ya, yb);
    const y1 = Math.max(ya, yb);
    const blocked = pills.some((p) => {
      if (samePill(p, s.a.pill) || samePill(p, s.b.pill)) return false;
      const inGap = p.x + p.w > s.a.pill.x + s.a.pill.w + 1 && p.x < s.b.pill.x - 1;
      return inGap && p.y < y1 + 1 && p.y + p.h > y0 - 1;
    });
    return gapOpen && !blocked && !s.wire.route && !plans[i]![0].route && !plans[i]![1].route
      && sideExit(s.a, faceA(s)) && sideExit(s.b, faceB(s));
  };
  const facesPartner = (p: WirePort, facing: Facing) =>
    (p.side === 'e' && facing === 'r') || (p.side === 'w' && facing === 'l') || p.side === 'grid';
  const level = (pts: Pt[]) => pts.length === 2 && Math.abs(pts[0]!.y - pts[1]!.y) < 0.5;
  const foreign = (s: Segment, a: Pt, b: Pt) => pills.some((p) => {
    if (samePill(p, s.a.pill) || samePill(p, s.b.pill)) return false;
    const x0 = Math.min(a.x, b.x);
    const xh = Math.max(a.x, b.x);
    const y0 = Math.min(a.y, b.y);
    const yh = Math.max(a.y, b.y);
    return xh > p.x + 1 && x0 < p.x + p.w - 1 && yh > p.y + 1 && y0 < p.y + p.h - 1;
  });

  // Identify direct horizontal spans that need no vertical trunk.
  const directMode: ('straight' | 'level' | null)[] = segments.map((s, i) => {
    if (!sameGap(s) || sideOf[i] !== null || !openSpan(s, i)) return null;
    const la = leads[i]!.a;
    const lb = leads[i]!.b;
    const ya = la.at(-1)!.y;
    const yb = lb.at(-1)!.y;
    const dy = Math.abs(ya - yb);
    const ga = gapFor(s.colA, faceA(s));
    const list = laneIn.get(ga) ?? [i];
    const bundle = list.length > 1 && list.some((j) => Math.abs(leads[j]!.a.at(-1)!.y - leads[j]!.b.at(-1)!.y) > LANE);
    const toward = facesPartner(s.a, faceA(s)) && facesPartner(s.b, faceB(s));
    if ((dy <= 0.5 || (dy <= LANE && !bundle)) && toward && level(la) && level(lb) && !foreign(s, la[0]!, lb[0]!)) return 'straight';
    if (dy <= 0.5) return 'level';
    return null;
  });

  interface TrunkReq {
    gap: number;
    y0: number;
    y1: number;
    leftY: number[];
    rightY: number[];
    segIdx: number;
    kind: 'single' | 'a' | 'b';
    track: number;
    x: number;
  }
  const trunksByGap = new Map<number, TrunkReq[]>();
  const singleTrunk = new Map<number, TrunkReq>();
  const aTrunk = new Map<number, TrunkReq>();
  const bTrunk = new Map<number, TrunkReq>();

  const addTrunk = (req: TrunkReq) => {
    const list = trunksByGap.get(req.gap) ?? [];
    list.push(req);
    trunksByGap.set(req.gap, list);
  };

  segments.forEach((s, i) => {
    if (directMode[i]) return;
    const ya = leads[i]!.a.at(-1)!.y;
    const yb = leads[i]!.b.at(-1)!.y;
    const fa = faceA(s);
    const fb = faceB(s);
    const ga = gapFor(s.colA, fa);
    const gb = gapFor(s.colB, fb);
    if (sameGap(s) && sideOf[i] === null) {
      const leftY: number[] = [];
      const rightY: number[] = [];
      if (fa === 'r') leftY.push(ya); else rightY.push(ya);
      if (fb === 'r') leftY.push(yb); else rightY.push(yb);
      const req: TrunkReq = { gap: ga, y0: Math.min(ya, yb), y1: Math.max(ya, yb), leftY, rightY, segIdx: i, kind: 'single', track: 0, x: 0 };
      singleTrunk.set(i, req);
      addTrunk(req);
    } else {
      const py = passY[i]!;
      const leftA: number[] = [];
      const rightA: number[] = [];
      if (fa === 'r') leftA.push(ya); else rightA.push(ya);
      if (gb > ga) rightA.push(py); else if (gb < ga) leftA.push(py);
      const leftB: number[] = [];
      const rightB: number[] = [];
      if (ga < gb) leftB.push(py); else if (ga > gb) rightB.push(py);
      if (fb === 'r') leftB.push(yb); else rightB.push(yb);
      const ra: TrunkReq = { gap: ga, y0: Math.min(ya, py), y1: Math.max(ya, py), leftY: leftA, rightY: rightA, segIdx: i, kind: 'a', track: 0, x: 0 };
      const rb: TrunkReq = { gap: gb, y0: Math.min(py, yb), y1: Math.max(py, yb), leftY: leftB, rightY: rightB, segIdx: i, kind: 'b', track: 0, x: 0 };
      aTrunk.set(i, ra);
      bTrunk.set(i, rb);
      addTrunk(ra);
      addTrunk(rb);
    }
  });

  const coveredIn = (x: number, y0: number, y1: number) =>
    pills.find((p) => x > p.x + 1 && x < p.x + p.w - 1 && Math.max(y0, y1) > p.y + 1 && Math.min(y0, y1) < p.y + p.h - 1);

  const placedVerts: VertRun[] = [...fixedVerts];
  const vertFree = (x: number, y0: number, y1: number, segIdx: number) => {
    if (coveredIn(x, y0, y1)) return false;
    return !placedVerts.some((v) => v.segIdx !== segIdx && Math.abs(v.x - x) < 4 && Math.min(v.y1, y1) - Math.max(v.y0, y0) > -2);
  };

  /** Crossings caused when trunk left sits at a smaller x than trunk right. */
  const trunkCrossings = (left: TrunkReq, right: TrunkReq): number => {
    let c = 0;
    for (const y of left.rightY) if (y > right.y0 + 0.5 && y < right.y1 - 0.5) c++;
    for (const y of right.leftY) if (y > left.y0 + 0.5 && y < left.y1 - 0.5) c++;
    return c;
  };
  const trackCrossings = (a: readonly TrunkReq[], b: readonly TrunkReq[]): number => {
    let c = 0;
    for (const p of a) for (const q of b) c += trunkCrossings(p, q);
    return c;
  };
  const tracksOverlap = (a: TrunkReq, b: TrunkReq) => Math.min(a.y1, b.y1) - Math.max(a.y0, b.y0) > -2;

  const gapTrackCount = new Map<number, number>();
  for (const [g, reqs] of trunksByGap) {
    // Partition into connected y-overlap components so independent vertical bundles order tracks without interfering.
    const byTop = [...reqs].sort((p, q) => p.y0 - q.y0 || p.y1 - q.y1 || p.segIdx - q.segIdx);
    const components: TrunkReq[][] = [];
    let cur: TrunkReq[] = [];
    let curMaxY = -Infinity;
    for (const req of byTop) {
      if (cur.length && req.y0 - curMaxY >= 2) {
        components.push(cur);
        cur = [req];
        curMaxY = req.y1;
      } else {
        cur.push(req);
        curMaxY = Math.max(curMaxY, req.y1);
      }
    }
    if (cur.length) components.push(cur);

    const dir = g < 0 ? -1 : 1;
    let maxTracks = 0;
    for (const comp of components) {
      const tracks: TrunkReq[][] = [];
      for (const req of comp) {
        let placed = false;
        for (let t = 0; t < tracks.length; t++) {
          const cand = tracks[t]!;
          if (cand.some((iv) => tracksOverlap(iv, req))) continue;
          let conflict = false;
          for (let s = 0; s < tracks.length; s++) {
            if (s === t) continue;
            const other = tracks[s]!;
            const curPref = trackCrossings(other, cand) - trackCrossings(cand, other);
            const reqPref = trackCrossings(other, [req]) - trackCrossings([req], other);
            if ((curPref > 0 && reqPref < 0) || (curPref < 0 && reqPref > 0)) {
              conflict = true;
              break;
            }
          }
          if (!conflict) {
            cand.push(req);
            placed = true;
            break;
          }
        }
        if (!placed) tracks.push([req]);
      }

      const k = tracks.length;
      const cost: number[][] = Array.from({ length: k }, (_, i) =>
        Array.from({ length: k }, (_, j) => (i === j ? 0 : trackCrossings(tracks[i]!, tracks[j]!))),
      );
      const order = Array.from({ length: k }, (_, i) => i);
      const fanKey = (t: readonly TrunkReq[]) => {
        const r = t[0]!;
        const yL = r.leftY[0];
        const yR = r.rightY[0];
        if (yL !== undefined && yR !== undefined) return yL < yR ? -yL : yL;
        return r.y0;
      };
      order.sort((a, b) => fanKey(tracks[a]!) - fanKey(tracks[b]!) || tracks[a]![0]!.y0 - tracks[b]![0]!.y0 || tracks[a]![0]!.segIdx - tracks[b]![0]!.segIdx);
      for (let pass = 0; pass < k * 4; pass++) {
        let improved = false;
        for (let i = 0; i < k - 1; i++) {
          const u = order[i]!;
          const v = order[i + 1]!;
          if (cost[v]![u]! < cost[u]![v]!) {
            order[i] = v;
            order[i + 1] = u;
            improved = true;
          }
        }
        if (!improved) break;
      }

      for (let pos = 0; pos < k; pos++) {
        const trackIdx = dir > 0 ? pos : k - 1 - pos;
        for (const req of tracks[order[pos]!]!) req.track = trackIdx;
      }
      if (k > maxTracks) maxTracks = k;
    }
    gapTrackCount.set(g, maxTracks);

    let baseX: number;
    if (g < 0) {
      baseX = (lefts[0] ?? 0) - Math.max(LEFT_CHANNEL, (leadLeftExtent[0] ?? 0) + LANE);
    } else if (g >= lefts.length - 1) {
      const last = lefts.length - 1;
      baseX = rightEdge(last) + Math.max(STUB + LANE, (leadRightExtent[last] ?? 0) + LANE);
    } else {
      const padL = (leadRightExtent[g] ?? 0) > 0 ? leadRightExtent[g]! + LANE : STUB;
      const padR = (leadLeftExtent[g + 1] ?? 0) > 0 ? leadLeftExtent[g + 1]! + LANE : STUB;
      const leftClear = rightEdge(g) + Math.max(STUB, padL);
      const rightClear = lefts[g + 1]! - Math.max(STUB, padR);
      const span = Math.max(0, maxTracks - 1) * LANE;
      baseX = rightClear - leftClear > span ? leftClear + (rightClear - leftClear - span) / 2 : leftClear;
    }

    const ordered = [...reqs].sort((a, b) => a.track - b.track || a.y0 - b.y0 || a.segIdx - b.segIdx);
    for (const req of ordered) {
      let x = baseX + dir * req.track * LANE;
      for (let guard = 0; guard < 64; guard++) {
        if (vertFree(x, req.y0, req.y1, req.segIdx)) break;
        const hit = coveredIn(x, req.y0, req.y1);
        if (hit) x = dir > 0 ? hit.x + hit.w + STUB : hit.x - STUB;
        else x += dir * LANE;
      }
      req.x = x;
      placedVerts.push({ x, y0: req.y0, y1: req.y1, segIdx: req.segIdx });
    }
  }

  const cuts = (a: Pt, b: Pt) =>
    pills.some((p) => {
      const x0 = Math.min(a.x, b.x);
      const xh = Math.max(a.x, b.x);
      const y0 = Math.min(a.y, b.y);
      const yh = Math.max(a.y, b.y);
      return xh > p.x + 1 && x0 < p.x + p.w - 1 && yh > p.y + 1 && y0 < p.y + p.h - 1;
    });

  const horizHits = (y: number, x0: number, x1: number, segIdx: number) => {
    const lo = Math.min(x0, x1);
    const hi = Math.max(x0, x1);
    if (hi - lo < 0.5) return false;
    return placedHoriz.some((h) => h.segIdx !== segIdx && Math.abs(h.y - y) < 4 && Math.min(h.x1, hi) - Math.max(h.x0, lo) > 0.5);
  };

  const recordPoints = (pts: readonly Pt[], segIdx: number) => {
    for (let k = 1; k < pts.length; k++) {
      const a = pts[k - 1]!;
      const b = pts[k]!;
      if (Math.abs(a.y - b.y) < 0.5 && Math.abs(a.x - b.x) > 0.5) {
        placedHoriz.push({ y: a.y, x0: Math.min(a.x, b.x), x1: Math.max(a.x, b.x), segIdx });
      }
    }
  };

  const routed: Routed[] = segments.map((s, i) => {
    const la = leads[i]!.a;
    const lb = leads[i]!.b;
    const ya = la.at(-1)!.y;
    const yb = lb.at(-1)!.y;
    const mode = directMode[i];
    if (mode === 'straight') {
      const pts = clearHandles([la[0]!, lb[0]!], handles);
      recordPoints(pts, i);
      return { wire: s.wire, points: pts };
    }
    if (mode === 'level') {
      const pts = clearHandles([...la, ...[...lb].reverse()], handles);
      recordPoints(pts, i);
      return { wire: s.wire, points: pts };
    }

    const points: Pt[] = [...la];
    const join = (from: Pt, to: Pt) => {
      if (!cuts(from, to)) {
        points.push(to);
        return;
      }
      const blocked = pills.filter((p) => cuts(from, { x: to.x, y: from.y }) || cuts({ x: from.x, y: to.y }, to) || cuts(from, to));
      const side = bypassSide(s, from.y, to.y, blocked);
      let y = nearestPass(side, from.y, to.y, blocked, 0);
      const dir = side === 'top' ? -1 : 1;
      for (let guard = 0; guard < 16; guard++) {
        if (!horizHits(y, from.x, to.x, i) && !cuts({ x: from.x, y }, { x: to.x, y })) break;
        y += dir * LANE;
      }
      points.push({ x: from.x, y }, { x: to.x, y }, to);
    };

    const findClearY = (wantY: number, x0: number, x1: number, segIdx: number) => {
      for (let step = 1; step <= 16; step++) {
        for (const sign of [1, -1]) {
          const cand = wantY + sign * step * LANE;
          if (!horizHits(cand, x0, x1, segIdx) && !cuts({ x: x0, y: cand }, { x: x1, y: cand })) return cand;
        }
      }
      return wantY;
    };

    const single = singleTrunk.get(i);
    if (single) {
      const x = single.x;
      const endA = points[points.length - 1]!;
      const dest = lb.at(-1)!;
      if (Math.abs(endA.x - x) > 0.5 && horizHits(ya, endA.x, x, i)) {
        const trackA = findClearY(ya, endA.x, x, i);
        points.push({ x: endA.x, y: trackA }, { x, y: trackA });
      } else {
        join(endA, { x, y: ya });
      }
      if (Math.abs(dest.x - x) > 0.5 && horizHits(yb, x, dest.x, i)) {
        const trackY = findClearY(yb, x, dest.x, i);
        join(points[points.length - 1]!, { x, y: trackY });
        points.push({ x: dest.x, y: trackY });
        if (Math.abs(dest.y - trackY) > 0.5) points.push({ x: dest.x, y: dest.y });
      } else {
        join(points[points.length - 1]!, { x, y: yb });
      }
      points.push(...[...lb].reverse());
    } else {
      const x1 = aTrunk.get(i)!.x;
      const x2 = bTrunk.get(i)!.x;
      const between = pills.filter((p) => { const c = colOfRect(p); return c > s.colA && c < s.colB; });
      const side = sideOf[i] ?? bypassSide(s, ya, yb, between);
      const k = bypassRank(i, side);
      let y = passY[i] ?? nearestPass(side, ya, yb, between, k);
      const dir = side === 'top' ? -1 : 1;
      for (let guard = 0; guard < 16; guard++) {
        if (!horizHits(y, x1, x2, i) && !cuts({ x: x1, y }, { x: x2, y })) break;
        y += dir * LANE;
      }
      const overlapsX = (a: Rect, b: Rect) => a.x < b.x + b.w - 0.5 && b.x < a.x + a.w - 0.5;
      const nearWire = STUB + (k + 1) * LANE + LABEL_H;
      for (const p of between) {
        const h = haloOf(p);
        if (y < p.y - 0.5) {
          const dist = p.y - y;
          const blocked = between.some((q) => q !== p && overlapsX(q, p) && q.y + q.h <= p.y + 0.5 && q.y + q.h > y + 0.5);
          if (!blocked && dist <= nearWire) h.top = Math.max(h.top, dist);
        } else if (y > p.y + p.h + 0.5) {
          const dist = y - (p.y + p.h);
          const blocked = between.some((q) => q !== p && overlapsX(q, p) && q.y >= p.y + p.h - 0.5 && q.y < y - 0.5);
          if (!blocked && dist <= nearWire) h.bottom = Math.max(h.bottom, dist);
        }
      }
      join(points[points.length - 1]!, { x: x1, y: ya });
      points.push({ x: x1, y }, { x: x2, y });
      join(points[points.length - 1]!, { x: x2, y: yb });
      points.push(...[...lb].reverse());
    }
    const pts = clearHandles(points, handles);
    recordPoints(pts, i);
    return { wire: s.wire, points: pts };
  });

  const pad = (n: number) => (n > 0 ? Math.ceil(n + LABEL_H / 2 + WIRE_AIR) : 0);
  const around = pills.map((p) => {
    const h = halos.get(haloKey(p)) ?? { top: 0, right: 0, bottom: 0, left: 0 };
    return { x: p.x, y: p.y, w: p.w, h: p.h, top: pad(h.top), right: pad(h.right), bottom: pad(h.bottom), left: pad(h.left) };
  });
  const stick = (col: number, side: 'left' | 'right') => {
    let m = 0;
    for (const p of pills) {
      if (colOfRect(p) !== col) continue;
      const h = halos.get(haloKey(p));
      if (h) m = Math.max(m, side === 'left' ? h.left : h.right);
    }
    return m;
  };
  const columnGap: number[] = [];
  for (let g = 0; g < lefts.length - 1; g++) {
    const list = laneIn.get(g) ?? [];
    const tracks = gapTrackCount.get(g) ?? 0;
    const besideLeft = Math.max(stick(g, 'right'), leadRightExtent[g] ?? 0);
    const besideRight = Math.max(stick(g + 1, 'left'), leadLeftExtent[g + 1] ?? 0);
    if (!list.length && tracks === 0 && besideLeft === 0 && besideRight === 0) {
      columnGap.push(0);
      continue;
    }
    const needLeft = besideLeft > 0 ? besideLeft + LANE : STUB;
    const needRight = besideRight > 0 ? besideRight + LANE : STUB;
    const spread = tracks > 1 ? (tracks - 1) * LANE : 0;
    let need = Math.ceil(needLeft + needRight + spread + WIRE_AIR * 2 + (list.length || tracks || besideLeft || besideRight ? LABEL_H : 0));
    const turned = (p: WirePort, facing: Facing) => (p.side === 'e' && facing === 'l') || (p.side === 'w' && facing === 'r');
    const turnsBack = list.some((i) => {
      const s = segments[i]!;
      return turned(s.a, faceA(s)) || turned(s.b, faceB(s));
    });
    if (turnsBack) need = Math.max(need, OUTLET_WINDOW + STUB + CORNER);
    columnGap.push(need);
  }
  const leftTracks = gapTrackCount.get(-1) ?? 0;
  const leftSpread = leftTracks > 1 ? (leftTracks - 1) * LANE : 0;
  const leftStick = lefts.length ? Math.max(stick(0, 'left'), leadLeftExtent[0] ?? 0) : 0;
  const outerLeft = Math.ceil(Math.max(
    leftTracks ? Math.max(LEFT_CHANNEL, leftStick + LANE) + leftSpread + WIRE_AIR + LABEL_H : 0,
    leftStick ? leftStick + WIRE_AIR + LABEL_H / 2 : 0,
  ));
  const last = lefts.length - 1;
  const rightTracks = last >= 0 ? (gapTrackCount.get(last) ?? 0) : 0;
  const rightSpread = rightTracks > 1 ? (rightTracks - 1) * LANE : 0;
  const rightStick = last >= 0 ? Math.max(stick(last, 'right'), leadRightExtent[last] ?? 0) : 0;
  const outerRight = Math.ceil(Math.max(
    rightTracks ? Math.max(60, rightStick + LANE) + rightSpread + WIRE_AIR + LABEL_H : 0,
    rightStick ? rightStick + WIRE_AIR + LABEL_H / 2 : 0,
  ));
  return { routed, room: { around, columnGap, outerLeft, outerRight } };
}

/**
 * The y of a routed run that passes the boards between two columns: the first gap
 * past the boards a run at the ends' own height would cross, on the route's side,
 * plus k lanes for the runs already there.
 */
function nearestPass(side: BypassSide, ya: number, yb: number, between: readonly Rect[], k: number): number {
  const dir = side === 'top' ? -1 : 1;
  let y = (side === 'top' ? Math.min(ya, yb) : Math.max(ya, yb)) + dir * k * LANE;
  for (let guard = 0; guard < between.length + 1; guard++) {
    const hit = between.filter((p) => y > p.y - STUB && y < p.y + p.h + STUB);
    if (!hit.length) break;
    y = side === 'top' ? Math.min(...hit.map((p) => p.y)) - STUB - k * LANE : Math.max(...hit.map((p) => p.y + p.h)) + STUB + k * LANE;
  }
  return y;
}

const overlaps = (r: Rect, q: Rect) => r.x < q.x + q.w && q.x < r.x + r.w && r.y < q.y + q.h && q.y < r.y + r.h;

/** How many of the lines pass through the box. */
function crossings(box: Rect, lines: readonly { a: Pt; b: Pt }[]): number {
  let n = 0;
  for (const { a, b } of lines) {
    const x0 = Math.min(a.x, b.x);
    const x1 = Math.max(a.x, b.x);
    const y0 = Math.min(a.y, b.y);
    const y1 = Math.max(a.y, b.y);
    if (x1 >= box.x && x0 <= box.x + box.w && y1 >= box.y && y0 <= box.y + box.h) n++;
  }
  return n;
}

/**
 * A point on the route for a label of width w. The centre stays on the stroke, so the
 * label moves with the wire. It never overlaps a placed box, and it keeps off other
 * wires where it can: the first spot, longest run first, that crosses none of them,
 * or else the spot that crosses fewest, with how many it crosses.
 */
function labelSpot(points: readonly Pt[], w: number, placed: readonly Rect[], lines: readonly { a: Pt; b: Pt }[] = []): (Pt & { crossed: number }) | null {
  const runs: { a: Pt; b: Pt; len: number; horizontal: boolean }[] = [];
  for (let i = 1; i < points.length; i++) {
    const a = points[i - 1]!;
    const b = points[i]!;
    const len = Math.abs(a.x - b.x) + Math.abs(a.y - b.y);
    if (len > 0.01) runs.push({ a, b, len, horizontal: Math.abs(a.y - b.y) < 0.01 });
  }
  runs.sort((p, q) => Number(q.horizontal && q.len >= w + 8) - Number(p.horizontal && p.len >= w + 8) || q.len - p.len);
  const along = (run: (typeof runs)[number]) => {
    const out: number[] = [];
    for (let d = 4; d < run.len; d += 4) out.push(d / run.len);
    return out;
  };
  let best: { at: Pt; n: number } | null = null;
  for (const pass of [0, 1]) {
    for (const run of runs) {
      for (const t of pass ? along(run) : [0.5, 0.35, 0.65, 0.22, 0.78]) {
        const x = run.a.x + (run.b.x - run.a.x) * t;
        const y = run.a.y + (run.b.y - run.a.y) * t;
        const box = { x: x - w / 2, y: y - LABEL_H / 2, w, h: LABEL_H };
        if (placed.some((r) => overlaps(box, r))) continue;
        const n = crossings(box, lines);
        if (!n) return { x, y, crossed: 0 };
        if (!best || n < best.n) best = { at: { x, y }, n };
      }
    }
  }
  return best ? { ...best.at, crossed: best.n } : null;
}
