import { describe, expect, it } from 'vitest';
import { parse } from '../src/parse.js';
import { serialize } from '../src/serialize.js';
import { readDataFields } from '../src/dataBlock.js';
import {
  layoutPinBox,
  nodePinBox,
  parsePinout,
  pinAnchors,
  pinBoxSvg,
  pinoutDiagnostics,
  type PinBoxLayout,
} from '../src/pinout.js';
import { tagSummaries } from '../src/tagPlugins.js';
import { defaultTagRegistry } from '../src/defaultTags.js';

/** An invented board: the Kestrel Mini, a made-up 16-pin dev board. */
const KESTREL = [
  '- Bench rig <circuit>',
  '  - Kestrel Mini <p:vin=v1@n,3v3=v2@n,gnd=g1..2@s,d0..3@e,a0..a1@w> <kind:doc> <a:km1>',
  '    - d0 <r:led1>',
  '    - a0',
  '  - Status LED <a:led1>',
  '  - Probe <r:km1.d2>',
  '  - Header <p:h1..6> <a:hdr>',
  '',
  '--- data ---',
  'km1/kind: board',
  'hdr/grid: 2x3',
  'km1.d1/type: output',
  '---',
  '',
].join('\n');

const names = (box: PinBoxLayout, side: string) => box.pins.filter((p) => p.side === side).map((p) => p.name);
const overlap = (a: { x: number; y: number; w: number; h: number }, b: typeof a) =>
  a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;

describe('<p:> grammar', () => {
  it('expands ranges in source order with roles and edges', () => {
    const { model, diagnostics } = parsePinout('passthrough=p1..4@n,gnd=g1@s, 3.3V=v1..v3@s');
    expect(diagnostics).toEqual([]);
    expect(model.pins.map((p) => `${p.role}:${p.name}@${p.edge}`)).toEqual([
      'passthrough:p1@n', 'passthrough:p2@n', 'passthrough:p3@n', 'passthrough:p4@n',
      'gnd:g1@s', '3.3V:v1@s', '3.3V:v2@s', '3.3V:v3@s',
    ]);
  });

  it('a pin with no role is its own role; descending and zero-padded ranges', () => {
    expect(parsePinout('d5').model.pins).toEqual([{ name: 'd5', role: 'd5', item: 0 }]);
    expect(parsePinout('p3..1').model.pins.map((p) => p.name)).toEqual(['p3', 'p2', 'p1']);
    expect(parsePinout('j08..10').model.pins.map((p) => p.name)).toEqual(['j08', 'j09', 'j10']);
    expect(parsePinout('x@NE').model.pins[0]!.edge).toBe('ne');
  });

  it('bad input gives warnings and keeps the good pins', () => {
    const { model, diagnostics } = parsePinout('a1..b3, p1@q, ,=x1, p.1, p1, gnd=, z1..999');
    expect(model.pins.map((p) => p.name)).toEqual(['p1', 'x1']);
    expect(diagnostics.map((d) => d.code)).toEqual([
      'bad-range', 'bad-edge', 'empty-item', 'empty-role', 'bad-pin', 'duplicate-pin', 'bad-pin', 'range-too-long',
    ]);
    expect(diagnostics.every((d) => d.severity === 'warning')).toBe(true);
    expect(parsePinout('  ').diagnostics.map((d) => d.code)).toEqual(['no-pins']);
  });

  it('summary chip text', () => {
    const doc = parse(KESTREL);
    const km = doc.nodes[0]!.children![0]!;
    expect(tagSummaries(defaultTagRegistry, km, doc)).toEqual([{ tag: 'p', text: '10 pins' }]);
    const bus = parse('- 3.3V Bus <circuit> <p:passthrough=p1..4@n,gnd=g1@s> <a:3bus1>\n');
    expect(tagSummaries(defaultTagRegistry, bus.nodes[0]!, bus)).toEqual([{ tag: 'p', text: '5 pins: passthrough 4 · gnd' }]);
  });
});

