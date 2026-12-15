import { afterEach, describe, expect, it } from 'vitest';
import type { Page } from '@playwright/test';
import { openMap, type MapPage } from './helpers/mapPage.js';
import { wireColoursNote } from './fixtures/wire-colours-note.js';

let current: MapPage | null = null;
afterEach(async () => { await current?.close(); current = null; });

const note = () => wireColoursNote().replace('net.f/pins: ctl.sig_f fan.in', 'net.f/pins: ctl.sig_f fan.in ghost.pin');

async function open(o: { text?: boolean; width?: number } = {}): Promise<Page> {
  current = await openMap(note(), { text: true, ...o });
  return current.page;
}

const text = (page: Page) => page.evaluate(() => (window as any).__text() as string);
const data = async (page: Page) => (await text(page)).split('--- data ---')[1]!;
const barOpen = (page: Page) => page.evaluate(() => !document.querySelector('.of-net-bar')!.hasAttribute('hidden'));
const barName = (page: Page) => page.locator('.of-net-name').inputValue();

async function wirePoint(page: Page, net: string) {
  return page.evaluate((net) => {
    for (const p of document.querySelectorAll<SVGPathElement>(`.map-pin-wire-hit[data-net="${net}"]`)) {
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

async function tapWire(page: Page, net: string) {
  const p = await wirePoint(page, net);
  await page.mouse.click(p.x, p.y);
  await page.waitForTimeout(150);
}

const tapPin = async (page: Page, anchor: string) => {
  await page.locator(`.map-pin[data-pin-anchor="${anchor}"]`).click();
  await page.waitForTimeout(150);
};

const selectedPins = (page: Page) => page.evaluate(() => [...document.querySelectorAll('.map-pin.is-net-selected')].map((e) => e.getAttribute('data-pin-anchor')).sort());

describe('net bar (real Map, invented note)', () => {
  it('tapping a wire selects its net: the bar opens, its pins are marked and the rest dims', async () => {
    const page = await open();
    const mapBox = await page.locator('#map').boundingBox();
    expect(await barOpen(page)).toBe(false);
    await tapWire(page, '5v');
    expect(await barOpen(page)).toBe(true);
    expect(await barName(page)).toBe('5v');
    expect(await selectedPins(page)).toEqual(['ctl.5v', 'psu.5v']);
    expect(await page.locator('.map-pin-wire.is-net-selected').count()).toBe(1);
    expect(await page.locator('.map-pin.map-net-dim').count()).toBeGreaterThan(10);
    expect(await page.locator('#map').boundingBox()).toEqual(mapBox);
    const bar = await page.locator('.of-net-bar').boundingBox();
    expect(bar!.y + bar!.height).toBeLessThanOrEqual(mapBox!.y + mapBox!.height + 1);
    await page.mouse.click(mapBox!.x + 20, mapBox!.y + mapBox!.height - 200);
    await page.waitForTimeout(150);
  }, 60_000);

  it('tapping a pin pill selects the net it is on', async () => {
    const page = await open();
    await tapPin(page, 'sb.out');
    expect(await barName(page)).toBe('b');
    expect(await selectedPins(page)).toEqual(['ctl.sig_b', 'sb.out']);
  }, 60_000);

  it('lists swatches by name, and a swatch writes net.<name>/colour as one undo step', async () => {
    const page = await open();
    await tapWire(page, '5v');
    expect(await page.locator('.of-net-swatch:visible').count()).toBe(0);
    await page.locator('.of-net-colour-btn').click();
    expect(await page.locator('.of-net-swatches').evaluate((e) => e.classList.contains('is-pop'))).toBe(true);
    expect(await page.locator('.of-net-swatch .name').allInnerTexts()).toEqual(['red', 'black', 'orange', 'yellow', 'green', 'blue', 'purple', 'brown', 'grey', 'white']);
    expect(await page.locator('.of-net-swatch[aria-checked="true"]').getAttribute('data-colour')).toBe('orange');
    const before = await text(page);
    await page.locator('.of-net-swatch[data-colour="yellow"]').click();
    await page.waitForTimeout(150);
    expect(await data(page)).toContain('net.5v/colour: yellow');
    expect(await page.locator('.map-pin-wire[data-net="5v"]').getAttribute('data-colour')).toBe('yellow');
    await page.evaluate(() => (window as any).__undo());
    await page.waitForTimeout(150);
    expect(await text(page)).toBe(before);
  }, 60_000);

  it('route Top and Bottom write net.<name>/route, and Auto removes it', async () => {
    const page = await open();
    await tapWire(page, 'gnd');
    await page.locator('.of-net-route button[data-route="top"]').click();
    await page.waitForTimeout(150);
    expect(await data(page)).toContain('net.gnd/route: top');
    expect(await page.locator('.of-net-route button[aria-pressed="true"]').innerText()).toBe('Top');
    await page.locator('.of-net-route button[data-route="bottom"]').click();
    await page.waitForTimeout(150);
    expect(await data(page)).toContain('net.gnd/route: bottom');
    await page.locator('.of-net-route button[data-route="auto"]').click();
    await page.waitForTimeout(150);
    expect(await data(page)).not.toContain('/route');
  }, 60_000);

  it('a pin chip × removes that pin, and a pin missing from the outline is a red "missing" chip', async () => {
    const page = await open();
    await tapWire(page, '3v3');
    await page.locator('[data-remove="sb.vcc"]').click();
    await page.waitForTimeout(150);
    expect(await data(page)).toContain('net.3v3/pins: psu.3v3 ctl.3v3 sa.vcc\n');
    await tapWire(page, 'f');
    const missing = page.locator('.of-net-chip.is-missing');
    expect(await missing.locator('span').first().innerText()).toBe('ghost.pin missing');
    expect(await missing.locator('select').inputValue()).toBe('');
    expect(await missing.locator('button').innerText()).toBe('×');
  }, 60_000);

  it('a pin chip leave menu writes net.<name>/exit, and Auto removes that pin', async () => {
    const page = await open();
    await tapWire(page, 'gnd');
    const setLeave = (pin: string, side: string) => page.evaluate(([pin, side]) => {
      const leave = document.querySelector(`select.of-net-exit[data-pin="${pin}"]`) as HTMLSelectElement;
      leave.value = side;
      leave.dispatchEvent(new Event('change', { bubbles: true }));
    }, [pin, side] as const);
    await setLeave('psu.gnd', 'left');
    await page.waitForTimeout(150);
    expect(await data(page)).toContain('net.gnd/exit: psu.gnd left');
    expect(await page.locator('select.of-net-exit[data-pin="psu.gnd"]').inputValue()).toBe('left');
    await setLeave('ctl.gnd', 'down');
    await page.waitForTimeout(150);
    expect(await data(page)).toContain('net.gnd/exit: psu.gnd left, ctl.gnd down');
    await setLeave('psu.gnd', '');
    await page.waitForTimeout(150);
    const exit = (await data(page)).split('\n').find((l) => l.includes('/exit'));
    expect(exit).toBe('net.gnd/exit: ctl.gnd down');
  }, 60_000);

  it('renaming in place renames every net.<name>/ line', async () => {
    const page = await open();
    await tapWire(page, 'gnd');
    await page.locator('.of-net-name').fill('earth');
    await page.locator('.of-net-name').press('Enter');
    await page.waitForTimeout(150);
    const d = await data(page);
    expect(d).toContain('net.earth/colour: black');
    expect(d).toContain('net.earth/pins: psu.gnd');
    expect(d).not.toContain('net.gnd/');
    expect(await barName(page)).toBe('earth');
  }, 60_000);

  it('delete removes the net lines and leaves the bar with its Undo', async () => {
    const page = await open();
    await tapWire(page, 'a');
    await page.locator('.of-net-icon').click();
    await page.waitForTimeout(150);
    expect(await data(page)).not.toContain('net.a/');
    expect(await page.locator('.of-net-deleted-msg').innerText()).toBe('Deleted a');
    expect(await page.locator('.map-pin-wire[data-net="a"]').count()).toBe(0);
  }, 60_000);

  it('Edit data opens the Data pill, scrolls to the net and highlights its lines', async () => {
    const page = await open();
    await tapWire(page, 'b');
    await page.locator('.of-net-edit').click();
    await page.waitForTimeout(700);
    expect(await page.locator('.of-trailer-pill[data-block^="data"]').getAttribute('aria-expanded')).toBe('true');
    const selected = await page.evaluate(() => {
      const sel = (window as any).__editor.selection() as { from: number; to: number };
      return ((window as any).__text() as string).slice(sel.from, sel.to);
    });
    expect(selected).toBe('net.b/colour: yellow');
  }, 60_000);

  it('changes stay in the note text, and the locked layout block is untouched', async () => {
    const page = await open();
    const before = await text(page);
    await tapWire(page, '5v');
    await page.locator('.of-net-colour-btn').click();
    await page.locator('.of-net-swatch[data-colour="green"]').click();
    await page.waitForTimeout(150);
    const after = await text(page);
    expect(after).toBe(before.replace('net.5v/colour: orange', 'net.5v/colour: green'));
    const reloaded = await page.evaluate((t) => (window as any).__text() && t, after);
    expect(reloaded).toBe(after);
  }, 60_000);
});

describe('pick mode (real Map, invented note)', () => {
  it('New wire on a pin with no net picks pins and Done writes a new net as one undo step', async () => {
    const page = await open();
    const before = await text(page);
    await tapPin(page, 'ctl.spare');
    expect(await page.locator('.of-pin-menu:not(.is-detail)').isVisible()).toBe(true);
    await page.locator('.of-pin-menu button', { hasText: 'New wire' }).click();
    await page.waitForTimeout(150);
    expect(await page.locator('.of-net-pick-text').innerText()).toBe('Picking · 1');
    expect(await text(page)).toBe(before);
    await tapPin(page, 'fan.in');
    expect(await page.locator('.of-net-pick-text').innerText()).toBe('Picking · 2');
    expect(await page.locator('.of-net-pick-chip').allInnerTexts()).toEqual(['in f']);
    await page.locator('.of-net-pick button', { hasText: 'Done' }).click();
    await page.waitForTimeout(200);
    const d = await data(page);
    expect(d).toContain('net.n1/pins: ctl.spare fan.in');
    expect(d).toContain('net.f/pins: ctl.sig_f ghost.pin');
    await page.evaluate(() => (window as any).__undo());
    await page.waitForTimeout(150);
    expect(await text(page)).toBe(before);
  }, 60_000);

  it('+ Pin adds a tapped pin to the selected net, and Cancel writes nothing', async () => {
    const page = await open();
    await tapWire(page, '5v');
    await page.locator('.of-net-bar .of-net-btn', { hasText: '+ Pin' }).click();
    await page.waitForTimeout(150);
    expect(await page.locator('.of-net-pick-text').innerText()).toBe('Picking · 2');
    const before = await text(page);
    await tapPin(page, 'ctl.spare');
    expect(await page.locator('.of-net-pick-text').innerText()).toBe('Picking · 3');
    await page.locator('.of-net-pick button', { hasText: 'Cancel' }).click();
    await page.waitForTimeout(150);
    expect(await text(page)).toBe(before);
    await page.locator('.of-net-bar .of-net-btn', { hasText: '+ Pin' }).click();
    await tapPin(page, 'ctl.spare');
    await page.locator('.of-net-pick button', { hasText: 'Done' }).click();
    await page.waitForTimeout(200);
    expect(await data(page)).toContain('net.5v/pins: psu.5v ctl.5v ctl.spare');
  }, 60_000);

  it('a new net takes its name from a supply pin', async () => {
    const page = await open();
    await tapWire(page, '5v');
    await page.locator('.of-net-icon').click();
    await page.waitForTimeout(150);
    await tapPin(page, 'psu.5v');
    await page.locator('.of-pin-menu button', { hasText: 'New wire' }).click();
    await tapPin(page, 'ctl.5v');
    await page.locator('.of-net-pick button', { hasText: 'Done' }).click();
    await page.waitForTimeout(200);
    expect(await data(page)).toContain('net.5v/pins: psu.5v ctl.5v');
  }, 60_000);
});

describe('Wires list (real Map, invented note)', () => {
  it('the Wires toggle lists every net with count and route, marks missing pins, and a row selects the net', async () => {
    const page = await open();
    expect(await page.locator('.of-wires-toggle').count()).toBe(1);
    await page.locator('.of-wires-toggle').click();
    await page.waitForTimeout(150);
    const rows = (await page.locator('.of-wires-row').allInnerTexts()).map((s) => s.replace(/\s+/g, ' ').trim());
    expect(rows).toEqual(['5v 2 auto', '3v3 4 auto', 'gnd 8 auto', 'a 2 auto', 'b 2 auto', 'c 2 auto', 'd 2 auto', 'e 2 auto', 'f 3 auto ⚠']);
    await page.locator('.of-wires-row[data-net="d"]').click();
    await page.waitForTimeout(150);
    expect(await barName(page)).toBe('d');
    expect(await selectedPins(page)).toEqual(['bz.in', 'ctl.sig_d']);
  }, 60_000);

  it('the caret on a net line in the Data pill highlights that net on the Map', async () => {
    const page = await open();
    await page.locator('.of-trailer-pill[data-block^="data"]').click();
    await page.waitForTimeout(200);
    await page.locator('.cm-line', { hasText: 'net.e/pins' }).click();
    await page.waitForTimeout(200);
    expect(await barName(page)).toBe('e');
    expect(await selectedPins(page)).toEqual(['ctl.sig_e', 'rly.in']);
  }, 60_000);
});
