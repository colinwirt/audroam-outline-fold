import { test, expect, type Page } from '@playwright/test';

/**
 * Hold-to-fit P1 (Design UX 2026-10-08, F14 P1): the width popover's Fit row
 * on tap, the `w` key with mnemonics, batched persistence as ordinary `w`
 * entries (+ `w-auto: single-line`, F5a), undo steps with the toast (F7),
 * lazy ids (F8) and the pill-left camera anchor (F9). Desktop Chrome, mouse
 * and keyboard. Fixture: examples/e2e-touch/widths.md (fictional).
 */

const HARNESS = 'examples/e2e-touch/index.html?doc=widths.md';

const GLOVES = 'Bring gloves';
const COMPOST = 'Compost bays';
const SEEDS = 'Seeds';
const PLOT = 'Plot seven';
const BEANS = 'Runner beans';
const PUMPKINS = 'Pumpkins';
const MOWER = 'The ride-on mower';

/**
 * Map keys are session keys (`__sid-N`) until a write gives the line an id; the pill's
 * data-id then becomes that id. `alias` follows each key the test has seen.
 */
const alias = new Map<string, string>();
async function follow(page: Page) {
  for (const k of [...alias.keys()]) {
    alias.set(k, await page.evaluate((key) => String((window as any).__map.hostId(key)), k));
  }
}

async function open(page: Page, query = '') {
  alias.clear();
  await page.goto(HARNESS + query);
  await page.waitForFunction(() => (window as any).__ready === true);
  await page.waitForTimeout(150);
}

/** data-id of the pill whose caption starts with `text`. */
function keyOf(page: Page, text: string): Promise<string> {
  return page.evaluate((t) => {
    const g = [...document.querySelectorAll('#mapHost .map-node')].find((n) =>
      (n.querySelector('.map-label')?.textContent || '').trim().startsWith(t),
    );
    if (!g) throw new Error(`no pill for ${t}`);
    return g.getAttribute('data-id')!;
  }, text).then((k) => (alias.set(k, k), k));
}

const sel = (key: string) => `#mapHost .map-node[data-id="${alias.get(key) ?? key}"]`;
const textW = (page: Page, key: string) =>
  page.evaluate((s) => Number(document.querySelector(s)!.getAttribute('data-text-w')), sel(key));
const lineCount = (page: Page, key: string) =>
  page.evaluate((s) => document.querySelectorAll(`${s} .map-label > tspan`).length, sel(key));
const stored = (page: Page, key: string) =>
  page.evaluate((k) => {
    const e = (window as any).__layout().nodes?.[String((window as any).__map.hostId(k))];
    return { w: e?.w ?? null, wAuto: e?.wAuto ?? null };
  }, key);
const text = (page: Page) => page.evaluate(() => (window as any).__serialize() as string);
const live = (page: Page) => page.locator('#mapHost .map-live');
const toast = (page: Page) => page.locator('#mapHost .map-toast');

/** Lines of the layout block entry for `id` (`w: N`, `w-auto: …`). */
function layoutEntry(doc: string, id: string): string[] {
  const block = doc.split('--- layout ---\n')[1] || '';
  const lines = block.split('\n');
  const at = lines.indexOf(`${id}:`);
  if (at < 0) return [];
  const out: string[] = [];
  for (let i = at + 1; i < lines.length && /^\s+/.test(lines[i]!); i++) out.push(lines[i]!.trim());
  return out;
}

/** Id written on the line that starts with `caption` (null when none). */
function writtenId(doc: string, caption: string): string | null {
  const line = doc.split('\n').find((l) => l.trim().startsWith(`- ${caption}`));
  return line?.match(/<id:([^>]+)>/)?.[1] ?? null;
}

async function openPop(page: Page, key: string) {
  const pill = (await page.locator(`${sel(key)} .map-pill`).boundingBox())!;
  // 0.2.44: right-click opens the width menu (a left click does nothing).
  await page.mouse.click(pill.x + pill.width - 2, pill.y + pill.height - 2, { button: 'right' });
  await expect(page.locator('.map-width-pop')).toHaveCount(1);
}

/** Open the popover through the API (the pill's corner may be off-screen once it is wide). */
async function openMenu(page: Page, key: string) {
  expect(await page.evaluate((k) => (window as any).__map.openWidthMenu(k), key)).toBe(true);
  await expect(page.locator('.map-width-pop')).toHaveCount(1);
}

