import { afterEach, describe, expect, it } from 'vitest';
import type { Page } from '@playwright/test';
import { openEditor, type EditorPage } from './helpers/editorPage.js';
import { trailingPillsNote } from './fixtures/trailing-pills-note.js';

const note = trailingPillsNote();
const SEAL_MARK = 'BEGIN OUTLINE-FOLD SEAL';

let current: EditorPage | null = null;
afterEach(async () => { await current?.close(); current = null; });

async function open(text = note.text): Promise<Page> {
  current = await openEditor(text);
  return current.page;
}

const pill = (page: Page, label: string) => page.locator('.of-trailer-pill', { hasText: label });
const expanded = async (page: Page) =>
  Object.fromEntries(await page.locator('.of-trailer-pill').evaluateAll((els) => els.map((e) => [e.textContent!.replace(/[^A-Za-z]/g, ''), e.getAttribute('aria-expanded')])));
const editorText = (page: Page) => page.evaluate(() => (window as any).__editor.view.state.doc.toString() as string);
const visibleText = (page: Page) => page.locator('.cm-content').innerText();

describe('trailing block pills (real editor, invented note)', () => {
  it('opens a named block through the editor handle', async () => {
    const page = await open();
    const opened = await page.evaluate(() => (window as any).__editor.openBlock('data'));
    expect(opened).toBe(true);
    expect(await expanded(page)).toEqual({ Payloads: 'false', Keyring: 'false', Layout: 'false', Data: 'true' });
  }, 60_000);

  it('shows one closed pill per block and none of the block text', async () => {
    const page = await open();
    expect(await page.locator('.of-trailer-pill').allInnerTexts()).toEqual(['▸\nPayloads', '▸\nKeyring', '▸\nLayout', '▸\nData']);
    const text = await visibleText(page);
    expect(text).toContain('Bench rig');
    expect(text).not.toContain(SEAL_MARK);
    expect(text).not.toContain('--- keyring ---');
    expect(text).not.toContain('net.5v');
  }, 60_000);

  it('opening one pill expands only that block', async () => {
    const page = await open();
    await pill(page, 'Keyring').click();
    expect(await expanded(page)).toEqual({ Payloads: 'false', Keyring: 'true', Layout: 'false', Data: 'false' });
    const text = await visibleText(page);
    expect(text).toContain('--- keyring ---');
    expect(text).toContain('kdf:');
    expect(text).not.toContain(SEAL_MARK);
    expect(text).not.toContain('--- layout ---');
    expect(text).not.toContain('net.5v');
  }, 60_000);

  it('blocks open and close independently of each other', async () => {
    const page = await open();
    await pill(page, 'Data').click();
    await pill(page, 'Keyring').click();
    expect(await expanded(page)).toEqual({ Payloads: 'false', Keyring: 'true', Layout: 'false', Data: 'true' });
    await pill(page, 'Keyring').click();
    expect(await expanded(page)).toEqual({ Payloads: 'false', Keyring: 'false', Layout: 'false', Data: 'true' });
    const text = await visibleText(page);
    expect(text).toContain('net.5v/pins');
    expect(text).not.toContain('--- keyring ---');
  }, 60_000);

  it('opening the long sealed payload leaves the other blocks closed', async () => {
    const page = await open();
    const closedHeight = await page.evaluate(() => document.querySelector('.cm-content')!.getBoundingClientRect().height);
    await pill(page, 'Payloads').click();
    expect(await page.locator('.cm-content').innerText()).toContain(SEAL_MARK);
    const openHeight = await page.evaluate(() => document.querySelector('.cm-content')!.getBoundingClientRect().height);
    expect(openHeight).toBeGreaterThan(closedHeight * 10);
    await pill(page, 'Payloads').click();
    const again = await page.evaluate(() => document.querySelector('.cm-content')!.getBoundingClientRect().height);
    expect(again).toBeCloseTo(closedHeight, 0);
  }, 60_000);

  it('a pill stays where it is when it, or a pill below it, is toggled', async () => {
    const page = await open();
    const top = async (label: string) => (await pill(page, label).boundingBox())!.y;
    const before = { payloads: await top('Payloads'), keyring: await top('Keyring') };
    await pill(page, 'Keyring').click();
    expect(await top('Keyring')).toBe(before.keyring);
    await pill(page, 'Layout').click();
    expect(await top('Keyring')).toBe(before.keyring);
    expect(await top('Payloads')).toBe(before.payloads);
  }, 60_000);

  it('editing the outline keeps every trailing block byte for byte, and open pills stay open', async () => {
    const page = await open();
    await pill(page, 'Data').click();
    await page.locator('.cm-line', { hasText: 'Spare parts' }).click();
    await page.keyboard.press('End');
    await page.keyboard.type(' (new)');
    const text = await editorText(page);
    expect(text).toContain('Spare parts (new)');
    expect(text.slice(text.indexOf('--- payloads ---'))).toBe(note.trailer + '\n');
    expect(await expanded(page)).toEqual({ Payloads: 'false', Keyring: 'false', Layout: 'false', Data: 'true' });
  }, 60_000);

  it('a save after an edit writes the same trailing blocks as a save of the untouched note', async () => {
    const page = await open();
    const baseline: string = await page.evaluate((t) => (window as any).__serialise(t), note.text);
    await pill(page, 'Keyring').click();
    await page.locator('.cm-line', { hasText: 'Spare parts' }).click();
    await page.keyboard.press('End');
    await page.keyboard.type(' (new)');
    const saved: string = await page.evaluate(() => (window as any).__doc.serialise().then((r: { text: string }) => r.text));
    expect(saved).toContain('Spare parts (new)');
    const tail = (s: string) => s.slice(s.indexOf('--- payloads ---'));
    expect(tail(saved)).toBe(tail(baseline));
    for (const line of note.blocks[0]!.split('\n').slice(5, -2)) expect(saved).toContain(line.trim());
    expect(await expanded(page)).toEqual({ Payloads: 'false', Keyring: 'true', Layout: 'false', Data: 'false' });
  }, 60_000);

  it('an open block stays read-only', async () => {
    const page = await open();
    await pill(page, 'Keyring').click();
    const before = await editorText(page);
    await page.locator('.cm-line', { hasText: 'kdf:' }).click();
    await page.keyboard.press('End');
    await page.keyboard.type('zzz');
    await page.keyboard.press('Backspace');
    expect(await editorText(page)).toBe(before);
  }, 60_000);

  it('closing a block with the caret inside moves the caret to its pill, not into another block', async () => {
    const page = await open();
    await pill(page, 'Layout').click();
    await page.locator('.cm-line', { hasText: 'fontSize' }).click();
    await pill(page, 'Layout').click();
    const head = await page.evaluate(() => (window as any).__editor.view.state.selection.main.head as number);
    const text = await editorText(page);
    expect(text.slice(head, head + 14)).toBe('--- layout ---');
  }, 60_000);
});
