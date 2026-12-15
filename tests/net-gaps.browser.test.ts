
import { afterEach, describe, expect, it } from 'vitest';
import type { Page } from '@playwright/test';
import { openMap, type MapPage } from './helpers/mapPage.js';
import { wireColoursNote } from './fixtures/wire-colours-note.js';

let current: MapPage | null = null;
afterEach(async () => { await current?.close(); current = null; });

const text = (page: Page) => page.evaluate(() => (window as any).__text() as string);
const outlineOnly = () => wireColoursNote().split('\n--- layout ---')[0] + '\n';

async function tapPin(page: Page, anchor: string) {
  await page.locator('.map-pin[data-pin-anchor="' + anchor + '"]').click();
  await page.waitForTimeout(150);
}

async function wirePoint(page: Page, net: string) {
  return page.evaluate((net) => {
    for (const p of document.querySelectorAll<SVGPathElement>('.map-pin-wire-hit[data-net="' + net + '"]')) {
      const len = p.getTotalLength();
      for (const f of [0.5, 0.3, 0.7, 0.15, 0.85]) {
        const q = p.getPointAtLength(len * f);
        const s = p.getScreenCTM()!;
        const x = s.a * q.x + s.c * q.y + s.e;
        const y = s.b * q.x + s.d * q.y + s.f;
        const top = document.elementFromPoint(x, y);
        if (top?.classList.contains('map-pin-wire-hit') && top.getAttribute('data-net') === net) return { x, y };
      }
    }
    throw new Error('no point on wire ' + net);
  }, net);
}

async function setParentFace(page: Page, label: string | null) {
  await page.evaluate((label) => {
    let b = document.getElementById('view-parent');
    if (!b) {
      b = document.createElement('button');
      b.id = 'view-parent';
      document.body.append(b);
    }
    b.hidden = label === null;
    if (label) b.setAttribute('aria-label', label);
  }, label);
}

describe('View from here', () => {
  it('the net bar is read-only and a pin offers no New wire while View from here is on', async () => {
    current = await openMap(wireColoursNote(), { text: true });
    const page = current.page;
    await setParentFace(page, 'Whole note');
    const before = await text(page);
    const p = await wirePoint(page, '5v');
    await page.mouse.click(p.x, p.y);
    await page.waitForTimeout(150);
    const bar = page.locator('.of-net-bar');
    expect(await bar.evaluate((b) => b.classList.contains('is-read-only'))).toBe(true);
    expect(await page.locator('.of-net-name').inputValue()).toBe('5v');
    expect(await page.locator('.of-net-name').evaluate((i) => (i as HTMLInputElement).readOnly)).toBe(true);
    for (const sel of ['.of-net-swatches', '.of-net-route', '.of-net-bar .of-net-icon']) {
      expect(await page.locator(sel).isVisible()).toBe(false);
    }
    expect(await page.locator('.of-net-chip button:visible').count()).toBe(0);
    expect(await page.locator('.of-net-exit:visible').count()).toBe(0);
    expect(await page.locator('.of-net-edit').isVisible()).toBe(true);
    await tapPin(page, 'ctl.spare');
    expect(await page.locator('.of-pin-menu:not(.is-detail)').isVisible()).toBe(false);
    expect(await text(page)).toBe(before);
    expect(current.errors).toEqual([]);
  }, 60_000);

  it('a child note showing "View parent #N" keeps the net bar editable', async () => {
    current = await openMap(wireColoursNote(), { text: true });
    const page = current.page;
    await setParentFace(page, 'View parent #3');
    const p = await wirePoint(page, '5v');
    await page.mouse.click(p.x, p.y);
    await page.waitForTimeout(150);
    expect(await page.locator('.of-net-bar').evaluate((b) => b.classList.contains('is-read-only'))).toBe(false);
    await page.locator('.of-net-colour-btn').click();
    await page.locator('.of-net-swatch[data-colour="yellow"]').click();
    await page.waitForTimeout(200);
    expect(await text(page)).toContain('net.5v/colour: yellow');
  }, 60_000);
});

