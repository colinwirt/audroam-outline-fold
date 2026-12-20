// @vitest-environment happy-dom
import { describe, expect, it } from 'vitest';
import { createMapView, createOutlineDoc, mergeKeeping, parse, serialize } from '../src/index.js';

const timers = { set: () => 0, clear: () => {} };

function mount(text: string) {
  const note = createOutlineDoc({ text, timers, wipeOnPagehide: false });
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
      const cur = note.getText();
      const norm = serialize(parse(cur, { sessionIds: true }));
      const merged = mergeKeeping(cur, norm, serialize(d));
      if (merged !== cur) note.setText(merged, { source: 'map', reason: 'text' });
    },
    getLayout: () => layout as never,
    getFocusId: () => '',
    setFocusId: () => {},
    onChange: () => mv.paint(),
    ...note.mapOptions(),
  });
  mv.paint();
  return { note, mv, host };
}

function centre(el: Element): { label: string; x: number; y: number } {
  const pill = el.querySelector('.map-pill')!;
  const shift = /translate\(\s*([-\d.]+)(?:[\s,]+)([-\d.]+)\s*\)/.exec(el.getAttribute('transform') || '');
  const dx = shift ? Number(shift[1]) : 0;
  const dy = shift ? Number(shift[2]) : 0;
  return {
    label: el.querySelector('title')?.textContent || '',
    x: Number(pill.getAttribute('x')) + Number(pill.getAttribute('width')) / 2 + dx,
    y: Number(pill.getAttribute('y')) + Number(pill.getAttribute('height')) / 2 + dy,
  };
}

const tree = [
  '- Notes <id:n>',
  '  - one <id:one>',
  '    - deep',
  '- Bench <circuit> <id:b>',
  '  - Power <p:v@e> <id:p>',
  '    - cap',
  '  - Load <p:in@w> <id:l>',
  '',
  '--- data ---',
  'net.a/colour: red',
  'net.a/pins: p.v l.in',
  '---',
  '',
].join('\n');

describe('a fold of a branch with no boards', () => {
  it('keeps the wire element and restores the same places', () => {
    const fresh = mount(tree);
    const before = [...fresh.host.querySelectorAll('.map-node')].map(centre);
    fresh.host.remove();

    const { note, mv, host } = mount(tree);
    const wire = host.querySelector('.map-pin-wire');
    expect(wire).toBeTruthy();
    const d = wire!.getAttribute('d');
    const notes = note.root().nodes.find((n) => n.writtenId === 'n')!;
    expect(mv.fold(notes.sessionKey)).toBe(true);
    expect(host.textContent || '').not.toContain('deep');
    expect(host.querySelector('.map-pin-wire')).toBe(wire);
    expect(wire!.getAttribute('d')).toBe(d);
    expect(mv.unfold(notes.sessionKey)).toBe(true);
    expect(host.querySelector('.map-pin-wire')).toBe(wire);
    expect(wire!.getAttribute('d')).toBe(d);
    const after = [...host.querySelectorAll('.map-node')].map(centre);
    expect(after.map((p) => p.label).sort()).toEqual(before.map((p) => p.label).sort());
    for (const item of before) {
      const hit = after.find((p) => p.label === item.label)!;
      expect(hit.x).toBeCloseTo(item.x, 0);
      expect(hit.y).toBeCloseTo(item.y, 0);
    }
  });

  it('still redraws when the folded node is a board', () => {
    const { note, mv, host } = mount(tree);
    const wire = host.querySelector('.map-pin-wire');
    const power = note.root().nodes.find((n) => n.writtenId === 'b')!.children!.find((n) => n.writtenId === 'p')!;
    expect(mv.fold(power.sessionKey)).toBe(true);
    expect(host.querySelector('.map-pin-wire')).not.toBe(wire);
  });
});