async function pick(page: Page, choice: string) {
  await page.locator(`.map-width-pop button[data-choice="${choice}"]`).click();
  // A pick applies in place; the popover stays open until click-away or Escape.
  await expect(page.locator('.map-width-pop')).toHaveCount(1);
  await page.waitForTimeout(350);
  await follow(page);
}

/** Full captions (fixture text) for the package's own measures. */
const CAPTIONS: Record<string, string> = {
  [GLOVES]: 'Bring gloves, a trowel and a flask of tea; the shed key is under the blue pot by the gate',
  [BEANS]: 'Runner beans did well along the south fence after the extra mulch in late October',
  [MOWER]: 'The ride-on mower needs a new drive belt before the summer cutting season starts again',
};

/** Natural one-line, Fit text and Auto px for a caption, measured by the package. */
function natural(page: Page, caption: string) {
  return page.evaluate(async (label) => {
    const m = await import('/audroam-outline-fold/dist/index.js' as string);
    return { nat: m.naturalLineWidth(label), fit: m.fitTextWidth(label), auto: m.autoTextWidth(label) };
  }, CAPTIONS[caption]!);
}

test.describe('hold-to-fit P1: the width popover gains a Fit row', () => {
  test('four groups, ten items, roles and ✓ state', async ({ page }) => {
    await open(page);
    const k = await keyOf(page, GLOVES);
    await openPop(page, k);
    const groups = await page.evaluate(() =>
      [...document.querySelectorAll('.map-width-pop [role="group"]')].map((g) => ({
        label: g.getAttribute('aria-label'),
        items: [...g.querySelectorAll('button')].map((b) => ({
          choice: (b as HTMLElement).dataset.choice,
          role: b.getAttribute('role'),
          checked: b.getAttribute('aria-checked'),
          text: b.textContent,
          keys: b.getAttribute('aria-keyshortcuts'),
          h: b.getBoundingClientRect().height,
        })),
      })),
    );
    expect(groups.map((g) => g.label)).toEqual(['Fit', 'Width', 'Copy to', 'Auto width']);
    const items = groups.flatMap((g) => g.items);
    expect(items.map((i) => i.choice)).toEqual(['fit-text', 'line', 'wide', 'auto', 'siblings', 'level', 'auto-width-32ch', 'auto-width-48ch', 'auto-width-64ch', 'auto-width-fit-view']);
    expect(items.map((i) => i.role)).toEqual([
      'menuitemradio',
      'menuitemradio',
      'menuitemradio',
      'menuitemradio',
      'menuitem',
      'menuitem',
      'menuitem',
      'menuitem',
      'menuitem',
      'menuitem',
    ]);
    expect(items[4]!.checked).toBeNull();
    expect(items.filter((i) => i.checked === 'true').map((i) => i.text)).toEqual(['✓ Auto']);
    expect(items.find((i) => i.choice === 'auto-width-32ch')!.text).toBe('✓ Auto: 32ch');
    expect(items.map((i) => i.keys)).toEqual(['t', 'l', null, 'a', 's', 'v', null, null, null, null]);
    // Fine pointer: 32 px rows; no key hints on a pointer open (F13).
    for (const i of items) expect(i.h).toBeGreaterThanOrEqual(32);
    await expect(page.locator('.map-width-pop kbd')).toHaveCount(0);
  });

  test('1 line: natural width with w-auto, one id minted, one step with a toast', async ({ page }) => {
    await open(page);
    const k = await keyOf(page, GLOVES);
    expect(k).toMatch(/^__sid-/);
    const before = await text(page);
    expect(writtenId(before, GLOVES)).toBeNull();
    expect(await lineCount(page, k)).toBeGreaterThan(1);
    const { nat } = await natural(page, GLOVES);
    await openPop(page, k);
    const c0 = await page.evaluate(() => (window as any).__changes);
    await pick(page, 'line');
    // One batched write: one onChange.
    expect(await page.evaluate(() => (window as any).__changes)).toBe(c0 + 1);
    // The write gives the line an id and the pill's key becomes that id.
    const after = await text(page);
    const id = writtenId(after, GLOVES)!;
    expect(id).not.toBeNull();
    expect(id).not.toBe(k);
    expect(alias.get(k)).toBe(id);
    await expect(page.locator(sel(k))).toHaveCount(1);
    await expect(page.locator(`#mapHost .map-node[data-id="${k}"]`)).toHaveCount(0);
    expect(await lineCount(page, k)).toBe(1);
    expect(await textW(page, k)).toBe(Math.max(120, nat));
    expect(await stored(page, k)).toEqual({ w: Math.max(120, nat), wAuto: 'single-line' });
    expect(layoutEntry(after, id)).toEqual([`w: ${Math.max(120, nat)}`, 'w-auto: single-line']);
    // Only the written pill got an id.
    for (const other of [SEEDS, PLOT, BEANS, PUMPKINS]) expect(writtenId(after, other)).toBeNull();
    await expect(live(page)).toHaveText(/^Bring gloves.* on 1 line\.$/);
    await expect(toast(page)).toHaveAttribute('role', 'status');
    await expect(toast(page).locator('.map-toast-text')).toHaveText('1 width changed');
    expect(await page.evaluate(() => !!document.activeElement?.closest('.map-toast'))).toBe(false);
    // The popover stayed open and ✓ moved to 1 line.
    expect(
      await page.locator('.map-width-pop [aria-checked="true"] .map-width-label').evaluateAll((b) => b.map((x) => x.textContent)),
    ).toEqual(['✓ 1 line']);
  });

  test('1 line keeps authored line breaks on their own rows (never "…")', async ({ page }) => {
    await open(page);
    const k = await keyOf(page, PLOT);
    await openPop(page, k);
    await pick(page, 'line');
    expect(await lineCount(page, k)).toBe(2);
    const label = await page.locator(`${sel(k)} .map-label`).textContent();
    expect(label).not.toContain('…');
  });

  test('Copy to siblings: same parent only, each gets the pressed pill\'s width; Undo restores exactly', async ({ page }) => {
    await open(page);
    const keys = {
      gloves: await keyOf(page, GLOVES),
      compost: await keyOf(page, COMPOST),
      seeds: await keyOf(page, SEEDS),
      plot: await keyOf(page, PLOT),
      beans: await keyOf(page, BEANS),
    };
    expect(await stored(page, keys.compost)).toEqual({ w: 180, wAuto: null });
    await openPop(page, keys.gloves);
    await pick(page, 'line');
    const source = await stored(page, keys.gloves);
    expect(source.wAuto).toBe('single-line');
    const afterLine = await text(page);
    // The popover stayed open: Copy to is the next pick on the same menu.
    await pick(page, 'siblings');
    // The siblings take the 1 line state; each one re-measures its own caption.
    for (const k of [keys.gloves, keys.compost, keys.seeds, keys.plot]) {
      expect((await stored(page, k)).wAuto, 'sibling matches the pressed pill').toBe(source.wAuto);
    }
    expect(await stored(page, keys.gloves)).toEqual(source);
    expect(await lineCount(page, keys.compost)).toBe(1);
    expect(await lineCount(page, keys.plot)).toBe(2);
    const ws = [await textW(page, keys.gloves), await textW(page, keys.compost), await textW(page, keys.plot)];
    expect(new Set(ws).size).toBe(3);
    // Other parent's children are untouched.
    expect(await stored(page, keys.beans)).toEqual({ w: null, wAuto: null });
    const after = await text(page);
    for (const c of [SEEDS, COMPOST, PLOT, GLOVES]) expect(writtenId(after, c), c).not.toBeNull();
    expect(writtenId(after, BEANS)).toBeNull();
    expect(writtenId(after, 'Spring work days')).toBeNull();
    expect(layoutEntry(after, 'compost')).toEqual([`w: ${ws[1]}`, 'w-auto: single-line']);
    await expect(live(page)).toHaveText(/^Width copied to Bring gloves.* and 3 siblings\.$/);
    await expect(toast(page).locator('.map-toast-text')).toHaveText('3 widths changed');
    await toast(page).locator('.map-toast-undo').click();
    await page.waitForTimeout(350);
    await follow(page);
    await expect(toast(page)).toHaveCount(0);
    await expect(live(page)).toHaveText('Widths restored.');
    expect(await stored(page, keys.compost)).toEqual({ w: 180, wAuto: null });
    expect(await stored(page, keys.gloves)).toEqual(source);
    // The ids this step minted are taken back; the 1 line step before it stays.
    expect(await text(page)).toBe(afterLine);
  });

  test('Copy to siblings of an Auto pill resets the siblings to Auto', async ({ page }) => {
    await open(page);
    const gloves = await keyOf(page, GLOVES);
    const compost = await keyOf(page, COMPOST);
    const seeds = await keyOf(page, SEEDS);
    await openPop(page, gloves);
    await pick(page, 'line');
    await pick(page, 'siblings');
    expect((await stored(page, compost)).wAuto).toBe('single-line');
    await pick(page, 'auto');
    await pick(page, 'siblings');
    for (const k of [gloves, compost, seeds]) expect(await stored(page, k)).toEqual({ w: null, wAuto: null });
  });

  test('a short sibling that received the width stays on 1 line and aligned after an edit', async ({ page }) => {
    await open(page);
    const seeds = await keyOf(page, SEEDS);
    const gloves = await keyOf(page, GLOVES);
    await openPop(page, gloves);
    await pick(page, 'line');
    await pick(page, 'siblings');
    expect((await stored(page, seeds)).wAuto).toBe('single-line');
    const left = (k: string) => page.evaluate((s) => (document.querySelector(s + ' .map-pill') as any).getBBox().x, sel(k));
    const seedsLeft = await left(seeds);
    const glovesLeft = await left(gloves);
    const h0 = await page.evaluate((s) => (document.querySelector(s + ' .map-pill') as any).getBBox().height, sel(gloves));
    // The edit commits: the caption grows well past one line at Auto.
    await page.evaluate((id) => {
      const walk = (l: any[]): any => { for (const n of l) { if (n.writtenId === id || n.id === id) return n; const h = n.children && walk(n.children); if (h) return h; } };
      walk((window as any).__doc().nodes).title = 'Seeds from the swap table go in the tin by the door, labelled with the bed and the date';
      (window as any).__map.paint();
    }, alias.get(seeds)!);
    await page.waitForTimeout(200);
    const key = await keyOf(page, 'Seeds from');
    expect(await lineCount(page, key)).toBe(1);
    expect((await stored(page, key)).wAuto).toBe('single-line');
    // Still on its siblings' shared left edge (the camera may pan, so relative).
    expect(Math.abs((await left(key)) - (await left(gloves)) - (seedsLeft - glovesLeft))).toBeLessThan(1.5);
    const h1 = await page.evaluate((s) => (document.querySelector(s + ' .map-pill') as any).getBBox().height, sel(key));
    expect(Math.abs(h1 - h0)).toBeLessThan(1.5);
  });

  test('Copy to all at this level reaches cousins under other parents', async ({ page }) => {
    await open(page);
    const gloves = await keyOf(page, GLOVES);
    await openPop(page, gloves);
    await expect(page.locator('.map-width-pop button[data-choice="level"]')).toHaveText(/Copy to: all at this level/);
    await pick(page, 'line');
    const source = await stored(page, gloves);
    await pick(page, 'level');
    for (const t of [SEEDS, GLOVES, COMPOST, PLOT, BEANS, PUMPKINS]) {
      expect((await stored(page, await keyOf(page, t))).wAuto, t).toBe(source.wAuto);
    }
    // A different depth is untouched.
    expect(await stored(page, await keyOf(page, 'Spring work days'))).toEqual({ w: null, wAuto: null });
    await expect(live(page)).toHaveText(/^Width copied to Bring gloves.* and 5 other pills at this level\.$/);
  });

  test('Fit text: widest line at 60ch; within 4 px of Auto deletes (no id, no step)', async ({ page }) => {
    await open(page);
    const k = await keyOf(page, BEANS);
    const m = await natural(page, BEANS);
    await openPop(page, k);
    await pick(page, 'fit-text');
    expect(await stored(page, k)).toEqual({ w: m.fit, wAuto: null });
    expect(m.fit).toBeLessThan(m.nat);
    await expect(live(page)).toHaveText(/^Runner beans.* wraps at 60 characters\.$/);
    const p = await keyOf(page, PUMPKINS);
    await toast(page).locator('.map-toast-close').click();
    await openPop(page, p);
    const c0 = await page.evaluate(() => (window as any).__changes);
    await pick(page, 'fit-text');
    expect(await stored(page, p)).toEqual({ w: null, wAuto: null });
    expect(writtenId(await text(page), PUMPKINS)).toBeNull();
    await expect(live(page)).toHaveText('Pumpkins at default width.');
    expect(await page.evaluate(() => (window as any).__changes)).toBe(c0);
    await expect(toast(page)).toHaveCount(0);
  });

  test('Wide and Fit text drop w-auto; Auto drops both keys', async ({ page }) => {
    await open(page);
    const k = await keyOf(page, GLOVES);
    await openPop(page, k);
    await pick(page, 'line');
    await openMenu(page, k);
    await pick(page, 'wide');
    expect((await stored(page, k)).wAuto).toBeNull();
    expect(layoutEntry(await text(page), alias.get(k)!)).toHaveLength(1);
    await openMenu(page, k);
    await pick(page, 'fit-text');
    expect((await stored(page, k)).wAuto).toBeNull();
    await openMenu(page, k);
    await pick(page, 'line');
    expect((await stored(page, k)).wAuto).toBe('single-line');
    await openMenu(page, k);
    await pick(page, 'auto');
    expect(await stored(page, k)).toEqual({ w: null, wAuto: null });
    expect(layoutEntry(await text(page), alias.get(k)!)).toEqual([]);
  });
});

