import { describe, expect, it } from 'vitest';
import { parse } from '../src/parse.js';
import { serialize } from '../src/serialize.js';
import { defaultTagRegistry } from '../src/defaultTags.js';
import { tagSummaries } from '../src/tagPlugins.js';
import {
  PIN_CELL_H,
  PIN_GAP,
  addressPinoutLine,
  cellAddress,
  columnLetters,
  layoutPinBox,
  nodePinBox,
  parseCellAddress,
  parsePinout,
  pinAnchors,
  type PinBoxLayout,
} from '../src/pinout.js';
import { ADDRESS_FAULTS_NOTE, STRIPBOARD_CELLS, STRIPBOARD_COMPONENTS } from './fixtures/stripboard-note.js';

/** Pin name to the address of the cell it sits in. */
function cells(box: PinBoxLayout): Record<string, string> {
  const cellW = box.pins[0]!.w;
  const out: Record<string, string> = {};
  for (const p of box.pins) {
    out[p.name] = cellAddress({ col: Math.round((p.x - PIN_GAP) / (cellW + PIN_GAP)) + 1, row: Math.round((p.y - PIN_GAP) / (PIN_CELL_H + PIN_GAP)) + 1 });
  }
  return out;
}

const grid = (body: string, size: string) => layoutPinBox(parsePinout(body).model, { owner: { grid: size } });
const codes = (box: PinBoxLayout) => box.diagnostics.map((d) => d.code);

describe('cell addresses', () => {
  it('reads columns as letters and rows from 1, in either case', () => {
    expect(parseCellAddress('A1')).toEqual({ col: 1, row: 1 });
    expect(parseCellAddress('c12')).toEqual({ col: 3, row: 12 });
    expect(parseCellAddress('Z9')).toEqual({ col: 26, row: 9 });
    expect(parseCellAddress('AA2')).toEqual({ col: 27, row: 2 });
    expect(parseCellAddress('AZ1')).toEqual({ col: 52, row: 1 });
    expect(parseCellAddress('BA1')).toEqual({ col: 53, row: 1 });
    for (const bad of ['A0', 'A', '3', 'A-1', 'A01', 'ABCD1', 'n', 'ne', '']) expect(parseCellAddress(bad)).toBeNull();
  });

  it('reads an underscore suffix as the underside face', () => {
    expect(parseCellAddress('A2_')).toEqual({ col: 1, row: 2, face: 'bottom' });
    expect(parseCellAddress('H1')).toEqual({ col: 8, row: 1 });
  });

  it('writes the letters back for every column a grid can have', () => {
    expect([1, 2, 26, 27, 28, 52, 53, 702, 703, 999].map(columnLetters)).toEqual(['A', 'B', 'Z', 'AA', 'AB', 'AZ', 'BA', 'ZZ', 'AAA', 'ALK']);
    for (let c = 1; c <= 999; c++) expect(parseCellAddress(columnLetters(c) + '1')!.col).toBe(c);
  });

  it('an edge keeps its meaning and a cell is read after the @', () => {
    const { model, diagnostics } = parsePinout('a@n,b@se,c@A2,d@c10,e');
    expect(diagnostics).toEqual([]);
    expect(model.pins.map((p) => [p.name, p.edge, p.cell])).toEqual([
      ['a', 'n', undefined],
      ['b', 'se', undefined],
      ['c', undefined, { col: 1, row: 2 }],
      ['d', undefined, { col: 3, row: 10 }],
      ['e', undefined, undefined],
    ]);
  });

  it('works with a role, and a range carries the position of each pin', () => {
    const { model, diagnostics } = parsePinout('vcc=p1@B2,io=p2..4@A1');
    expect(diagnostics).toEqual([]);
    expect(model.pins.map((p) => [p.name, p.role, p.cellStep])).toEqual([['p1', 'vcc', 0], ['p2', 'io', 0], ['p3', 'io', 1], ['p4', 'io', 2]]);
  });

  it('something after @ that is neither an edge nor a cell is still a warning', () => {
    for (const body of ['a@zz', 'a@A0', 'a@', 'a@2A']) expect(parsePinout(body).diagnostics.map((d) => d.code)).toEqual(['bad-edge']);
  });
});

