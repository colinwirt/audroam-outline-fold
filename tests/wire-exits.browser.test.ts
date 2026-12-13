import { afterEach, describe, expect, it } from 'vitest';
import type { Page } from '@playwright/test';
import { openMap, type MapPage } from './helpers/mapPage.js';
import { MATRIX_NETS, MATRIX_NOTE, MATRIX_NOTE_AUTO } from './fixtures/matrix-route-note.js';

let current: MapPage | null = null;
afterEach(async () => { await current?.close(); current = null; });

interface Pt { x: number; y: number }
interface Rect { x: number; y: number; w: number; h: number }

/** The corner points of a wire path, read from its path data (rounded corners are cut back to their end points). */
async function wirePoints(page: Page, net: string): Promise<Pt[]> {
  const d = await page.locator('.map-pin-wire[data-net="' + net + '"]').first().getAttribute('d');
  const n = (d!.match(/-?\d+(?:\.\d+)?/g) ?? []).map(Number);
  const pts: Pt[] = [];
  for (let i = 0; i + 1 < n.length; i += 2) pts.push({ x: n[i]!, y: n[i + 1]! });
  return pts;
}

/** Points along the drawn wire every half unit, in the Map's own coordinates. */
async function sampled(page: Page, net: string): Promise<Pt[]> {
  return page.evaluate((net) => {
    const w = document.querySelector('.map-pin-wire[data-net="' + net + '"]') as SVGPathElement;
    const out: { x: number; y: number }[] = [];
    for (let l = 0; l <= w.getTotalLength(); l += 0.5) out.push(w.getPointAtLength(l));
    return out;
  }, net);
}

async function pillRect(page: Page, title: string): Promise<Rect> {
  return page.evaluate((title) => {
    for (const g of document.querySelectorAll('.map-node')) {
      if (!(g.textContent ?? '').trim().startsWith(title)) continue;
      const r = g.querySelector(':scope > rect.map-pill')!;
      return { x: Number(r.getAttribute('x')), y: Number(r.getAttribute('y')), w: Number(r.getAttribute('width')), h: Number(r.getAttribute('height')) };
    }
    throw new Error('no pill ' + title);
  }, title);
}

/** Every pin cell on the Map, in the wires' coordinates. */
async function cellRects(page: Page): Promise<Record<string, Rect>> {
  return page.evaluate(() => {
    const layer = document.querySelector('.map-pin-wires') as SVGGraphicsElement;
    const out: Record<string, { x: number; y: number; w: number; h: number }> = {};
    for (const g of document.querySelectorAll('.map-pin[data-pin-anchor]')) {
      const r = g.querySelector('.map-pin-cell') as SVGGraphicsElement;
      const b = r.getBoundingClientRect();
      const m = layer.getScreenCTM()!.inverse();
      const p = new DOMPoint(b.left, b.top).matrixTransform(m);
      const q = new DOMPoint(b.right, b.bottom).matrixTransform(m);
      out[g.getAttribute('data-pin-anchor')!] = { x: p.x, y: p.y, w: q.x - p.x, h: q.y - p.y };
    }
    return out;
  });
}

/** The first vertical direction a wire takes leaving its end: -1 up, 1 down. */
function firstVertical(points: Pt[]): number {
  for (let i = 1; i < points.length; i++) {
    const dy = points[i]!.y - points[i - 1]!.y;
    if (Math.abs(dy) > 0.5) return Math.sign(dy);
  }
  return 0;
}

