import { describe, expect, it } from 'vitest';
import { parse } from '../src/parse.js';
import { pinBusBandsSvg, pinColours, pinJumps, pinWarningsFor, pinWires, pinWiresSvg, pinWireDiagnostics, pinsKeptBesideBus, readBuses, readNets, roundedPath, throughPinAnchors, wireStroke, type PinWire, type WirePort } from '../src/pinWires.js';
import { readDataFields } from '../src/dataBlock.js';
import { nodePinBox, pinAnchors, pinBoxSvg, pinFaceBody, setPinFace } from '../src/pinout.js';
import { retargetPinAnchor, setDataField } from '../src/netEdits.js';

const RIG = [
  '- Rig <circuit>',
  '  - Supply <p:out@e,gnd@e> <a:ps1>',
  '    - out <r:lamp1.a>',
  '  - Lamp <p:a@w,b@e> <a:lamp1>',
  '  - Sensor <p:vcc,sig,-,gnd> <a:sen1>',
  '    - sig <r:lamp1.b>',
  '    - vcc <r:ctl1.rst>',
  '  - Control <p:rst@n,en@s> <a:ctl1>',
  '',
  '--- data ---',
  'sen1/grid: 2x2',
  'net.power/colour: Red',
  'net.power/pins: ps1.out lamp1.a',
  'net.return/colour: black',
  'net.return/pins: ps1.gnd sen1.gnd',
  '---',
  '',
].join('\n');

describe('pin wires', () => {
  it('reads nets from the data block with colour names in lower case', () => {
    const nets = readNets(readDataFields(parse(RIG)));
    expect(nets).toEqual([
      { net: 'power', colour: 'red', pins: ['ps1.out', 'lamp1.a'] },
      { net: 'return', colour: 'black', pins: ['ps1.gnd', 'sen1.gnd'] },
    ]);
  });

  it('collects pin jumps and adds only those no net already joins', () => {
    const doc = parse(RIG);
    expect(pinJumps(doc)).toEqual([
      { from: 'ps1.out', to: 'lamp1.a' },
      { from: 'sen1.sig', to: 'lamp1.b' },
      { from: 'sen1.vcc', to: 'ctl1.rst' },
    ]);
    const wires = pinWires(doc);
    expect(wires.map((w) => [w.net, w.colour, w.pins.join(' ')])).toEqual([
      ['power', 'red', 'ps1.out lamp1.a'],
      ['return', 'black', 'ps1.gnd sen1.gnd'],
      [null, '', 'sen1.sig lamp1.b'],
      [null, '', 'sen1.vcc ctl1.rst'],
    ]);
  });

  it('gives each pin on a coloured net its colour name, written on the pin', () => {
    const doc = parse(RIG);
    const colours = pinColours(pinWires(doc));
    expect(colours.get('ps1.out')).toBe('red');
    expect(colours.get('sen1.gnd')).toBe('black');
    expect(colours.has('sen1.sig')).toBe(false);
    const lamp = doc.nodes[0]!.children![1]!;
    const box = nodePinBox(lamp, doc)!;
    expect(box.pins.find((p) => p.name === 'a')!.colour).toBe('red');
    const lampSvg = pinBoxSvg(box, 0, 0, { owner: 'lamp1' });
    expect(lampSvg).toContain('>a<');
    expect(lampSvg).toContain('class="map-pin-colour"');
    expect(lampSvg).toContain('>red<');
    const sensor = doc.nodes[0]!.children![2]!;
    const sbox = nodePinBox(sensor, doc)!;
    expect(sbox.blanks).toHaveLength(1);
    const sensorSvg = pinBoxSvg(sbox, 0, 0, { owner: 'sen1' });
    expect(sensorSvg).toContain('>gnd<');
    expect(sensorSvg).toContain('>black<');
  });

  it('maps colour names to strokes and keeps unknown names as the connector colour', () => {
    expect(wireStroke('blue')).toBe('#3b82f6');
    expect(wireStroke('#123456')).toBe('#123456');
    expect(wireStroke('teal')).toBe('var(--connector)');
  });
});

