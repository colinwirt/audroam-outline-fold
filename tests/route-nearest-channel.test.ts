import { describe, expect, it } from 'vitest';
import { pinWiresSvg, type PinWire, type WirePort } from '../src/pinWires.js';

type Rect = { x: number; y: number; w: number; h: number };
const STUB = 8;
const LANE = 8;

const gridPort = (anchor: string, pill: Rect, grid: Rect, cell: Rect): WirePort => ({
  anchor, x: cell.x + cell.w / 2, y: cell.y + cell.h / 2, side: 'grid', cell, grid, pill,
});

// A 2x4 shifter on the left, low side in its right column, and a 4x3 module up and to the right.
const L: Rect = { x: 0, y: 200, w: 100, h: 110 };
const LG: Rect = { x: 10, y: 220, w: 80, h: 84 };
const lCell = (row: number): Rect => ({ x: 50, y: 224 + row * 20, w: 36, h: 16 });
const E: Rect = { x: 300, y: 60, w: 200, h: 100 };
const EG: Rect = { x: 310, y: 90, w: 180, h: 64 };
const eCell = (col: number, row: number): Rect => ({ x: 314 + col * 44, y: 94 + row * 20, w: 40, h: 16 });
const ports = new Map<string, WirePort>([
  ['l.a', gridPort('l.a', L, LG, lCell(0))],
  ['l.b', gridPort('l.b', L, LG, lCell(1))],
  ['l.c', gridPort('l.c', L, LG, lCell(2))],
  ['l.sda', gridPort('l.sda', L, LG, lCell(3))],
  ['e.a', gridPort('e.a', E, EG, eCell(0, 0))],
  ['e.b', gridPort('e.b', E, EG, eCell(1, 0))],
  ['e.c', gridPort('e.c', E, EG, eCell(2, 0))],
  ['e.far', gridPort('e.far', E, EG, eCell(3, 1))],
]);
const net = (name: string, colour: string, pins: string[], route?: PinWire['route']): PinWire => ({ net: name, colour, pins, ...(route ? { route } : {}) });
const bench = (route?: PinWire['route']) => [
  net('a', 'orange', ['l.a', 'e.a']),
  net('b', 'green', ['l.b', 'e.b']),
  net('c', 'yellow', ['l.c', 'e.c']),
  net('sda', 'green', ['l.sda', 'e.far'], route),
];

type Pt = { x: number; y: number };
/** Corner points of a net's wire, from its path data. */
function points(svg: string, name: string): Pt[] {
  const d = new RegExp('<path class="map-pin-wire" data-net="' + name + '"[^>]* d="([^"]*)"').exec(svg)![1]!;
  const n = (d.match(/-?\d+(?:\.\d+)?/g) ?? []).map(Number);
  const out: Pt[] = [];
  for (let i = 0; i + 1 < n.length; i += 2) out.push({ x: n[i]!, y: n[i + 1]! });
  return out;
}
function labels(svg: string): { text: string; box: Rect }[] {
  const out: { text: string; box: Rect }[] = [];
  const re = /<g class="map-pin-wire-tag"><rect x="([^"]+)" y="([^"]+)" width="([^"]+)" height="([^"]+)"[^>]*\/><text[^>]*>([^<]*)<\/text>/g;
  for (let m = re.exec(svg); m; m = re.exec(svg)) out.push({ text: m[5]!, box: { x: +m[1]!, y: +m[2]!, w: +m[3]!, h: +m[4]! } });
  return out;
}
const crosses = (a: Pt, b: Pt, r: Rect) =>
  Math.max(a.x, b.x) >= r.x && Math.min(a.x, b.x) <= r.x + r.w && Math.max(a.y, b.y) >= r.y && Math.min(a.y, b.y) <= r.y + r.h;

describe('route bottom passes under the module by the nearest channel', () => {
  const svg = pinWiresSvg(bench('bottom'), ports, [L, E]);
  const pts = points(svg, 'sda');

  it('the shifter pin leaves sideways into the column gap and never dips below its own board', () => {
    expect(pts[1]!.y).toBe(pts[0]!.y);
    expect(pts[1]!.x).toBeGreaterThan(pts[0]!.x);
    expect(Math.max(...pts.map((p) => p.y))).toBeLessThanOrEqual(pts[0]!.y);
    expect(Math.max(...pts.map((p) => p.y))).toBeLessThan(L.y + L.h);
  });

  it('the run under the module sits in the gap just under it', () => {
    const under = pts.filter((p, i) => i > 0 && p.y > E.y + E.h && Math.abs(pts[i - 1]!.y - p.y) < 0.01 && p.x > E.x);
    expect(under.length).toBeGreaterThan(0);
    for (const p of under) {
      expect(p.y).toBeGreaterThan(E.y + E.h);
      expect(p.y).toBeLessThanOrEqual(E.y + E.h + STUB + LANE);
    }
  });

  it('the module end leaves its far column downwards through the gap beside its cell', () => {
    const end = [...pts].reverse();
    const far = ports.get('e.far')!;
    expect(end[0]!.y).toBe(far.cell.y + far.cell.h);
    expect(end[1]!.y).toBeGreaterThan(end[0]!.y);
  });
});

describe('a column-skipping routed wire passes the boards between at the nearest gap', () => {
  const A: Rect = { x: 0, y: 0, w: 100, h: 400 };
  const B: Rect = { x: 200, y: 100, w: 100, h: 60 };
  const C: Rect = { x: 400, y: 0, w: 100, h: 400 };
  const edge = (anchor: string, x: number, y: number, side: WirePort['side'], pill: Rect): WirePort => ({
    anchor, x, y, side, cell: { x: x - 20, y: y - 8, w: 40, h: 16 }, grid: pill, pill,
  });
  const ps = new Map<string, WirePort>([
    ['a.o', edge('a.o', 100, 130, 'e', A)],
    ['b.x', edge('b.x', 250, 100, 'n', B)],
    ['c.i', edge('c.i', 400, 130, 'w', C)],
  ]);

  it('route bottom runs just under the board in the way, not under the tall boards at the ends', () => {
    const p = points(pinWiresSvg([net('w', 'black', ['a.o', 'c.i'], 'bottom')], ps, [A, B, C]), 'w');
    const run = Math.max(...p.map((q) => q.y));
    expect(run).toBe(B.y + B.h + STUB);
  });

  it('route top runs just over it', () => {
    const p = points(pinWiresSvg([net('w', 'black', ['a.o', 'c.i'], 'top')], ps, [A, B, C]), 'w');
    expect(Math.min(...p.map((q) => q.y))).toBe(B.y - STUB);
  });
});

describe('wire labels keep off other nets', () => {
  for (const route of ['top', 'bottom', undefined] as const) {
    it('no label box crosses another net\'s wire (sda route ' + (route ?? 'auto') + ')', () => {
      const wires = bench(route);
      const svg = pinWiresSvg(wires, ports, [L, E]);
      const tags = labels(svg);
      expect(tags.map((t) => t.text).sort()).toEqual(['green b', 'green sda', 'orange a', 'yellow c']);
      const hits: string[] = [];
      for (const t of tags) {
        for (const w of wires) {
          if (t.text.endsWith(' ' + w.net)) continue;
          const p = points(svg, w.net!);
          for (let i = 1; i < p.length; i++) if (crosses(p[i - 1]!, p[i]!, t.box)) hits.push(t.text + ' on ' + w.net);
        }
      }
      expect(hits).toEqual([]);
    });
  }
});
