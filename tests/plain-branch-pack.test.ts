import { describe, expect, it } from 'vitest';
import { parse, autoPackPositions, pillSize, displayCaption } from '../src/index.js';
import { captionWithoutLinks } from '../src/captionRich.js';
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
  const size = pillSize(label, { reserveFold: !!(n.children && n.children.length) });
  const p = packed.nodes[id]!;
  return { top: p.y - size.h / 2, bot: p.y + size.h / 2, left: p.x - size.w / 2, right: p.x + size.w / 2 };
}

const tree = [
  '- Dragonfly <id:root>',
  '  - Station <circuit> <id:st>',
  '    - Board <p:a@e> <id:board>',
  '  - cells <cloud> <id:cells>',
  '    - toshiba <id:toshiba>',
  '      - tva109.2 <cloud> <id:a>',
  '        - 4.16 V <id:v1>',
  '      - tva109.1 <cloud> <id:b>',
  '        - History <id:h>',
  '        - 4.19V <id:v2>',
  '      - 18650 <cloud> <id:c>',
  '    - Module <id:mod>',
  '      - V <id:vv>',
  '        - 4.04 <id:v3>',
  '',
].join('\n');

const beside = [
  '- Dragonfly <id:root>',
  '  - Modules <circuit> <id:mods>',
  '    - Board <p:a@e> <id:board>',
  '  - Charging <cloud> <id:ch>',
  '    - Socket 1 <id:sock>',
  '  - cells <cloud> <id:cells>',
  '    - toshiba <id:toshiba>',
  '      - tva109.2 <cloud> <id:a>',
  '        - 4.16 V <id:v1>',
  '      - tva109.1 <cloud> <id:b>',
  '        - History <id:h>',
  '        - 4.19V <id:v2>',
  '      - 18650 <id:c>',
  '    - Module <id:mod>',
  '      - V <id:vv>',
  '        - 4.04 <id:v3>',
  '    - 2P <id:p2>',
  '',
].join('\n');

describe('a plain branch on a map that also has a board', () => {
  it('keeps the column beside one sibling off the next sibling', () => {
    const doc = parse(tree);
    const packed = autoPackPositions(doc, { gapY: 14, isNodeCollapsed: () => false });
    const a = box(doc, packed, 'a');
    const v1 = box(doc, packed, 'v1');
    const b = box(doc, packed, 'b');
    const h = box(doc, packed, 'h');
    const v2 = box(doc, packed, 'v2');
    const c = box(doc, packed, 'c');
    const mod = box(doc, packed, 'mod');
    const upper = Math.max(a.bot, v1.bot);
    const mid = Math.max(b.bot, h.bot, v2.bot);
    expect(Math.min(b.top, h.top, v2.top)).toBeGreaterThanOrEqual(upper - 0.5);
    expect(c.top).toBeGreaterThanOrEqual(mid - 0.5);
    expect(mod.top).toBeGreaterThanOrEqual(c.bot - 0.5);
    const ids = ['a', 'v1', 'b', 'h', 'v2', 'c', 'mod', 'vv', 'v3', 'board'];
    const boxes = ids.map((id) => box(doc, packed, id));
    for (let i = 0; i < boxes.length; i++) {
      for (let j = i + 1; j < boxes.length; j++) {
        const p = boxes[i]!;
        const q = boxes[j]!;
        const xHit = p.left < q.right - 0.5 && q.left < p.right - 0.5;
        const yHit = p.top < q.bot - 0.5 && q.top < p.bot - 0.5;
        expect(xHit && yHit, `${ids[i]} overlaps ${ids[j]}`).toBe(false);
      }
    }
  });

  it('keeps a plain chain at the ordinary gap when another branch has boards', () => {
    const doc = parse([
      '- Dragonfly <id:root>',
      '  - Charging <id:ch>',
      '    - Socket 1 <id:sock>',
      '      - log <id:log>',
      '  - Supply <circuit> <p:out@e> <id:sup>',
      '    - Load <p:in@w> <id:load>',
      '',
      '--- data ---',
      'net.feed/pins: sup.out load.in',
      '---',
      '',
    ].join('\n'));
    const packed = autoPackPositions(doc, { gapY: 14, gapX: 56, isNodeCollapsed: () => false });
    const ch = box(doc, packed, 'ch');
    const sock = box(doc, packed, 'sock');
    const log = box(doc, packed, 'log');
    const sup = box(doc, packed, 'sup');
    const load = box(doc, packed, 'load');
    expect(sock.left - ch.right).toBeGreaterThan(50);
    expect(sock.left - ch.right).toBeLessThan(70);
    expect(log.left - sock.right).toBeGreaterThan(50);
    expect(log.left - sock.right).toBeLessThan(70);
    expect(load.left - sup.right).toBeGreaterThanOrEqual(56);
  });

  it('keeps a charging socket off the cells column beside it', () => {
    const doc = parse(beside);
    const packed = autoPackPositions(doc, { gapY: 14, isNodeCollapsed: () => false });
    const sock = box(doc, packed, 'sock');
    const a = box(doc, packed, 'a');
    const v1 = box(doc, packed, 'v1');
    const toshiba = box(doc, packed, 'toshiba');
    const b = box(doc, packed, 'b');
    const board = box(doc, packed, 'board');
    const mods = box(doc, packed, 'mods');
    expect(a.top).toBeGreaterThanOrEqual(sock.bot - 0.5);
    expect(toshiba.top).toBeGreaterThanOrEqual(sock.bot - 0.5);
    expect(board.left).toBeGreaterThan(mods.right - 1);
    const ids = ['sock', 'a', 'v1', 'toshiba', 'b', 'h', 'v2', 'c', 'mod', 'board', 'p2'];
    const boxes = ids.map((id) => box(doc, packed, id));
    for (let i = 0; i < boxes.length; i++) {
      for (let j = i + 1; j < boxes.length; j++) {
        const p = boxes[i]!;
        const q = boxes[j]!;
        const xHit = p.left < q.right - 0.5 && q.left < p.right - 0.5;
        const yHit = p.top < q.bot - 0.5 && q.top < p.bot - 0.5;
        expect(xHit && yHit, `${ids[i]} overlaps ${ids[j]}`).toBe(false);
      }
    }
  });
});