const BUS_RIG = [
  '- Bus rig <circuit>',
  '  - Strip <p:gnd@A1,gnd2@A2,vcc@H1,tx@D1> <a:5bus1>',
  '  - Module <p:gnd@A2_,hv@C3> <a:fmod1>',
  '',
  '--- data ---',
  '5bus1/grid: 8x4',
  'net.gnd/colour: black',
  'net.gnd/bus: 5bus1.A1..H1',
  'net.gnd/pins: fmod1.hv',
  'net.n1/colour: red',
  'net.n1/pins: 5bus1.A2_ fmod1.gnd',
  '---',
  '',
].join('\n');

describe('bus nets and grid faces', () => {
  it('reads bus ranges and expands every pin in their row or column', () => {
    const doc = parse(BUS_RIG);
    const data = readDataFields(doc);
    expect(readBuses(data)).toEqual([
      { net: 'gnd', colour: 'black', owner: '5bus1', from: { col: 1, row: 1 }, to: { col: 8, row: 1 }, range: '5bus1.A1..H1' },
    ]);
    const gnd = pinWires(doc).find((wire) => wire.net === 'gnd')!;
    expect(gnd.pins).toContain('5bus1.gnd');
    expect(gnd.pins).toContain('5bus1.vcc');
    expect(gnd.pins).not.toContain('5bus1.gnd2');
  });

  it('resolves a cell-face pin reference and marks it for dashed underside wiring', () => {
    const doc = parse(BUS_RIG);
    const data = readDataFields(doc);
    const wire = pinWires(doc, data).find((w) => w.net === 'n1')!;
    expect(wire.pins).toContain('fmod1.gnd');
    expect(wire.underside).toBe(true);
  });

  it('warns for invalid bus ranges and conflicting nets on one face', () => {
    const doc = parse([
      '- H <circuit> <p:a@A1,b@A2> <a:h1>',
      '',
      '--- data ---',
      'h1/grid: 2x2',
      'net.one/pins: h1.A1',
      'net.two/pins: h1.A1',
      'net.bad/bus: h1.A1..',
      '---',
      '',
    ].join('\n'));
    const codes = pinWireDiagnostics(readDataFields(doc)).map((d) => d.code);
    expect(codes).toContain('face-net-conflict');
    expect(codes).toContain('bad-bus-range');
    const onPart = pinWarningsFor('h1', readDataFields(doc)).map((d) => d.code);
    expect(onPart).toEqual(expect.arrayContaining(['face-net-conflict', 'bad-bus-range']));
    expect(pinWarningsFor('other', readDataFields(doc))).toEqual([]);
  });

  it('lets a through header keep one bus and a wire on each face', () => {
    const text = [
      '- Board <circuit>',
      '  - Header <p:5v_in@A1,v1@B1,v3@C1> <a:hdr>',
      '  - Supply <p:out@e> <a:psu>',
      '  - Load <p:in@w> <a:load>',
      '',
      '--- data ---',
      'hdr/grid: 3x1',
      'hdr.A1/through: yes',
      'hdr.C1/through: yes',
      'net.v5/colour: red',
      'net.v5/pins: hdr.5v_in hdr.v1 hdr.v3',
      'net.feed/colour: red',
      'net.feed/pins: hdr.5v_in psu.out',
      'net.out/colour: red',
      'net.out/pins: hdr.v3_ load.in',
      '---',
      '',
    ].join('\n');
    const doc = parse(text);
    const data = readDataFields(doc);
    const out = pinWires(doc).find((w) => w.net === 'out')!;
    expect(out.pins).toContain('hdr.v3_');
    expect(out.underside).toBe(true);
    const faced = parse(text.replace('net.out/pins: hdr.v3_ load.in', 'net.out/pins: hdr.v3 load.in\nnet.out/face: hdr.v3 bottom'));
    const wire = pinWires(faced).find((w) => w.net === 'out')!;
    expect(wire.pins).toContain('hdr.v3');
    expect(wire.pins).not.toContain('hdr.v3_');
    expect(wire.underside).toBe(true);
    expect(pinWireDiagnostics(data, doc).map((d) => d.code)).not.toContain('face-net-conflict');
    expect(pinWarningsFor('hdr', data, doc).map((d) => d.code)).not.toContain('face-net-conflict');
    const open = text.replace('hdr.A1/through: yes\n', '').replace('hdr.C1/through: yes\n', '');
    const bare = parse(open);
    expect(pinWireDiagnostics(readDataFields(bare), bare).map((d) => d.code)).toContain('face-net-conflict');
    const pad = parse(text.replace('net.feed/pins: hdr.5v_in psu.out', 'net.feed/pins: hdr.5v_in psu.out\nnet.feed/face: hdr.5v_in pad').replace('hdr.A1/through: yes\n', ''));
    expect(pinWireDiagnostics(readDataFields(pad), pad).some((d) => d.code === 'face-net-conflict' && d.message.includes('hdr.5v_in'))).toBe(false);
  });

  it('keeps a through pin on its wire when the bus takes the same pin', () => {
    const doc = parse([
      '- Board <circuit>',
      '  - Header <p:5v_in@A1,v1@B1> <a:hdr>',
      '',
      '--- data ---',
      'hdr/grid: 2x1',
      'hdr.A1/through: yes',
      '---',
      '',
    ].join('\n'));
    const data = readDataFields(doc);
    expect(throughPinAnchors(doc, data, ['hdr.5v_in', 'hdr.v1'])).toEqual(new Set(['hdr.5v_in']));
    expect(pinsKeptBesideBus(['hdr.5v_in', 'psu.out'], ['hdr.5v_in', 'hdr.v1'], new Set(['hdr.5v_in']))).toEqual(['hdr.5v_in', 'psu.out']);
    expect(pinsKeptBesideBus(['hdr.v1', 'psu.out'], ['hdr.v1'], new Set())).toEqual(['psu.out']);
    expect(pinsKeptBesideBus(['hdr.v3_'], ['hdr.v3'], new Set(['hdr.v3']))).toEqual(['hdr.v3_']);
  });
});


