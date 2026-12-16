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
  const y = packed.nodes[id]!.y;
  const x = packed.nodes[id]!.x;
  return { x, y, w: size.w, h: size.h, top: y - size.h / 2, bot: y + size.h / 2, left: x - size.w / 2, right: x + size.w / 2 };
}

const tree = [
  '- Development <cloud> <id:dev>',
  '  - Station 1 Landing <id:st>',
  '    - Board <p:a@e,b@e> <id:board>',
  '      - Green LED <id:g>',
  '      - Yellow LED <id:y>',
  '      - Red LED <id:r>',
  '  - Cup colder ext <id:cup>',
  '    - Logic Level Converter with Bus <id:llc>',
  '      - AMS1117 3.3V Regulator <p:v_in@w,gnd_in@w,v_out@e,gnd_out@e> <id:ams>',
  '  - wifi + regulator + ESP8266 11 + logic level conv + FTDI232 <id:wifi>',
  '    - 12V <p:12v,gnd> <id:v12>',
  '      - Constant Current / Constant Voltage 5.00V 0.100A <p:v_in@w,gnd_in@w,v_out,gnd_out> <id:cc>',
  '        - 5V Bus <p:GND=gnd1,gnd_in,5v_in,5V=v1,-,-,-,-,gnd2,-,-,v2,-,-,-,-,gnd3,gnd4,v4,v3,pt1,pt2,pt3,pt4> <id:bus>',
  '          - AMS1117 3.3V Regulator <p:v_in@w,gnd_in@w,v_out@e,gnd_out@e> <id:ams2>',
  '            - 3.3V Bus <p:gnd_in@s,3V3_in@s,gnd=gnd1..4@n,3.3V=v1..5@n,passthrough=p1..4@n> <id:bus3>',
  '              - FTDI232 <p:gnd,cts,vcc,tx,rx,dtr> <id:ftdi>',
  '              - ESP-11 <p:3V3@n,RX@n,TX@n,GND@n,IO0@w,IO2@w,D2@w,IO5@w,GND_2@w,GND_3@w,-,-,-,IO4,3V3_2,3V3_3> <id:esp>',
  '              - To program <id:note>',
  '          - Logic Level Converter <p:hv4@w,hv3@w,hgnd@w,hv@w,hv2@w,hv1@w,lv_aux,lv4,lv3,lgnd,lv,lv2,lv1> <id:llc2>',
  '',
  '--- data ---',
  'bus/grid: 8x4',
  'net.5v/colour: red',
  'net.5v/pins: ams2.v_in bus.v4',
  'net.gnd4/colour: black',
  'net.gnd4/pins: cc.gnd_out bus.gnd_in',
  'net.gnd4/route: bottom',
  'net.12v/colour: yellow',
  'net.12v/pins: v12.12v cc.v_in',
  'net.n3/colour: yellow',
  'net.n3/pins: esp.IO5 llc2.lv2',
  '---',
].join('\n');

describe('sibling rows pack', () => {
  it('keeps the wifi row under the cup row', () => {
    const doc = parse(tree);
    const packed = autoPackPositions(doc, { gapY: 14, isNodeCollapsed: () => false });
    const ids = ['dev', 'st', 'board', 'g', 'y', 'r', 'cup', 'llc', 'ams', 'wifi', 'v12', 'cc', 'bus', 'ams2', 'bus3', 'ftdi', 'esp', 'llc2', 'note'];
    const cup = box(doc, packed, 'cup');
    const llc = box(doc, packed, 'llc');
    const ams = box(doc, packed, 'ams');
    const v12 = box(doc, packed, 'v12');
    const cc = box(doc, packed, 'cc');
    const cupBlock = Math.max(cup.bot, llc.bot, ams.bot);
    expect(v12.top).toBeGreaterThanOrEqual(cupBlock - 0.5);
    expect(cc.left).toBeGreaterThan(v12.right - 1);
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
