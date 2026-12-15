// @vitest-environment happy-dom
import { describe, expect, it } from 'vitest';
import { EditorView } from '@codemirror/view';
import { Transaction } from '@codemirror/state';
import { createOutlineDoc } from '../src/outlineDoc.js';
import { mountTextEditor } from '../src/editor/textEditor.js';
import { offsetInTrailingBlock } from '../src/editor/index.js';

const NOTE = [
  '- Supply <id:sup>',
  '- Load <id:ld>',
  '',
  '--- data ---',
  'net.v5/colour: red',
  'net.v5/pins: sup.out ld.in',
  '---',
  '',
].join('\n');

const tick = () => new Promise((r) => setTimeout(r, 40));
const frames = () => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));

function view(): EditorView {
  return EditorView.findFromDOM(document.querySelector('.of-text-editor .cm-editor') as HTMLElement);
}
function caretText(): string {
  const v = view();
  return v.state.doc.lineAt(v.state.selection.main.head).text;
}

describe('follow leaves a caret in the data block during a host rewrite', () => {
  it('a width write does not pull the caret onto the focused node, and a focus change still does', async () => {
    document.body.innerHTML = '';
    const doc = createOutlineDoc({ text: NOTE, wipeOnPagehide: false, autoLockMs: 60_000, debounceMs: 60_000 });
    const host = document.createElement('div');
    document.body.append(host);
    mountTextEditor(host, doc, { followInText: () => true });
    await tick();
    const sup = doc.root().nodes[0]!.sessionKey!;
    const load = doc.root().nodes[1]!.sessionKey!;
    doc.focusLink.set(sup, 'map');
    await tick();
    expect(caretText()).toContain('Supply');
    const v = view();
    const dataAt = v.state.doc.toString().indexOf('--- data ---');
    v.dispatch({ selection: { anchor: dataAt } });
    await tick();
    expect(caretText()).toContain('data');
    const extra = '\n--- layout ---\nw: 40\n---\n';
    v.dispatch({ changes: { from: v.state.doc.length, insert: extra }, annotations: Transaction.remote.of(true) });
    await frames();
    expect(caretText()).toContain('data');
    doc.focusLink.set(load, 'map');
    await tick();
    expect(caretText()).toContain('Load');
  });
});

describe('offsetInTrailingBlock', () => {
  const text = '- Supply\n\n--- data ---\nnet.v5/colour: red\n---\n';

  it('is false on an outline line and true from the data fence on', () => {
    expect(offsetInTrailingBlock(text, 0)).toBe(false);
    expect(offsetInTrailingBlock(text, text.indexOf('Supply'))).toBe(false);
    expect(offsetInTrailingBlock(text, text.indexOf('--- data ---'))).toBe(true);
    expect(offsetInTrailingBlock(text, text.indexOf('net.v5'))).toBe(true);
  });
});
