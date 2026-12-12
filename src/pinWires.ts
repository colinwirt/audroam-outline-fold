import type { OutlineFoldDoc, OutlineNode } from './types.js';
import { readDataFields, type DataFields } from './dataBlock.js';
import { nodePinout, pinAnchor } from './pinout.js';

/** A coloured connection on the Map: one net from the data block, or one <r:> jump between pins. */
export interface PinWire {
  /** Net name, or null for a jump that is on no net. */
  net: string | null;
  /** Colour name as written, lower case; empty when none is given. */
  colour: string;
  /** Pin anchors in path order. */
  pins: string[];
}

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
export function pinJumps(doc: Pick<OutlineFoldDoc, 'nodes'>): PinJump[] {
  const out: PinJump[] = [];
  walk(doc.nodes, (n) => {
    const owner = n.writtenId;
    const p = owner ? nodePinout(n) : null;
    if (!p || !owner) return;
    const names = new Set(p.model.pins.filter((pin) => !pin.blank).map((pin) => pin.name));
    for (const c of n.children ?? []) {
      const byId = c.writtenId?.startsWith(`${owner}.`) ? c.writtenId.slice(owner.length + 1) : null;
      const pin = byId && names.has(byId) ? byId : names.has(c.title.trim()) ? c.title.trim() : null;
      if (!pin) continue;
      for (const l of c.links ?? []) {
        if (l.kind === 'jump') out.push({ from: pinAnchor(owner, pin), to: l.target });
      }
    }
  });
  return out;
}

const NET_ID = /^net\.(.+)$/;

/** Nets written as `net.<name>/pins` and `net.<name>/colour`, in data-block order. */
export function readNets(data: DataFields): PinWire[] {
  const out: PinWire[] = [];
  for (const [id, rec] of data) {
    const m = NET_ID.exec(id);
    if (!m || !rec.pins) continue;
    const pins = rec.pins.split(/[\s,]+/).filter(Boolean);
    if (pins.length < 2) continue;
    out.push({ net: m[1]!, colour: (rec.colour ?? '').trim().toLowerCase(), pins });
  }
  return out;
}

const pairKey = (a: string, b: string) => (a < b ? `${a}\n${b}` : `${b}\n${a}`);

/**
 * Wires to draw: every net, then every pin jump whose two pins are not already
 * joined by a net. A jump takes the colour of a net that holds both of its pins.
 */
export function pinWires(doc: Pick<OutlineFoldDoc, 'nodes' | 'trailer'>, data: DataFields = readDataFields(doc)): PinWire[] {
  const nets = readNets(data);
  const joined = new Set<string>();
  const netsOf = new Map<string, PinWire[]>();
  for (const net of nets) {
    for (let i = 0; i < net.pins.length; i++) {
      const list = netsOf.get(net.pins[i]!) ?? [];
      list.push(net);
      netsOf.set(net.pins[i]!, list);
      for (let j = i + 1; j < net.pins.length; j++) joined.add(pairKey(net.pins[i]!, net.pins[j]!));
    }
  }
  const out = [...nets];
  const seen = new Set<string>();
  for (const j of pinJumps(doc)) {
    const key = pairKey(j.from, j.to);
    if (joined.has(key) || seen.has(key)) continue;
    seen.add(key);
    const net = (netsOf.get(j.from) ?? []).find((n) => n.pins.includes(j.to));
    out.push({ net: net?.net ?? null, colour: net?.colour ?? '', pins: [j.from, j.to] });
  }
  return out;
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

const STUB = 10;
const LANE = 8;

type Dir = 'n' | 'e' | 's' | 'w';
type Rect = { x: number; y: number; w: number; h: number };

const GAP = 4;

/** Row bands of a grid: the gap above each row of cells, inside the grid body. */
function gridChannelY(p: WirePort): number {
  return p.cell.y - GAP / 2;
}

/**
 * Points from a pin to the right edge of its pill, staying off pin labels: edge pins
 * leave straight out of their side; grid pins step into the gap above their row and
 * run along it to the nearer side, then round the pill to its right side.
 */
function exitOf(p: WirePort): { lead: Pt[]; end: Pt } {
  const pill = p.pill;
  const rightX = pill.x + pill.w + STUB;
  if (p.side === 'e') {
    const start = { x: p.x, y: p.y };
    const end = { x: rightX, y: p.y };
    return { lead: [start, end], end };
  }
  if (p.side === 'w') {
    const start = { x: p.x, y: p.y };
    const leftX = pill.x - STUB;
    const above = p.y - pill.y < pill.y + pill.h - p.y;
    const roundY = above ? pill.y - STUB : pill.y + pill.h + STUB;
    const end = { x: rightX, y: roundY };
    return { lead: [start, { x: leftX, y: p.y }, { x: leftX, y: roundY }, end], end };
  }
  if (p.side === 'n' || p.side === 's') {
    const start = { x: p.x, y: p.y };
    const outY = p.side === 'n' ? pill.y - STUB : pill.y + pill.h + STUB;
    const end = { x: rightX, y: outY };
    return { lead: [start, { x: p.x, y: outY }, end], end };
  }
  const leftHalf = p.cell.x + p.cell.w / 2 < p.grid.x + p.grid.w / 2;
  const start = { x: leftHalf ? p.cell.x : p.cell.x + p.cell.w, y: p.cell.y + p.cell.h / 2 };
  const chY = gridChannelY(p);
  if (!leftHalf) {
    const end = { x: rightX, y: chY };
    return { lead: [start, { x: start.x, y: chY }, end], end };
  }
  const leftX = pill.x - STUB;
  const end = { x: rightX, y: pill.y - STUB };
  return { lead: [start, { x: start.x, y: chY }, { x: leftX, y: chY }, { x: leftX, y: pill.y - STUB }, end], end };
}

const fmt = (n: number) => String(Math.round(n * 10) / 10);

function pathOf(points: Pt[]): string {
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
    if (a && c && ((Math.abs(a.x - b.x) < 0.01 && Math.abs(b.x - c.x) < 0.01) || (Math.abs(a.y - b.y) < 0.01 && Math.abs(b.y - c.y) < 0.01))) continue;
    kept.push(b);
  }
  return kept.map((p, i) => `${i ? 'L' : 'M'} ${fmt(p.x)} ${fmt(p.y)}`).join(' ');
}