describe('grid placement with addresses', () => {
  it('an addressed pin takes its cell and the others fill the free cells in reading order', () => {
    const box = grid('a,b@B1,c,d,e@A2', '3x2');
    expect(cells(box)).toEqual({ a: 'A1', b: 'B1', c: 'C1', d: 'B2', e: 'A2' });
    expect(box.diagnostics).toEqual([]);
  });

  it('a board with no address places pins as it always has', () => {
    expect(cells(grid('a,b,c,d,e', '3x2'))).toEqual({ a: 'A1', b: 'B1', c: 'C1', d: 'A2', e: 'B2' });
  });

  it('a column of addressed pins on a large board leaves the rest to fill around it', () => {
    const box = layoutPinBox(parsePinout(parsePinoutBody(STRIPBOARD_COMPONENTS)).model, { owner: { grid: '8x4' } });
    expect(cells(box)).toEqual(STRIPBOARD_CELLS);
    expect(box.diagnostics).toEqual([]);
    expect(box.blanks).toEqual([]);
  });

  it('a blank takes a free cell, and a blank with an address holds that cell empty', () => {
    const box = grid('a,-,b,-@A1,c', '3x2');
    expect(cells(box)).toEqual({ a: 'B1', b: 'A2', c: 'B2' });
    expect(box.blanks).toHaveLength(2);
    expect(box.blanks.map((b) => [b.x, b.y])).toEqual([[4, 4], [52, 4]]);
  });

  it('a range with a cell fills along the row and wraps to the next row', () => {
    expect(cells(grid('s1..5@C1', '4x3'))).toEqual({ s1: 'C1', s2: 'D1', s3: 'A2', s4: 'B2', s5: 'C2' });
    expect(cells(grid('x,r1..3@B2,y', '3x3'))).toEqual({ x: 'A1', r1: 'B2', r2: 'C2', r3: 'A3', y: 'B1' });
  });

  it('a role does not change the cell', () => {
    const box = grid('vcc=p1@C2,gnd=p2', '3x2');
    expect(box.pins.map((p) => [p.name, p.role])).toEqual([['p1', 'vcc'], ['p2', 'gnd']]);
    expect(cells(box)).toEqual({ p1: 'C2', p2: 'A1' });
  });

  it('two pins on one cell: the first keeps it, the later pin takes the next free cell, with a warning', () => {
    const box = grid('a@B2,b@B2,c,d@A1', '3x3');
    expect(cells(box)).toEqual({ a: 'B2', b: 'B1', c: 'C1', d: 'A1' });
    expect(codes(box)).toEqual(['cell-taken']);
    expect(box.diagnostics[0]!.severity).toBe('warning');
    expect(box.diagnostics[0]!.message).toContain('B2');
    expect(box.hidden).toEqual([]);
  });

  it('an address outside the grid is a warning and the pin takes the next free cell', () => {
    const box = grid('e@E1,f@A9,g@C3,h', '3x3');
    expect(cells(box)).toEqual({ g: 'C3', e: 'A1', f: 'B1', h: 'C1' });
    expect(codes(box)).toEqual(['cell-outside-grid', 'cell-outside-grid']);
  });

  it('a range that runs past the last row keeps the pins that fit and warns for the rest', () => {
    const box = grid('r1..4@B3', '3x3');
    expect(cells(box)).toEqual({ r1: 'B3', r2: 'C3', r3: 'A1', r4: 'B1' });
    expect(codes(box)).toEqual(['cell-outside-grid', 'cell-outside-grid']);
  });

  it('pins past the last free cell are hidden with the grid-full warning', () => {
    const box = grid('a@C1,b,c,d,e', '2x2');
    expect(box.pins.map((p) => p.name)).toEqual(['a', 'b', 'c', 'd']);
    expect(codes(box)).toEqual(['cell-outside-grid', 'grid-full']);
    expect(box.hidden).toEqual(['e']);
    const full = grid('a,b,c,d,e', '2x2');
    expect(full.hidden).toEqual(['e']);
    expect(codes(full)).toEqual(['grid-full']);
  });

  it('pin 1 is the first pin in source order, wherever it sits', () => {
    const box = grid('a@C2,b,c', '3x2');
    expect(box.pins.filter((p) => p.pin1).map((p) => p.name)).toEqual(['a']);
    expect(box.pins.map((p) => p.name)).toEqual(['a', 'b', 'c']);
  });

  it('@edge in a grid is ignored, as before', () => {
    expect(cells(grid('a@n,b@A2,c@e', '2x2'))).toEqual({ a: 'A1', b: 'A2', c: 'B1' });
  });

  it('a cell with no grid is a warning and the pin is placed by its edge or type', () => {
    const box = layoutPinBox(parsePinout('a@A2,b@w').model);
    expect(box.mode).toBe('edge');
    expect(codes(box)).toEqual(['cell-without-grid']);
    expect(box.pins.map((p) => p.side)).toEqual(['e', 'w']);
  });

  it('the same input gives the same layout', () => {
    const body = 'a@B2,b,c@B2,r1..3@C1,-,d';
    expect(grid(body, '4x3')).toEqual(grid(body, '4x3'));
  });
});

