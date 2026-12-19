import { build } from 'esbuild';
import { chromium, type Browser, type Page } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '../..');

const ENTRY = `
import { createMapView } from './src/mapView.ts';
import { createOutlineDoc } from './src/outlineDoc.ts';
import { mountTextEditor } from './src/editor/textEditor.ts';
import { toHtml, attachOutlineTree, parse, serialize, mergeKeeping } from './src/index.ts';

let doc, map, editor, outline;
window.__saved = [];

window.__mount = (text) => {
  doc = createOutlineDoc({ text, debounceMs: 60_000 });
  let layout = { version: 1, nodes: {}, _source: 'auto-pack' };
  let focus = '';
  map = createMapView(document.getElementById('map'), {
    getDoc: () => doc.root(),
    setDoc: (d) => {
      const cur = doc.getText();
      const next = serialize(d);
      const merged = mergeKeeping(cur, serialize(parse(cur, { sessionIds: true })), next);
      if (merged !== cur) doc.setText(merged, { source: 'map', reason: 'text' });
    },
    getLayout: () => layout,
    getFocusId: () => focus,
    setFocusId: (id) => { focus = id || ''; },
    onChange: () => map.paint(),
  });
  map.ensurePositions();
  map.bindGestures();
  map.paint();
  const pane = document.getElementById('text');
  editor = mountTextEditor(pane, doc);
  editor.show(true);
  const host = document.getElementById('outline');
  const paint = () => { host.innerHTML = toHtml(doc.root(), { noteUri: '/notes/{id}' }); };
  paint();
  outline = attachOutlineTree(host, { getDoc: () => doc.root(), setDoc: () => {}, render: paint });
  window.__repaint = () => { paint(); map.paint(); };
  window.__doc = doc;
};
window.__text = () => doc.getText();
window.__setText = (t) => { doc.setText(t, { source: 'text', reason: 'text' }); window.__repaint(); };
window.__save = async () => { const r = await doc.serialise(); window.__saved.push(r.text); return r.text; };
`;

let bundle: Promise<string> | null = null;
function pageBundle(): Promise<string> {
  bundle ??= build({
    stdin: { contents: ENTRY, resolveDir: ROOT, loader: 'ts', sourcefile: 'moved-page.ts' },
    bundle: true,
    format: 'iife',
    write: false,
    logLevel: 'silent',
  }).then((r) => r.outputFiles[0]!.text);
  return bundle;
}

export interface MovedPage {
  browser: Browser;
  page: Page;
  errors: string[];
  close(): Promise<void>;
}

/** Outline, Text and Map on one outline doc, in headless Chromium. */
export async function openMovedPage(text: string): Promise<MovedPage> {
  const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH || undefined, args: ['--no-sandbox'] });
  const page = await browser.newPage({ viewport: { width: 1800, height: 900 } });
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  const css = readFileSync(resolve(ROOT, 'src/outline-fold.css'), 'utf8');
  await page.route('http://moved.test/**', (r) => r.fulfill({ contentType: 'text/html', body: '<!doctype html><title>moved</title>' }));
  await page.goto('http://moved.test/');
  await page.setContent(`<!doctype html><html><head><style>${css}
    html,body{margin:0;height:100%;background:#0a1f28;color:#e7ecf1}
    #wrap{display:flex;height:100vh}
    #outline{width:420px;overflow:auto}
    #text{width:420px;overflow:auto;background:#12161b}
    #map{position:relative;flex:1;min-width:0;height:100%}
  </style></head><body><div id="wrap"><div id="outline"></div><div id="text"></div><div id="map"></div></div></body></html>`);
  await page.addScriptTag({ content: await pageBundle() });
  await page.evaluate((t) => (window as any).__mount(t), text);
  await page.waitForSelector('svg.map-svg');
  await page.waitForSelector('#text .cm-content');
  return { browser, page, errors, close: () => browser.close() };
}