const escXml = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

/**
 * SVG for the wires whose pins are all on drawn pin boxes. Each net runs through its
 * pins in listed order; wires leave their owner pills and run down lanes to the right
 * of every pill. Each wire carries its colour name beside its lane.
 */
export function pinWiresSvg(
  wires: readonly PinWire[],
  ports: ReadonlyMap<string, WirePort>,
  _obstacles: readonly Rect[] = [],
): string {
  const drawn = wires
    .map((w) => ({ w, at: w.pins.map((p) => ports.get(p)) }))
    .filter((d) => d.at.length >= 2 && d.at.every((p) => !!p)) as { w: PinWire; at: WirePort[] }[];
  if (!drawn.length) return '';
  let right = -Infinity;
  for (const p of ports.values()) right = Math.max(right, p.pill.x + p.pill.w);
  const parts: string[] = ['<g class="map-pin-wires" pointer-events="none">'];
  const labels: { x: number; y: number; text: string }[] = [];
  drawn.forEach(({ w, at }, lane) => {
    const laneX = right + 26 + lane * LANE;
    const path: Pt[] = [];
    const laneYs: number[] = [];
    at.forEach((p, i) => {
      const e = exitOf(p);
      if (i > 0) path.push({ x: laneX, y: e.end.y });
      path.push(...[...e.lead].reverse());
      path.push(...e.lead, { x: laneX, y: e.end.y });
      laneYs.push(e.end.y);
    });
    const d = pathOf(path);
    const stroke = wireStroke(w.colour);
    const halo = w.colour === 'white' ? 'map-pin-wire-halo is-dark' : w.colour === 'black' ? 'map-pin-wire-halo is-light' : 'map-pin-wire-halo';
    parts.push(`<path class="${halo}" d="${d}"/>`);
    parts.push(`<path class="map-pin-wire" data-net="${escXml(w.net ?? '')}" data-colour="${escXml(w.colour)}" d="${d}" style="stroke:${stroke}"/>`);
    const name = w.colour;
    if (name) {
      const mid = (Math.min(...laneYs) + Math.max(...laneYs)) / 2;
      labels.push({ x: laneX, y: mid, text: name });
    }
  });
  // Labels sit to the right of all lanes, stacked so they do not overlap.
  const labelX = right + 26 + drawn.length * LANE + 6;
  labels.sort((a, b) => a.y - b.y);
  for (let i = 1; i < labels.length; i++) {
    if (labels[i]!.y < labels[i - 1]!.y + 13) labels[i]!.y = labels[i - 1]!.y + 13;
  }
  for (const l of labels) {
    parts.push(`<text class="map-pin-wire-label" x="${fmt(labelX)}" y="${fmt(l.y + 3.5)}" text-anchor="start">${escXml(l.text)}</text>`);
  }
  parts.push('</g>');
  return parts.join('');
}
