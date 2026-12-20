// @vitest-environment happy-dom
import { expect, it, vi } from 'vitest';
import { createMapView, nodeForFocusRef, parse, type OutlineNode } from '../src/index.js';

const CHAIN = [
  '- Bench <circuit>',
  '  - Source <p:out@e,gnd@e> <a:src1>',
  '    - Filter <p:in@w,out@e,gnd@s> <a:flt1>',
  '      - Load <p:in@w,gnd@s,sig@n> <a:load1>',
  '  - See <r:flt1.in> <r:net.pass> <r:flt1.in_>',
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

function byTitle(nodes: OutlineNode[], title: string): OutlineNode | null {
  for (const n of nodes) {
    if (n.title === title) return n;
    const hit = n.children?.length ? byTitle(n.children, title) : null;
    if (hit) return hit;
  }
  return null;
}

function mount() {
  document.body.innerHTML = '';
  let doc = parse(CHAIN, { sessionIds: true });
  const host = document.createElement('div');
  Object.defineProperty(host, 'clientWidth', { value: 900 });
  Object.defineProperty(host, 'clientHeight', { value: 600 });
  host.getBoundingClientRect = () =>
    ({ left: 0, top: 0, right: 900, bottom: 600, width: 900, height: 600, x: 0, y: 0, toJSON() { return {}; } }) as DOMRect;
  document.body.appendChild(host);
  const layout = { version: 1, nodes: {} as Record<string, unknown>, _source: 'auto-pack' };
  let focus = '';
  const seen: string[] = [];
  const mv = createMapView(host, {
    getDoc: () => doc,
    setDoc: (d) => { doc = d; },
    getLayout: () => layout as never,
    getFocusId: () => focus,
    setFocusId: (id) => { focus = id; },
    onFocusChange: (id) => { seen.push(id); },
    onChange: () => mv.paint(),
    gestures: { labelTextSelect: () => false },
  });
  mv.paint();
  return {
    host,
    mv,
    seen,
    doc: () => doc,
    focus: () => focus,
    filter: () => byTitle(doc.nodes, 'Filter')!,
    source: () => byTitle(doc.nodes, 'Source')!,
  };
}

it('resolves a pin anchor and a net onto the board that owns the pin', () => {
  const doc = parse(CHAIN, { sessionIds: true });
  const filter = byTitle(doc.nodes, 'Filter')!;
  const source = byTitle(doc.nodes, 'Source')!;
  expect(nodeForFocusRef(doc, filter.sessionKey!)).toBe(filter);
  expect(nodeForFocusRef(doc, 'flt1')).toBe(filter);
  expect(nodeForFocusRef(doc, 'flt1.in')).toBe(filter);
  expect(nodeForFocusRef(doc, 'flt1.in_')).toBe(filter);
  expect(nodeForFocusRef(doc, 'net.pass')).toBe(filter);
  expect(nodeForFocusRef(doc, 'net.feed')).toBe(source);
  expect(nodeForFocusRef(doc, 'net.missing')).toBeNull();
});

it('Show on map pans to a circuit board from its id, its pin, or its net, and keeps the zoom', async () => {
  const { mv, focus, filter, source } = mount();
  const k = mv.cam.k;
  mv.cam.x = -5000;
  mv.cam.y = -5000;
  mv.applyCam();
  const now = { t: 0 };
  vi.spyOn(performance, 'now').mockImplementation(() => now.t);
  expect(mv.setFocus(filter().sessionKey!)).toBe(filter().sessionKey);
  now.t = 1000;
  await new Promise((r) => requestAnimationFrame(r));
  expect(mv.cam.k).toBeCloseTo(k, 2);
  expect(mv.cam.x).toBeGreaterThan(-4000);
  expect(focus()).toBe(filter().sessionKey);

  mv.cam.x = -5000;
  mv.cam.y = -5000;
  expect(mv.setFocus('flt1')).toBe(filter().sessionKey);
  expect(mv.setFocus('flt1.in')).toBe(filter().sessionKey);
  expect(mv.setFocus('flt1.in_')).toBe(filter().sessionKey);
  expect(mv.setFocus('net.pass')).toBe(filter().sessionKey);
  expect(mv.setFocus('net.feed')).toBe(source().sessionKey);
  now.t = 2000;
  await new Promise((r) => requestAnimationFrame(r));
  expect(mv.cam.k).toBeCloseTo(k, 2);
  expect(mv.cam.x).toBeGreaterThan(-4000);
  expect(focus()).toBe(source().sessionKey);
  vi.restoreAllMocks();
});

it('a pin click focuses that board and does not pan', () => {
  const { host, mv, seen, focus, filter } = mount();
  mv.cam.x = -5000;
  mv.cam.y = -5000;
  const pin = host.querySelector<SVGGElement>('.map-pin[data-pin-anchor="flt1.in"]');
  expect(pin).toBeTruthy();
  pin!.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true }));
  expect(focus()).toBe(filter().sessionKey);
  expect(seen).toContain(filter().sessionKey);
  expect(mv.cam.x).toBe(-5000);
  expect(mv.cam.y).toBe(-5000);
});

it('a wire click focuses the board of that net’s first pin', () => {
  const { host, focus, filter } = mount();
  const wire = host.querySelector<SVGElement>('.map-pin-wire-hit[data-net="pass"]');
  expect(wire).toBeTruthy();
  wire!.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true }));
  expect(focus()).toBe(filter().sessionKey);
});

it('a hop to a pin anchor or a net is a live jump to that board', () => {
  const { host, mv, focus, filter } = mount();
  for (const id of ['flt1.in', 'net.pass', 'flt1.in_']) {
    const chip = host.querySelector<SVGGElement>(`.map-jump-hit[data-jump="${id}"]`);
    expect(chip, id).toBeTruthy();
    expect(chip!.classList.contains('is-broken'), id).toBe(false);
    expect(chip!.getAttribute('aria-disabled'), id).toBeNull();
  }
  mv.cam.x = -5000;
  const chip = host.querySelector<SVGGElement>('.map-jump-hit[data-jump="flt1.in"]')!;
  chip.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true }));
  expect(focus()).toBe(filter().sessionKey);
});