describe('note with no data block', () => {
  for (const [label, src, tail] of [
    ['plain note', outlineOnly(), ''],
    ['note with only a layout block', outlineOnly() + '\n--- layout ---\nfontSize: 16\n---\n', 'layout'],
  ] as const) {
    it('New wire and Done create a --- data --- block on a ' + label + ', and Edit data reaches it', async () => {
      current = await openMap(src, { text: true });
      const page = current.page;
      await tapPin(page, 'ctl.spare');
      await page.locator('.of-pin-menu button', { hasText: 'New wire' }).click();
      await page.waitForTimeout(150);
      await tapPin(page, 'fan.in');
      await page.locator('.of-net-pick button', { hasText: 'Done' }).click();
      await page.waitForTimeout(250);
      const t = await text(page);
      expect(t.startsWith(outlineOnly().trimEnd())).toBe(true);
      expect(t.match(/^--- data ---$/gm)?.length).toBe(1);
      expect(t).toContain('net.n1/pins: ctl.spare fan.in');
      if (tail) expect(t.indexOf('--- layout ---')).toBeLessThan(t.indexOf('--- data ---'));
      await page.locator('.of-net-edit').click();
      await page.waitForTimeout(900);
      const selected = await page.evaluate(() => {
        const sel = (window as any).__editor.selection() as { from: number; to: number };
        return ((window as any).__text() as string).slice(sel.from, sel.to);
      });
      expect(selected).toBe('net.n1/colour: blue');
      const lines = await page.locator('.cm-line', { hasText: 'net.n1/pins' }).count();
      expect(lines).toBe(1);
      if (!tail) expect(await page.locator('.of-trailer-pill[data-block^="data"]').count()).toBe(1);
      await page.evaluate(() => (window as any).__undo());
      await page.waitForTimeout(200);
      expect((await text(page)).trimEnd()).toBe(src.trimEnd());
      expect(current.errors).toEqual([]);
    }, 60_000);
  }
});

describe('narrow viewport 390x844', () => {
  it('the net bar is a fixed bottom sheet and selecting a net does not move the Map', async () => {
    current = await openMap(wireColoursNote(), { width: 390, height: 844 });
    const page = current.page;
    const svgBox = () => page.locator('svg.map-svg').boundingBox();
    const pins = () => page.evaluate(() => [...document.querySelectorAll('.map-pin')].map((e) => [e.getAttribute('transform'), e.querySelector('.map-pin-cell')?.getAttribute('x'), e.querySelector('.map-pin-cell')?.getAttribute('width')]));
    const before = { svg: await svgBox(), pins: await pins() };
    const p = await wirePoint(page, 'gnd');
    await page.mouse.click(p.x, p.y);
    await page.waitForTimeout(200);
    const bar = (await page.locator('.of-net-bar').boundingBox())!;
    expect(bar.x).toBe(0);
    expect(Math.round(bar.width)).toBe(390);
    expect(Math.round(bar.y + bar.height)).toBe(844);
    expect(Math.round(bar.height)).toBe(92);
    expect(await svgBox()).toEqual(before.svg);
    const afterSelect = await pins();
    expect(afterSelect).toEqual(before.pins);
    await page.locator('.of-net-colour-btn').click();
    const drawer = (await page.locator('.of-net-swatches').boundingBox())!;
    expect(await page.locator('.of-net-swatches').evaluate((e) => e.classList.contains('is-drawer'))).toBe(true);
    expect(drawer.width).toBeGreaterThan(300);
    expect(Math.abs(Math.round(drawer.y + drawer.height) - Math.round(bar.y))).toBeLessThanOrEqual(2);
    await page.locator('.of-net-swatch[data-colour="blue"]').click();
    await page.waitForTimeout(200);
    expect(Math.round((await page.locator('.of-net-bar').boundingBox())!.height)).toBe(92);
    expect(current.errors).toEqual([]);
  }, 60_000);

  it('the Wires list is a bottom sheet on a narrow screen', async () => {
    current = await openMap(wireColoursNote(), { width: 390, height: 844 });
    const page = current.page;
    await page.locator('.of-wires-toggle').click();
    await page.waitForTimeout(200);
    const panel = (await page.locator('.of-wires-panel').boundingBox())!;
    expect(panel.x).toBe(0);
    expect(Math.round(panel.width)).toBe(390);
    expect(Math.round(panel.y + panel.height)).toBe(844);
    const p = await wirePoint(page, 'gnd');
    await page.mouse.click(p.x, p.y);
    await page.waitForTimeout(200);
    const bar = (await page.locator('.of-net-bar').boundingBox())!;
    const above = (await page.locator('.of-wires-panel').boundingBox())!;
    expect(above.y + above.height).toBeLessThanOrEqual(bar.y + 1);
    expect(current.errors).toEqual([]);
  }, 60_000);
});
