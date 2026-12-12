// @vitest-environment happy-dom
/**
 * Tab and Shift-Tab inside an unlocked sealed zone keep the caret and the selection,
 * and a Map follow that re-asserts the focused row does not pull them back.
 */
import { describe, it, expect, beforeAll, afterAll, beforeEach } from 'vitest';
import { createHash } from 'node:crypto';
import { EditorView } from '@codemirror/view';
import {
  parse, serialize, createKey, sealBranch, clearKeys, setSealCipher, createOutlineDoc, createMapView, wireFocus,
  type OutlineNode,
} from '../src/index.js';
import { mountTextEditor } from '../src/editor/textEditor.js';
import { setArgon2Provider, installDefaultArgon2Provider } from '../src/sealedBranch.js';

const PASS = 'correct horse battery staple';
const CTX = { noteId: 'n1', ownerId: 'o1' };
const SRC = [
  '- Root <id:r>',
  '  - Vault <id:v>',
  '    - alpha <id:a1>',
  '      - beta <id:a2>',
  '        - gamma <id:a3>',
  '          - delta <id:a4>',
  '    - one <id:b1>',
  '    - two <id:b2>',
  '    - three <id:b3>',
  '  - Public <id:s>',
  '',
].join('\n');

beforeAll(() => setArgon2Provider(async (pw, salt) => new Uint8Array(createHash('sha256').update(pw).update(salt).digest()) as Uint8Array<ArrayBuffer>));
afterAll(() => installDefaultArgon2Provider());
beforeEach(() => { clearKeys(); setSealCipher('a256gcm'); });

const tick = (ms = 40) => new Promise((r) => setTimeout(r, ms));
function find(nodes: OutlineNode[] | undefined, id: string): OutlineNode | undefined {
  for (const n of nodes ?? []) { if (n.writtenId === id) return n; const h = find(n.children, id); if (h) return h; }
  return undefined;
}

async function open() {
  const seed = parse(SRC);
  const key = await createKey(seed, PASS, { kid: 'k1' });
  await sealBranch(seed, find(seed.nodes, 'v')!, key.kid, CTX);
  const text = serialize(seed);
  clearKeys();
  document.body.innerHTML = '';
  const doc = createOutlineDoc({ text, ctx: () => CTX, wipeOnPagehide: false, autoLockMs: 60_000, debounceMs: 60_000 });
  const mapHost = document.createElement('div');
  Object.defineProperty(mapHost, 'clientWidth', { value: 1200, configurable: true });
  Object.defineProperty(mapHost, 'clientHeight', { value: 800, configurable: true });
  const edHost = document.createElement('div');
  document.body.append(mapHost, edHost);
  const layout = { version: 1, nodes: {} as Record<string, unknown>, _source: 'auto-pack' };
  const state = { focus: '' };
  const w = wireFocus(doc.focusLink);
  mountTextEditor(edHost, doc, { followInText: () => true });
  const mv = createMapView(mapHost, {
    ...doc.mapOptions(),
    getDoc: () => doc.root(),
    setDoc: () => {},
    getLayout: () => layout,
    getFocusId: () => state.focus,
    setFocusId: (id: string) => { state.focus = id; },
    onFocusChange: (id: string) => w.onMapFocus(id),
    onChange: () => mv.paint(),
  });
  w.attachMap(mv);
  mv.paint();
  const region = doc.sessions.regionFor('v');
  await doc.sessions.open(region, PASS);
  await tick(80);
  const zoneEl = document.querySelector('.of-secure-zone-editor .cm-editor') as HTMLElement;
  const zone = EditorView.findFromDOM(zoneEl)!;
  return { doc, zone, mv, w, region };
}



function press(zone: EditorView, shift = false): void {
  zone.contentDOM.dispatchEvent(new KeyboardEvent('keydown', { key: 'Tab', shiftKey: shift, bubbles: true, cancelable: true }));
}

/**
 * happy-dom cannot focus a nested editor without CodeMirror re-reading its fake selection,
 * so the zone reports focus only while the follow runs.
 */
function whileFocused(zone: EditorView, run: () => void): void {
  Object.defineProperty(zone, 'hasFocus', { configurable: true, get: () => true });
  try { run(); } finally { Object.defineProperty(zone, 'hasFocus', { configurable: true, get: () => false }); }
}

