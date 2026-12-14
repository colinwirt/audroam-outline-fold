// @vitest-environment happy-dom
import { beforeAll, describe, expect, it } from 'vitest';
import { EditorState } from '@codemirror/state';
import { createOutlineDoc } from '../src/outlineDoc.js';
import { mountTextEditor } from '../src/editor/textEditor.js';
import { indexLineKeys } from '../src/editor/lineKeys.js';
import { netLineKey } from '../src/netEdits.js';

beforeAll(() => {
  const orig = document.dispatchEvent.bind(document);
  document.dispatchEvent = (e: Event) => { if (e.type === 'selectionchange') return true; return orig(e); };
});

const NOTE = [
  '- Board',
  '',
  '--- data ---',
  'net.b/colour: yellow',
  'net.other/pins: a.b',
  'net.b/pins: sb.out',
  '---',
  '',
].join('\n');

describe('line keys', () => {
  it('a net field line is keyed net.<name>', () => {
    expect(netLineKey('net.b/colour: yellow')).toBe('net.b');
    expect(netLineKey('net.b.c/pins: x')).toBe('net.b.c');
    expect(netLineKey('- Board')).toBeNull();
  });

  it('the index keeps the first line of a net and ignores the rest', () => {
    const doc = EditorState.create({ doc: NOTE }).doc;
    const keys = indexLineKeys(doc);
    const b = keys.get('net.b')!;
    expect(doc.sliceString(b.from, b.to)).toBe('net.b/colour: yellow');
    expect(doc.sliceString(keys.get('net.other')!.from, keys.get('net.other')!.to)).toBe('net.other/pins: a.b');
    expect(keys.has('net.b/pins: sb.out')).toBe(false);
  });

  it('focusBlock opens the data pill and revealKey selects that first line', () => {
    const doc = createOutlineDoc({ text: NOTE, debounceMs: 60_000 });
    const host = document.createElement('div');
    document.body.appendChild(host);
    const editor = mountTextEditor(host, doc);
    expect(editor.focusBlock('data')).toBe(true);
    expect(editor.revealKey('net.b')).toBe(true);
    const sel = editor.selection();
    expect(doc.getText().slice(sel.from, sel.to)).toBe('net.b/colour: yellow');
    const pill = host.querySelector<HTMLButtonElement>('.of-trailer-pill[data-block^="data"]');
    expect(pill?.getAttribute('aria-expanded')).toBe('true');
    expect(editor.revealKey('net.missing')).toBe(false);
    expect(editor.focusBlock('nope')).toBe(false);
    editor.destroy();
  });
});
