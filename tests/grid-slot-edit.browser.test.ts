import { afterEach, describe, expect, it } from 'vitest';
import { openMap, type MapPage } from './helpers/mapPage.js';

const GRID_NOTE = [
  '- Prototype <circuit> <id:proto>',
  '  - Matrix <p:vcc@A1,gnd@A2> <id:mtx>',
  '  - Driver <p:vin@w,gnd@w,clk@w,rst@w> <id:drv>',
  '',
  '--- data ---',
  'mtx/grid: 4x3',
  'net.pwr/colour: red',
  'net.pwr/pins: mtx.vcc drv.vin',
  'net.gnd/colour: black',
  'net.gnd/pins: mtx.gnd drv.gnd',
  '---',
  '',
].join('\n');

const DOWNWARD_NOTE = [
  '- Bench <circuit> <id:bench>',
  '  - Source <p:p1@e,p2@e,p3@e> <id:src>',
  '    - Spacer <p:s1@e,s2@e,s3@e,s4@e,s5@e,s6@e> <id:spc>',
  '    - Sink <p:q1@w,q2@w,q3@w> <id:snk>',
  '',
  '--- data ---',
  'net.n10/colour: red',
  'net.n10/pins: src.p1 snk.q1',
  'net.n11/colour: black',
  'net.n11/pins: src.p2 snk.q2',
  'net.n12/colour: yellow',
  'net.n12/pins: src.p3 snk.q3',
  '---',
  '',
].join('\n');

let current: MapPage | null = null;
afterEach(async () => {
  await current?.close();
  current = null;
});

