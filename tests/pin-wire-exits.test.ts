import { describe, expect, it } from 'vitest';
import { pinWiresSvg, type PinWire, type WirePort } from '../src/pinWires.js';

const pillA = { x: 0, y: 100, w: 100, h: 60 };
const pillB = { x: 300, y: 100, w: 100, h: 60 };
const edgePort = (anchor: string, x: number, y: number, side: WirePort['side'], pill: typeof pillA): WirePort => ({
  anchor, x, y, side,
  cell: { x: x - 20, y: y - 8, w: 40, h: 16 },
  grid: { x: pill.x, y: pill.y, w: pill.w, h: pill.h },
  pill,
});
const ports = new Map<string, WirePort>([
  ['a.n', edgePort('a.n', 50, 100, 'n', pillA)],
  ['a.s', edgePort('a.s', 50, 160, 's', pillA)],
  ['a.e', edgePort('a.e', 100, 130, 'e', pillA)],
  ['b.w', edgePort('b.w', 300, 130, 'w', pillB)],
  ['b.n', edgePort('b.n', 350, 100, 'n', pillB)],
  ['b.s', edgePort('b.s', 350, 160, 's', pillB)],
]);
const wire = (pins: string[], route?: PinWire['route']): PinWire => ({ net: 'w', colour: 'black', pins, ...(route ? { route } : {}) });
const pathOf = (svg: string) => (/class="map-pin-wire" data-net="w"[^>]* d="([^"]*)"/.exec(svg)![1]!.match(/-?\d+(?:\.\d+)?/g) ?? []).map(Number);
const ys = (svg: string) => pathOf(svg).filter((_, i) => i % 2 === 1);
const draw = (pins: string[], route?: PinWire['route']) => pinWiresSvg([wire(pins, route)], ports, [pillA, pillB]);

describe('strict route for pins on a box edge', () => {
  it('a pin on the east edge goes over the top or under the bottom as the route says', () => {
    expect(Math.min(...ys(draw(['a.e', 'b.w'], 'top')))).toBeLessThan(pillA.y);
    expect(Math.max(...ys(draw(['a.e', 'b.w'], 'top')))).toBeLessThanOrEqual(pillA.y + pillA.h + 1);
    expect(Math.max(...ys(draw(['a.e', 'b.w'], 'bottom')))).toBeGreaterThan(pillA.y + pillA.h);
    expect(Math.min(...ys(draw(['a.e', 'b.w'], 'bottom')))).toBeGreaterThanOrEqual(pillA.y - 1);
  });

  it('a pin on the north edge with route bottom goes round the side to the bottom, and a south pin with route top goes up', () => {
    const down = ys(draw(['a.n', 'b.n'], 'bottom'));
    expect(Math.max(...down)).toBeGreaterThan(pillA.y + pillA.h);
    expect(pathOf(draw(['a.n', 'b.n'], 'bottom'))[1]).toBe(100);
    expect(pathOf(draw(['a.n', 'b.n'], 'bottom'))[3]).toBeLessThan(100);
    const up = ys(draw(['a.s', 'b.s'], 'top'));
    expect(Math.min(...up)).toBeLessThan(pillA.y);
    expect(pathOf(draw(['a.s', 'b.s'], 'top'))[3]).toBeGreaterThan(160);
  });

  it('a pin that already leaves the way the route says draws the same as with no route', () => {
    expect(draw(['a.n', 'b.n'], 'top')).toBe(draw(['a.n', 'b.n']));
    expect(draw(['a.s', 'b.s'], 'bottom')).toBe(draw(['a.s', 'b.s']));
  });

  it('a wire around the top stays a lane away from the wire on that side', () => {
    const round: PinWire = { net: 'tx', colour: 'yellow', pins: ['a.n', 'b.n'], route: 'bottom' };
    const over: PinWire = { net: 'rx', colour: 'green', pins: ['a.e', 'b.w'], route: 'top' };
    const svg = pinWiresSvg([round, over], ports, [pillA, pillB]);
    const d = (net: string) => new RegExp('data-net="' + net + '"[^>]* d="([^"]*)"').exec(svg)![1]!;
    const pts = (net: string) => {
      const n = (d(net).match(/-?\d+(?:\.\d+)?/g) ?? []).map(Number);
      const out: { x: number; y: number }[] = [];
      for (let i = 0; i + 1 < n.length; i += 2) out.push({ x: n[i]!, y: n[i + 1]! });
      return out;
    };
    const spine = (net: string) => {
      const xs = pts(net).map((p) => p.x).filter((x) => x > pillA.x + pillA.w && x < pillA.x + pillA.w + 40);
      const counts = new Map<number, number>();
      for (const x of xs) counts.set(x, (counts.get(x) ?? 0) + 1);
      return [...counts.entries()].sort((a, b) => b[1] - a[1])[0]![0];
    };
    expect(Math.abs(spine('tx') - spine('rx'))).toBeGreaterThanOrEqual(16);
  });

  it('with no route the wires are as they were', () => {
    expect(draw(['a.e', 'b.w'])).toBe(draw(['a.e', 'b.w'], undefined));
    expect(Math.min(...ys(draw(['a.e', 'b.w'])))).toBeGreaterThanOrEqual(pillA.y);
  });
});