describe('<p:> in a note', () => {
  it('the fixture round-trips byte for byte', () => {
    expect(serialize(parse(KESTREL))).toBe(KESTREL);
  });

  it('pins are derived anchors, never nodes or written ids', () => {
    const doc = parse(KESTREL);
    const anchors = pinAnchors(doc);
    expect([...anchors.keys()]).toContain('km1.d2');
    expect(anchors.get('km1.d2')!.owner.writtenId).toBe('km1');
    expect(anchors.get('hdr.h6')!.pin).toBe('h6');
    const written: string[] = [];
    const walk = (ns: typeof doc.nodes) => ns.forEach((n) => { if (n.writtenId) written.push(n.writtenId); walk(n.children ?? []); });
    walk(doc.nodes);
    expect(written.sort()).toEqual(['hdr', 'km1', 'led1']);
    expect(serialize(doc)).not.toContain('<a:km1.');
  });

  it('a written anchor wins over a derived one, with a warning', () => {
    const doc = parse('- Bench <circuit>\n  - Board <p:d1..2> <a:u1>\n  - Pad <a:u1.d1>\n');
    expect(pinAnchors(doc).has('u1.d1')).toBe(false);
    expect(pinAnchors(doc).has('u1.d2')).toBe(true);
    expect(pinoutDiagnostics(doc).map((d) => d.code)).toEqual(['derived-anchor-shadowed']);
  });

  it('reads the data block without changing it', () => {
    const data = readDataFields(parse(KESTREL));
    expect(data.get('km1')).toEqual({ kind: 'board' });
    expect(data.get('km1.d1')).toEqual({ type: 'output' });
    expect(data.get('hdr')).toEqual({ grid: '2x3' });
  });
});

describe('pin box layout', () => {
  it('edge mode puts pins on their edges, corners at the row ends, none overlapping', () => {
    const box = layoutPinBox(parsePinout('n1..2@n,c1@ne,c2@nw,s1@s,w1..3@w,e1@e').model);
    expect(box.mode).toBe('edge');
    expect(names(box, 'n')).toEqual(['n1', 'n2', 'c1', 'c2']);
    const north = box.pins.filter((p) => p.side === 'n').sort((a, b) => a.x - b.x).map((p) => p.name);
    expect(north).toEqual(['c2', 'n1', 'n2', 'c1']);
    expect(names(box, 'w')).toEqual(['w1', 'w2', 'w3']);
    for (let i = 0; i < box.pins.length; i++) for (let j = i + 1; j < box.pins.length; j++) {
      expect(overlap(box.pins[i]!, box.pins[j]!), `${box.pins[i]!.name} / ${box.pins[j]!.name}`).toBe(false);
    }
    for (const p of box.pins) {
      expect(p.x).toBeGreaterThanOrEqual(0);
      expect(p.y).toBeGreaterThanOrEqual(0);
      expect(p.x + p.w).toBeLessThanOrEqual(box.w + 0.001);
      expect(p.y + p.h).toBeLessThanOrEqual(box.h + 0.001);
    }
    const w1 = box.pins.find((p) => p.name === 'w1')!;
    expect(w1.port.x).toBe(w1.x);
    const n1 = box.pins.find((p) => p.name === 'n1')!;
    expect(n1.port.y).toBe(n1.y);
  });

  it('pins with no edge are placed by KiCad type; rot turns the box', () => {
    const { model } = parsePinout('vcc,gnd,in1,out1,io1');
    const types = { vcc: { type: 'power_in' }, gnd: { type: 'power_in' }, in1: { type: 'input' }, out1: { type: 'output' }, io1: { type: 'bidirectional' } };
    const box = layoutPinBox(model, { pins: types });
    expect([names(box, 'n'), names(box, 's'), names(box, 'w'), names(box, 'e')]).toEqual([['vcc'], ['gnd'], ['in1'], ['out1', 'io1']]);
    const turned = layoutPinBox(model, { pins: types, owner: { rot: '90' } });
    expect([names(turned, 'e'), names(turned, 'w'), names(turned, 'n'), names(turned, 's')]).toEqual([['vcc'], ['gnd'], ['in1'], ['out1', 'io1']]);
    expect(layoutPinBox(model, { owner: { rot: '45' } }).diagnostics.map((d) => d.code)).toEqual(['bad-rot']);
  });

  it('grid mode fills cells row by row and reports pins with no cell', () => {
    const box = layoutPinBox(parsePinout('h1..7').model, { owner: { grid: '2x3' } });
    expect(box.mode).toBe('grid');
    expect(box.pins.map((p) => p.name)).toEqual(['h1', 'h2', 'h3', 'h4', 'h5', 'h6']);
    expect(box.hidden).toEqual(['h7']);
    expect(box.diagnostics.map((d) => d.code)).toEqual(['grid-full']);
    const svg = pinBoxSvg(box, 0, 0);
    expect(svg).toContain('map-pin-warn');
    expect(svg).toContain('has no cell for 1 pin');
    const [h1, h2, h3] = box.pins;
    expect(h2!.y).toBe(h1!.y);
    expect(h2!.x).toBeGreaterThan(h1!.x);
    expect(h3!.x).toBe(h1!.x);
    expect(h3!.y).toBeGreaterThan(h1!.y);
    expect(layoutPinBox(parsePinout('h1').model, { owner: { grid: 'wide' } }).mode).toBe('edge');
  });

  it('a written child pin line with a jump becomes a jump chip on that pin', () => {
    const doc = parse(KESTREL);
    const km = doc.nodes[0]!.children![0]!;
    const box = nodePinBox(km, doc)!;
    expect(box.pins.find((p) => p.name === 'd0')!.jumps).toEqual(['led1']);
    expect(box.pins.find((p) => p.name === 'a0')!.jumps).toEqual([]);
    expect(names(box, 'e')).toEqual(['d0', 'd1', 'd2', 'd3']);
    const svg = pinBoxSvg(box, 10, 20, { owner: 'km1', hot: 'km1.d2' });
    expect(svg).toContain('data-jump="led1"');
    expect(svg).toContain('class="map-pin map-pin-e is-wired map-jump-hit"');
    expect(svg).toContain('data-pin-anchor="km1.d2"');
    expect(svg).toMatch(/class="map-pin map-pin-e is-hot" data-pin="d2"/);
    expect(svg).not.toContain('<script');
  });

  it('the same input gives the same layout', () => {
    const doc = parse(KESTREL);
    const km = doc.nodes[0]!.children![0]!;
    expect(nodePinBox(km, doc)).toEqual(nodePinBox(km, doc));
  });
});

