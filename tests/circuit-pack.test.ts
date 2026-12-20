import { describe, expect, it } from 'vitest';
import { packCircuit } from '../src/circuitPack.js';
import { parse, autoPackPositions } from '../src/index.js';

describe('packCircuit', () => {
  const board = (id: string, order: number) => ({ id, order, w: 100, h: 40, bandTop: 0, bandBottom: 0 });

  it('puts the other board to the right of an east pin', () => {
    const packed = packCircuit(
      [board('a', 0), board('b', 1)],
      [{ a: 'a', b: 'b', sideA: 'e', sideB: 'w' }],
      { gapX: 56, gapY: 14, originX: 0, originY: 0 },
    );
    const a = packed.places.find((p) => p.id === 'a')!;
    const b = packed.places.find((p) => p.id === 'b')!;
    expect(b.x).toBeGreaterThan(a.x + a.w);
    expect(b.col).toBe(a.col + 1);
  });

  it('keeps the leaving pin when both ends face east', () => {
    const packed = packCircuit(
      [board('a', 0), board('b', 1)],
      [{ a: 'a', b: 'b', sideA: 'e', sideB: 'e' }],
      { gapX: 56, gapY: 14, originX: 0, originY: 0 },
    );
    const a = packed.places.find((p) => p.id === 'a')!;
    const b = packed.places.find((p) => p.id === 'b')!;
    expect(b.x).toBeGreaterThan(a.x + a.w);
  });

  it('stacks a south pin under the board it leaves', () => {
    const packed = packCircuit(
      [board('bus', 0), board('esp', 1)],
      [{ a: 'bus', b: 'esp', sideA: 's', sideB: 'n' }],
      { gapX: 56, gapY: 14, originX: 0, originY: 0 },
    );
    const bus = packed.places.find((p) => p.id === 'bus')!;
    const esp = packed.places.find((p) => p.id === 'esp')!;
    expect(esp.col).toBe(bus.col);
    expect(esp.y).toBeGreaterThanOrEqual(bus.y + bus.h + 14 - 0.01);
  });

  it('stacks unwired boards in outline order in one column', () => {
    const packed = packCircuit(
      [board('a', 0), board('b', 1), board('c', 2)],
      [],
      { gapX: 56, gapY: 14, originX: 10, originY: 20 },
    );
    const ys = ['a', 'b', 'c'].map((id) => packed.places.find((p) => p.id === id)!.y);
    expect(ys[0]).toBeLessThan(ys[1]!);
    expect(ys[1]).toBeLessThan(ys[2]!);
    expect(new Set(packed.places.map((p) => p.col)).size).toBe(1);
  });
});

describe('a circuit region on the map', () => {
  it('hides the whole region when its owner is folded', () => {
    const doc = parse(
      [
        '- Station <circuit> <id:st>',
        '  - Board <p:a@e> <id:board>',
        '    - Lamp <p:a@w> <id:lamp>',
        '- Next <id:next>',
        '',
        '--- data ---',
        'net.a/colour: black',
        'net.a/pins: board.a lamp.a',
        '---',
      ].join('\n'),
    );
    const open = autoPackPositions(doc, { gapY: 14, isNodeCollapsed: () => false });
    const station = doc.nodes[0]!;
    const shut = autoPackPositions(doc, { gapY: 14, isNodeCollapsed: (id) => id === station.sessionKey });
    expect(open.nodes.lamp).toBeTruthy();
    expect(shut.nodes.board).toBeUndefined();
    expect(shut.nodes.lamp).toBeUndefined();
    expect(shut.nodes.next!.y).toBeLessThan(open.nodes.next!.y);
  });

  it('places boards from the outline, and a loom does not move them', () => {
    const tree = [
      '- Rig <circuit> <id:rig>',
      '  - Supply <p:out@e> <id:sup>',
      '  - Bus <p:a@e,b@e> <id:bus>',
      '    - FTDI <p:tx@e,rx@e> <id:ftdi>',
      '    - ESP <p:rx@n,tx@n> <id:esp>',
    ].join('\n');
    const loom = [
      tree,
      '',
      '--- data ---',
      'net.loom/pins: sup.out esp.rx',
      'net.tx/pins: ftdi.tx esp.rx',
      'net.rx/pins: ftdi.rx esp.tx',
      '---',
    ].join('\n');
    const opt = { gapY: 14, isNodeCollapsed: () => false };
    const bare = autoPackPositions(parse(tree), opt);
    const wired = autoPackPositions(parse(loom), opt);
    const sameCol = (pack: typeof bare, a: 'sup' | 'bus' | 'ftdi' | 'esp', b: 'sup' | 'bus' | 'ftdi' | 'esp') =>
      Math.abs(pack.nodes[a]!.x - pack.nodes[b]!.x) < 28;
    for (const pack of [bare, wired]) {
      expect(sameCol(pack, 'sup', 'bus')).toBe(true);
      expect(sameCol(pack, 'ftdi', 'esp')).toBe(true);
      expect(pack.nodes.ftdi!.x).toBeGreaterThan(pack.nodes.bus!.x + 40);
      expect(pack.nodes.ftdi!.y).toBeLessThan(pack.nodes.esp!.y);
      expect(pack.nodes.sup!.y).toBeLessThan(pack.nodes.bus!.y);
    }
  });

  it('keeps the same board placement when a sibling note is added', () => {
    const body = [
      '- Station <circuit> <id:st>',
      '  - Board <p:a@e> <id:board>',
      '    - Lamp <p:a@w> <id:lamp>',
      '',
      '--- data ---',
      'net.a/colour: black',
      'net.a/pins: board.a lamp.a',
      '---',
    ].join('\n');
    const withNote = [
      '- Station <circuit> <id:st>',
      '  - Board <p:a@e> <id:board>',
      '    - Lamp <p:a@w> <id:lamp>',
      '- Note <id:note>',
      '',
      '--- data ---',
      'net.a/colour: black',
      'net.a/pins: board.a lamp.a',
      '---',
    ].join('\n');
    const a = autoPackPositions(parse(body), { gapY: 14, isNodeCollapsed: () => false });
    const b = autoPackPositions(parse(withNote), { gapY: 14, isNodeCollapsed: () => false });
    expect(b.nodes.lamp!.x - b.nodes.board!.x).toBeCloseTo(a.nodes.lamp!.x - a.nodes.board!.x, 3);
    expect(b.nodes.lamp!.y - b.nodes.board!.y).toBeCloseTo(a.nodes.lamp!.y - a.nodes.board!.y, 3);
  });
});