test.describe('hold-to-fit P1: keyboard', () => {
  test('w opens the menu on its current item; mnemonics pick and keep it open; Esc closes', async ({ page }) => {
    await open(page);
    const k = await keyOf(page, GLOVES);
    await page.evaluate((id) => (window as any).__setFocus(id), k);
    await page.locator('#mapHost').focus();
    await page.keyboard.press('w');
    await expect(page.locator('.map-width-pop')).toHaveCount(1);
    expect(await page.evaluate(() => (document.activeElement as HTMLElement)?.dataset.choice)).toBe('auto');
    // Key hints show when the keyboard opened it.
    await expect(page.locator('.map-width-pop kbd')).toHaveText(['t', 'l', 'a', 's', 'v']);
    await page.keyboard.press('l');
    await page.waitForTimeout(300);
    await follow(page);
    // The pick applied and the menu stays open with focus on the picked item.
    await expect(page.locator('.map-width-pop')).toHaveCount(1);
    expect(await page.evaluate(() => (document.activeElement as HTMLElement)?.dataset.choice)).toBe('line');
    expect((await stored(page, k)).wAuto).toBe('single-line');
    await page.keyboard.press('Escape');
    await expect(page.locator('.map-width-pop')).toHaveCount(0);
    // Focus goes back to the map, so w works again.
    await page.keyboard.press('w');
    expect(await page.evaluate(() => (document.activeElement as HTMLElement)?.dataset.choice)).toBe('line');
    await page.keyboard.press('ArrowRight');
    expect(await page.evaluate(() => (document.activeElement as HTMLElement)?.dataset.choice)).toBe('wide');
    await page.keyboard.press('a');
    await page.waitForTimeout(300);
    expect(await stored(page, k)).toEqual({ w: null, wAuto: null });
    await page.keyboard.press('Escape');
    await expect(page.locator('.map-width-pop')).toHaveCount(0);
  });

  test('Ctrl+Z undoes a width step in view mode, Shift+Ctrl+Z redoes it', async ({ page }) => {
    await open(page);
    const k = await keyOf(page, COMPOST);
    await page.evaluate((id) => (window as any).__setFocus(id), k);
    await page.locator('#mapHost').focus();
    await page.keyboard.press('w');
    await page.keyboard.press('l');
    await page.waitForTimeout(300);
    const w1 = (await stored(page, k)).w;
    expect(w1).toBeGreaterThan(180);
    await page.keyboard.press('Control+z');
    await page.waitForTimeout(300);
    expect(await stored(page, k)).toEqual({ w: 180, wAuto: null });
    await expect(live(page)).toHaveText('Widths restored.');
    await page.keyboard.press('Control+Shift+Z');
    await page.waitForTimeout(300);
    expect(await stored(page, k)).toEqual({ w: w1, wAuto: 'single-line' });
  });

  test('a drag is an undo step too (no toast)', async ({ page }) => {
    await open(page);
    const k = await keyOf(page, COMPOST);
    await page.evaluate((id) => (window as any).__setFocus(id), k);
    const pill = (await page.locator(`${sel(k)} .map-pill`).boundingBox())!;
    const x = pill.x + pill.width - 2;
    const y = pill.y + pill.height - 2;
    await page.mouse.move(x, y);
    await page.mouse.down();
    for (let i = 1; i <= 8; i++) await page.mouse.move(x + i * 10, y);
    await page.mouse.up();
    await page.waitForTimeout(300);
    expect((await stored(page, k)).w).toBeGreaterThan(200);
    await expect(toast(page)).toHaveCount(0);
    await page.locator('#mapHost').focus();
    await page.keyboard.press('Control+z');
    await page.waitForTimeout(300);
    expect(await stored(page, k)).toEqual({ w: 180, wAuto: null });
  });
});

