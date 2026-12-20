import { afterEach, describe, expect, it } from 'vitest';
import type { Page } from '@playwright/test';
import { openMap, type MapPage } from './helpers/mapPage.js';
import { espBenchNote } from './fixtures/esp-bench-note.js';

let current: MapPage | null = null;
afterEach(async () => { await current?.close(); current = null; });

interface MenuState {
  detail: boolean;
  detailText: string;
  menu: boolean;
  pick: boolean;
  bar: boolean;
}

const state = (page: Page): Promise<MenuState> =>
  page.evaluate(() => {
    const d = document.querySelector('.of-pin-menu.is-detail') as HTMLElement;
    const m = document.querySelector('.of-pin-menu:not(.is-detail)') as HTMLElement;
    return {
      detail: !d.hidden,
      detailText: d.hidden ? '' : d.innerText.replace(/\n/g, '|'),
      menu: !m.hidden,
      pick: !(document.querySelector('.of-net-pick') as HTMLElement).hidden,
      bar: !(document.querySelector('.of-net-bar') as HTMLElement).hidden,
    };
  });

async function pinCentre(page: Page, anchor: string) {
  const b = (await page.locator(`.map-pin[data-pin-anchor="${anchor}"]`).first().boundingBox())!;
  return { x: b.x + b.width / 2, y: b.y + b.height / 2 };
}

async function platformLongPressMenu(page: Page, x: number, y: number) {
  await page.evaluate(([x, y]) => {
    const t = document.elementFromPoint(x!, y!)!;
    t.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true, clientX: x, clientY: y, button: 2 }));
  }, [x, y]);
}

/** Touch long-press on a pin: finger down, the platform contextmenu, finger up, and the click that follows. */
async function touchLongPress(page: Page, anchor: string, when: 'while-down' | 'on-lift' = 'while-down') {
  const cdp = await page.context().newCDPSession(page);
  const { x, y } = await pinCentre(page, anchor);
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y }] });
  await page.waitForTimeout(600);
  let during: MenuState | null = null;
  if (when === 'while-down') {
    await platformLongPressMenu(page, x, y);
    await page.waitForTimeout(80);
    during = await state(page);
  }
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  if (when === 'on-lift') await platformLongPressMenu(page, x, y);
  await page.waitForTimeout(500);
  await cdp.detach();
  return { during, after: await state(page) };
}

async function touchTap(page: Page, x: number, y: number) {
  await page.touchscreen.tap(x, y);
  await page.waitForTimeout(300);
}

/** A point on the Map canvas that is not on a pin, wire, menu, bar or control. */
async function blankPoint(page: Page) {
  return page.evaluate(() => {
    const m = document.getElementById('map')!.getBoundingClientRect();
    for (let y = m.top + 60; y < m.bottom - 120; y += 12) {
      for (let x = m.right - 30; x > m.left + 30; x -= 12) {
        const t = document.elementFromPoint(x, y);
        if (!t || !t.closest('#map')) continue;
        if (t.closest('.map-pin, .map-pin-wire-hit, .of-pin-menu, .of-net-bar, .of-net-pick, .of-wires-panel, .of-map-controls, #map-controls, .map-node, input, button')) continue;
        if (document.elementsFromPoint(x, y).some((e) => e.closest('.of-net-bar, .of-pin-menu, #map-controls'))) continue;
        return { x, y };
      }
    }
    throw new Error('no blank point');
  });
}

const open = async () => {
  current = await openMap(espBenchNote(), { touch: true, width: 1400 });
  return current.page;
};