describe('writing every pin with its cell', () => {
  const STRIP_LINE = '  - Prototype board <p:gnd1@A1,gnd2@A2,gnd3@A3,gnd4@A4,v5,v33,sda,scl,tx,rx,d1,d2,rst@H4> <id:sb>';

  it('gives each pin the address of its cell and lists them in row order', () => {
    expect(addressPinoutLine(STRIP_LINE, 8, 4)).toBe(
      '  - Prototype board <p:gnd1@A1,v5@B1,v33@C1,sda@D1,scl@E1,tx@F1,rx@G1,d1@H1,gnd2@A2,d2@B2,gnd3@A3,gnd4@A4,rst@H4> <id:sb>',
    );
  });

  it('keeps roles, drops blanks and edges, and leaves the rest of the line alone', () => {
    expect(addressPinoutLine('- Hdr <p: 5v@n, vcc=p1, -, gnd=p2@C1, p3@w> <a:h1> # note', 3, 2)).toBe('- Hdr <p:5v@A1,vcc=p1@B1,gnd=p2@C1,p3@B2> <a:h1> # note');
  });

  it('lists a pin the grid has no cell for last, with no address', () => {
    expect(addressPinoutLine('- H <p:a,b,c@A1,d>', 2, 1)).toBe('- H <p:c@A1,a@B1,b,d>');
  });

  it('a line with no pin tag comes back as it was', () => {
    expect(addressPinoutLine('- Plain line <id:x>', 2, 2)).toBe('- Plain line <id:x>');
  });

  it('is stable: addressing a line twice changes nothing more', () => {
    const once = addressPinoutLine(STRIP_LINE, 8, 4);
    expect(addressPinoutLine(once, 8, 4)).toBe(once);
  });

  it('keeps every pin in the cell it was in', () => {
    for (const [body, size, cols, rows] of [
      ['gnd1@A1,gnd2@A2,v5,v33,sda,scl,rst@H4', '8x4', 8, 4],
      ['a@B2,b@B2,c,d@A1,e@E1', '3x3', 3, 3],
      ['r1..5@C1,-,t,u', '4x3', 4, 3],
      ['a,-,c,-,-,f', '3x3', 3, 3],
    ] as const) {
      const before = grid(body, size);
      const line = addressPinoutLine('<p:' + body + '>', cols, rows);
      const after = grid(line.slice(3, -1), size);
      expect(cells(after)).toEqual(cells(before));
      expect(after.diagnostics).toEqual([]);
    }
  });

  it('keeps an underside address suffix when a grid line is addressed', () => {
    expect(addressPinoutLine('- H <p:gnd@A2_,p1@B2,vcc>', 2, 2)).toBe('- H <p:vcc@A1,gnd@A2_,p1@B2>');
  });
});

describe('addresses in a note', () => {
  it('records a through cell from data and preserves bad-value diagnostics', () => {
    const doc = parse([
      '- Header <circuit> <p:a@A2,b@B2> <a:h1>',
      '',
      '--- data ---',
      'h1/grid: 2x2',
      'h1.A2/through: yes',
      'h1.B2/through: maybe',
      '---',
      '',
    ].join('\n'));
    const box = nodePinBox(doc.nodes[0]!, doc)!;
    expect(box.through.map((cell) => cellAddress(cell))).toEqual(['A2']);
    expect(box.diagnostics.map((d) => d.code)).toContain('bad-through');
  });

  it('the tag is written back as written and every pin still gets its id', () => {
    const text = ['- Carrier <circuit> <p:a1@B1,a2,a3@A2> <a:car1>', '  - - <r:car1.a3>', '', '--- data ---', 'car1/grid: 2x2', '---', ''].join('\n');
    const doc = parse(text);
    expect(serialize(doc)).toBe(text);
    expect([...pinAnchors(doc).keys()]).toEqual(['car1.a1', 'car1.a2', 'car1.a3']);
    expect(tagSummaries(defaultTagRegistry, doc.nodes[0]!, doc).map((s) => s.text)).toEqual(['3 pins: a1 · a2 · a3']);
    const box = nodePinBox(doc.nodes[0]!, doc)!;
    expect(cells(box)).toEqual({ a1: 'B1', a2: 'A1', a3: 'A2' });
  });

  it('the fault board reports each problem on its own part', () => {
    const doc = parse(ADDRESS_FAULTS_NOTE);
    const [clash, outside, rail] = doc.nodes[0]!.children!.map((n) => nodePinBox(n, doc)!);
    expect(codes(clash!)).toEqual(['cell-taken']);
    expect(codes(outside!)).toEqual(['cell-outside-grid', 'cell-outside-grid']);
    expect(codes(rail!)).toEqual([]);
    expect(cells(rail!)).toEqual({ s1: 'C1', s2: 'D1', s3: 'A2', s4: 'B2', s5: 'C2', s6: 'D2', t: 'A1' });
  });
});

function parsePinoutBody(note: string): string {
  return /<p:([^>]*)>/.exec(note)![1]!;
}
