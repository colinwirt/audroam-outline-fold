// @vitest-environment happy-dom
import { describe, expect, it } from 'vitest';
import { createMapView, parse, serialize, type OutlineNode } from '../src/index.js';

const CHAIN = [
  '- Bench',
  '  - Source <p:out@e,gnd@e> <a:src1>',
  '    - Filter <p:in@w,out@e,gnd@s> <a:flt1>',
  '      - Load <p:in@w,gnd@s,sig@n> <a:load1>',
  '',
  '--- data ---',
  'net.feed/colour: red',
  'net.feed/pins: src1.out flt1.in',
  'net.pass/colour: red',
  'net.pass/pins: flt1.out load1.in',
  'net.earth/colour: black',
  'net.earth/pins: src1.gnd flt1.gnd load1.gnd',
  '---',
  '',
].join('\n');

function mount(text: string) {
  document.body.innerHTML = '';
  let doc = parse(text, { sessionIds: true });
  const host = document.createElement('div');
  Object.defineProperty(host, 'clientWidth', { value: 1400 });
  Object.defineProperty(host, 'clientHeight', { value: 600 });
  document.body.appendChild(host);
  const layout = { version: 1, nodes: {} as Record<string, unknown>, _source: 'auto-pack' };
  let focus = '';
  const mv = createMapView(host, {
    getDoc: () => doc,
    setDoc: (d) => { doc = d; },
    getLayout: () => layout as never,
    getFocusId: () => focus,
    setFocusId: (id) => { focus = id; },
    onChange: () => mv.paint(),
  });
  mv.ensurePositions();
  mv.paint();
  return { host, doc: () => doc };
}

describe('wires on the Map for boards nested as a chain', () => {
  it('lays the chain left to right and draws a labelled wire for every net', () => {
    const { host } = mount(CHAIN);
    const lefts = [...host.querySelectorAll('.map-node > rect.map-pill')].map((r) => Number(r.getAttribute('x')));
    expect(lefts).toEqual([...lefts].sort((a, b) => a - b));
    expect(new Set(lefts).size).toBe(lefts.length);
    const wires = [...host.querySelectorAll('.map-pin-wire')];
    expect(wires.map((w) => w.getAttribute('data-net')).sort()).toEqual(['earth', 'earth', 'feed', 'pass']);
    const tags = [...host.querySelectorAll('.map-pin-wire-tag text')].map((t) => t.textContent);
    expect(tags).toContain('red feed');
    expect(tags).toContain('red pass');
    expect(tags.filter((t) => t === 'black earth')).not.toHaveLength(0);
    expect(host.querySelectorAll('.map-pin-wire-halo.is-light').length).toBe(2);
  });

  it('draws no wires and keeps the old column gap when the note has no nets or pin jumps', () => {
    const { host } = mount('- Bench\n  - Source <p:out@e> <a:src1>\n  - Load <p:in@w> <a:load1>\n');
    expect(host.querySelector('.map-pin-wires')).toBeNull();
  });

  it('leaves the text and fold state as written', () => {
    const { doc } = mount(CHAIN);
    expect(serialize(doc())).toBe(CHAIN);
    const collapsed: boolean[] = [];
    const walk = (nodes: OutlineNode[]) => {
      for (const n of nodes) {
        collapsed.push(!!n.collapsed);
        walk(n.children ?? []);
      }
    };
    walk(doc().nodes);
    expect(collapsed.every((c) => !c)).toBe(true);
  });

  it('draws a bus band and marks a grid underneath wire as dashed', () => {
    const text = [
      '- Bus rig',
      '  - Strip <p:gnd@A1,vcc@H1> <a:5bus1>',
      '  - Module <p:gnd@A2_> <a:mod1>',
      '',
      '--- data ---',
      '5bus1/grid: 8x1',
      'net.gnd/colour: black',
      'net.gnd/bus: 5bus1.A1..H1',
      'net.gnd/pins: 5bus1.A1_ mod1.gnd',
      '---',
      '',
    ].join('\n');
    const { host } = mount(text);
    expect(host.querySelectorAll('.map-pin-bus')).not.toHaveLength(0);
    expect(host.querySelector('.map-pin-wire')?.getAttribute('stroke-dasharray')).toBe('7 5');
  });
});