describe('net route sets the side every pin of the net leaves by (invented key matrix)', () => {
  it('an end that goes round its pill first moves up for top and down for bottom and clears that pill on that side; an end facing the gap leaves sideways', async () => {
    current = await openMap(MATRIX_NOTE, { width: 1100, height: 760 });
    const page = current.page;
    const pills = { matrix: await pillRect(page, 'Key matrix'), scanner: await pillRect(page, 'Scanner') };
    for (const net of MATRIX_NETS.filter((n) => n.route !== 'auto')) {
      const pts = await wirePoints(page, net.name);
      const want = net.route === 'top' ? -1 : 1;
      const ys = pts.map((p) => p.y);
      for (const [end, path] of [['matrix', pts], ['scanner', [...pts].reverse()]] as const) {
        if (net.sideways === end) {
          expect({ net: net.name, end, dy: Math.abs(path[1]!.y - path[0]!.y) < 0.5, out: path[1]!.x > path[0]!.x }).toEqual({ net: net.name, end, dy: true, out: true });
          continue;
        }
        expect({ net: net.name, end, dir: firstVertical(path) }).toEqual({ net: net.name, end, dir: want });
        const pill = pills[end];
        if (net.route === 'top') expect(Math.min(...ys), net.name + ' over ' + end).toBeLessThan(pill.y);
        else expect(Math.max(...ys), net.name + ' under ' + end).toBeGreaterThan(pill.y + pill.h);
      }
    }
    expect(current.errors).toEqual([]);
  }, 60_000);

  it('a middle-row pin with route bottom leaves down and one with route top leaves up, through the gaps between cells', async () => {
    current = await openMap(MATRIX_NOTE, { width: 1100, height: 760 });
    const page = current.page;
    const cells = await cellRects(page);
    for (const [net, pin, dir] of [['col3', 'km.c3', 1], ['col1', 'km.c1', 1], ['col2', 'km.c2', -1]] as const) {
      const c = cells[pin]!;
      const first = (await wirePoints(page, net))[0]!;
      expect(first.x).toBeGreaterThan(c.x);
      expect(first.x).toBeLessThan(c.x + c.w);
      expect(firstVertical(await wirePoints(page, net))).toBe(dir);
    }
  }, 60_000);

  it('no routed wire runs across a pin label', async () => {
    current = await openMap(MATRIX_NOTE, { width: 1100, height: 760 });
    const page = current.page;
    const cells = await cellRects(page);
    expect(Object.keys(cells)).toHaveLength(20);
    for (const net of MATRIX_NETS.filter((n) => n.route !== 'auto')) {
      const own = new Set(net.pins);
      const crossed: string[] = [];
      for (const p of await sampled(page, net.name)) {
        for (const [anchor, c] of Object.entries(cells)) {
          if (own.has(anchor)) continue;
          if (p.x > c.x + 0.5 && p.x < c.x + c.w - 0.5 && p.y > c.y + 0.5 && p.y < c.y + c.h - 0.5) crossed.push(anchor);
        }
      }
      expect({ net: net.name, crossed: [...new Set(crossed)] }).toEqual({ net: net.name, crossed: [] });
    }
  }, 60_000);

  it('wires that share a column gap run side by side, not on top of each other', async () => {
    current = await openMap(MATRIX_NOTE, { width: 1100, height: 760 });
    const page = current.page;
    const routed = MATRIX_NETS.filter((n) => n.route !== 'auto');
    const pts = new Map<string, Pt[]>();
    for (const n of routed) pts.set(n.name, await sampled(page, n.name));
    for (let i = 0; i < routed.length; i++) {
      for (let j = i + 1; j < routed.length; j++) {
        const b = pts.get(routed[j]!.name)!;
        const shared = pts.get(routed[i]!.name)!.filter((p) => b.some((q) => Math.abs(p.x - q.x) < 0.5 && Math.abs(p.y - q.y) < 0.5)).length;
        expect({ pair: routed[i]!.name + '/' + routed[j]!.name, shared: shared > 6 }).toEqual({ pair: routed[i]!.name + '/' + routed[j]!.name, shared: false });
      }
    }
  }, 60_000);

  it('with the route lines removed the same pins leave as before: middle-row pins go sideways along their row gap', async () => {
    current = await openMap(MATRIX_NOTE_AUTO, { width: 1100, height: 760 });
    const page = current.page;
    const pts = await wirePoints(page, 'col3');
    expect(Math.abs(pts[1]!.y - pts[0]!.y)).toBeLessThan(3);
    expect(current.errors).toEqual([]);
  }, 60_000);

  it('the light theme draws the same routes', async () => {
    current = await openMap(MATRIX_NOTE, { width: 1100, height: 760, light: true });
    const pts = await wirePoints(current.page, 'col3');
    expect(firstVertical(pts)).toBe(1);
  }, 60_000);
});
