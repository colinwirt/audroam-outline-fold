import { describe, expect, it } from 'vitest';
import { pinWiresSvg, type PinWire, type WirePort } from '../src/pinWires.js';

type Rect = { x: number; y: number; w: number; h: number };
type Pt = { x: number; y: number };

const edge = (anchor: string, x: number, y: number, side: WirePort['side'], pill: Rect): WirePort => ({
  anchor,
  x,
  y,
  side,
  cell: { x: x - 20, y: y - 8, w: 40, h: 16 },
  grid: pill,
  pill,
});

const net = (name: string, colour: string, pins: string[]): PinWire => ({ net: name, colour, pins });

function points(svg: string, name: string): Pt[] {
  const d = new RegExp('<path class="map-pin-wire" data-net="' + name + '"[^>]* d="([^"]*)"').exec(svg)![1]!;
  const nums = (d.match(/-?\d+(?:\.\d+)?/g) ?? []).map(Number);
  const out: Pt[] = [];
  for (let i = 0; i + 1 < nums.length; i += 2) out.push({ x: nums[i]!, y: nums[i + 1]! });
  return out;
}

function crossingsBetween(p: Pt[], q: Pt[]): number {
  const runs = (pts: Pt[]) =>
    pts
      .slice(1)
      .map((b, i) => [pts[i]!, b] as const)
      .filter(([a, b]) => Math.abs(a.x - b.x) + Math.abs(a.y - b.y) > 4);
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

function totalCrossings(svg: string, names: string[]): number {
  let total = 0;
  for (let i = 0; i < names.length; i++) {
    for (let j = i + 1; j < names.length; j++) {
      total += crossingsBetween(points(svg, names[i]!), points(svg, names[j]!));
    }
  }
  return total;
}

describe('direction-aware vertical track allocation', () => {
  it('downward left-to-right parallel bundle has zero crossings', () => {
    const A: Rect = { x: 0, y: 40, w: 100, h: 140 };
    const B: Rect = { x: 300, y: 220, w: 100, h: 140 };
    const ps = new Map<string, WirePort>([
      ['a.p1', edge('a.p1', 100, 60, 'e', A)],
      ['a.p2', edge('a.p2', 100, 80, 'e', A)],
      ['a.p3', edge('a.p3', 100, 100, 'e', A)],
      ['a.p4', edge('a.p4', 100, 120, 'e', A)],
      ['b.p1', edge('b.p1', 300, 240, 'w', B)],
      ['b.p2', edge('b.p2', 300, 260, 'w', B)],
      ['b.p3', edge('b.p3', 300, 280, 'w', B)],
      ['b.p4', edge('b.p4', 300, 300, 'w', B)],
    ]);
    const wires = [
      net('n10', 'red', ['a.p1', 'b.p1']),
      net('n11', 'black', ['a.p2', 'b.p2']),
      net('n4', 'yellow', ['a.p3', 'b.p3']),
      net('n5', 'blue', ['a.p4', 'b.p4']),
    ];
    const svg = pinWiresSvg(wires, ps, [A, B]);
    expect(totalCrossings(svg, ['n10', 'n11', 'n4', 'n5'])).toBe(0);
  });

  it('upward left-to-right parallel bundle has zero crossings', () => {
    const A: Rect = { x: 0, y: 220, w: 100, h: 120 };
    const B: Rect = { x: 300, y: 40, w: 100, h: 120 };
    const ps = new Map<string, WirePort>([
      ['a.p1', edge('a.p1', 100, 240, 'e', A)],
      ['a.p2', edge('a.p2', 100, 260, 'e', A)],
      ['a.p3', edge('a.p3', 100, 280, 'e', A)],
      ['b.p1', edge('b.p1', 300, 60, 'w', B)],
      ['b.p2', edge('b.p2', 300, 80, 'w', B)],
      ['b.p3', edge('b.p3', 300, 100, 'w', B)],
    ]);
    const wires = [
      net('u1', 'red', ['a.p1', 'b.p1']),
      net('u2', 'green', ['a.p2', 'b.p2']),
      net('u3', 'blue', ['a.p3', 'b.p3']),
    ];
    const svg = pinWiresSvg(wires, ps, [A, B]);
    expect(totalCrossings(svg, ['u1', 'u2', 'u3'])).toBe(0);
  });

  it('separate downward and upward bundles in the same column gap both have zero crossings', () => {
    const A1: Rect = { x: 0, y: 20, w: 100, h: 80 };
    const B1: Rect = { x: 300, y: 120, w: 100, h: 80 };
    const A2: Rect = { x: 0, y: 360, w: 100, h: 80 };
    const B2: Rect = { x: 300, y: 260, w: 100, h: 80 };
    const ps = new Map<string, WirePort>([
      ['a1.p1', edge('a1.p1', 100, 40, 'e', A1)],
      ['a1.p2', edge('a1.p2', 100, 60, 'e', A1)],
      ['b1.p1', edge('b1.p1', 300, 140, 'w', B1)],
      ['b1.p2', edge('b1.p2', 300, 160, 'w', B1)],
      ['a2.p1', edge('a2.p1', 100, 380, 'e', A2)],
      ['a2.p2', edge('a2.p2', 100, 400, 'e', A2)],
      ['b2.p1', edge('b2.p1', 300, 280, 'w', B2)],
      ['b2.p2', edge('b2.p2', 300, 300, 'w', B2)],
    ]);
    const wires = [
      net('d1', 'red', ['a1.p1', 'b1.p1']),
      net('d2', 'black', ['a1.p2', 'b1.p2']),
      net('u1', 'yellow', ['a2.p1', 'b2.p1']),
      net('u2', 'green', ['a2.p2', 'b2.p2']),
    ];
    const svg = pinWiresSvg(wires, ps, [A1, B1, A2, B2]);
    expect(totalCrossings(svg, ['d1', 'd2', 'u1', 'u2'])).toBe(0);
  });

  it('nested same-side U-turns between stacked boards have zero crossings', () => {
    const A1: Rect = { x: 0, y: 40, w: 100, h: 80 };
    const A2: Rect = { x: 0, y: 160, w: 100, h: 80 };
    const ps = new Map<string, WirePort>([
      ['a1.p1', edge('a1.p1', 100, 60, 'e', A1)],
      ['a1.p2', edge('a1.p2', 100, 90, 'e', A1)],
      ['a2.p1', edge('a2.p1', 100, 180, 'e', A2)],
      ['a2.p2', edge('a2.p2', 100, 210, 'e', A2)],
    ]);
    const wires = [
      net('outer', 'red', ['a1.p1', 'a2.p2']),
      net('inner', 'blue', ['a1.p2', 'a2.p1']),
    ];
    const svg = pinWiresSvg(wires, ps, [A1, A2]);
    expect(totalCrossings(svg, ['outer', 'inner'])).toBe(0);
  });
});