const CHAIN = [
  '- Bench <circuit>',
  '  - Source <p:out@e,gnd@e> <a:src1>',
  '    - Filter <p:in@w,out@e,gnd@s> <a:flt1>',
  '      - out <r:load1.in>',
  '      - Load <p:in@w,gnd@s> <a:load1>',
  '',
  '--- data ---',
  'net.feed/colour: red',
  'net.feed/pins: src1.out flt1.in',
  'net.earth/colour: black',
  'net.earth/pins: src1.gnd flt1.gnd load1.gnd',
  '---',
  '',
].join('\n');

describe('pins and wires across nesting levels', () => {
  it('derives anchors, nets and jumps for boards nested under boards', () => {
    const doc = parse(CHAIN);
    expect([...pinAnchors(doc).keys()].sort()).toEqual(['flt1.gnd', 'flt1.in', 'flt1.out', 'load1.gnd', 'load1.in', 'src1.gnd', 'src1.out']);
    expect(pinJumps(doc)).toEqual([{ from: 'flt1.out', to: 'load1.in' }]);
    expect(pinWires(doc).map((w) => [w.colour, w.pins.join(' ')])).toEqual([
      ['red', 'src1.out flt1.in'],
      ['black', 'src1.gnd flt1.gnd load1.gnd'],
      ['', 'flt1.out load1.in'],
    ]);
  });
});

const pill = (x: number, y = 100) => ({ x, y, w: 100, h: 60 });
const port = (anchor: string, at: { x: number; y: number }, side: WirePort['side'], p: ReturnType<typeof pill>): WirePort => ({
  anchor, x: at.x, y: at.y, side,
  cell: { x: at.x - 20, y: at.y - 8, w: 40, h: 16 },
  grid: { x: p.x, y: p.y, w: p.w, h: p.h },
  pill: p,
});
const nums = (d: string) => (d.match(/-?\d+(?:\.\d+)?/g) ?? []).map(Number);
const pathsOf = (svg: string) => [...svg.matchAll(/<path class="map-pin-wire" data-net="([^"]*)" data-colour="([^"]*)" d="([^"]*)"/g)].map((m) => ({ net: m[1]!, colour: m[2]!, d: m[3]! }));

