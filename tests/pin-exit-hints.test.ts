import { describe, expect, it } from 'vitest';
import { parse } from '../src/index.js';
import { readDataFields } from '../src/dataBlock.js';
import { pinWireDiagnostics, pinWires, pinWiresSvg, type PinWire, type WirePort } from '../src/pinWires.js';

type Rect = { x: number; y: number; w: number; h: number };
type Pt = { x: number; y: number };

const NOTE = (exit?: string) => [
  '- Bench <circuit>',
  '  - Regulator <p:vin@w,vout@e> <id:rg>',
  '  - Shifter <p:hv@A1,lv@B1> <id:sh>',
  '',
  '--- data ---',
  'sh/grid: 2x1',
  'net.5v/colour: red',
  'net.5v/pins: rg.vin sh.hv',
  ...(exit === undefined ? [] : ['net.5v/exit: ' + exit]),
  '---',
  '',
].join('\n');

describe('net.<name>/exit in the data block', () => {
  it('reads one side per pin, ignoring case', () => {
    expect(pinWires(parse(NOTE('sh.hv LEFT, rg.vin up')))[0]!.exits).toEqual({ 'sh.hv': 'left', 'rg.vin': 'up' });
  });

  it('leaves the wire without hints when there is no exit line', () => {
    expect(pinWires(parse(NOTE()))[0]!.exits).toBeUndefined();
  });

  it('warns about a pin not on the net and a side it does not know, and ignores them', () => {
    const doc = parse(NOTE('sh.lv left, sh.hv sideways, rg.vin down'));
    expect(pinWires(doc)[0]!.exits).toEqual({ 'rg.vin': 'down' });
    expect(pinWireDiagnostics(readDataFields(doc))).toEqual([
      { severity: 'warning', code: 'bad-exit-pin', message: 'net.5v/exit "sh.lv left": sh.lv is not on the net; it is ignored' },
      { severity: 'warning', code: 'bad-exit-side', message: 'net.5v/exit "sh.hv sideways": "sideways" is not left, right, up or down; it is ignored' },
    ]);
    expect(pinWireDiagnostics(readDataFields(parse(NOTE('sh.hv left'))))).toEqual([]);
  });
});

// A regulator over a 2x4 shifter in one column, and a module in the next column.
const R: Rect = { x: 0, y: 0, w: 120, h: 60 };
const S: Rect = { x: 0, y: 100, w: 120, h: 100 };
const SG: Rect = { x: 10, y: 120, w: 100, h: 76 };
const M: Rect = { x: 300, y: 0, w: 120, h: 200 };
const cell = (col: number, row: number): Rect => ({ x: 14 + col * 50, y: 124 + row * 20, w: 46, h: 16 });
const grid = (anchor: string, c: Rect): WirePort => ({ anchor, x: c.x + c.w / 2, y: c.y + c.h / 2, side: 'grid', cell: c, grid: SG, pill: S });
const edge = (anchor: string, x: number, y: number, side: WirePort['side'], pill: Rect): WirePort => ({
  anchor, x, y, side, cell: { x: x - 20, y: y - 8, w: 40, h: 16 }, grid: pill, pill,
});
const ports = new Map<string, WirePort>([
  ['rg.vin', edge('rg.vin', 0, 30, 'w', R)],
  ['rg.vout', edge('rg.vout', 120, 30, 'e', R)],
  ['sh.hv', grid('sh.hv', cell(0, 2))],
  ['sh.hv2', grid('sh.hv2', cell(0, 1))],
  ['sh.lv', grid('sh.lv', cell(1, 2))],
  ['md.in', edge('md.in', 300, 100, 'w', M)],
]);
const wire = (pins: string[], exits?: PinWire['exits'], route?: PinWire['route']): PinWire => ({ net: 'w', colour: 'red', pins, ...(exits ? { exits } : {}), ...(route ? { route } : {}) });
function points(svg: string): Pt[] {
  const d = /<path class="map-pin-wire" data-net="w"[^>]* d="([^"]*)"/.exec(svg)![1]!;
  const n = (d.match(/-?\d+(?:\.\d+)?/g) ?? []).map(Number);
  const out: Pt[] = [];
  for (let i = 0; i + 1 < n.length; i += 2) out.push({ x: n[i]!, y: n[i + 1]! });
  return out;
}
const draw = (w: PinWire) => pinWiresSvg([w], ports, [R, S, M]);
const lvCell = cell(1, 2);
const inside = (p: Pt, r: Rect) => p.x > r.x && p.x < r.x + r.w && p.y > r.y && p.y < r.y + r.h;

