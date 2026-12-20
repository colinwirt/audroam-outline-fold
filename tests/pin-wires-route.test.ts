import { describe, expect, it } from 'vitest';
import { parse, serialize } from '../src/index.js';
import { readDataFields } from '../src/dataBlock.js';
import { pinWireDiagnostics, pinWires, pinWiresSvg, type PinWire, type WirePort } from '../src/pinWires.js';

const pill = (x: number, y = 100, h = 60) => ({ x, y, w: 100, h });
const port = (anchor: string, at: { x: number; y: number }, side: WirePort['side'], p: ReturnType<typeof pill>): WirePort => ({
  anchor, x: at.x, y: at.y, side,
  cell: { x: at.x - 20, y: at.y - 8, w: 40, h: 16 },
  grid: { x: p.x, y: p.y, w: p.w, h: p.h },
  pill: p,
});
const nums = (d: string) => (d.match(/-?\d+(?:\.\d+)?/g) ?? []).map(Number);
const ysOf = (svg: string, net: string) => {
  const m = new RegExp('<path class="map-pin-wire" data-net="' + net + '"[^>]* d="([^"]*)"').exec(svg);
  return nums(m![1]!).filter((_, i) => i % 2 === 1);
};

// Pills are 60 tall from y=100, so the middle is y=130.
const A = pill(0);
const B = pill(300);
const C = pill(600);
const ports = new Map<string, WirePort>([
  ['a.hi', port('a.hi', { x: 100, y: 112 }, 'e', A)],
  ['a.lo', port('a.lo', { x: 50, y: 160 }, 's', A)],
  ['c.hi', port('c.hi', { x: 600, y: 112 }, 'w', C)],
  ['c.lo', port('c.lo', { x: 650, y: 160 }, 's', C)],
  ['b.m', port('b.m', { x: 300, y: 130 }, 'w', B)],
]);
const obstacles = [A, B, C];
const wire = (net: string, pins: string[], route?: PinWire['route']): PinWire => ({ net, colour: 'black', pins, ...(route ? { route } : {}) });
const below = (ys: number[]) => Math.max(...ys) > B.y + B.h;
const above = (ys: number[]) => Math.min(...ys) < B.y;

describe('side of a column-skipping wire', () => {
  it('goes below when both ends are in the lower half of their boards', () => {
    const ys = ysOf(pinWiresSvg([wire('gnd', ['a.lo', 'c.lo'])], ports, obstacles), 'gnd');
    expect(below(ys)).toBe(true);
    expect(above(ys)).toBe(false);
  });

  it('goes above when both ends are in the upper half of their boards', () => {
    const ys = ysOf(pinWiresSvg([wire('hi', ['a.hi', 'c.hi'])], ports, obstacles), 'hi');
    expect(above(ys)).toBe(true);
    expect(below(ys)).toBe(false);
  });

  it('takes the shorter way when one end is high and the other is low', () => {
    const ys = ysOf(pinWiresSvg([wire('mix', ['a.hi', 'c.lo'])], ports, obstacles), 'mix');
    expect(above(ys) || below(ys)).toBe(true);
    const overCost = (112 - 100) + (160 - 100);
    const underCost = (160 - 112) + (160 - 160);
    expect(underCost).toBeLessThan(overCost);
    expect(below(ys)).toBe(true);
  });

  it('lets net.<name>/route override the default either way', () => {
    const top = ysOf(pinWiresSvg([wire('gnd', ['a.lo', 'c.lo'], 'top')], ports, obstacles), 'gnd');
    expect(above(top)).toBe(true);
    const bottom = ysOf(pinWiresSvg([wire('hi', ['a.hi', 'c.hi'], 'bottom')], ports, obstacles), 'hi');
    expect(below(bottom)).toBe(true);
  });

  it('steps a horizontal run around a fold handle it would cross', () => {
    const P = pill(0, 100);
    const Q = pill(300, 100);
    const ps = new Map<string, WirePort>([
      ['p.o', port('p.o', { x: 100, y: 136 }, 'e', P)],
      ['q.i', port('q.i', { x: 300, y: 136 }, 'w', Q)],
    ]);
    const plain = pinWiresSvg([wire('w', ['p.o', 'q.i'])], ps, [P, Q]);
    const clear = pinWiresSvg([wire('w', ['p.o', 'q.i'])], ps, [P, Q], [{ x: 117, y: 130 }]);
    expect(plain).not.toBe(clear);
    const ys = ysOf(clear, 'w');
    expect(Math.max(...ys)).toBeGreaterThanOrEqual(130 + 13);
  });
});

const NOTE = (route: string) => [
  '- Bench <circuit>',
  '  - Source <p:out@e,gnd@e> <a:src1>',
  '    - gnd <r:mid1.g>',
  '    - Filter <p:in@w,out@e,g@s> <a:flt1>',
  '      - Load <p:in@w,gnd@s> <a:load1>',
  '',
  '--- data ---',
  'net.gnd/colour: black',
  'net.gnd/pins: src1.gnd flt1.g load1.gnd',
  `net.gnd/route: ${route}`,
  'net.link/pins: src1.gnd mid1.g',
  'net.link/route: top',
  '---',
  '',
].join('\n');

describe('net.<name>/route in the data block', () => {
  it('reads top and bottom, ignoring case and spaces', () => {
    expect(pinWires(parse(NOTE('Bottom')))[0]).toMatchObject({ net: 'gnd', route: 'bottom' });
    expect(pinWires(parse(NOTE(' top ')))[0]).toMatchObject({ net: 'gnd', route: 'top' });
  });

  it('ignores an unknown value and reports it', () => {
    const doc = parse(NOTE('under'));
    expect(pinWires(doc)[0]!.route).toBeUndefined();
    expect(pinWireDiagnostics(readDataFields(doc)).filter((d) => d.code === 'bad-route')).toEqual([
      { severity: 'warning', code: 'bad-route', message: 'net.gnd/route "under" is not top or bottom; it is ignored' },
    ]);
    expect(pinWireDiagnostics(readDataFields(parse(NOTE('bottom')))).filter((d) => d.code === 'bad-route')).toEqual([]);
  });

  it('applies the route of a net to the wires that net joins', () => {
    const doc = parse(NOTE('bottom'));
    const wires = pinWires(doc);
    expect(wires.find((w) => w.net === 'gnd')).toMatchObject({ route: 'bottom' });
    expect(wires.some((w) => w.net === null)).toBe(false);
  });

  it('is view-only: the text round-trips and fold state is unchanged', () => {
    const text = NOTE('bottom');
    const doc = parse(text, { sessionIds: true });
    expect(serialize(doc)).toBe(text);
    const collapsed: boolean[] = [];
    const walk = (nodes: typeof doc.nodes) => {
      for (const n of nodes) {
        collapsed.push(!!n.collapsed);
        walk(n.children ?? []);
      }
    };
    walk(doc.nodes);
    expect(collapsed.some(Boolean)).toBe(false);
  });
});
