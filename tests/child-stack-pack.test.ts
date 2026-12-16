import { describe, expect, it } from 'vitest';
import { parse, autoPackPositions, pillSize, displayCaption } from '../src/index.js';
import { captionWithoutLinks } from '../src/captionRich.js';
import { nodePinBox } from '../src/pinout.js';
import type { OutlineFoldDoc, OutlineNode } from '../src/types.js';

function find(nodes: OutlineNode[], id: string): OutlineNode | null {
  for (const n of nodes) {
    if (n.writtenId === id) return n;
    const hit = find(n.children || [], id);
    if (hit) return hit;
  }
  return null;
}

function box(doc: OutlineFoldDoc, packed: { nodes: Record<string, { x: number; y: number }> }, id: string) {
  const n = find(doc.nodes, id)!;
  const label = captionWithoutLinks(displayCaption(n.title));
  const size = pillSize(label, { reserveFold: !!(n.children && n.children.length), pinBox: n.tags ? nodePinBox(n, doc) : null });
  const p = packed.nodes[id]!;
  return {
    y: p.y,
    top: p.y - size.h / 2,
    bot: p.y + size.h / 2,
    left: p.x - size.w / 2,
    right: p.x + size.w / 2,
  };
}

const tree = [
  '- Development <cloud> <id:dev>',
  '  - tva102 betemcu <id:tva>',
  '    - power <id:pow>',
  '      - Socket 1: 18650 <id:sock>',
  '  - LED Experiment <id:ledx>',
  '  - Station 1 Landing <id:st>',
  '    - Midas mote <p:a@e,b@e,c@e> <id:midas>',
  '    - Board <p:a@e,b@e,c@e,d@e> <id:board>',
  '      - Green LED <p:a@w,k@e> <id:g>',
  '      - Yellow LED <p:a@w,k@e> <id:y>',
  '      - Red LED <p:a@w,k@e> <id:r>',
  '  - Cup colder ext <id:cup>',
  '    - Logic Level Converter with Bus <id:llc>',
  '      - AMS1117 3.3V Regulator <p:v_in@w,gnd_in@w,v_out@e,gnd_out@e> <id:ams>',
  '  - wifi + regulator + ESP8266 11 + logic level conv + FTDI232 <id:wifi>',
  '    - 12V <p:12v,gnd> <id:v12>',
  '      - Constant Current <p:v_in@w,gnd_in@w,v_out,gnd_out> <id:cc>',
  '        - 5V Bus <p:gnd1,gnd_in,5v_in,v1,-,-,-,-,gnd2,-,-,v2,-,-,-,-,gnd3,gnd4,v4,v3,pt1,pt2,pt3,pt4> <id:bus>',
  '',
  '--- data ---',
  'bus/grid: 8x4',
  'net.k/colour: yellow',
  'net.k/pins: midas.a g.k y.k r.k',
  'net.a/colour: black',
  'net.a/pins: board.a g.a',
  '---',
].join('\n');

describe('child stack pitch', () => {
  it('places a station circuit in one region and keeps the converter out of it', () => {
    const doc = parse(tree);
    const packed = autoPackPositions(doc, { gapY: 14, isNodeCollapsed: () => false });
    const midas = box(doc, packed, 'midas');
    const board = box(doc, packed, 'board');
    const g = box(doc, packed, 'g');
    const y = box(doc, packed, 'y');
    const r = box(doc, packed, 'r');
    const cup = box(doc, packed, 'cup');
    const llc = box(doc, packed, 'llc');
    const ams = box(doc, packed, 'ams');
    const leds = [g, y, r];
    const sources = [midas, board];
    expect(Math.min(...leds.map((b) => b.left))).toBeGreaterThan(Math.max(...sources.map((b) => b.right)) - 1);
    expect(Math.min(...leds.map((b) => b.top))).toBeLessThan(Math.max(...sources.map((b) => b.bot)));
    expect(midas.top).toBeLessThan(board.top);
    expect(g.top).toBeLessThan(y.top);
    expect(y.top).toBeLessThan(r.top);
    const circuitBot = Math.max(midas.bot, board.bot, g.bot, y.bot, r.bot);
    expect(llc.top).toBeGreaterThanOrEqual(circuitBot - 0.5);
    expect(cup.top).toBeGreaterThanOrEqual(circuitBot - 0.5);
    expect(ams.left).toBeGreaterThan(llc.right - 1);
    expect(Math.abs(cup.y - llc.y)).toBeLessThan(llc.bot - llc.top);
    const ids = ['ledx', 'st', 'midas', 'board', 'g', 'y', 'r', 'cup', 'llc', 'ams', 'wifi', 'v12', 'cc', 'bus'];
    const boxes = ids.map((id) => box(doc, packed, id));
    for (let i = 0; i < boxes.length; i++) {
      for (let j = i + 1; j < boxes.length; j++) {
        const a = boxes[i]!;
        const b = boxes[j]!;
        const xHit = a.left < b.right - 0.5 && b.left < a.right - 0.5;
        const yHit = a.top < b.bot - 0.5 && b.top < a.bot - 0.5;
        expect(xHit && yHit, `${ids[i]} overlaps ${ids[j]}`).toBe(false);
      }
    }
  });
});
