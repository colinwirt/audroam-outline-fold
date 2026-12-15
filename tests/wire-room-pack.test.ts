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
  '- Bench <id:bench>',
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
