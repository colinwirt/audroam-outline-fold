import { afterEach, describe, expect, it } from 'vitest';
import type { Page } from '@playwright/test';
import { openMap, type MapPage } from './helpers/mapPage.js';
import { SENSOR_NETS, sensorBenchNote } from './fixtures/sensor-bench-note.js';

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

describe('wire labels keep off other nets (invented sensor bench)', () => {
  for (const route of ['bottom', 'top', 'auto'] as const) {
    it('no label covers another net\'s wire or pin drop (sda ' + route + ')', async () => {
      current = await openMap(sensorBenchNote(route), { width: 1400, height: 900 });
      const page = current.page;
      const tags = await labels(page);
      expect(tags.some((t) => t.text === 'green sda')).toBe(true);
      const hits: string[] = [];
      for (const t of tags) {
        for (const n of SENSOR_NETS) {
          if (t.text === n.colour + ' ' + n.name) continue;
          const r = t.box;
          if ((await sampled(page, n.name)).some((p) => p.x > r.x + 0.5 && p.x < r.x + r.w - 0.5 && p.y > r.y + 0.5 && p.y < r.y + r.h - 0.5)) hits.push(t.text + ' on ' + n.name);
        }
      }
      expect([...new Set(hits)]).toEqual([]);
      expect(current.errors).toEqual([]);
    }, 60_000);
  }
});
