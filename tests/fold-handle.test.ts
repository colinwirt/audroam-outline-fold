// @vitest-environment happy-dom
/**
 * The fold handle folds on one click and selects its node. The fold is
 * written before the selection moves, so a host that writes the editor text
 * back on a focus change writes the folded note.
 */
import { describe, expect, it, vi } from 'vitest';
import { createMapView, parse, serialize } from '../src/index.js';

const OPEN = '- Parent\n  - Child\n';

function mount(onFocus: (id: string) => void) {
  document.body.innerHTML = '';
  let editor = OPEN;
  let doc = parse(editor, { sessionIds: true });
  const host = document.createElement('div');
  Object.defineProperty(host, 'clientWidth', { value: 900 });
  Object.defineProperty(host, 'clientHeight', { value: 600 });
  host.getBoundingClientRect = () =>
    ({ left: 0, top: 0, right: 900, bottom: 600, width: 900, height: 600, x: 0, y: 0, toJSON() { return {}; } }) as DOMRect;
  document.body.appendChild(host);
  const layout = { version: 1, nodes: {} as Record<string, unknown>, _source: 'auto-pack' };
  const mv = createMapView(host, {
    getDoc: () => doc,
    setDoc: (d) => {
      doc = d;
      editor = serialize(d);
    },
    getLayout: () => layout as never,
    getFocusId: () => 'stay',
    setFocusId: (id) => {
      onFocus(id);
      // The editor reports its current text after the click that moved focus.
      const reported = editor;
      queueMicrotask(() => {
        doc = parse(reported, { sessionIds: true });
      });
    },
    onChange: () => mv.paint(),
  });
  mv.paint();
  return {
    host,
    read: () => doc,
    editor: () => editor,
    bindGestures: () => mv.bindGestures(),
  };
}

function handle(host: HTMLElement): Element {
  const hit = [...host.querySelectorAll('.map-node')]
    .find((n) => (n.textContent || '').includes('Parent'))
    ?.querySelector('.map-fold-hit');
  if (!hit) throw new Error('fold handle is not on the map');
  return hit;
}

function click(el: Element, detail = 0): void {
  el.dispatchEvent(new MouseEvent('click', { bubbles: true, button: 0, detail }));
}

function ptr(type: string, pointerType: string): PointerEvent {
  return new PointerEvent(type, {
    bubbles: true,
    button: 0,
    buttons: type === 'pointerup' ? 0 : 1,
    pointerId: 1,
    pointerType,
    clientX: 20,
    clientY: 20,
  });
}

describe('fold handle', () => {
  it('one click folds and selects, and the fold is in the text before the selection moves', async () => {
    const focused: { id: string; text: string }[] = [];
    let view: ReturnType<typeof mount>;
    view = mount((id) => focused.push({ id, text: view.editor() }));
    click(handle(view.host));
    await Promise.resolve();
    const folded = view.read();
    expect(folded.nodes[0]!.collapsed).toBe(true);
    expect(view.editor()).toBe('- Parent (+)\n  - Child\n');
    expect(focused).toHaveLength(1);
    expect(focused[0]!.id).toMatch(/^__sid-/);
    expect(focused[0]!.text).toBe('- Parent (+)\n  - Child\n');
    click(handle(view.host));
    await Promise.resolve();
    expect(view.read().nodes[0]!.collapsed).toBe(false);
    expect(view.editor()).toBe(OPEN);
  });

  it('a finger fold stays folded when the ghost mouse click arrives', async () => {
    const view = mount(() => {});
    view.bindGestures();
    const hit = handle(view.host);
    hit.dispatchEvent(ptr('pointerdown', 'touch'));
    hit.dispatchEvent(ptr('pointerup', 'touch'));
    expect(view.read().nodes[0]!.collapsed).toBe(true);
    const live = handle(view.host);
    live.dispatchEvent(ptr('pointerdown', 'mouse'));
    click(live, 1);
    await Promise.resolve();
    expect(view.read().nodes[0]!.collapsed).toBe(true);
    expect(view.editor()).toBe('- Parent (+)\n  - Child\n');
  });

  it('a finger fold stays folded when the ghost click arrives after a long layout', async () => {
    let t = 1000;
    const spy = vi.spyOn(performance, 'now').mockImplementation(() => t);
    const view = mount(() => { t += 7000; });
    view.bindGestures();
    const hit = handle(view.host);
    hit.dispatchEvent(ptr('pointerdown', 'touch'));
    hit.dispatchEvent(ptr('pointerup', 'touch'));
    expect(view.read().nodes[0]!.collapsed).toBe(true);
    const live = handle(view.host);
    live.dispatchEvent(ptr('pointerdown', 'mouse'));
    click(live, 1);
    await Promise.resolve();
    expect(view.read().nodes[0]!.collapsed).toBe(true);
    t += 900;
    const again = handle(view.host);
    again.dispatchEvent(ptr('pointerdown', 'mouse'));
    click(again, 1);
    await Promise.resolve();
    expect(view.read().nodes[0]!.collapsed).toBe(false);
    spy.mockRestore();
  });

  it('a pill click focuses and does not fold', async () => {
    const focused: string[] = [];
    const view = mount((id) => focused.push(id));
    const pill = [...view.host.querySelectorAll('.map-node')]
      .find((n) => (n.textContent || '').includes('Parent'))
      ?.querySelector('.map-pill');
    if (!pill) throw new Error('pill is not on the map');
    click(pill);
    await Promise.resolve();
    expect(view.read().nodes[0]!.collapsed).toBe(false);
    expect(view.editor()).toBe(OPEN);
    expect(focused).toHaveLength(1);
    expect(focused[0]).toMatch(/^__sid-/);
  });
});