describe('wire routing', () => {
  const A = pill(0);
  const B = pill(300);
  const C = pill(600);
  const ports = new Map<string, WirePort>([
    ['a.out', port('a.out', { x: 100, y: 120 }, 'e', A)],
    ['a.up', port('a.up', { x: 40, y: 100 }, 'n', A)],
    ['a.up2', port('a.up2', { x: 70, y: 100 }, 'n', A)],
    ['b.in', port('b.in', { x: 300, y: 140 }, 'w', B)],
    ['b.out', port('b.out', { x: 400, y: 130 }, 'e', B)],
    ['b.gnd', port('b.gnd', { x: 350, y: 160 }, 's', B)],
    ['c.in', port('c.in', { x: 600, y: 150 }, 'w', C)],
    ['c.in2', port('c.in2', { x: 600, y: 110 }, 'w', C)],
  ]);
  const wire = (net: string, colour: string, ...pins: string[]): PinWire => ({ net, colour, pins });
  const obstacles = [A, B, C];

  it('draws a small height difference as one line and a large one as one step in the gap', () => {
    const near = new Map(ports);
    near.set('b.close', port('b.close', { x: 300, y: 128 }, 'w', B));
    const small = pathsOf(pinWiresSvg([wire('feed', 'red', 'a.out', 'b.close')], near, obstacles))[0]!;
    const sn = nums(small.d);
    expect(sn).toEqual([100, 120, 300, 128]);
    const big = pathsOf(pinWiresSvg([wire('feed', 'red', 'a.out', 'b.in')], ports, obstacles))[0]!;
    const bn = nums(big.d);
    const xs = bn.filter((_, i) => i % 2 === 0);
    const ys = bn.filter((_, i) => i % 2 === 1);
    expect(Math.min(...ys)).toBe(120);
    expect(Math.max(...ys)).toBe(140);
    const step = xs.filter((x) => x > A.x + A.w && x < B.x);
    expect(step.length).toBeGreaterThan(0);
    expect(Math.min(...xs)).toBe(100);
    expect(Math.max(...xs)).toBe(300);
  });

  it('joins adjacent columns port to port between the two boards', () => {
    const svg = pinWiresSvg([wire('feed', 'red', 'a.out', 'b.in')], ports, obstacles);
    const [p] = pathsOf(svg);
    const n = nums(p!.d);
    expect(n.slice(0, 2)).toEqual([100, 120]);
    expect(n.slice(-2)).toEqual([300, 140]);
    const xs = n.filter((_, i) => i % 2 === 0);
    expect(Math.min(...xs)).toBe(100);
    expect(Math.max(...xs)).toBe(300);
    expect(p!.d).toContain('Q');
    expect(svg).toContain('>red feed<');
  });

  it('sends a wire that skips a column past the boards between, above or below', () => {
    const svg = pinWiresSvg([wire('far', 'green', 'a.out', 'c.in')], ports, obstacles);
    const ys = nums(pathsOf(svg)[0]!.d).filter((_, i) => i % 2 === 1);
    expect(Math.min(...ys) < B.y || Math.max(...ys) > B.y + B.h).toBe(true);
  });

  it('draws nothing for pins on one board and keeps going past them', () => {
    expect(pinWiresSvg([wire('x', 'red', 'b.in', 'b.out')], ports, obstacles)).toBe('');
    const svg = pinWiresSvg([wire('chain', 'red', 'a.out', 'b.in', 'b.out', 'c.in')], ports, obstacles);
    expect(pathsOf(svg)).toHaveLength(2);
  });

  it('keeps a wire sent down the left of the first column clear of the board', () => {
    const below = pill(0, 280);
    const left = new Map<string, WirePort>([
      ['a.p', port('a.p', { x: 0, y: 130 }, 'w', A)],
      ['d.p', port('d.p', { x: 0, y: 310 }, 'w', below)],
    ]);
    const svg = pinWiresSvg([{ net: 'gnd', colour: 'black', pins: ['a.p', 'd.p'], exits: { 'a.p': 'left', 'd.p': 'left' } }], left, [A, below]);
    const xs = nums(pathsOf(svg)[0]!.d).filter((_, i) => i % 2 === 0);
    expect(Math.min(...xs)).toBeLessThanOrEqual(A.x - 75);
  });

  it('gives wires that leave over the same side their own lanes', () => {
    const svg = pinWiresSvg([wire('one', 'red', 'a.up', 'b.in'), wire('two', 'blue', 'a.up2', 'c.in2')], ports, obstacles);
    const ys = new Set(nums(svg).filter((_, i) => i % 2 === 1));
    expect(ys.has(A.y - 8)).toBe(true);
    expect(ys.has(A.y - 8 - 16)).toBe(true);
  });

  it('labels same-coloured nets with their net names so they can be told apart', () => {
    const svg = pinWiresSvg([wire('rst', 'blue', 'a.out', 'b.in'), wire('en', 'blue', 'b.out', 'c.in')], ports, obstacles);
    expect(svg).toContain('>blue rst<');
    expect(svg).toContain('>blue en<');
  });

  it('puts a light halo under black wires and a dark one under white wires', () => {
    const svg = pinWiresSvg([wire('e', 'black', 'a.out', 'b.in'), wire('w', 'white', 'b.out', 'c.in')], ports, obstacles);
    expect(svg).toContain('map-pin-wire-halo is-light');
    expect(svg).toContain('map-pin-wire-halo is-dark');
  });

  it('links an L of grid pins through the gaps and leaves the names clear', () => {
    const board = pill(0, 0);
    board.w = 200;
    board.h = 80;
    const cell = (anchor: string, x: number, y: number): WirePort => ({
      anchor, x: x + 15, y: y + 8, side: 'grid',
      cell: { x, y, w: 30, h: 16 },
      grid: { x: 8, y: 8, w: 180, h: 60 },
      pill: board,
    });
    const ports = new Map<string, WirePort>([
      ['b.a', cell('b.a', 10, 10)],
      ['b.b', cell('b.b', 10, 30)],
      ['b.c', cell('b.c', 50, 10)],
    ]);
    const rects = (svg: string) => [...svg.matchAll(/x="([^"]+)" y="([^"]+)" width="([^"]+)" height="([^"]+)"/g)].map((m) => ({
      x: Number(m[1]), y: Number(m[2]), w: Number(m[3]), h: Number(m[4]),
    }));
    const covers = (r: { x: number; y: number; w: number; h: number }, x: number, y: number) => x >= r.x && x <= r.x + r.w && y >= r.y && y <= r.y + r.h;
    const svg = pinBusBandsSvg([], ports, [{ net: 'v', colour: 'orange', pins: ['b.a', 'b.b', 'b.c'] }]);
    const drawn = rects(svg);
    expect(drawn).toEqual([
      { x: 21, y: 24, w: 8, h: 8 },
      { x: 38, y: 14, w: 14, h: 8 },
    ]);
    expect(drawn.some((r) => covers(r, 25, 18))).toBe(false);
    expect(pinBusBandsSvg([], ports, [{ net: 'v', colour: 'orange', pins: ['b.a'] }])).toBe('');
    const under = pinBusBandsSvg([], ports, [{ net: 'v', colour: 'orange', pins: ['b.a_', 'b.b_'], underside: true }]);
    expect(rects(under)).toEqual([{ x: 21, y: 24, w: 8, h: 8 }]);
  });

  it('draws a bus as one link across the gaps, including an empty slot', () => {
    const board = pill(0, 0);
    const grid = { x: 0, y: 0, w: 140, h: 40 };
    const slot = (anchor: string, col: number): WirePort => {
      const x = 4 + (col - 1) * 34;
      return {
        anchor, x: x + 15, y: 12, side: 'grid',
        cell: { x, y: 4, w: 30, h: 16 }, grid, pill: board,
      };
    };
    const ports = new Map<string, WirePort>([
      ['bus.a', slot('bus.a', 1)],
      ['bus.c', slot('bus.c', 3)],
    ]);
    const svg = pinBusBandsSvg(
      [{ net: '5v', colour: 'red', owner: 'bus', from: { col: 1, row: 1 }, to: { col: 3, row: 1 }, range: 'bus.A1..C1' }],
      ports,
    );
    expect(svg).toContain('height="8"');
    expect(svg).not.toContain('height="16"');
    expect(svg).toContain('width="42"');
  });

  it('rounds corners and drops points on straight runs', () => {
    expect(roundedPath([{ x: 0, y: 0 }, { x: 10, y: 0 }, { x: 20, y: 0 }])).toBe('M 0 0 L 20 0');
    const d = roundedPath([{ x: 0, y: 0 }, { x: 40, y: 0 }, { x: 40, y: 40 }]);
    expect(d).toBe('M 0 0 L 35 0 Q 40 0 40 5 L 40 40');
  });
});