test.describe('hold-to-fit P1: persistence, camera, w-auto', () => {
  test('read-only viewer: session-only widths, no ids, no onChange', async ({ page }) => {
    await open(page, '&readonly=1');
    const before = await text(page);
    const k = await keyOf(page, GLOVES);
    const compost = await keyOf(page, COMPOST);
    await openPop(page, k);
    const c0 = await page.evaluate(() => (window as any).__changes);
    await pick(page, 'line');
    await pick(page, 'siblings');
    expect(await page.evaluate(() => (window as any).__changes)).toBe(c0);
    expect(await lineCount(page, k)).toBe(1);
    expect((await stored(page, compost)).wAuto).toBe('single-line');
    // No id is written, so the keys stay session keys.
    expect(alias.get(k)).toBe(k);
    expect(await text(page)).toBe(before);
    // Auto over an authored width is a session override (w: 0), still no write.
    await openMenu(page, compost);
    await pick(page, 'auto');
    expect(await stored(page, compost)).toEqual({ w: 0, wAuto: null });
    expect(await text(page)).toBe(before);
    await page.locator('#mapHost').focus();
    await page.keyboard.press('Control+z');
    await page.keyboard.press('Control+z');
    await page.waitForTimeout(300);
    expect(await stored(page, compost)).toEqual({ w: 180, wAuto: null });
  });

  test('a host stack takes the steps (onWidthStep → true): no toast, no package undo', async ({ page }) => {
    await open(page, '&hoststack=1');
    const k = await keyOf(page, GLOVES);
    await openPop(page, k);
    await pick(page, 'line');
    await expect(toast(page)).toHaveCount(0);
    expect(await page.evaluate(() => (window as any).__widthSteps)).toEqual([
      { kind: 'line', keys: [alias.get(k)], label: '1 width changed' },
    ]);
    await page.locator('#mapHost').focus();
    await page.keyboard.press('Control+z');
    await page.waitForTimeout(200);
    expect((await stored(page, k)).wAuto).toBe('single-line');
    await page.evaluate(() => (window as any).__lastStep.undo());
    await page.waitForTimeout(300);
    expect(await stored(page, k)).toEqual({ w: null, wAuto: null });
  });

  test('the pressed pill keeps its left edge and vertical centre; zoom unchanged (F9)', async ({ page }) => {
    await open(page);
    const k = await keyOf(page, BEANS);
    const k0 = await page.evaluate(() => (window as any).__map.cam.k);
    const b0 = (await page.locator(`${sel(k)} .map-pill`).boundingBox())!;
    await openPop(page, k);
    await pick(page, 'line');
    await page.waitForTimeout(300);
    const b1 = (await page.locator(`${sel(k)} .map-pill`).boundingBox())!;
    expect(b1.width).toBeGreaterThan(b0.width + 40);
    expect(Math.abs(b1.x - b0.x)).toBeLessThanOrEqual(2);
    expect(Math.abs(b1.y + b1.height / 2 - (b0.y + b0.height / 2))).toBeLessThanOrEqual(2);
    expect(await page.evaluate(() => (window as any).__map.cam.k)).toBe(k0);
  });

  test('w-auto: single-line re-measures on render, capped at the map width − 48 (F5a)', async ({ page }) => {
    await open(page);
    const k = await keyOf(page, MOWER);
    const { nat } = await natural(page, MOWER);
    // The authored w is 150; the render uses the natural one-line width.
    expect(await textW(page, k)).toBe(nat);
    expect(await lineCount(page, k)).toBe(1);
    expect(layoutEntry(await text(page), 'mower')).toEqual([`w: ${nat}`, 'w-auto: single-line']);
    // A narrow map: capped at its width − 48, and the caption wraps there.
    await page.setViewportSize({ width: 520, height: 800 });
    await page.evaluate(() => (window as any).__map.paint());
    const hostW = await page.evaluate(() => document.getElementById('mapHost')!.clientWidth);
    expect(await textW(page, k)).toBe(Math.floor(hostW - 48));
    expect(await lineCount(page, k)).toBeGreaterThan(1);
  });
});

