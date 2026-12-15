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

describe('auto does not tour the map', () => {
  const A: Rect = { x: 0, y: 200, w: 80, h: 40 };
  const High: Rect = { x: 200, y: 0, w: 80, h: 40 };
  const C: Rect = { x: 400, y: 200, w: 80, h: 40 };
  const edge = (anchor: string, x: number, y: number, side: WirePort['side'], pill: Rect): WirePort => ({
    anchor, x, y, side, cell: { x: x - 8, y: y - 8, w: 16, h: 16 }, grid: pill, pill,
  });
  const ps = new Map<string, WirePort>([
    ['a.o', edge('a.o', 80, 220, 'e', A)],
    ['c.i', edge('c.i', 400, 220, 'w', C)],
  ]);

  it('stays at the pins when the board between them is clear of that height', () => {
    const p = points(pinWiresSvg([net('w', 'yellow', ['a.o', 'c.i'])], ps, [A, High, C]), 'w');
    expect(Math.min(...p.map((q) => q.y))).toBeGreaterThan(High.y + High.h);
  });
});

describe('auto leaves toward the other pin', () => {
  const Wide: Rect = { x: 0, y: 0, w: 400, h: 80 };
  const Narrow: Rect = { x: 300, y: 160, w: 80, h: 60 };
  const grid = (anchor: string, x: number, y: number, pill: Rect): WirePort => ({
    anchor, x, y, side: 'grid',
    cell: { x: x - 10, y: y - 8, w: 20, h: 16 },
    grid: { x: pill.x + 10, y: pill.y + 10, w: pill.w - 20, h: pill.h - 20 },
    pill,
  });
  const ps = new Map<string, WirePort>([
    ['w.p', grid('w.p', 380, 40, Wide)],
    ['n.p', grid('n.p', 320, 190, Narrow)],
  ]);

  it('does not step left of a pin whose other end is to its right', () => {
    const p = points(pinWiresSvg([net('n3', 'yellow', ['w.p', 'n.p'])], ps, [Wide, Narrow]), 'n3');
    const pin = ps.get('n.p')!;
    expect(p.at(-1)!.x).toBeCloseTo(pin.x);
    expect(p.at(-2)!.x).toBeGreaterThanOrEqual(pin.x - 1);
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
      const off: string[] = [];
      for (const t of tags) {
        const net = t.text.split(' ').at(-1)!;
        const c = { x: t.box.x + t.box.w / 2, y: t.box.y + t.box.h / 2 };
        const p = points(svg, net);
        let near = false;
        for (let i = 1; i < p.length; i++) {
          const a = p[i - 1]!;
          const b = p[i]!;
          const dx = b.x - a.x;
          const dy = b.y - a.y;
          const len2 = dx * dx + dy * dy;
          if (len2 < 1e-6) continue;
          const u = Math.max(0, Math.min(1, ((c.x - a.x) * dx + (c.y - a.y) * dy) / len2));
          if (Math.hypot(c.x - (a.x + u * dx), c.y - (a.y + u * dy)) < 1) near = true;
        }
        if (!near) off.push(t.text);
      }
      expect(off).toEqual([]);
    });
  }
});

/** Crossings between the long straight runs of two wires. */
function crossingsBetween(p: Pt[], q: Pt[]): number {
  const runs = (pts: Pt[]) => pts.slice(1).map((b, i) => [pts[i]!, b] as const).filter(([a, b]) => Math.abs(a.x - b.x) + Math.abs(a.y - b.y) > 6);
  let n = 0;
  for (const [a, b] of runs(p)) {
    for (const [c, d] of runs(q)) {
      const h = Math.abs(a.y - b.y) < 0.01 ? [a, b] : Math.abs(c.y - d.y) < 0.01 ? [c, d] : null;
      const v = h === null ? null : h[0] === a ? [c, d] : [a, b];
      if (!h || !v || Math.abs(v[0]!.x - v[1]!.x) > 0.01) continue;
      const y = h[0]!.y;
      const x = v[0]!.x;
      if (x > Math.min(h[0]!.x, h[1]!.x) && x < Math.max(h[0]!.x, h[1]!.x) && y > Math.min(v[0]!.y, v[1]!.y) && y < Math.max(v[0]!.y, v[1]!.y)) n++;
    }
  }
  return n;
}