describe('a pin under a caption leaves beside the pill', () => {
  const board = { x: 0, y: 0, w: 220, h: 180 };
  const grid = { x: 16, y: 120, w: 188, h: 48 };
  const cell = { x: 20, y: 124, w: 46, h: 16 };
  const other = { x: 420, y: 40, w: 80, h: 40 };
  const top: WirePort = {
    anchor: 'bus.5v_in', x: cell.x + cell.w / 2, y: cell.y + cell.h / 2, side: 'grid', cell, grid, pill: board,
  };
  const north: WirePort = {
    anchor: 'mod.v_out', x: 48, y: 140, side: 'n',
    cell: { x: 28, y: 132, w: 40, h: 16 }, grid, pill: board,
  };
  const far: WirePort = {
    anchor: 'sup.out', x: 420, y: 60, side: 'w',
    cell: { x: 400, y: 52, w: 20, h: 16 }, grid: other, pill: other,
  };
  const ptsOf = (svg: string) => {
    const d = pathsOf(svg)[0]!.d;
    const n = nums(d);
    const out: { x: number; y: number }[] = [];
    for (let i = 0; i + 1 < n.length; i += 2) out.push({ x: n[i]!, y: n[i + 1]! });
    return out;
  };
  const outside = (p: { x: number; y: number }) => p.x <= board.x + 0.5 || p.x >= board.x + board.w - 0.5;

  it('a top-row grid pin does not rise through the title', () => {
    const svg = pinWiresSvg([{ net: 'v5', colour: 'red', pins: ['bus.5v_in', 'sup.out'] }], new Map([['bus.5v_in', top], ['sup.out', far]]), [board, other]);
    const pts = ptsOf(svg);
    expect(pts[0]!.x).toBeGreaterThanOrEqual(cell.x);
    expect(pts[0]!.x).toBeLessThanOrEqual(cell.x + cell.w);
    expect(pts[0]!.y).toBe(cell.y);
    for (const p of pts) if (p.y < grid.y - 16) expect(outside(p)).toBe(true);
  });

  it('an underside name draws on the same pin, dashed, and keeps its outlet', () => {
    const lower: WirePort = {
      anchor: 'bus.v4', x: cell.x + cell.w / 2, y: 150, side: 'grid',
      cell: { x: cell.x, y: 148, w: cell.w, h: 16 }, grid, pill: board,
    };
    const svg = pinWiresSvg(
      [{ net: 'v5', colour: 'red', pins: ['bus.v4_', 'sup.out'], exits: { 'bus.v4_': 'up' }, underside: true }],
      new Map([['bus.v4', lower], ['sup.out', far]]),
      [board, other],
    );
    expect(svg).toContain('stroke-dasharray="7 5"');
    const pts = ptsOf(svg);
    expect(pts.some((p) => p.y < grid.y)).toBe(true);
    for (const p of pts) if (p.y < grid.y) expect(outside(p)).toBe(true);
  });

  it('an up exit from a lower row leaves beside the pill before the title', () => {
    const lower: WirePort = {
      anchor: 'bus.v4', x: cell.x + cell.w / 2, y: 150, side: 'grid',
      cell: { x: cell.x, y: 148, w: cell.w, h: 16 }, grid, pill: board,
    };
    const svg = pinWiresSvg(
      [{ net: 'v5', colour: 'red', pins: ['bus.v4', 'sup.out'], exits: { 'bus.v4': 'up' } }],
      new Map([['bus.v4', lower], ['sup.out', far]]),
      [board, other],
    );
    const pts = ptsOf(svg);
    for (const p of pts) if (p.y < grid.y) expect(outside(p)).toBe(true);
  });

  it('north pins on one row each rise on their own lane', () => {
    const second: WirePort = {
      anchor: 'mod.gnd', x: 140, y: north.y, side: 'n',
      cell: { x: 120, y: 132, w: 40, h: 16 }, grid, pill: board,
    };
    const otherGnd: WirePort = {
      anchor: 'sup.gnd', x: 470, y: 70, side: 'w',
      cell: { x: 450, y: 62, w: 20, h: 16 }, grid: other, pill: other,
    };
    const svg = pinWiresSvg(
      [
        { net: 'v5', colour: 'red', pins: ['mod.v_out', 'sup.out'] },
        { net: 'gnd', colour: 'black', pins: ['mod.gnd', 'sup.gnd'] },
      ],
      new Map([['mod.v_out', north], ['sup.out', far], ['mod.gnd', second], ['sup.gnd', otherGnd]]),
      [board, other],
    );
    const laneY = (net: string) => {
      const d = pathsOf(svg).find((p) => p.net === net)!.d;
      const n = nums(d);
      const ys: number[] = [];
      for (let i = 1; i < n.length; i += 2) if (n[i]! < grid.y) ys.push(n[i]!);
      return Math.min(...ys);
    };
    expect(Math.abs(laneY('v5') - laneY('gnd'))).toBeGreaterThanOrEqual(16);
    const n = nums(pathsOf(svg).find((p) => p.net === 'v5')!.d);
    const start = { x: n[0]!, y: n[1]! };
    const next = { x: n[2]!, y: n[3]! };
    expect(start).toEqual({ x: north.x, y: north.y });
    expect(next.x).toBe(north.x);
    expect(next.y).toBeLessThan(north.y);
  });
});

