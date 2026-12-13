import { afterEach, describe, expect, it } from 'vitest';
import type { Page } from '@playwright/test';
import { openMap, type MapPage } from './helpers/mapPage.js';

const NOTE = [
  '- Garden <id:gw>',
  '  - Seed trays <id:st> (+)',
  '    - Tomatoes <id:tom>',
  '      - Cherry',
  '  - Compost <id:cp>',
  '    - Green bin <id:gb>',
  '      - Grounds',
  '  - Spare',
  '- Bench <id:bn>',
  '  - Meter <id:mt> (+)',
  '    - Probes',
  '',
].join('\n');

let current: MapPage | null = null;
afterEach(async () => {
  if (current) expect(current.errors).toEqual([]);
  await current?.close();
  current = null;
});

async function open(): Promise<Page> {
  current = await openMap(NOTE, { text: true });
  await current.page.evaluate(() => (window as any).__map.bindKeyboard());
  return current.page;
}

const text = (page: Page) => page.evaluate(() => (window as any).__text() as string);
const lineOf = async (page: Page, caption: string) => (await text(page)).split('\n').find((l) => l.includes(caption)) ?? '';
const folded = async (page: Page, caption: string) => /\(\+\)\s*$/.test(await lineOf(page, caption));

async function select(page: Page, caption: string) {
  const box = await page.locator('.map-node', { hasText: caption }).first().locator('rect').first().boundingBox();
  await page.mouse.click(box!.x + 10, box!.y + box!.height / 2);
  await page.waitForTimeout(120);
}

async function key(page: Page, k: string) {
  await page.keyboard.press(k);
  await page.waitForTimeout(120);
}

async function focusMapOnly(page: Page) {
  await page.evaluate(() => (document.querySelector('#map svg.map-svg')?.parentElement ?? document.getElementById('map'))!.focus());
}

async function clickEmpty(page: Page) {
  const box = await page.locator('#map').boundingBox();
  await page.mouse.click(box!.x + box!.width - 30, box!.y + box!.height - 30);
  await page.waitForTimeout(120);
}

async function handle(page: Page, caption: string) {
  const box = await page.locator('.map-node', { hasText: caption }).first().locator('.map-fold-hit').boundingBox();
  await page.mouse.click(box!.x + box!.width / 2, box!.y + box!.height / 2);
  await page.waitForTimeout(120);
}

async function toolbar(page: Page, label: string) {
  await page.locator('.of-map-levels button', { hasText: label }).first().click();
  await page.waitForTimeout(120);
}

describe('every fold action writes (+) into the note, both ways', () => {
  it('key 0 with nothing selected folds the whole map; key * opens it', async () => {
    const page = await open();
    await focusMapOnly(page);
    await key(page, '0');
    expect(await folded(page, 'Garden')).toBe(true);
    await key(page, '*');
    expect(await folded(page, 'Garden')).toBe(false);
    expect(await folded(page, 'Seed trays')).toBe(false);
  });

  it('key 1 with nothing selected writes the level; key * removes it', async () => {
    const page = await open();
    await focusMapOnly(page);
    await key(page, '*');
    expect(await folded(page, 'Meter')).toBe(false);
    await key(page, '1');
    expect(await folded(page, 'Compost')).toBe(true);
    expect(await folded(page, 'Garden')).toBe(false);
  });

  it('toolbar Levels 1 and All', async () => {
    const page = await open();
    await toolbar(page, 'All');
    expect(await folded(page, 'Seed trays')).toBe(false);
    await toolbar(page, '1');
    expect(await folded(page, 'Seed trays')).toBe(true);
    expect(await folded(page, 'Garden')).toBe(false);
  });

  it('keys 2, 1 and 3 on a selected parent', async () => {
    const page = await open();
    await select(page, 'Garden');
    await key(page, '2');
    expect(await folded(page, 'Green bin')).toBe(true);
    expect(await folded(page, 'Seed trays')).toBe(false);
    await key(page, '1');
    expect(await folded(page, 'Compost')).toBe(true);
    expect(await folded(page, 'Meter')).toBe(true);
    await key(page, '3');
    expect(await folded(page, 'Compost')).toBe(false);
    expect(await folded(page, 'Green bin')).toBe(false);
    expect(await folded(page, 'Tomatoes')).toBe(false);
  });

  it('a level key on a selected leaf acts on its parent', async () => {
    const page = await open();
    await select(page, 'Spare');
    await key(page, '0');
    expect(await folded(page, 'Garden')).toBe(true);
    expect(await folded(page, 'Bench')).toBe(false);
  });

  it('the fold handle adds and removes (+)', async () => {
    const page = await open();
    await handle(page, 'Compost');
    expect(await folded(page, 'Compost')).toBe(true);
    await handle(page, 'Compost');
    expect(await folded(page, 'Compost')).toBe(false);
  });

  it('Enter on a selected node adds and removes (+)', async () => {
    const page = await open();
    await select(page, 'Seed trays');
    await key(page, 'Enter');
    expect(await folded(page, 'Seed trays')).toBe(false);
    await key(page, 'Enter');
    expect(await folded(page, 'Seed trays')).toBe(true);
  });

  it('a level menu pick writes the fold', async () => {
    const page = await open();
    await page.evaluate(() => (window as any).__map.applyFoldLevel('gw', 0));
    expect(await folded(page, 'Garden')).toBe(true);
    await page.evaluate(() => (window as any).__map.applyFoldLevel('gw', '*'));
    expect(await folded(page, 'Garden')).toBe(false);
    expect(await folded(page, 'Seed trays')).toBe(false);
  });

  it('map.fold, map.unfold and map.foldTo', async () => {
    const page = await open();
    expect(await page.evaluate(() => (window as any).__map.fold('cp'))).toBe(true);
    expect(await folded(page, 'Compost')).toBe(true);
    expect(await page.evaluate(() => (window as any).__map.fold('cp'))).toBe(false);
    expect(await page.evaluate(() => (window as any).__map.unfold(['cp', 'st']))).toBe(true);
    expect(await folded(page, 'Compost')).toBe(false);
    expect(await folded(page, 'Seed trays')).toBe(false);
    await page.evaluate(() => (window as any).__map.foldTo(0, 'mt'));
    expect(await folded(page, 'Meter')).toBe(true);
    await page.evaluate(() => (window as any).__map.foldTo('*'));
    expect(await folded(page, 'Meter')).toBe(false);
  });
});

