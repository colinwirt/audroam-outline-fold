// @vitest-environment happy-dom
import { describe, expect, it } from 'vitest';
import { createMapView, parse, serialize, type OutlineNode } from '../src/index.js';

const CHAIN = [
  '- Bench <circuit>',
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

const SUPPLY_BUS = [
  '- Rig <circuit>',
  '  - 12V <p:12v,gnd> <a:12sup1>',
  '    - Constant Current / Constant Voltage 5.00V 0.100A <p:v_in@w,gnd_in@w,v_out,gnd_out> <a:sup2>',
  '      - 5V Bus <p:gnd1,gnd_in,5v_in,v1,-,-,-,-,gnd2,-,-,v2,-,-,-,-,gnd3,gnd4,v4,v3,pt1,pt2,pt3,pt4> <a:5bus1>',
  '        - Regulator <p:v_in@w,gnd_in@w,v_out@e,gnd_out@e> <a:reg1>',
  '          - 3V3 Bus <p:gnd_in@s,v3_in@s,gnd1..4@n,v1..5@n,p1..4@n> <a:3bus1>',
  '            - Uart <p:gnd,cts,vcc,tx,rx,dtr> <a:uart1>',
  '            - Radio <p:v@n,rx@n,tx@n,gnd@n,io0@w,io2@w> <a:radio1>',
  '        - Level <a:lvl1> <p:hv4@w,hv3@w,hgnd@w,hv@w,hv2@w,hv1@w,lv_aux,lv4,lv3,lgnd,lv,lv2,lv1>',
  '',
  '--- data ---',
  '5bus1/grid: 8x4',
  'net.5v/colour: red',
  'net.5v/pins: reg1.v_in 5bus1.v4',
  'net.5v/exit: 5bus1.v4 up',
  'net.gnd/colour: brown',
  'net.gnd/pins: reg1.gnd_out 3bus1.gnd_in',
  'net.gnd2/colour: black',
  'net.gnd2/pins: reg1.gnd_in 5bus1.gnd3',
  'net.gnd2/route: bottom',
  'net.gnd2/exit: 5bus1.gnd3 left',
  'net.v3/colour: orange',
  'net.v3/pins: 3bus1.v3_in reg1.v_out',
  'net.gnd4/colour: black',
  'net.gnd4/pins: sup2.gnd_out 5bus1.gnd_in',
  'net.gnd4/route: bottom',
  'net.gnd4/exit: 5bus1.gnd_in up',
  'net.12v/colour: yellow',
  'net.12v/pins: 12sup1.12v sup2.v_in',
  'net.gnd5/colour: black',
  'net.gnd5/pins: 12sup1.gnd sup2.gnd_in',
  'net.n1/colour: green',
  'net.n1/pins: lvl1.hv1 5bus1.pt2',
  'net.n1/route: bottom',
  'net.n2/colour: yellow',
  'net.n2/pins: 5bus1.pt1 lvl1.hv2',
  'net.n2/exit: 5bus1.pt1 down',
  'net.hv/colour: red',
  'net.hv/pins: 5bus1.v3 lvl1.hv',
  'net.hv/exit: 5bus1.v3 right',
  'net.rail/colour: orange',
  'net.rail/pins: radio1.v 3bus1.v1 3bus1.v2 3bus1.v3 3bus1.v4 3bus1.v5',
  'net.rx/colour: green',
  'net.rx/pins: radio1.rx uart1.tx',
  'net.rx/route: bottom',
  'net.tx/colour: yellow',
  'net.tx/pins: radio1.tx uart1.rx',
  'net.tx/exit: uart1.rx right',
  'net.5v3/colour: red',
  'net.5v3/pins: sup2.v_out 5bus1.5v_in',
  '---',
  '',
].join('\n');

function captionHits(host: HTMLElement, net: string) {
  const d = host.querySelector('.map-pin-wire[data-net="' + net + '"]')?.getAttribute('d') ?? '';
  const n = (d.match(/-?\d+(?:\.\d+)?/g) ?? []).map(Number);
  const pts: { x: number; y: number }[] = [];
  for (let i = 0; i + 1 < n.length; i += 2) pts.push({ x: n[i]!, y: n[i + 1]! });
  const hits: string[] = [];
  for (const g of host.querySelectorAll<SVGGElement>('.map-pin-ports')) {
    const pill = g.closest('.map-node')?.querySelector('rect.map-pill');
    if (!pill) continue;
    const box = JSON.parse(g.getAttribute('data-ports') ?? '{}') as { b: number[] };
    const rx = Number(pill.getAttribute('x'));
    const ry = Number(pill.getAttribute('y'));
    const rw = Number(pill.getAttribute('width'));
    const top = box.b[1]!;
    const band = { x: rx + 6, y: ry + 2, w: rw - 12, h: top - ry - 18 };
    if (band.h <= 4) continue;
    for (let i = 1; i < pts.length; i++) {
      const a = pts[i - 1]!;
      const b = pts[i]!;
      const x0 = Math.min(a.x, b.x);
      const x1 = Math.max(a.x, b.x);
      const y0 = Math.min(a.y, b.y);
      const y1 = Math.max(a.y, b.y);
      if (x1 >= band.x && x0 <= band.x + band.w && y1 >= band.y && y0 <= band.y + band.h) {
        hits.push(JSON.stringify({ band, a, b }));
      }
    }
  }
  return { d, hits };
}

describe('a wire into a pin under a caption stays out of the title', () => {
  it('no wire crosses a caption on the way out of a pin', () => {
    const { host } = mount(SUPPLY_BUS);
    const nets = [...new Set([...host.querySelectorAll('.map-pin-wire')].map((w) => w.getAttribute('data-net')))];
    const portX = new Set<number>();
    for (const g of host.querySelectorAll('.map-pin-ports')) {
      const ports = JSON.parse(g.getAttribute('data-ports') ?? '{}') as { p?: { x: number; s: string }[] };
      for (const p of ports.p ?? []) if (p.s === 'n') portX.add(Math.round(p.x));
    }
    const outlet = (hit: string) => {
      const seg = JSON.parse(hit) as { a: { x: number; y: number }; b: { x: number; y: number } };
      return Math.abs(seg.a.x - seg.b.x) < 1 && portX.has(Math.round(seg.a.x));
    };
    const crossed = nets.flatMap((net) => captionHits(host, net!).hits.filter((h) => !outlet(h)).map((h) => net + ' ' + h));
    expect(crossed).toEqual([]);
  });
});

describe('an outlet set on one pin', () => {
  it('leaves the other pins on that board running the way they were', () => {
    const hinted = SUPPLY_BUS.replace('net.gnd4/exit: 5bus1.gnd_in up', 'net.gnd4/exit: sup2.gnd_out left, 5bus1.gnd_in up');
    const before = mount(SUPPLY_BUS).host;
    const after = mount(hinted).host;
    const wire = (host: HTMLElement, net: string) => host.querySelector('.map-pin-wire[data-net="' + net + '"]')?.getAttribute('d');
    const nums = (d: string | null | undefined) => (d?.match(/-?d+(?:.d+)?/g) ?? []).map(Number);
    const b12 = nums(wire(before, '12v'));
    const a12 = nums(wire(after, '12v'));
    expect(a12.length).toBe(b12.length);
    for (let i = 0; i < b12.length; i++) expect(Math.abs(a12[i]! - b12[i]!)).toBeLessThanOrEqual(2);
    const b5 = nums(wire(before, 'gnd5'));
    const a5 = nums(wire(after, 'gnd5'));
    expect(a5.length).toBe(b5.length);
    for (let i = 0; i < b5.length; i++) expect(Math.abs(a5[i]! - b5[i]!)).toBeLessThanOrEqual(2);
    const d = wire(after, 'gnd4') ?? '';
    const pill = [...after.querySelectorAll('.map-node')].find((n) => n.textContent?.includes('Constant Current'))?.querySelector('rect.map-pill');
    const left = Number(pill?.getAttribute('x'));
    const xs = (d.match(/-?\d+(?:\.\d+)?/g) ?? []).map(Number).filter((_, i) => i % 2 === 0);
    expect(Math.min(...xs)).toBeLessThan(left);
  });
});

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
    const { host } = mount('- Bench <circuit>\n  - Source <p:out@e> <a:src1>\n  - Load <p:in@w> <a:load1>\n');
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
      '- Bus rig <circuit>',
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
