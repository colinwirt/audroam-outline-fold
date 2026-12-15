
import { afterEach, describe, expect, it } from 'vitest';
import type { Page } from '@playwright/test';
import { openMap, type MapPage } from './helpers/mapPage.js';
import { ESP_BENCH_COMPONENTS, ESP_BENCH_NETS, espBenchNote } from './fixtures/esp-bench-note.js';

let current: MapPage | null = null;
afterEach(async () => { await current?.close(); current = null; });

const text = (page: Page) => page.evaluate(() => (window as any).__text() as string);
const dataBlock = async (page: Page) => (await text(page)).split('--- data ---')[1]!.split('\n---')[0]!;
const pin = (page: Page, a: string) => page.locator('.map-pin[data-pin-anchor="' + a + '"]').first();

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

type Rgb = [number, number, number];
const rgb = (c: string): Rgb => (c.match(/[\d.]+/g) ?? ['0', '0', '0']).slice(0, 3).map(Number) as Rgb;
const lum = ([r, g, b]: Rgb) => { const f = (v: number) => { const s = v / 255; return s <= 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4; }; return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b); };
const ratio = (a: Rgb, b: Rgb) => { const [x, y] = [lum(a), lum(b)].sort((m, n) => n - m) as [number, number]; return (x + 0.05) / (y + 0.05); };

async function wireUp(page: Page, net: { name: string; colour: string; pins: string[] }) {
  await page.mouse.click(5, 5);
  const [first, ...rest] = net.pins;
  await pin(page, first!).click();
  await page.locator('.of-pin-menu button', { hasText: 'New wire' }).click();
  for (const p of rest) await pin(page, p).click();
  await page.locator('.of-net-pick button', { hasText: 'Done' }).click();
  const name = page.locator('.of-net-name');
  await name.fill(net.name);
  await name.press('Enter');
  await page.locator('.of-net-colour-btn').click();
  await page.locator('.of-net-swatch[data-colour="' + net.colour + '"]').click();
}

