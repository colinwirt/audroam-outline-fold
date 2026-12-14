import { afterEach, describe, expect, it } from 'vitest';
import type { Page } from '@playwright/test';
import { openMap, type MapPage } from './helpers/mapPage.js';
import { sensorBenchNote, sensorNets } from './fixtures/sensor-bench-note.js';

let current: MapPage | null = null;
afterEach(async () => { await current?.close(); current = null; });

interface Pt { x: number; y: number }
interface Rect { x: number; y: number; w: number; h: number }

/** Points along every wire of a net every half unit, in the wires' coordinates. */
async function sampled(page: Page, net: string): Promise<Pt[]> {
  return page.evaluate((net) => {
    const out: { x: number; y: number }[] = [];
    for (const w of document.querySelectorAll<SVGPathElement>('.map-pin-wire[data-net="' + net + '"]')) {
      for (let l = 0; l <= w.getTotalLength(); l += 0.5) {
        const p = w.getPointAtLength(l);
        out.push({ x: p.x, y: p.y });
      }
    }
    return out;
  }, net);
}

async function wirePoints(page: Page, net: string): Promise<Pt[]> {
  const d = await page.locator('.map-pin-wire[data-net="' + net + '"]').first().getAttribute('d');
  const n = (d!.match(/-?\d+(?:\.\d+)?/g) ?? []).map(Number);
  const pts: Pt[] = [];
  for (let i = 0; i + 1 < n.length; i += 2) pts.push({ x: n[i]!, y: n[i + 1]! });
  return pts;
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

async function labels(page: Page): Promise<{ text: string; box: Rect }[]> {
  return page.evaluate(() => [...document.querySelectorAll('.map-pin-wire-tag')].map((g) => {
    const r = g.querySelector('rect')!;
    return { text: g.textContent ?? '', box: { x: Number(r.getAttribute('x')), y: Number(r.getAttribute('y')), w: Number(r.getAttribute('width')), h: Number(r.getAttribute('height')) } };
  }));
}

describe('route bottom under the module (invented sensor bench)', () => {
  for (const light of [false, true]) {
    it('sda leaves the shifter sideways, stays within it, and runs just under the module' + (light ? ' (light)' : ''), async () => {
      current = await openMap(sensorBenchNote('bottom'), { width: 1400, height: 900, light });
      const page = current.page;
      const ls = await pillRect(page, 'Level shifter');
      const wm = await pillRect(page, 'Wi-Fi module');
      const pts = await wirePoints(page, 'sda');
      expect(Math.abs(pts[1]!.y - pts[0]!.y)).toBeLessThan(0.5);
      expect(pts[1]!.x).toBeGreaterThan(pts[0]!.x);
      const ys = (await sampled(page, 'sda')).map((p) => p.y);
      expect(Math.max(...ys)).toBeLessThanOrEqual(pts[0]!.y + 0.5);
      expect(Math.max(...ys)).toBeLessThan(ls.y + ls.h);
      const under = (await sampled(page, 'sda')).filter((p) => p.x > wm.x + 20 && p.x < wm.x + wm.w - 60 && p.y > wm.y + wm.h);
      expect(under.length).toBeGreaterThan(0);
      for (const p of under) expect(p.y).toBeLessThanOrEqual(wm.y + wm.h + 16.5);
      expect(current.errors).toEqual([]);
    }, 60_000);
  }
});

describe('lanes and labels keep off other nets (invented sensor bench)', () => {
  for (const climb of [false, true]) {
    for (const route of ['bottom', 'top', 'auto'] as const) {
      const name = 'sda ' + route + (climb ? ', with a second wire climbing the same gap' : '');
      it('no two nets share a stretch of wire and no label covers another net\'s wire or pin drop (' + name + ')', async () => {
        current = await openMap(sensorBenchNote(route, { climb }), { width: 1400, height: 900 });
        const page = current.page;
        const nets = sensorNets({ climb });
        const tags = await labels(page);
        expect(tags.some((t) => t.text === 'green sda')).toBe(true);
        const drawn = new Map<string, Pt[]>();
        for (const n of nets) drawn.set(n.name, await sampled(page, n.name));
        const hits: string[] = [];
        for (const t of tags) {
          for (const n of nets) {
            if (t.text === n.colour + ' ' + n.name) continue;
            const r = t.box;
            if (drawn.get(n.name)!.some((p) => p.x > r.x + 0.5 && p.x < r.x + r.w - 0.5 && p.y > r.y + 0.5 && p.y < r.y + r.h - 0.5)) hits.push(t.text + ' on ' + n.name);
          }
        }
        expect([...new Set(hits)]).toEqual([]);
        const shared: string[] = [];
        const key = (p: Pt) => Math.round(p.x * 2) / 2 + ',' + Math.round(p.y * 2) / 2;
        for (let i = 0; i < nets.length; i++) {
          for (let j = i + 1; j < nets.length; j++) {
            const other = new Set(drawn.get(nets[j]!.name)!.map(key));
            const n = new Set(drawn.get(nets[i]!.name)!.map(key).filter((k) => other.has(k))).size;
            if (n > 4) shared.push(nets[i]!.name + '/' + nets[j]!.name);
          }
        }
        expect(shared).toEqual([]);
        expect(current.errors).toEqual([]);
      }, 60_000);
    }
  }
});

describe('exit hint on the bench: net.5v/exit sends hv out of the left of the shifter', () => {
  for (const light of [false, true]) {
    it('the 5v wire leaves hv to the left and never crosses the low-side column' + (light ? ' (light)' : ''), async () => {
      current = await openMap(sensorBenchNote('bottom', { extra: ['net.5v/exit: ls.hv left'] }), { width: 1400, height: 900, light });
      const page = current.page;
      const ls = await pillRect(page, 'Level shifter');
      const pts = await wirePoints(page, '5v');
      const hv = pts.at(-1)!;
      expect(pts.at(-2)!.x).toBeLessThan(hv.x);
      expect(Math.abs(pts.at(-2)!.y - hv.y)).toBeLessThan(0.5);
      const lv = await page.evaluate(() => {
        const layer = document.querySelector('.map-pin-wires') as SVGGraphicsElement;
        const m = layer.getScreenCTM()!.inverse();
        return [...document.querySelectorAll('.map-pin[data-pin-anchor^="ls.lv"] .map-pin-cell, .map-pin[data-pin-anchor="ls.lgnd"] .map-pin-cell')].map((c) => {
          const b = c.getBoundingClientRect();
          const p = new DOMPoint(b.left, b.top).matrixTransform(m);
          const q = new DOMPoint(b.right, b.bottom).matrixTransform(m);
          return { x: p.x, y: p.y, w: q.x - p.x, h: q.y - p.y };
        });
      });
      expect(lv.length).toBe(7);
      const across = (await sampled(page, '5v')).filter((p) => lv.some((c) => p.x > c.x && p.x < c.x + c.w && p.y > c.y && p.y < c.y + c.h));
      expect(across).toEqual([]);
      expect(Math.max(...(await sampled(page, '5v')).filter((p) => p.y > ls.y).map((p) => p.x))).toBeLessThanOrEqual(hv.x + 0.5);
      expect(current.errors).toEqual([]);
    }, 60_000);
  }
});
