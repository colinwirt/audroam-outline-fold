import { build } from 'esbuild';
import { chromium, type Browser, type Page } from '@playwright/test';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '../..');

const ENTRY = `
import { mountTextEditor } from './src/editor/textEditor.ts';
import { createOutlineDoc } from './src/outlineDoc.ts';
window.__mount = (text) => {
  const el = document.getElementById('app');
  el.textContent = '';
  const doc = createOutlineDoc({ text, debounceMs: 60_000 });
  const editor = mountTextEditor(el, doc);
  window.__doc = doc;
  window.__editor = editor;
};
window.__serialise = (text) => createOutlineDoc({ text, debounceMs: 60_000 }).serialise().then((r) => r.text);
`;

let bundle: Promise<string> | null = null;

/** The real text editor on an outline doc handle, bundled from src for the page. */
function editorBundle(): Promise<string> {
  bundle ??= build({
    stdin: { contents: ENTRY, resolveDir: ROOT, loader: 'ts', sourcefile: 'editor-page.ts' },
    bundle: true,
    format: 'iife',
    write: false,
    logLevel: 'silent',
  }).then((r) => r.outputFiles[0]!.text);
  return bundle;
}

export interface EditorPage {
  browser: Browser;
  page: Page;
  close(): Promise<void>;
}

/** Opens `text` in the real editor in headless Chromium. CHROME_PATH picks a browser binary. */
export async function openEditor(text: string, viewport = { width: 900, height: 700 }): Promise<EditorPage> {
  const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH || undefined, args: ['--no-sandbox'] });
  const page = await browser.newPage({ viewport });
  await page.setContent('<!doctype html><body style="margin:0;background:#12161b"><div id="app" style="width:860px;margin:12px"></div></body>');
  await page.addScriptTag({ content: await editorBundle() });
  await page.evaluate((t) => (window as any).__mount(t), text);
  await page.waitForSelector('.cm-content');
  return { browser, page, close: () => browser.close() };
}
