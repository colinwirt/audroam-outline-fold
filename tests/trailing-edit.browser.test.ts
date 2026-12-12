import { afterEach, describe, expect, it } from 'vitest';
import type { Page } from '@playwright/test';
import { openEditor, type EditorPage } from './helpers/editorPage.js';
import { trailingPillsNote } from './fixtures/trailing-pills-note.js';
import { parse } from '../src/parse.js';
import { readDataFields } from '../src/dataBlock.js';

const note = trailingPillsNote(6);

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
const savedText = (page: Page) => page.evaluate(() => (window as any).__doc.serialise().then((r: { text: string }) => r.text) as Promise<string>);
const blockOf = (text: string, name: string) => {
  const from = text.indexOf(`--- ${name} ---`);
  const end = text.indexOf('\n---', from + 4);
  return text.slice(from, end + 4);
};
const fenceLines = (text: string) => text.split('\n').filter((l) => l.trim() === '---').length;

async function caretAtEndOf(page: Page, line: string) {
  await page.locator('.cm-line', { hasText: line }).click();
  await page.keyboard.press('End');
}

describe('editing open plain trailing blocks (real editor, invented note)', () => {
  it('a net edited in the data block after layout reaches the document and the save, and the data reader sees it', async () => {
    const page = await open();
    await pill(page, 'Data').click();
    await caretAtEndOf(page, 'net.5v/pins');
    await page.keyboard.type(' reg.v_out');
    await page.keyboard.press('Enter');
    await page.keyboard.type('net.tx/colour: green');
    const text = await editorText(page);
    expect(text).toContain('net.5v/pins: sup.v_out reg.v_in reg.v_out');
    expect(text).toContain('net.tx/colour: green');
    const saved = await savedText(page);
    expect(saved).toContain('net.5v/pins: sup.v_out reg.v_in reg.v_out');
    const fields = readDataFields(parse(saved));
    expect(fields.get('net.5v')?.pins).toBe('sup.v_out reg.v_in reg.v_out');
    expect(fields.get('net.tx')?.colour).toBe('green');
    expect(await expanded(page)).toEqual({ Payloads: 'false', Keyring: 'false', Layout: 'false', Data: 'true' });
  }, 60_000);

  it('a layout edit is kept by the save, and an invalid layout line does not break the save', async () => {
    const page = await open();
    await pill(page, 'Layout').click();
    await caretAtEndOf(page, 'w: 240');
    await page.keyboard.press('Backspace');
    await page.keyboard.type('9');
    expect(await editorText(page)).toContain('w: 249');
    await page.keyboard.press('Enter');
    await page.keyboard.type('zz');
    await page.keyboard.press('Enter');
    await page.keyboard.type('nosuch:');
    const typed = await editorText(page);
    expect(typed).toContain('nosuch:');
    const saved = await savedText(page);
    expect(saved).toContain('w: 249');
    expect(saved).toContain('--- data ---');
    expect(saved).toContain('net.gnd/pins: sup.gnd reg.gnd_in reg.gnd_out');
    expect(() => parse(saved)).not.toThrow();
  }, 60_000);

  it('open payloads and keyring blocks still refuse edits', async () => {
    const page = await open();
    await pill(page, 'Payloads').click();
    await pill(page, 'Keyring').click();
    const before = await editorText(page);
    await caretAtEndOf(page, 'kid: k1');
    await page.keyboard.type('zz');
    await page.keyboard.press('Backspace');
    await caretAtEndOf(page, 'kdf:');
    await page.keyboard.type('zz');
    await page.keyboard.press('Delete');
    expect(await editorText(page)).toBe(before);
  }, 60_000);

  it('headers and closing fences of an open plain block cannot be edited or deleted', async () => {
    const page = await open();
    await pill(page, 'Data').click();
    await pill(page, 'Layout').click();
    const before = await editorText(page);
    await caretAtEndOf(page, '--- data ---');
    await page.keyboard.type('x');
    await page.keyboard.press('Backspace');
    await page.keyboard.press('Delete');
    await page.locator('.cm-line', { hasText: '--- data ---' }).click();
    await page.keyboard.press('Home');
    await page.keyboard.press('Delete');
    // Backspace at the start of the first content line joins it to the header.
    await page.locator('.cm-line', { hasText: 'net.5v/colour' }).click();
    await page.keyboard.press('Home');
    await page.keyboard.press('Backspace');
    // Backspace at the start of the closing fence joins it to the last content line.
    await caretAtEndOf(page, 'net.gnd/pins');
    await page.keyboard.press('ArrowDown');
    await page.keyboard.press('Home');
    await page.keyboard.press('Backspace');
    await page.keyboard.press('Shift+End');
    await page.keyboard.press('Backspace');
    expect(await editorText(page)).toBe(before);
  }, 60_000);

  it('typing a fence or header line inside an open plain block is refused, so the blocks stay as they are', async () => {
    const page = await open();
    await pill(page, 'Layout').click();
    await pill(page, 'Data').click();
    await caretAtEndOf(page, 'w: 280');
    await page.keyboard.press('Enter');
    const before = await editorText(page);
    for (const typed of ['---', '--- data ---', '--- ']) {
      await page.keyboard.type(typed);
      const now = await editorText(page);
      const headers = (x: string) => x.split('\n').filter((l) => l.trim().startsWith('---') && l.trim() !== '---');
      expect(headers(now)).toEqual(headers(before));
      expect(fenceLines(now)).toBe(fenceLines(before));
      expect(await page.locator('.of-trailer-pill').count()).toBe(4);
      for (let i = 0; i < typed.length + 1; i++) await page.keyboard.press('Backspace');
    }
    await caretAtEndOf(page, 'net.gnd/pins');
    await page.keyboard.press('Enter');
    await page.keyboard.type('--- keyring ---');
    expect((await editorText(page)).split('--- keyring ---')).toHaveLength(2);
    expect(await page.locator('.of-trailer-pill').count()).toBe(4);
    expect(await expanded(page)).toEqual({ Payloads: 'false', Keyring: 'false', Layout: 'true', Data: 'true' });
  }, 60_000);

  it('a change from the outline into an open data block cannot delete across the blocks between', async () => {
    const page = await open();
    await pill(page, 'Data').click();
    const before = await editorText(page);
    await page.evaluate(() => {
      const view = (window as any).__editor.view;
      const text = view.state.doc.toString() as string;
      view.dispatch({ changes: { from: text.indexOf('Spare parts'), to: text.indexOf('net.5v/pins'), insert: '' } });
    });
    const after = await editorText(page);
    expect(after).toContain(blockOf(before, 'payloads'));
    expect(after).toContain(blockOf(before, 'keyring'));
    expect(after).toContain(blockOf(before, 'layout'));
    expect(after).toContain('--- data ---');
  }, 60_000);

  it('typing in a data block keeps the other pills open or closed as they were', async () => {
    const page = await open();
    await pill(page, 'Data').click();
    await pill(page, 'Keyring').click();
    await caretAtEndOf(page, 'net.gnd/pins');
    await page.keyboard.type(' reg.gnd_out');
    expect(await editorText(page)).toContain('reg.gnd_in reg.gnd_out reg.gnd_out');
    expect(await expanded(page)).toEqual({ Payloads: 'false', Keyring: 'true', Layout: 'false', Data: 'true' });
  }, 60_000);
});