function select(zone: EditorView, fromText: string, toText: string): void {
  const t = zone.state.doc.toString();
  zone.dispatch({ selection: { anchor: t.indexOf(fromText), head: t.indexOf(toText) + toText.length } });
}

/** Titles of the lines the selection touches, in order. */
function selectedTitles(zone: EditorView): string[] {
  const { from, to } = zone.state.selection.main;
  const out: string[] = [];
  for (let n = zone.state.doc.lineAt(from).number; n <= zone.state.doc.lineAt(to).number; n++) {
    out.push(zone.state.doc.line(n).text.replace(/^\s*- /, '').replace(/ <id:[^>]+>$/, ''));
  }
  return out;
}

const depthOf = (zone: EditorView, title: string): number => {
  const line = zone.state.doc.toString().split('\n').find((l) => l.includes(`- ${title} `))!;
  return /^ */.exec(line)![0].length / 2;
};

describe('Tab in an unlocked sealed zone', () => {
  it('keeps a three-line selection while indenting three times, then outdenting', async () => {
    const { zone } = await open();
    select(zone, '  - one', '- three <id:b3>');
    const start = ['one', 'two', 'three'];
    for (let i = 1; i <= 3; i++) {
      press(zone);
      await tick(20);
      expect(selectedTitles(zone)).toEqual(start);
      expect(start.map((t) => depthOf(zone, t))).toEqual([1 + i, 1 + i, 1 + i]);
      expect(zone.state.selection.main.head).toBe(zone.state.doc.length);
    }
    for (let i = 2; i >= 0; i--) {
      press(zone, true);
      await tick(20);
      expect(selectedTitles(zone)).toEqual(start);
      expect(start.map((t) => depthOf(zone, t))).toEqual([1 + i, 1 + i, 1 + i]);
      expect(zone.state.selection.main.head).toBe(zone.state.doc.length);
    }
  });

  it('keeps the caret inside the word after Tab and after Shift-Tab', async () => {
    const { zone } = await open();
    zone.dispatch({ selection: { anchor: zone.state.doc.toString().indexOf('two <id:b2>') + 2 } });
    press(zone);
    await tick(20);
    let head = zone.state.selection.main.head;
    expect(zone.state.doc.sliceString(head - 2, head + 2)).toBe('two ');
    expect(depthOf(zone, 'two')).toBe(2);
    press(zone, true);
    await tick(20);
    head = zone.state.selection.main.head;
    expect(zone.state.doc.sliceString(head - 2, head + 2)).toBe('two ');
    expect(depthOf(zone, 'two')).toBe(1);
  });

  describe('a Map follow right after the edit', () => {
    async function tabThenFollow(follow: (doc: Awaited<ReturnType<typeof open>>['doc'], region: string) => void, focused: boolean) {
      const { zone, doc, region } = await open();
      doc.focusLink.set(region + ':v', 'map');
      await tick(60);
      select(zone, '  - one', '- three <id:b3>');
      press(zone);
      await tick(20);
      const kept = zone.state.selection.main;
      const run = () => follow(doc, region);
      if (focused) whileFocused(zone, run); else run();
      await tick(60);
      return { zone, kept };
    }

    it('re-asserting the focused root does not collapse the selection', async () => {
      const { zone, kept } = await tabThenFollow((doc) => doc.focusLink.again(), true);
      expect(zone.state.selection.main.anchor).toBe(kept.anchor);
      expect(zone.state.selection.main.head).toBe(kept.head);
    });

    it('focusing another row does not move the selection', async () => {
      const { zone, kept } = await tabThenFollow((doc, region) => doc.focusLink.set(region + ':a2', 'map'), true);
      expect(zone.state.selection.main.anchor).toBe(kept.anchor);
      expect(zone.state.selection.main.head).toBe(kept.head);
    });

    it('a click on the Map, which takes focus out of the zone, still follows', async () => {
      const { zone } = await tabThenFollow((doc) => doc.focusLink.again(), false);
      const { head, empty } = zone.state.selection.main;
      expect(empty).toBe(true);
      expect(head).toBe(0);
    });
  });
});