describe('fold survives an edit', () => {
  it('All, then a text edit and a re-render, keeps every node open', async () => {
    const page = await open();
    await toolbar(page, 'All');
    await page.evaluate(() => {
      const h = (window as any).__docHandle;
      h.setText(h.getText().replace('- Spare', '- Spare parts'), { source: 'text' });
      (window as any).__map.paint();
    });
    await page.waitForTimeout(150);
    expect(await folded(page, 'Seed trays')).toBe(false);
    expect(await folded(page, 'Meter')).toBe(false);
    expect(await page.locator('.map-node', { hasText: 'Cherry' }).count()).toBe(1);
  });

  it('key 0, then an edit, keeps the map folded', async () => {
    const page = await open();
    await focusMapOnly(page);
    await key(page, '0');
    await page.evaluate(() => {
      const h = (window as any).__docHandle;
      h.setText(h.getText().replace('- Spare', '- Spare parts'), { source: 'text' });
      (window as any).__map.paint();
    });
    await page.waitForTimeout(150);
    expect(await folded(page, 'Garden')).toBe(true);
    expect(await page.locator('.map-node', { hasText: 'Compost' }).count()).toBe(0);
  });
});

describe('one selection', () => {
  it('survives a fold re-render: 2 then 1 then 3 stay on the selected node', async () => {
    const page = await open();
    await select(page, 'Compost');
    await key(page, '0');
    expect(await folded(page, 'Compost')).toBe(true);
    await key(page, '2');
    expect(await folded(page, 'Compost')).toBe(false);
    expect(await folded(page, 'Garden')).toBe(false);
    await key(page, '1');
    expect(await folded(page, 'Green bin')).toBe(true);
    expect(await folded(page, 'Garden')).toBe(false);
    expect(await folded(page, 'Meter')).toBe(true);
    expect(await page.locator('.map-node.is-focused', { hasText: 'Compost' }).count()).toBe(1);
  });

  it('an empty click clears it, so the next key is the whole map', async () => {
    const page = await open();
    await select(page, 'Compost');
    expect(await page.locator('.map-node.is-focused').count()).toBe(1);
    await clickEmpty(page);
    expect(await page.locator('.map-node.is-focused').count()).toBe(0);
    await key(page, '0');
    expect(await folded(page, 'Garden')).toBe(true);
    expect(await folded(page, 'Bench')).toBe(true);
  });

  it('a fold handle selects its node, so the next key acts on it', async () => {
    const page = await open();
    await select(page, 'Bench');
    await handle(page, 'Compost');
    expect(await folded(page, 'Compost')).toBe(true);
    expect(await page.locator('.map-node.is-focused', { hasText: 'Compost' }).count()).toBe(1);
    await key(page, '*');
    expect(await folded(page, 'Compost')).toBe(false);
    expect(await folded(page, 'Meter')).toBe(true);
  });

  it('a toolbar press keeps the selection', async () => {
    const page = await open();
    await select(page, 'Compost');
    await toolbar(page, 'All');
    expect(await page.locator('.map-node.is-focused', { hasText: 'Compost' }).count()).toBe(1);
  });
});