describe('grid pin S2 and wire routing in real Chromium', () => {
  it('adds, renames, moves, clears a grid pin and undoes each step cleanly', async () => {
    current = await openMap(GRID_NOTE, { width: 1280, height: 800 });
    const { page } = current;

    // Empty dashed slot C2 is rendered and tappable
    const c2 = page.locator('[data-pin-owner="mtx"][data-pin-slot="C2"]');
    await expect(c2.count()).resolves.toBe(1);
    const c2Box = (await c2.boundingBox())!;
    await page.mouse.click(c2Box.x + c2Box.width / 2, c2Box.y + c2Box.height / 2);

    const input = page.locator('.of-pin-menu.is-detail .of-pin-slot-input');
    await expect(input.isVisible()).resolves.toBe(true);
    await input.fill('clk');
    await input.press('Enter');

    let text = await page.evaluate(() => (window as any).__text() as string);
    expect(text).toContain('<p:vcc@A1,gnd@A2,clk@C2>');

    // Single undo restores original tag
    await page.evaluate(() => (window as any).__undo());
    text = await page.evaluate(() => (window as any).__text() as string);
    expect(text).toContain('<p:vcc@A1,gnd@A2>');

    // Redo restores clk@C2
    await page.evaluate(() => (window as any).__redo());
    text = await page.evaluate(() => (window as any).__text() as string);
    expect(text).toContain('<p:vcc@A1,gnd@A2,clk@C2>');

    // Right-click clk -> Rename -> sck
    const clkPin = page.locator('.map-pin[data-pin-anchor="mtx.clk"]');
    const clkBox = (await clkPin.boundingBox())!;
    await page.mouse.click(clkBox.x + clkBox.width / 2, clkBox.y + clkBox.height / 2, { button: 'right' });
    await page.locator('.of-pin-menu.is-detail button', { hasText: 'Rename' }).click();
    const renameInput = page.locator('.of-pin-menu.is-detail .of-pin-slot-input');
    await renameInput.fill('sck');
    await renameInput.press('Enter');
    text = await page.evaluate(() => (window as any).__text() as string);
    expect(text).toContain('<p:vcc@A1,gnd@A2,sck@C2>');

    // Right-click sck -> Move -> D3
    const sckPin = page.locator('.map-pin[data-pin-anchor="mtx.sck"]');
    const sckBox = (await sckPin.boundingBox())!;
    await page.mouse.click(sckBox.x + sckBox.width / 2, sckBox.y + sckBox.height / 2, { button: 'right' });
    await page.locator('.of-pin-menu.is-detail button', { hasText: 'Move' }).click();
    expect(await page.locator('.of-net-pick-text').innerText()).toBe('Move sck (C2)');
    const d3 = page.locator('[data-pin-owner="mtx"][data-pin-slot="D3"]');
    const d3Box = (await d3.boundingBox())!;
    await page.mouse.click(d3Box.x + d3Box.width / 2, d3Box.y + d3Box.height / 2);
    text = await page.evaluate(() => (window as any).__text() as string);
    expect(text).toContain('<p:vcc@A1,gnd@A2,sck@D3>');

    // Right-click sck -> Clear
    const movedBox = (await page.locator('.map-pin[data-pin-anchor="mtx.sck"]').boundingBox())!;
    await page.mouse.click(movedBox.x + movedBox.width / 2, movedBox.y + movedBox.height / 2, { button: 'right' });
    await page.locator('.of-pin-menu.is-detail button', { hasText: 'Clear' }).click();
    text = await page.evaluate(() => (window as any).__text() as string);
    expect(text).toContain('<p:vcc@A1,gnd@A2>');
    expect(current.errors).toEqual([]);
  }, 60_000);

  it('touch tap on empty dashed slot opens the add-pin popover without errors', async () => {
    current = await openMap(GRID_NOTE, { width: 900, height: 700, touch: true });
    const { page } = current;
    const b1 = page.locator('[data-pin-owner="mtx"][data-pin-slot="B1"]');
    const box = (await b1.boundingBox())!;
    await page.touchscreen.tap(box.x + box.width / 2, box.y + box.height / 2);
    await page.waitForTimeout(150);
    expect(await page.locator('.of-pin-menu.is-detail .of-pin-slot-input').isVisible()).toBe(true);
    expect(current.errors).toEqual([]);
  }, 60_000);

  it('renders downward left-to-right wire bundles with zero crossings in Chromium', async () => {
    current = await openMap(DOWNWARD_NOTE, { width: 1280, height: 800 });
    const { page } = current;
    const crossings = await page.evaluate(() => {
      const parsePts = (d: string) => {
        const nums = (d.match(/-?\d+(?:\.\d+)?/g) ?? []).map(Number);
        const pts: { x: number; y: number }[] = [];
        for (let i = 0; i + 1 < nums.length; i += 2) pts.push({ x: nums[i]!, y: nums[i + 1]! });
        return pts;
      };
      const runs = (pts: { x: number; y: number }[]) =>
        pts.slice(1).map((b, i) => [pts[i]!, b] as const).filter(([a, b]) => Math.abs(a.x - b.x) + Math.abs(a.y - b.y) > 4);
      const wires = ['n10', 'n11', 'n12'].map((name) => {
        const el = document.querySelector(`.map-pin-wire[data-net="${name}"]`)!;
        return parsePts(el.getAttribute('d') ?? '');
      });
      let n = 0;
      for (let i = 0; i < wires.length; i++) {
        for (let j = i + 1; j < wires.length; j++) {
          for (const [a, b] of runs(wires[i]!)) {
            for (const [c, d] of runs(wires[j]!)) {
              const h = Math.abs(a.y - b.y) < 0.01 ? [a, b] : Math.abs(c.y - d.y) < 0.01 ? [c, d] : null;
              const v = h === null ? null : h[0] === a ? [c, d] : [a, b];
              if (!h || !v || Math.abs(v[0]!.x - v[1]!.x) > 0.01) continue;
              const y = h[0]!.y;
              const x = v[0]!.x;
              if (x > Math.min(h[0]!.x, h[1]!.x) && x < Math.max(h[0]!.x, h[1]!.x) && y > Math.min(v[0]!.y, v[1]!.y) && y < Math.max(v[0]!.y, v[1]!.y)) n++;
            }
          }
        }
      }
      return n;
    });
    expect(crossings).toBe(0);
    expect(current.errors).toEqual([]);
  }, 60_000);
});