describe('exit hints on the Map', () => {
  it('without hints a left-column pin crosses its row to reach the gap on the right', () => {
    const p = points(draw(wire(['rg.vin', 'sh.hv'])));
    expect(Math.max(...p.map((q) => q.x))).toBeGreaterThan(S.x + S.w);
  });

  it('a left hint sends a wire between two left-facing pins of one column down the gap on its left', () => {
    const p = points(draw(wire(['rg.vin', 'sh.hv'], { 'sh.hv': 'left' })));
    const end = p.at(-1)!;
    expect(end.x).toBe(cell(0, 2).x);
    expect(p.at(-2)!.x).toBeLessThan(end.x);
    expect(Math.max(...p.slice(1, -1).map((q) => q.x))).toBeLessThanOrEqual(S.x);
    expect(p.some((q) => inside(q, lvCell))).toBe(false);
  });

  it('a left hint on a wire whose gap is on the right leaves the cell left and goes round its own board', () => {
    const p = points(draw(wire(['sh.hv', 'md.in'], { 'sh.hv': 'left' })));
    expect(p[0]!.x).toBe(cell(0, 2).x);
    expect(p[1]!.x).toBeLessThan(S.x);
    expect(p[1]!.y).toBe(p[0]!.y);
    // The pin is low on its board, and the other pin is at the top. The shorter
    // way round is over the top. The wire stays outside the board.
    const outside = p.filter((q) => q.y < S.y || q.y > S.y + S.h);
    expect(outside.length).toBeGreaterThan(0);
    expect(Math.min(...p.map((q) => q.y))).toBeLessThan(S.y);
    expect(p.slice(1, -1).some((q) => inside(q, S) && q.x > S.x + 1)).toBe(false);
  });

  it('a left hint on an east pin leaves toward the left of its board', () => {
    const wires = (left: boolean): PinWire[] => [
      { net: 'feed', colour: 'yellow', pins: ['rg.vin', 'md.in'] },
      { net: 'out', colour: 'black', pins: ['rg.vout', 'md.in'], ...(left ? { exits: { 'rg.vout': 'left' as const } } : {}) },
    ];
    const d = (svg: string, net: string) => new RegExp(`data-net="${net}"[^>]* d="([^"]*)"`).exec(svg)![1]!;
    const plain = pinWiresSvg(wires(false), ports, [R, S, M]);
    const hinted = pinWiresSvg(wires(true), ports, [R, S, M]);
    expect(d(hinted, 'feed').startsWith('M 0 30')).toBe(true);
    expect(d(plain, 'feed').startsWith('M 0 30')).toBe(true);
    const n = (d(hinted, 'out').match(/-?\d+(?:\.\d+)?/g) ?? []).map(Number);
    const p: Pt[] = [];
    for (let i = 0; i + 1 < n.length; i += 2) p.push({ x: n[i]!, y: n[i + 1]! });
    expect(p.some((q) => q.x < R.x)).toBe(true);
    const crosses = (a: Pt, b: Pt) => {
      const x0 = Math.min(a.x, b.x);
      const x1 = Math.max(a.x, b.x);
      const y0 = Math.min(a.y, b.y);
      const y1 = Math.max(a.y, b.y);
      return x1 > R.x + 1 && x0 < R.x + R.w - 1 && y1 > R.y + 1 && y0 < R.y + R.h - 1 && Math.abs(a.y - b.y) < 1;
    };
    for (let i = 1; i < p.length; i++) expect(crosses(p[i - 1]!, p[i]!)).toBe(false);
  });

  it('a pin in an inner column hinted toward the gap leaves sideways into the gap beside its cell', () => {
    const c = cell(0, 1);
    const p = points(draw(wire(['sh.hv2', 'md.in'], { 'sh.hv2': 'right' })));
    expect(p[0]).toEqual({ x: c.x + c.w, y: c.y + c.h / 2 });
    expect(p[1]!.y).toBe(p[0]!.y);
    expect(p[1]!.x).toBeGreaterThan(c.x + c.w);
    expect(p[1]!.x).toBeLessThan(cell(1, 1).x);
  });

  it('up and down send the pin over or under its board', () => {
    const up = points(draw(wire(['sh.lv', 'md.in'], { 'sh.lv': 'up' })));
    expect(Math.min(...up.map((q) => q.y))).toBeLessThan(S.y);
    const down = points(draw(wire(['sh.lv', 'md.in'], { 'sh.lv': 'down' })));
    expect(Math.max(...down.map((q) => q.y))).toBeGreaterThan(S.y + S.h);
  });

  it('a hint for one pin leaves the other pins of the net as they were', () => {
    const plain = points(draw(wire(['rg.vout', 'md.in'])));
    const hinted = points(draw(wire(['rg.vout', 'md.in'], { 'sh.hv': 'left' })));
    expect(hinted).toEqual(plain);
  });
});
