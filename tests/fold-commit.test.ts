// @vitest-environment happy-dom
/**
 * A fold is a change to node.collapsed. The map hands the new tree to setDoc and the
 * writer puts the (+) marker in the note. A fresh parse of that text has the same fold.
 */
import { describe, expect, it } from 'vitest';
import { createMapView, createOutlineDoc, mergeKeeping, parse, serialize } from '../src/index.js';

const timers = { set: () => 0, clear: () => {} };

function mount(text: string) {
  const note = createOutlineDoc({ text, timers, wipeOnPagehide: false });
  const sources: string[] = [];
  note.on('change', (e) => sources.push(e.source));
  const focused: string[] = [];
  let setDocs = 0;
  document.body.innerHTML = '';
  const host = document.createElement('div');
  Object.defineProperty(host, 'clientWidth', { value: 900 });
  Object.defineProperty(host, 'clientHeight', { value: 600 });
  host.getBoundingClientRect = () =>
    ({ left: 0, top: 0, right: 900, bottom: 600, width: 900, height: 600, x: 0, y: 0, toJSON() { return {}; } }) as DOMRect;
  document.body.appendChild(host);
  const layout = { version: 1, nodes: {} as Record<string, unknown>, _source: 'auto-pack' };
  const mv = createMapView(host, {
    getDoc: () => note.root(),
    setDoc: (d) => {
      setDocs += 1;
      const cur = note.getText();
      const norm = serialize(parse(cur, { sessionIds: true }));
      const merged = mergeKeeping(cur, norm, serialize(d));
      if (merged !== cur) note.setText(merged, { source: 'map', reason: 'text' });
    },
    getLayout: () => layout as never,
    getFocusId: () => 'stay',
    setFocusId: (id) => { focused.push(id); },
    onChange: () => mv.paint(),
    ...note.mapOptions(),
  });
  mv.paint();
  return { note, mv, host, sources, focused, setDocs: () => setDocs };
}

describe('fold is a model write', () => {
  it('writes (+) on an id-less line, and a fresh parse stays folded', () => {
    const { note, mv, sources } = mount('- SQL demo\n  - step\n- Kept <id:5>\n  - child\n');
    const key = note.root().nodes[0]!.sessionKey;
    expect(mv.fold(key)).toBe(true);
    expect(note.getText()).toBe('- SQL demo (+)\n  - step\n- Kept <id:5>\n  - child\n');
    expect(sources).toEqual(['map']);
    expect(note.root().nodes[0]!.collapsed).toBe(true);
    expect(note.root().nodes[1]!.collapsed).toBe(false);
    expect(note.root().nodes[1]!.writtenId).toBe('5');
    const again = parse(note.getText());
    expect(again.nodes[0]!.collapsed).toBe(true);
    expect(again.nodes[1]!.collapsed).toBe(false);
    expect(mv.unfold(key)).toBe(true);
    expect(note.getText()).toBe('- SQL demo\n  - step\n- Kept <id:5>\n  - child\n');
  });

  it('does not fold a leaf', () => {
    const { note, mv, setDocs } = mount('- Parent\n  - Child\n');
    const child = note.root().nodes[0]!.children![0]!;
    expect(mv.fold(child.sessionKey)).toBe(false);
    expect(setDocs()).toBe(0);
    expect(note.getText()).toBe('- Parent\n  - Child\n');
  });

  it('writes a level into the text, both ways', () => {
    const { note, mv } = mount('- A\n  - B\n    - C\n');
    const root = note.root().nodes[0]!.sessionKey;
    mv.setWholeMapLevel(1);
    expect(note.getText()).toBe('- A\n  - B (+)\n    - C\n');
    mv.foldTo(0, root);
    expect(note.getText()).toBe('- A (+)\n  - B (+)\n    - C\n');
    mv.foldTo('*', root);
    expect(note.getText()).toBe('- A\n  - B\n    - C\n');
  });

  it('a handle click writes through setDoc and selects the node', async () => {
    const { note, host, focused, setDocs } = mount('- Parent\n  - Child\n');
    const hit = () => [...host.querySelectorAll('.map-node')]
      .find((n) => (n.textContent || '').includes('Parent'))
      ?.querySelector('.map-fold-hit');
    expect(hit()).toBeTruthy();
    hit()!.dispatchEvent(new MouseEvent('click', { bubbles: true, button: 0 }));
    await Promise.resolve();
    expect(setDocs()).toBe(1);
    expect(focused).toEqual([note.root().nodes[0]!.sessionKey]);
    expect(note.getText()).toBe('- Parent (+)\n  - Child\n');
    hit()!.dispatchEvent(new MouseEvent('click', { bubbles: true, button: 0 }));
    await Promise.resolve();
    expect(setDocs()).toBe(2);
    expect(note.getText()).toBe('- Parent\n  - Child\n');
  });
});