describe('pin secondary menu on touch (real Map, invented ESP bench)', () => {
  for (const anchor of ['esp.gpio2', 'esp.vcc', 'b5.v3', 'ftdi.rx']) {
    it(`long-press on ${anchor} opens the pin menu and it stays open after the finger lifts`, async () => {
      const page = await open();
      const { during, after } = await touchLongPress(page, anchor);
      expect(during!.detail).toBe(true);
      expect(after.detail).toBe(true);
      expect(after.pick).toBe(false);
      expect(current!.errors).toEqual([]);
    }, 60_000);
  }

  it('a platform menu that arrives as the finger lifts also stays open', async () => {
    const page = await open();
    const { after } = await touchLongPress(page, 'b5.v3', 'on-lift');
    expect(after.detail).toBe(true);
    expect(after.menu).toBe(false);
    expect(current!.errors).toEqual([]);
  }, 60_000);

  for (const anchor of ['esp.gpio2', 'esp.vcc']) {
    it(`a platform menu that arrives as the finger lifts on grid pin ${anchor} opens and stays open`, async () => {
      const page = await open();
      const { after } = await touchLongPress(page, anchor, 'on-lift');
      expect(after.detail).toBe(true);
      expect(after.pick).toBe(false);
      expect(current!.errors).toEqual([]);
    }, 60_000);
  }

  it('a platform menu after the lift leaves a pick the user already started alone', async () => {
    const page = await open();
    const v3 = await pinCentre(page, 'b5.v3');
    await touchTap(page, v3.x, v3.y);
    const nw = (await page.locator('.of-pin-menu:not(.is-detail) button', { hasText: 'New wire' }).boundingBox())!;
    await touchTap(page, nw.x + nw.width / 2, nw.y + nw.height / 2);
    expect((await state(page)).pick).toBe(true);
    const { after } = await touchLongPress(page, 'esp.gpio2', 'on-lift');
    expect(after.pick).toBe(true);
    expect(current!.errors).toEqual([]);
  }, 60_000);

  it('tapping an action in the menu opened by touch works', async () => {
    const page = await open();
    await touchLongPress(page, 'esp.gpio2');
    expect((await state(page)).detail).toBe(true);
    const b = (await page.locator('.of-pin-menu.is-detail button', { hasText: 'New wire' }).boundingBox())!;
    await touchTap(page, b.x + b.width / 2, b.y + b.height / 2);
    const s = await state(page);
    expect(s.pick).toBe(true);
    expect(s.detail).toBe(false);
    expect(current!.errors).toEqual([]);
  }, 60_000);

  it('a new tap outside the menu closes it', async () => {
    const page = await open();
    await touchLongPress(page, 'ftdi.rx');
    expect((await state(page)).detail).toBe(true);
    const blank = await blankPoint(page);
    await touchTap(page, blank.x, blank.y);
    const s = await state(page);
    expect(s.detail).toBe(false);
    expect(current!.errors).toEqual([]);
  }, 60_000);

  it('a plain touch tap on an unwired pin still opens the New wire menu', async () => {
    const page = await open();
    const { x, y } = await pinCentre(page, 'b5.v3');
    await touchTap(page, x, y);
    const s = await state(page);
    expect(s.menu).toBe(true);
    expect(s.detail).toBe(false);
    expect(current!.errors).toEqual([]);
  }, 60_000);

  it('mouse right-click still opens the pin menu and a click elsewhere closes it', async () => {
    current = await openMap(espBenchNote(), { width: 1400 });
    const page = current.page;
    for (const anchor of ['esp.gpio2', 'b5.v3']) {
      const { x, y } = await pinCentre(page, anchor);
      await page.mouse.click(x, y, { button: 'right' });
      await page.waitForTimeout(200);
      expect((await state(page)).detail).toBe(true);
      const blank = await blankPoint(page);
      await page.mouse.click(blank.x, blank.y);
      await page.waitForTimeout(200);
      expect((await state(page)).detail).toBe(false);
    }
    await current.close();
    current = await openMap(espBenchNote(), { width: 1400 });
    const fresh = current.page;
    const v3 = await pinCentre(fresh, 'b5.v3');
    await fresh.mouse.click(v3.x, v3.y);
    await fresh.waitForTimeout(200);
    expect((await state(fresh)).menu).toBe(true);
    expect(current.errors).toEqual([]);
  }, 60_000);
});
