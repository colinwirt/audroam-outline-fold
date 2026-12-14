import { build } from 'esbuild';
import { chromium, type Browser, type Page } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '../..');

const ENTRY = `
import { createMapView, mountMapControls } from './src/mapView.ts';
import { createOutlineDoc } from './src/outlineDoc.ts';
import { mountTextEditor } from './src/editor/textEditor.ts';
import { parse, serialize, mergeKeeping } from './src/index.ts';

let doc, map, editor, layout;
window.__changes = [];

window.__mount = (text, opts = {}) => {
  doc = createOutlineDoc({ text, debounceMs: 60_000 });
  layout = { version: 1, nodes: {}, _source: 'auto-pack' };
  let focus = '';
  const host = document.getElementById('map');
  map = createMapView(host, {
    getDoc: () => doc.root(),
    setDoc: (d) => {
      const cur = doc.getText();
      const next = serialize(d);
      const norm = serialize(parse(cur, { sessionIds: true }));
      const merged = mergeKeeping(cur, norm, next);
      window.__changes.push(merged);
      if (merged !== cur) doc.setText(merged, { source: 'map', reason: 'text' });
    },
    getLayout: () => layout,
    getFocusId: () => focus,
    setFocusId: (id) => { focus = id || ''; },
    onChange: () => map.paint(),
    onEditData: (name) => {
      editor.show(true);
      const pane = document.getElementById('text');
      if (pane && pane.clientWidth === 0) pane.style.width = '420px';
      editor.focusBlock('data');
      editor.revealKey('net.' + name);
    },
  });
  map.ensurePositions();
  map.bindGestures();
  map.paint();
  const controls = document.getElementById('map-controls');
  controls.textContent = '';
  mountMapControls(map, controls, { levels: true });
  const pane = document.getElementById('text');
  pane.textContent = '';
  editor = mountTextEditor(pane, doc);
  editor.show(!!opts.text);
  window.__map = map;
  window.__docHandle = doc;
  window.__editor = editor;
};

window.__text = () => doc.getText();
window.__showText = (on) => editor.show(on);
window.__undo = () => map.undoMapEdit();
window.__redo = () => map.redoMapEdit();
`;

let bundle: Promise<string> | null = null;

function mapBundle(): Promise<string> {
  bundle ??= build({
    stdin: { contents: ENTRY, resolveDir: ROOT, loader: 'ts', sourcefile: 'map-page.ts' },
    bundle: true,
    format: 'iife',
    write: false,
    logLevel: 'silent',
  }).then((r) => r.outputFiles[0]!.text);
  return bundle;
}

export interface MapPage {
  browser: Browser;
  page: Page;
  errors: string[];
  close(): Promise<void>;
}

/** The real Map, its controls and the text editor on one outline doc, in headless Chromium. */
export async function openMap(text: string, o: { text?: boolean; width?: number; height?: number; light?: boolean; touch?: boolean } = {}): Promise<MapPage> {
  const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH || undefined, args: ['--no-sandbox'] });
  const page = await browser.newPage({ hasTouch: o.touch ?? false, viewport: { width: o.width ?? 1400, height: o.height ?? 900 } });
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  const css = readFileSync(resolve(ROOT, 'src/outline-fold.css'), 'utf8');
  await page.route('http://map.test/**', (r) => r.fulfill({ contentType: 'text/html', body: '<!doctype html><title>map</title>' }));
  await page.goto('http://map.test/');
  await page.setContent(`<!doctype html><html><head><style>${css}
    html,body{margin:0;height:100%;background:#0a1f28}
    #wrap{display:flex;height:100vh}
    #map{position:relative;flex:1;min-width:0;height:100%}
    #text{width:${o.text ? 420 : 0}px;overflow:auto;background:#12161b;color:#e7ecf1}
    #map-controls{position:absolute;top:8px;right:8px;z-index:5;pointer-events:none}
    #map-controls .of-map-controls{pointer-events:auto}
  </style></head><body class="${o.light ? 'of-theme-light' : ''}"><div id="wrap"><div id="map"></div><div id="text"></div></div><div id="map-controls"></div></body></html>`);
  await page.addScriptTag({ content: await mapBundle() });
  await page.evaluate(([t, opts]) => (window as any).__mount(t, opts), [text, { text: !!o.text }] as const);
  await page.waitForSelector('svg.map-svg');
  if (o.light) await page.evaluate(() => { document.getElementById('map')!.classList.add('of-theme-light'); (window as any).__map.paint(); });
  return { browser, page, errors, close: () => browser.close() };
}