describe('first-use fixes (invented ESP bench)', () => {
  it('the Wires button takes a normal click when the host leaves map controls click-through', async () => {
    current = await openMap(espBenchNote(), { text: true });
    const page = current.page;
    expect(await page.locator('.of-wires-toggle').evaluate((e) => getComputedStyle(e).pointerEvents)).toBe('auto');
    await page.locator('.of-wires-toggle').click({ timeout: 3000 });
    expect(await page.locator('.of-wires-panel').isVisible()).toBe(true);
    expect(await page.locator('.of-wires-row').count()).toBe(ESP_BENCH_NETS.length);
  }, 60_000);

  it('wired pins carry a stripe in their net colour and unwired pins stay plain', async () => {
    current = await openMap(espBenchNote());
    const page = current.page;
    const stripes = await page.evaluate(() =>
      [...document.querySelectorAll('.map-pin[data-pin-anchor]')].map((g) => {
        const s = g.querySelector('.map-pin-stripe') as SVGRectElement | null;
        const label = g.querySelector('.map-pin-label') as SVGTextElement;
        const cell = g.querySelector('.map-pin-cell') as SVGRectElement;
        return {
          anchor: g.getAttribute('data-pin-anchor')!,
          fill: s ? getComputedStyle(s).fill : null,
          stripeRight: s ? s.getBBox().x + s.getBBox().width : null,
          labelLeft: label.getBBox().x,
          labelRight: label.getBBox().x + label.getBBox().width,
          cellRight: cell.getBBox().x + cell.getBBox().width,
          ink: getComputedStyle(label).fill,
          cellFill: getComputedStyle(cell).fill,
        };
      }),
    );
    const onNet = new Map(ESP_BENCH_NETS.flatMap((n) => n.pins.map((p) => [p, n.colour] as const)));
    const expected: Record<string, string> = { orange: '240, 128, 26', red: '224, 48, 47', black: '21, 21, 21', green: '47, 170, 63', yellow: '230, 188, 0', blue: '59, 130, 246' };
    for (const s of stripes) {
      const colour = onNet.get(s.anchor);
      if (!colour) {
        expect(s.fill, s.anchor).toBeNull();
        continue;
      }
      expect(s.fill, s.anchor).toBe('rgb(' + expected[colour] + ')');
      expect(s.labelLeft, s.anchor).toBeGreaterThanOrEqual(s.stripeRight! - 0.5);
      expect(s.labelRight, s.anchor).toBeLessThanOrEqual(s.cellRight + 0.5);
      expect(ratio(rgb(s.ink), rgb(s.cellFill)), s.anchor).toBeGreaterThanOrEqual(4.5);
    }
    expect(stripes.filter((s) => s.fill).length).toBe(onNet.size);
    expect(stripes.some((s) => !s.fill)).toBe(true);
  }, 60_000);

  it('deleting a net keeps the bar in place with an Undo, and Ctrl+Z works too', async () => {
    current = await openMap(espBenchNote(), { text: true });
    const page = current.page;
    const before = await text(page);
    await page.locator('.of-wires-toggle').click();
    await page.locator('.of-wires-row[data-net="en"]').click();
    const rect = () => page.locator('.of-net-bar').evaluate((b) => { const r = b.getBoundingClientRect(); return [r.x, r.y, r.width, r.height].map(Math.round); });
    const open = await rect();
    await page.locator('.of-net-icon').click();
    await page.waitForTimeout(200);
    expect(await dataBlock(page)).not.toContain('net.en/');
    expect(await rect()).toEqual(open);
    expect(await page.locator('.of-net-deleted-msg').innerText()).toBe('Deleted en');
    expect(await page.locator('.of-net-undo').isVisible()).toBe(true);
    expect(await page.locator('.of-net-name').isVisible()).toBe(false);
    await page.locator('.of-net-undo').click();
    await page.waitForTimeout(200);
    expect(await text(page)).toBe(before);
    expect(await page.locator('.of-net-name').inputValue()).toBe('en');
    expect(await page.locator('.of-net-undo').isVisible()).toBe(false);
    await page.locator('.of-net-icon').click();
    await page.waitForTimeout(150);
    await page.evaluate(() => (window as any).__undo());
    await page.waitForTimeout(200);
    expect(await text(page)).toBe(before);
    expect(await page.locator('.of-net-bar').evaluate((b) => b.classList.contains('is-deleted'))).toBe(false);
    expect(await page.locator('.of-net-name').inputValue()).toBe('en');
    expect(current.errors).toEqual([]);
  }, 60_000);

  it('wire hit areas are at least 14 units wide and sit behind the pins', async () => {
    current = await openMap(espBenchNote());
    const page = current.page;
    expect(await page.locator('.map-pin-wire-hit').first().evaluate((e) => parseFloat(getComputedStyle(e).strokeWidth))).toBeGreaterThanOrEqual(14);
    const covered = await page.evaluate(() => {
      const bad: string[] = [];
      for (const g of document.querySelectorAll('.map-pin[data-pin-anchor]')) {
        const r = g.getBoundingClientRect();
        const top = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2);
        if (!top?.closest('.map-pin[data-pin-anchor]')) bad.push(g.getAttribute('data-pin-anchor')!);
      }
      return bad;
    });
    expect(covered).toEqual([]);
  }, 60_000);

  it('the pick banner sits at the bottom clear of the Map toolbar, and Wires menus do not shift the Map', async () => {
    current = await openMap(espBenchNote(), { text: true });
    const page = current.page;
    await pin(page, 'esp.gpio2').click();
    await page.locator('.of-pin-menu button', { hasText: 'New wire' }).click();
    const geom = await page.evaluate(() => {
      const b = document.querySelector('.of-net-pick')!.getBoundingClientRect();
      const c = document.getElementById('map-controls')!.getBoundingClientRect();
      const m = document.getElementById('map')!.getBoundingClientRect();
      return { overlap: !(b.right <= c.left || b.left >= c.right || b.bottom <= c.top || b.top >= c.bottom), bottomGap: Math.round(m.bottom - b.bottom) };
    });
    expect(geom.overlap).toBe(false);
    expect(geom.bottomGap).toBe(8);
  }, 60_000);

  it('tapping neighbouring pins in a row does not zoom the Map', async () => {
    current = await openMap(ESP_BENCH_COMPONENTS, { text: true, touch: true });
    const page = current.page;
    const cam = () => page.evaluate(() => document.querySelector('#map svg g[transform]')!.getAttribute('transform'));
    const tap = async (a: string) => {
      const b = (await pin(page, a).boundingBox())!;
      await page.touchscreen.tap(b.x + b.width / 2, b.y + b.height / 2);
    };
    const before = await cam();
    await tap('b33.v1');
    const nb = (await page.locator('.of-pin-menu button', { hasText: 'New wire' }).boundingBox())!;
    await page.touchscreen.tap(nb.x + nb.width / 2, nb.y + nb.height / 2);
    await page.waitForTimeout(400);
    expect(await page.locator('.of-net-pick').isVisible()).toBe(true);
    for (const a of ['b33.v2', 'b33.v3']) {
      await tap(a);
      await page.waitForTimeout(60);
    }
    await page.waitForTimeout(500);
    expect(await page.locator('.of-net-pick').innerText()).toContain('3');
    expect(await cam()).toBe(before);
  }, 60_000);

  it('net bar, pick banner, Wires list and pin menu text stays readable in both themes', async () => {
    for (const light of [false, true]) {
      current = await openMap(espBenchNote().replace('net.rst/pins: pu.r2b esp.rst', 'net.rst/pins: pu.r2b esp.rst ghost.pin'), { light });
      const page = current.page;
      await page.locator('.of-wires-toggle').click();
      await page.locator('.of-wires-row[data-net="rst"]').click();
      const sample = (sel: string) => page.evaluate((sel) => {
        const out: { sel: string; text: string; ink: string; bg: string }[] = [];
        const bgOf = (e: Element) => {
          for (let n: Element | null = e; n; n = n.parentElement) {
            const c = getComputedStyle(n).backgroundColor;
            const a = (c.match(/[\d.]+/g) ?? []).map(Number);
            if (a.length >= 3 && (a[3] ?? 1) > 0.5) return c;
          }
          return 'rgb(255, 255, 255)';
        };
        for (const e of document.querySelectorAll(sel)) {
          const t = (e.textContent ?? '').trim();
          if (!t || (e as HTMLElement).offsetParent === null) continue;
          out.push({ sel, text: t, ink: getComputedStyle(e).color, bg: bgOf(e) });
        }
        return out;
      }, sel);
      await page.locator('.of-net-colour-btn').click();
      const rows = [
        ...(await sample('.of-net-chip')),
        ...(await sample('.of-net-bar .of-net-btn')),
        ...(await sample('.of-net-swatch .name')),
        ...(await sample('.of-net-route button')),
        ...(await sample('.of-wires-row .of-wires-name')),
        ...(await sample('.of-wires-warn')),
      ];
      for (const r of rows) expect(ratio(rgb(r.ink), rgb(r.bg)), (light ? 'light ' : 'dark ') + r.sel + ' ' + r.text).toBeGreaterThanOrEqual(4.5);
      expect(rows.length).toBeGreaterThan(20);
      await page.locator('.of-wires-toggle').click();
      await page.mouse.click(5, 5);
      await pin(page, 'esp.gpio2').click();
      const menu = await sample('.of-pin-menu button');
      await page.locator('.of-pin-menu button').click();
      const banner = await sample('.of-net-pick-text, .of-net-pick button');
      for (const r of [...menu, ...banner]) expect(ratio(rgb(r.ink), rgb(r.bg)), (light ? 'light ' : 'dark ') + r.sel + ' ' + r.text).toBeGreaterThanOrEqual(4.5);
      expect(menu.length + banner.length).toBeGreaterThanOrEqual(4);
      await current.close();
      current = null;
    }
  }, 120_000);

  it('the whole bench can be wired from the Map, every wire edit one tap flow, and the result matches the note', async () => {
    current = await openMap(ESP_BENCH_COMPONENTS, { text: true });
    const page = current.page;
    for (const net of ESP_BENCH_NETS) await wireUp(page, net);
    await page.waitForTimeout(300);
    expect((await text(page)).trimEnd()).toBe(espBenchNote().trimEnd());
    expect(await page.locator('#map path.map-pin-wire').count()).toBeGreaterThanOrEqual(ESP_BENCH_NETS.length);
    expect(current.errors).toEqual([]);
    const finished = await text(page);
    await current.close();
    current = await openMap(finished, { text: true });
    const names = await current.page.locator('#map path.map-pin-wire').evaluateAll((els) => [...new Set(els.map((e) => e.getAttribute('data-net')))]);
    expect(names.sort()).toEqual(ESP_BENCH_NETS.map((n) => n.name).sort());
  }, 180_000);

  it('a new net takes its name and colour from the pin role, with a suffix when the name is taken', async () => {
    current = await openMap(ESP_BENCH_COMPONENTS, { text: true });
    const page = current.page;
    const make = async (pins: string[]) => {
      await page.mouse.click(5, 5);
      await pin(page, pins[0]!).click();
      await page.locator('.of-pin-menu button', { hasText: 'New wire' }).click();
      for (const p of pins.slice(1)) await pin(page, p).click();
      await page.locator('.of-net-pick button', { hasText: 'Done' }).click();
      await page.waitForTimeout(200);
      return page.locator('.of-net-name').inputValue();
    };
    const colourOf = async (name: string) => (await dataBlock(page)).split('\n').find((l) => l.trim().startsWith('net.' + name + '/colour:'))?.split(':')[1]?.trim();
    expect(await make(['b5.v2', 'reg.v_in'])).toBe('5v');
    expect(await colourOf('5v')).toBe('orange');
    expect(await make(['b33.v1', 'esp.vcc'])).toBe('3v3');
    expect(await colourOf('3v3')).toBe('red');
    expect(await make(['b5.gnd1', 'esp.gnd'])).toBe('gnd');
    expect(await colourOf('gnd')).toBe('black');
    expect(await make(['ftdi.tx', 'lvl.hv1'])).toBe('tx');
    expect(await colourOf('tx')).toBe('green');
    expect(await make(['esp.rx', 'lvl.lv1'])).toBe('rx');
    expect(await colourOf('rx')).toBe('yellow');
    expect(await make(['esp.ch_pd', 'pu.r1b'])).toBe('en');
    expect(await make(['esp.rst', 'pu.r2b'])).toBe('rst');
    expect(await colourOf('rst')).toBe('blue');
    expect(await make(['b5.gnd2', 'b33.gnd2'])).toBe('gnd2');
    expect(await make(['esp.gpio2', 'esp.gpio0'])).toBe('n1');
    expect(current.errors).toEqual([]);
  }, 120_000);

  it('selecting a net pans it clear of the net bar without moving the layout', async () => {
    current = await openMap(espBenchNote(), { height: 520 });
    const page = current.page;
    const hostBefore = await page.locator('#map').boundingBox();
    const wirePointOn = async (net: string) => page.locator('.map-pin-wire-hit[data-net="' + net + '"]').first();
    let checked = 0;
    for (const net of ESP_BENCH_NETS) {
      await page.mouse.click(5, 5);
      const hit = await wirePointOn(net.name);
      await hit.dispatchEvent('click');
      await page.waitForTimeout(400);
      if (!(await page.locator('.of-net-bar').isVisible())) continue;
      const geom = await page.evaluate((name) => {
        const barTop = document.querySelector('.of-net-bar')!.getBoundingClientRect().top;
        const els = [...document.querySelectorAll('.map-pin-wire[data-net="' + name + '"]')];
        return { barTop, bottom: Math.max(...els.map((e) => e.getBoundingClientRect().bottom)) };
      }, net.name);
      expect(geom.bottom, net.name).toBeLessThanOrEqual(geom.barTop);
      checked++;
    }
    expect(checked).toBeGreaterThan(0);
    expect(await page.locator('#map').boundingBox()).toEqual(hostBefore);
  }, 120_000);
});