test.describe('hold-to-fit P1: the undo toast (D5 pattern)', () => {
  test('stays about 8 s, pauses while hovered, ✕ dismisses', async ({ page }) => {
    test.setTimeout(60_000);
    await open(page);
    const k = await keyOf(page, BEANS);
    await openPop(page, k);
    await pick(page, 'fit-text');
    await expect(toast(page)).toHaveCount(1);
    await toast(page).hover();
    await page.waitForTimeout(9000);
    await expect(toast(page)).toHaveCount(1);
    await page.mouse.move(5, 5);
    await page.waitForTimeout(8600);
    await expect(toast(page)).toHaveCount(0);
    await openMenu(page, k);
    await pick(page, 'auto');
    await toast(page).locator('.map-toast-close').click();
    await expect(toast(page)).toHaveCount(0);
    // Dismissed is not undone.
    expect(await stored(page, k)).toEqual({ w: null, wAuto: null });
  });
});

/** The pill's bottom-right corner, panned into the viewport when a 1-line pill runs past it. */
async function cornerInView(page: Page, key: string): Promise<{ x: number; y: number }> {
  let pill = (await page.locator(`${sel(key)} .map-pill`).boundingBox())!;
  const vw = page.viewportSize()!.width;
  const over = pill.x + pill.width - (vw - 120);
  if (over > 0) {
    await page.evaluate((dx) => (window as any).__map.panBy(-dx, 0), over);
    await page.waitForTimeout(100);
    pill = (await page.locator(`${sel(key)} .map-pill`).boundingBox())!;
  }
  return { x: pill.x + pill.width - 2, y: pill.y + pill.height - 2 };
}

