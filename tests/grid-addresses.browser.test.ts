import { readFileSync } from 'node:fs';
import { afterEach, describe, expect, it } from 'vitest';
import type { Page } from '@playwright/test';
import { openMap, type MapPage } from './helpers/mapPage.js';
import { columnLetters, PIN_CELL_H, PIN_GAP } from '../src/pinout.js';
import { ADDRESS_FAULTS_NOTE, STRIPBOARD_CELLS, STRIPBOARD_COMPONENTS, STRIPBOARD_NETS, stripboardNote } from './fixtures/stripboard-note.js';

let current: MapPage | null = null;
afterEach(async () => { await current?.close(); current = null; });

/** Pin name to the cell address it is drawn in, read from the Map's own pin boxes. */
async function drawnCells(page: Page, owner: string): Promise<Record<string, string>> {
  const found = await page.evaluate(([owner, gap, cellH]) => {
    const out: Record<string, { x: number; y: number; w: number }> = {};
    for (const g of document.querySelectorAll('.map-pin[data-pin-anchor^="' + owner + '."]')) {
      const r = g.querySelector('.map-pin-cell') as SVGRectElement;
      out[g.getAttribute('data-pin')!] = { x: r.x.baseVal.value, y: r.y.baseVal.value, w: r.width.baseVal.value };
    }
    return out;
  }, [owner, PIN_GAP, PIN_CELL_H] as const);
  const cells: Record<string, string> = {};
  for (const [name, r] of Object.entries(found)) {
    cells[name] = columnLetters(Math.round((r.x - PIN_GAP) / (r.w + PIN_GAP)) + 1) + (Math.round((r.y - PIN_GAP) / (PIN_CELL_H + PIN_GAP)) + 1);
  }
  return cells;
}

/** True when some wire of the net ends inside the pin's drawn cell. */
async function wireEndsOn(page: Page, net: string, anchor: string): Promise<boolean> {
  return page.evaluate(([net, anchor]) => {
    const r = document.querySelector('.map-pin[data-pin-anchor="' + anchor + '"] .map-pin-cell')!.getBoundingClientRect();
    for (const w of document.querySelectorAll<SVGPathElement>('.map-pin-wire[data-net="' + net + '"]')) {
      const len = w.getTotalLength();
      const m = w.getScreenCTM()!;
      for (const f of [0, 1]) {
        const p = w.getPointAtLength(len * f);
        const x = m.a * p.x + m.c * p.y + m.e;
        const y = m.b * p.x + m.d * p.y + m.f;
        if (x >= r.left - 2 && x <= r.right + 2 && y >= r.top - 2 && y <= r.bottom + 2) return true;
      }
    }
    return false;
  }, [net, anchor] as const);
}

const pin = (page: Page, a: string) => page.locator('.map-pin[data-pin-anchor="' + a + '"]').first();
const dataBlock = async (page: Page) => ((await page.evaluate(() => (window as any).__text() as string)).split('--- data ---')[1] ?? '').split('\n---')[0]!;

describe('grid cell addresses on the real Map (invented stripboard)', () => {
  it('draws the pins of an 8x4 board in the cells their addresses and the fill order give', async () => {
    current = await openMap(stripboardNote());
    expect(await drawnCells(current.page, 'sb')).toEqual(STRIPBOARD_CELLS);
    expect(current.errors).toEqual([]);
  }, 60_000);

  it('wires end on the pins in the addressed cells', async () => {
    current = await openMap(stripboardNote());
    const missing: string[] = [];
    for (const net of STRIPBOARD_NETS) {
      // The Map draws no wire between pins of one part, so each part's first pin on the net stands for it.
      const firstPerPart = net.pins.filter((a, i) => net.pins.findIndex((b) => b.split('.')[0] === a.split('.')[0]) === i);
      for (const anchor of firstPerPart) {
        if (!(await wireEndsOn(current.page, net.name, anchor))) missing.push(net.name + ' ' + anchor);
      }
    }
    expect(missing).toEqual([]);
    expect(current.errors).toEqual([]);
  }, 60_000);

  it('a wire made by picking addressed pins is saved against their ids and drawn to their cells', async () => {
    current = await openMap(STRIPBOARD_COMPONENTS, { text: true });
    const page = current.page;
    await pin(page, 'usb.5v').click();
    await page.locator('.of-pin-menu button', { hasText: 'New wire' }).click();
    await pin(page, 'sb.v5').click();
    await pin(page, 'sb.rst').click();
    await pin(page, 'sb.rst').click();
    await page.locator('.of-net-pick button', { hasText: 'Done' }).click();
    expect(await dataBlock(page)).toContain('/pins: usb.5v sb.v5');
    expect(await wireEndsOn(page, '5v', 'sb.v5')).toBe(true);
    expect(await wireEndsOn(page, '5v', 'usb.5v')).toBe(true);
    expect(await drawnCells(page, 'sb')).toEqual(STRIPBOARD_CELLS);
    expect(current.errors).toEqual([]);
  }, 60_000);

  it('a clash, an address outside the grid and a wrapping range draw where the layout puts them', async () => {
    current = await openMap(ADDRESS_FAULTS_NOTE);
    const page = current.page;
    expect(await drawnCells(page, 'clash')).toEqual({ a: 'B2', b: 'B1', c: 'C1', d: 'A1' });
    expect(await drawnCells(page, 'out')).toEqual({ g: 'C3', e: 'A1', f: 'B1', h: 'C1' });
    expect(await drawnCells(page, 'rail')).toEqual({ s1: 'C1', s2: 'D1', s3: 'A2', s4: 'B2', s5: 'C2', s6: 'D2', t: 'A1' });
    expect(await page.locator('.map-pin[data-pin-anchor^="rail."]').count()).toBe(7);
    expect(current.errors).toEqual([]);
  }, 60_000);

  it('the How to map example draws its prototype board by address', async () => {
    current = await openMap(readFileSync(new URL('../examples/how-to-map/how-to-map.md', import.meta.url), 'utf8'));
    expect(await drawnCells(current.page, 'pb1')).toEqual({ gnd1: 'A1', gnd2: 'A2', gnd3: 'A3', gnd4: 'A4', v5: 'B1', v33: 'C1', sda: 'D1', scl: 'E1', rst: 'H4' });
    expect(current.errors).toEqual([]);
  }, 60_000);

  it('the light theme draws the same cells', async () => {
    current = await openMap(stripboardNote(), { light: true });
    expect(await drawnCells(current.page, 'sb')).toEqual(STRIPBOARD_CELLS);
  }, 60_000);
});
