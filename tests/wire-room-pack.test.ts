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

function height(doc: OutlineFoldDoc, id: string): number {
  const n = find(doc.nodes, id)!;
  const label = captionWithoutLinks(displayCaption(n.title));
  return pillSize(label, { reserveFold: !!(n.children && n.children.length), pinBox: n.tags ? nodePinBox(n, doc) : null }).h;
}

const note = [
  '- Bench <circuit> <id:bench>',
  '  - Bus <p:a@s,b@s,c@s> <id:bus>',
  '  - Esp <p:a@n,b@n,c@n> <id:esp>',
  '',
  '--- data ---',
  'net.a/colour: orange',
  'net.a/pins: bus.a esp.a',
  'net.b/colour: green',
  'net.b/pins: bus.b esp.b',
  'net.c/colour: yellow',
  'net.c/pins: bus.c esp.c',
  '---',
].join('\n');

describe('a wire over a tall column', () => {
  it('does not pad every board by the distance up to that wire', () => {
    const lines = ['- Source <circuit> <p:out@e> <id:src>'];
    for (let i = 0; i < 8; i++) lines.push(`  - Board ${i} <p:in@w> <id:b${i}>`);
    lines.push('  - Far <id:far>', '    - Sink <p:in@w> <id:sink>', '', '--- data ---', 'net.n/colour: red', 'net.n/pins: src.out sink.in', '---', '');
    const doc = parse(lines.join('\n'));
    const packed = autoPackPositions(doc, { gapY: 14, isNodeCollapsed: () => false });
    const edge = (i: number) => {
      const above = packed.nodes[`b${i}`]!;
      const below = packed.nodes[`b${i + 1}`]!;
      return below.y - height(doc, `b${i + 1}`) / 2 - (above.y + height(doc, `b${i}`) / 2);
    };
    const gaps = Array.from({ length: 7 }, (_, i) => Math.round(edge(i)));
    expect(Math.max(...gaps)).toBeLessThan(20);
  });
});

describe('auto pack leaves room for wires', () => {
  it('opens the gap between stacked boards by the lanes on the facing sides', () => {
    const doc = parse(note);
    const packed = autoPackPositions(doc, { gapY: 14, isNodeCollapsed: () => false });
    const bus = packed.nodes.bus!;
    const esp = packed.nodes.esp!;
    const gap = esp.y - height(doc, 'esp') / 2 - (bus.y + height(doc, 'bus') / 2);
    expect(gap).toBeGreaterThan(14 + 32);
  });

  it('keeps the ordinary sibling gap when nothing is wired', () => {
    const doc = parse('- Bench <id:bench>\n  - Bus <id:bus>\n  - Esp <id:esp>\n');
    const packed = autoPackPositions(doc, { gapY: 14, isNodeCollapsed: () => false });
    const bus = packed.nodes.bus!;
    const esp = packed.nodes.esp!;
    const gap = esp.y - height(doc, 'esp') / 2 - (bus.y + height(doc, 'bus') / 2);
    expect(gap).toBeGreaterThanOrEqual(14 - 0.01);
    expect(gap).toBeLessThan(20);
  });
});