describe('pin outlet, bus and colour name', () => {
  const note = [
    '- Board <circuit>',
    '  - Strip <p:gnd@A1,tx@A2> <a:brd>',
    '',
    '--- data ---',
    'brd/grid: 4x2',
    'net.tx/colour: yellow',
    'net.tx/pins: brd.gnd brd.tx',
    '---',
    '',
  ].join('\n');

  it('a grid pin is the width of its name, with the colour on a second line', () => {
    const doc = parse(note);
    const box = nodePinBox(doc.nodes[0]!.children![0]!, doc)!;
    const tx = box.pins.find((p) => p.name === 'tx')!;
    expect(tx.colourShow).toBe('active');
    expect(tx.w).toBeLessThan(40);
    expect(pinBoxSvg(box, 0, 0, { owner: 'brd' })).toContain('class="map-pin-colour"');
    expect(pinBoxSvg(box, 0, 0, { owner: 'brd' })).not.toContain('tx yellow');
  });

  it('through bottom rewrites the cell face and the net pin', () => {
    const doc = parse(note);
    expect(pinFaceBody('gnd@A1,tx@A2', 'tx', 'bottom')).toBe('gnd@A1,tx@A2_');
    expect(setPinFace(doc, 'brd', 'tx', 'bottom')).toBe(true);
    expect(retargetPinAnchor(doc, 'brd.tx', 'brd.tx_')).toBe(true);
    expect(setDataField(doc, 'brd.A2', 'through', 'yes')).toBe(true);
    expect(setDataField(doc, 'net.tx', 'bus', 'brd.A2..D2')).toBe(true);
    const text = doc.trailer!.find((s) => s.block === 'raw' && s.name === 'data')!.text;
    expect(text).toContain('brd.tx_');
    expect(text).toContain('brd.A2/through: yes');
    expect(text).toContain('net.tx/bus: brd.A2..D2');
    expect(doc.nodes[0]!.children![0]!.tags![0]!.body).toContain('tx@A2_');
  });
});