describe('wires that share a column gap or the lanes over a board', () => {
  const edge = (anchor: string, x: number, y: number, side: WirePort['side'], pill: Rect): WirePort => ({
    anchor, x, y, side, cell: { x: x - 20, y: y - 8, w: 40, h: 16 }, grid: pill, pill,
  });

  it('two wires climbing one gap take their places across it so they do not cross', () => {
    const A: Rect = { x: 0, y: 200, w: 100, h: 120 };
    const B: Rect = { x: 300, y: 40, w: 100, h: 120 };
    const ps = new Map<string, WirePort>([
      ['a.lo', edge('a.lo', 100, 300, 'e', A)],
      ['a.hi', edge('a.hi', 100, 280, 'e', A)],
      ['b.hi', edge('b.hi', 300, 80, 'w', B)],
      ['b.lo', edge('b.lo', 300, 100, 'w', B)],
    ]);
    const svg = pinWiresSvg([net('one', 'green', ['a.lo', 'b.lo']), net('two', 'yellow', ['a.hi', 'b.hi'])], ps, [A, B]);
    expect(crossingsBetween(points(svg, 'one'), points(svg, 'two'))).toBe(0);
  });

  it('runs over one board that leave for opposite gaps take different lanes where they overlap', () => {
    const W: Rect = { x: 0, y: 40, w: 100, h: 60 };
    const M: Rect = { x: 300, y: 40, w: 200, h: 80 };
    const MG: Rect = { x: 310, y: 60, w: 180, h: 44 };
    const E: Rect = { x: 700, y: 40, w: 100, h: 60 };
    const ps = new Map<string, WirePort>([
      ['w.i', edge('w.i', 100, 70, 'e', W)],
      ['e.i', edge('e.i', 700, 70, 'w', E)],
      ['m.p', gridPort('m.p', M, MG, { x: 320, y: 64, w: 40, h: 16 })],
      ['m.q', gridPort('m.q', M, MG, { x: 440, y: 64, w: 40, h: 16 })],
      ['m.r', gridPort('m.r', M, MG, { x: 320, y: 84, w: 40, h: 16 })],
    ]);
    const svg = pinWiresSvg([net('east', 'red', ['m.p', 'e.i']), net('west', 'blue', ['w.i', 'm.q'])], ps, [W, M, E]);
    const top = (name: string) => points(svg, name).filter((p) => p.y < M.y).map((p) => p.y);
    expect(Math.min(...top('east'))).not.toBe(Math.min(...top('west')));
    expect(crossingsBetween(points(svg, 'east'), points(svg, 'west'))).toBeLessThanOrEqual(1);
  });

  it('two wires that would share a cell gap run at least a lane apart, outside that gap', () => {
    const G: Rect = { x: 10, y: 30, w: 92, h: 64 };
    const cell = (row: number): Rect => ({ x: 14, y: 34 + row * 20, w: 40, h: 16 });
    const board: Rect = { x: 0, y: 0, w: 120, h: 120 };
    const other: Rect = { x: 320, y: 0, w: 80, h: 80 };
    const gp = (anchor: string, row: number): WirePort => gridPort(anchor, board, G, cell(row));
    const ps = new Map<string, WirePort>([
      ['g.a', gp('g.a', 0)],
      ['g.b', gp('g.b', 1)],
      ['o.a', edge('o.a', 320, 40, 'w', other)],
      ['o.b', edge('o.b', 320, 70, 'w', other)],
    ]);
    const svg = pinWiresSvg([net('one', 'green', ['g.a', 'o.a'], 'bottom'), net('two', 'yellow', ['g.b', 'o.b'], 'bottom')], ps, [board, other]);
    const verticals = (name: string) => {
      const p = points(svg, name);
      const xs = new Set<number>();
      for (let i = 1; i < p.length; i++) if (Math.abs(p[i]!.x - p[i - 1]!.x) < 0.01 && Math.abs(p[i]!.y - p[i - 1]!.y) > 20) xs.add(p[i]!.x);
      return [...xs];
    };
    const a = verticals('one');
    const b = verticals('two');
    expect(a.length).toBeGreaterThan(0);
    expect(b.length).toBeGreaterThan(0);
    const gap = Math.min(...a.flatMap((x) => b.map((y) => Math.abs(x - y))));
    expect(gap).toBeGreaterThanOrEqual(16);
    expect(Math.min(...a, ...b)).toBeGreaterThan(G.x + G.w);
  });

  it('a span inside another takes the inner lane and does not share it', () => {
    const A: Rect = { x: 0, y: 80, w: 80, h: 60 };
    const B: Rect = { x: 200, y: 80, w: 80, h: 60 };
    const C: Rect = { x: 400, y: 80, w: 80, h: 60 };
    const D: Rect = { x: 600, y: 80, w: 80, h: 60 };
    const ps = new Map<string, WirePort>([
      ['a.p', edge('a.p', 80, 100, 'e', A)],
      ['b.p', edge('b.p', 280, 100, 'e', B)],
      ['c.p', edge('c.p', 400, 100, 'w', C)],
      ['d.p', edge('d.p', 600, 100, 'w', D)],
    ]);
    const svg = pinWiresSvg([net('outer', 'red', ['a.p', 'd.p']), net('inner', 'blue', ['b.p', 'c.p'])], ps, [A, B, C, D]);
    const top = (name: string) => Math.min(...points(svg, name).map((p) => p.y));
    expect(top('outer')).toBeLessThan(top('inner'));
    expect(crossingsBetween(points(svg, 'outer'), points(svg, 'inner'))).toBe(0);
  });
});
