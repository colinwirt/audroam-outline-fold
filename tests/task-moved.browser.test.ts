import { afterEach, describe, expect, it } from 'vitest';
import { openMovedPage, type MovedPage } from './helpers/movedPage.js';
import { parse, serialize } from '../src/index.js';
import { taskMovedNote } from './fixtures/task-moved-note.js';

let current: MovedPage | null = null;
afterEach(async () => { await current?.close(); current = null; });

async function open(text = taskMovedNote()): Promise<MovedPage> {
  current = await openMovedPage(text);
  return current;
}

const colour = (loc: ReturnType<MovedPage['page']['locator']>) => loc.evaluate((el) => getComputedStyle(el).color);

describe('[>] moved tasks in Outline, Text and Map (invented note)', () => {
  it('Outline: muted rows, arrow glyph, moved pill and progress badge', async () => {
    const { page } = await open();
    const moved = page.locator('#outline .of-task-moved-row');
    await expect.poll(() => moved.count()).toBe(2);
    expect(await moved.nth(0).locator('.of-task-moved svg').getAttribute('aria-label')).toBe('task moved');
    expect(await moved.nth(0).locator('.of-task').getAttribute('aria-checked')).toBe('false');
    const muted = await colour(moved.nth(0).locator('.of-title'));
    const plain = await colour(page.locator('#outline .of-title', { hasText: 'Order seedlings' }));
    expect(muted).not.toBe(plain);
    const pill = moved.nth(1).locator('.of-moved-link');
    expect(await pill.innerText()).toBe('#40944');
    expect(await pill.getAttribute('href')).toBe('/notes/40944');
    expect(await page.locator('#outline .of-task-progress').allInnerTexts()).toEqual(['4/7 · 2 moved', '1/2']);
    expect(current!.errors).toEqual([]);
  }, 60_000);

  it('Text: arrow marks, muted moved lines and progress badge on the parent line', async () => {
    const { page } = await open(taskMovedNote(true));
    const glyphs = await page.locator('#text .of-zone-task').allInnerTexts();
    expect(glyphs).toContain('↗');
    expect(glyphs).toContain('↗ 40944');
    expect(await page.locator('#text .of-zone-task-moved').first().getAttribute('aria-checked')).toBeNull();
    const movedLines = page.locator('#text .of-cm-task-moved');
    expect(await movedLines.count()).toBe(2);
    const badges = await page.locator('#text .cm-line', { has: page.locator('.of-task-progress') }).allInnerTexts();
    expect(badges.map((b) => b.replace(/\s+/g, ' ').trim())).toEqual(['- Garden plan4/7 · 2 moved', '- Shed list1/2']);
    expect(current!.errors).toEqual([]);
  }, 60_000);

  it('Map: task-moved pills, arrow glyph, #N pill and progress badge inside the parent pill', async () => {
    const { page } = await open();
    expect(await page.locator('#map g.map-node.task-moved').count()).toBe(2);
    const movedPill = page.locator('#map g.map-node.task-moved', { hasText: 'Lay the path' });
    expect(await movedPill.locator('.map-moved-link text.map-note-link').textContent().then((t) => t!.trim())).toBe('#40944');
    expect(await movedPill.locator('.map-task-mark').getAttribute('d')).toContain('L3 -3');
    const labelFill = await movedPill.locator('.map-label').first().evaluate((el) => getComputedStyle(el).fill);
    const openFill = await page.locator('#map g.map-node', { hasText: 'Water the herbs' }).locator('.map-label').first().evaluate((el) => getComputedStyle(el).fill);
    expect(labelFill).not.toBe(openFill);
    const badges = await page.locator('#map .map-task-progress').allTextContents();
    expect(badges).toEqual(['4/7 · 2 moved', '1/2']);
    const fits = await page.locator('#map .map-task-progress').evaluateAll((els) => els.map((el) => {
      const b = (el as SVGGraphicsElement).getBoundingClientRect();
      const p = el.closest('g.map-node')!.querySelector('rect.map-pill')!.getBoundingClientRect();
      return b.right <= p.right && b.left >= p.left;
    }));
    expect(fits).toEqual([true, true]);
    const chipFits = await movedPill.locator('.map-moved-link').evaluate((el) => {
      const b = el.getBoundingClientRect();
      const p = el.closest('g.map-node')!.querySelector('rect.map-pill')!.getBoundingClientRect();
      return b.right <= p.right;
    });
    expect(chipFits).toBe(true);
    expect(current!.errors).toEqual([]);
  }, 60_000);

  it('edit and save keep [>], [>N] and turn an Audroam note URL into [>N]', async () => {
    const { page } = await open();
    const edited = taskMovedNote().replace('[ ] Water the herbs', '[>https://b.audroam.com/view/pnid/777] Water the herbs') + '- [>https://example.com/t/9] Read seed guide\n';
    await page.evaluate((t) => (window as any).__setText(t), edited);
    await expect.poll(() => page.locator('#outline .of-task-moved-row').count()).toBe(4);
    const stored = await page.evaluate(() => (window as any).__save() as Promise<string>);
    const saved = serialize(parse(stored));
    expect(saved).toContain('- [>] Buy compost');
    expect(saved).toContain('- [>40944] Lay the path');
    expect(saved).toContain('- [>777] Water the herbs');
    expect(saved).toContain('- [>https://example.com/t/9] Read seed guide');
    expect(await page.locator('#outline .of-task-progress').first().innerText()).toBe('5/7 · 3 moved');
    expect(current!.errors).toEqual([]);
  }, 60_000);
});