test.describe('0.2.43: corner click vs drag', () => {
  test('a click with < 4 px jitter opens nothing and writes nothing (0.2.44)', async ({ page }) => {
    await open(page);
    const k = await keyOf(page, GLOVES);
    await openPop(page, k);
    await pick(page, 'line');
    await page.keyboard.press('Escape');
    const before = await stored(page, k);
    const doc0 = await text(page);
    expect(before.wAuto).toBe('single-line');
    // Corner of the (now wide) pill; bring it into view through the camera first.
    const { x, y } = await cornerInView(page, k);
    await page.mouse.move(x, y);
    await page.mouse.down();
    await page.mouse.move(x + 2, y + 1);
    await page.mouse.move(x + 3, y);
    await page.mouse.up();
    await expect(page.locator('.map-width-pop')).toHaveCount(0);
    expect(await stored(page, k)).toEqual(before);
    expect(await text(page)).toBe(doc0);
  });

  test('a real drag on a 1-line pill keeps the 1-line flag (held) and is undoable', async ({ page }) => {
    await open(page);
    const k = await keyOf(page, BEANS);
    await openPop(page, k);
    await pick(page, 'line');
    await page.keyboard.press('Escape');
    const before = await stored(page, k);
    const { x, y } = await cornerInView(page, k);
    await page.mouse.move(x, y);
    await page.mouse.down();
    for (let i = 1; i <= 6; i++) await page.mouse.move(x - i * 10, y);
    await page.mouse.up();
    await page.waitForTimeout(200);
    const after = await stored(page, k);
    expect(after.wAuto).toBe('single-line-held');
    expect(after.w).not.toBe(before.w);
    expect(await page.evaluate(() => (window as any).__map.undoWidth())).toBeTruthy();
    expect(await stored(page, k)).toEqual(before);
  });
});

test.describe('0.2.44: width corner mouse gestures', () => {
  test('left click opens nothing; right-click opens the width menu; right-drag never resizes', async ({ page }) => {
    await open(page);
    const k = await keyOf(page, GLOVES);
    const pill = (await page.locator(`${sel(k)} .map-pill`).boundingBox())!;
    const x = pill.x + pill.width - 2;
    const y = pill.y + pill.height - 2;
    const before = await stored(page, k);
    await page.mouse.click(x, y);
    await page.waitForTimeout(150);
    await expect(page.locator('.map-width-pop')).toHaveCount(0);
    await page.mouse.move(x, y);
    await page.mouse.down({ button: 'right' });
    await page.mouse.move(x + 60, y, { steps: 6 });
    await page.mouse.up({ button: 'right' });
    expect(await stored(page, k)).toEqual(before);
    await page.keyboard.press('Escape');
    await page.mouse.click(x, y, { button: 'right' });
    await expect(page.locator('.map-width-pop')).toHaveCount(1);
    expect(await stored(page, k)).toEqual(before);
  });
});