describe('grid headers and blank cells', () => {
  const cellOf = (box: PinBoxLayout, name: string) => box.pins.find((p) => p.name === name)!;

  it('a 4x2 grid lays a 2x4 header out as two rows of four in written order', () => {
    const box = layoutPinBox(parsePinout('gnd,io2,io0,rxd,txd,en,rst,vcc').model, { owner: { grid: '4x2' } });
    expect(box.mode).toBe('grid');
    const top = ['gnd', 'io2', 'io0', 'rxd'].map((n) => cellOf(box, n));
    const bottom = ['txd', 'en', 'rst', 'vcc'].map((n) => cellOf(box, n));
    for (const row of [top, bottom]) {
      for (let i = 1; i < row.length; i++) {
        expect(row[i]!.y).toBe(row[0]!.y);
        expect(row[i]!.x).toBeGreaterThan(row[i - 1]!.x);
      }
    }
    expect(bottom[0]!.y).toBeGreaterThan(top[0]!.y);
    expect(bottom.map((p) => p.x)).toEqual(top.map((p) => p.x));
    expect(box.pins.filter((p) => p.pin1).map((p) => p.name)).toEqual(['gnd']);
    const svg = pinBoxSvg(box, 0, 0, { owner: 'hdr4' });
    expect(svg.match(/map-pin-one/g)).toHaveLength(1);
    expect(svg.indexOf('map-pin-one')).toBeGreaterThan(svg.indexOf('data-pin="gnd"'));
  });

  it('`-` is a blank cell: it takes its place in the grid and is not a pin', () => {
    const parsed = parsePinout('p1,-,p3,p4,-,-,p7');
    expect(parsed.diagnostics).toEqual([]);
    expect(parsed.model.pins.filter((p) => p.blank)).toHaveLength(3);
    const box = layoutPinBox(parsed.model, { owner: { grid: '3x3' } });
    expect(box.pins.map((p) => p.name)).toEqual(['p1', 'p3', 'p4', 'p7']);
    expect(box.blanks).toHaveLength(3);
    const p1 = cellOf(box, 'p1');
    const p3 = cellOf(box, 'p3');
    expect(p3.y).toBe(p1.y);
    expect(box.blanks[0]!.y).toBe(p1.y);
    expect(box.blanks[0]!.x).toBeGreaterThan(p1.x);
    expect(box.blanks[0]!.x).toBeLessThan(p3.x);
    expect(cellOf(box, 'p7').x).toBe(p1.x);
    const svg = pinBoxSvg(box, 0, 0);
    expect(svg.match(/class="map-pin-blank"/g)).toHaveLength(3);
    expect(svg).not.toContain('data-pin="-"');
  });

  it('blank cells are not counted, anchored or jumped to, and the tag is written back as written', () => {
    const text = ['- Carrier <circuit> <p:a1,-,a3,-,b1,b2> <a:car1>', '  - - <r:led1>', '', '--- data ---', 'car1/grid: 2x3', '---', ''].join('\n');
    const doc = parse(text);
    const car = doc.nodes[0]!;
    expect(serialize(doc)).toBe(text);
    expect([...pinAnchors(doc).keys()]).toEqual(['car1.a1', 'car1.a3', 'car1.b1', 'car1.b2']);
    expect(tagSummaries(defaultTagRegistry, car, doc).map((s) => s.text)).toEqual(['4 pins: a1 · a3 · b1 · b2']);
    const box = nodePinBox(car, doc)!;
    expect(box.pins.every((p) => p.jumps.length === 0)).toBe(true);
    expect(box.blanks).toHaveLength(2);
  });

  it('`-@e` draws a small empty square on that edge and is not a pin', () => {
    const parsed = parsePinout('a@e,-@e,b@e,-@n');
    expect(parsed.diagnostics).toEqual([]);
    expect(parsed.model.pins.filter((p) => p.blank).map((p) => p.edge)).toEqual(['e', 'n']);
    const box = layoutPinBox(parsed.model);
    expect(box.pins.map((p) => p.name)).toEqual(['a', 'b']);
    expect(box.blanks).toHaveLength(2);
    const east = box.blanks.find((b) => b.y > box.pins[0]!.y)!;
    expect(east.w).toBe(east.h);
    expect(east.w).toBeLessThan(box.pins[0]!.w);
    expect(east.y).toBeGreaterThan(box.pins[0]!.y);
    expect(east.y).toBeLessThan(box.pins[1]!.y);
    expect(east.x + east.w / 2).toBeCloseTo(box.body.x + box.body.w);
    const top = box.blanks.find((b) => b !== east)!;
    expect(top.y + top.h / 2).toBeCloseTo(box.body.y);
    const svg = pinBoxSvg(box, 0, 0);
    expect(svg.match(/class="map-pin-blank"/g)).toHaveLength(2);
    expect(svg).not.toContain('data-pin="-"');
    const text = '- Header <circuit> <p:a@w,-@e,b@s> <a:h1>\n';
    const doc = parse(text);
    expect(serialize(doc)).toBe(text);
    expect([...pinAnchors(doc).keys()]).toEqual(['h1.a', 'h1.b']);
    expect(tagSummaries(defaultTagRegistry, doc.nodes[0]!, doc).map((s) => s.text)).toEqual(['2 pins: a · b']);
    const grid = layoutPinBox(parsePinout('p1,-@e,p2').model, { owner: { grid: '2x2' } });
    expect(grid.blanks).toEqual([]);
    expect(grid.pins.map((p) => p.name)).toEqual(['p1', 'p2']);
  });

  it('plain `-` items draw blank squares on a pin face', () => {
    const parsed = parsePinout('a@w,-,b@e,c@e');
    expect(parsed.diagnostics).toEqual([]);
    const box = layoutPinBox(parsed.model);
    expect(box.pins.map((p) => p.name)).toEqual(['a', 'b', 'c']);
    expect(box.blanks).toHaveLength(1);
    const blank = box.blanks[0]!;
    expect(blank.w).toBe(blank.h);
    expect(blank.w).toBeLessThan(box.pins.find((p) => p.name === 'b')!.w);
    const b = box.pins.find((p) => p.name === 'b')!;
    const c = box.pins.find((p) => p.name === 'c')!;
    expect(blank.y).toBeLessThan(b.y);
    expect(b.y).toBeLessThan(c.y);
    expect(blank.x + blank.w / 2).toBeCloseTo(box.body.x + box.body.w);
  });

  it('edge mode leaves plain `-` items out of pin anchors and draws them as blanks', () => {
    const box = layoutPinBox(parsePinout('a@n,-,b@s').model);
    expect(box.mode).toBe('edge');
    expect(box.pins.map((p) => p.name)).toEqual(['a', 'b']);
    expect(box.blanks).toHaveLength(1);
    expect(box.blanks[0]!.w).toBe(10);
    expect(box.blanks[0]!.h).toBe(10);
    expect(layoutPinBox(parsePinout('a@n,b@s').model).blanks).toEqual([]);
    expect(pinBoxSvg(box, 0, 0)).not.toContain('map-pin-one');
  });

  it('a grid with no blanks keeps its cells where they were', () => {
    const box = layoutPinBox(parsePinout('h1..6').model, { owner: { grid: '2x3' } });
    expect(box.blanks).toEqual([]);
    expect(box.pins.map((p) => [p.x, p.y])).toEqual([[4, 4], [29, 4], [4, 24], [29, 24], [4, 44], [29, 44]]);
  });
});
