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
  return {
    x: p.x,
    y: p.y,
    top: p.y - size.h / 2,
    bot: p.y + size.h / 2,
    left: p.x - size.w / 2,
    right: p.x + size.w / 2,
  };
}

const tree = [
  '- Infra Plan <id:plan>',
  '  - SSO <id:sso>',
  '    - VAPI <id:vapi>',
  '      - not configured: aus <id:aus>',
  '      - us <id:us>',
  '        - check <id:check>',
  '- Sprinto <cloud> <id:sp>',
  '  - Integrations <id:int>',
  '    - Entra <id:entra>',
  '    - Bitbucket <id:bb>',
  '  - Status <id:status>',
  '  - Evidence tasks <id:ev>',
  '  - Periodic review <id:per>',
  '    - app.sprinto.com <id:app>',
  '- Products <id:prod>',
  '  - prod.dashboard.versaconnects.io <id:dash>',
].join('\n');

describe('a note with no pin boards', () => {
  it('keeps each branch its own height and the ordinary column gap', () => {
    const doc = parse(tree);
    const packed = autoPackPositions(doc, { gapY: 14, gapX: 56, isNodeCollapsed: () => false });
    const int = box(doc, packed, 'int');
    const entra = box(doc, packed, 'entra');
    const bb = box(doc, packed, 'bb');
    const status = box(doc, packed, 'status');
    const sp = box(doc, packed, 'sp');
    const per = box(doc, packed, 'per');
    const app = box(doc, packed, 'app');
    expect(status.top).toBeGreaterThan(bb.bot - 0.5);
    expect(entra.left - int.right).toBeGreaterThan(50);
    expect(entra.left - int.right).toBeLessThan(70);
    const mid = (int.top + Math.max(per.bot, app.bot)) / 2;
    expect(Math.abs(sp.y - mid)).toBeLessThan(40);
    const ids = ['plan', 'sso', 'vapi', 'aus', 'us', 'check', 'sp', 'int', 'entra', 'bb', 'status', 'ev', 'per', 'app', 'prod', 'dash'];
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
