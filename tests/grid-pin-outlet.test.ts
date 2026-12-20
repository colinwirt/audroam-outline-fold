// @vitest-environment happy-dom
import { describe, expect, it } from 'vitest';
import { createMapView, parse } from '../src/index.js';

const note = [
  '- Bench <circuit> <id:bench>',
  '  - Constant Current / Constant Voltage 5.00V 0.100A <p:v_in@w,gnd_in@w,v_out@e,gnd_out@e> <id:sup>',
  '    - 5V Bus <p:gnd1,gnd2,gnd3,gnd_in,5v,gnd4> <id:bus>',
  '',
  '--- data ---',
  'bus/grid: 3x2',
  'net.gnd4/colour: black',
  'net.gnd4/pins: sup.gnd_out bus.gnd3',
  'net.other/colour: white',
  'net.other/pins: sup.v_out bus.gnd_in',
  '---',
  '',
].join('\n');

const routed = note.replace('net.gnd4/pins: sup.gnd_out bus.gnd3', 'net.gnd4/pins: sup.gnd_out bus.gnd3\nnet.gnd4/route: top');

function mount(text: string) {
  document.body.innerHTML = '';
  const doc = parse(text, { sessionIds: true });
  const host = document.createElement('div');
  Object.defineProperty(host, 'clientWidth', { value: 1400 });
  Object.defineProperty(host, 'clientHeight', { value: 800 });
  document.body.appendChild(host);
  const layout = { version: 1, nodes: {} as Record<string, unknown>, _source: 'auto-pack' };
  const mv = createMapView(host, {
    getDoc: () => doc,
    setDoc: () => {},
    getLayout: () => layout as never,
    getFocusId: () => '',
    setFocusId: () => {},
  });
  mv.ensurePositions();
  mv.paint();
  return host;
}

function pill(host: HTMLElement, title: string) {
  const node = [...host.querySelectorAll('.map-node')].find((n) => (n.textContent ?? '').includes(title));
  const r = node?.querySelector('rect.map-pill');
  return { x: Number(r?.getAttribute('x')), y: Number(r?.getAttribute('y')), w: Number(r?.getAttribute('width')), h: Number(r?.getAttribute('height')) };
}

function pts(d: string) {
  const n = (d.match(/-?\d+(?:\.\d+)?/g) ?? []).map(Number);
  const out: { x: number; y: number }[] = [];
  for (let i = 0; i + 1 < n.length; i += 2) out.push({ x: n[i]!, y: n[i + 1]! });
  return out;
}

describe('gnd_out outlet', () => {
  it('auto leaves toward the bus instead of over the boards', () => {
    const host = mount(note);
    const sup = pill(host, 'Constant');
    const bus = pill(host, '5V Bus');
    const d = host.querySelector('path.map-pin-wire[data-net="gnd4"]')?.getAttribute('d') ?? '';
    const p = pts(d);
    const above = p.filter((q) => q.y < sup.y - 1 || q.y < bus.y - 1);
    expect(above).toEqual([]);
    expect(p[1]!.x).toBeGreaterThan(p[0]!.x);
    expect(Math.abs(p[1]!.y - p[0]!.y)).toBeLessThan(4);
  });

  it('auto into an inset bus pin steps in the gap and stays on that row', () => {
    const bus = [
      '- Bench <circuit> <id:bench>',
      '  - Constant Current / Constant Voltage 5.00V 0.100A <p:v_in@w,gnd_in@w,v_out@e,gnd_out@e> <id:sup>',
      '    - 5V Bus <p:gnd1,gnd_in,5v_in,v1,-,-,-,-,gnd2,-,-,v2,-,-,-,-,gnd3,gnd4,v4,v3,pt1,pt2,pt3,pt4> <id:bus>',
      '',
      '--- data ---',
      'bus/grid: 8x4',
      'net.5v3/colour: red',
      'net.5v3/pins: sup.v_out bus.5v_in',
      'net.gnd4/colour: black',
      'net.gnd4/pins: sup.gnd_out bus.gnd_in',
      '---',
      '',
    ].join('\n');
    const host = mount(bus);
    const sup = pill(host, 'Constant');
    const board = pill(host, '5V Bus');
    for (const net of ['5v3', 'gnd4']) {
      const p = pts(host.querySelector('path.map-pin-wire[data-net="' + net + '"]')?.getAttribute('d') ?? '');
      const above = p.filter((q) => q.y < board.y - 1 && q.x > board.x + 1 && q.x < board.x + board.w - 1);
      expect(above).toEqual([]);
      const inGap = p.filter((q) => q.x > sup.x + sup.w + 1 && q.x < board.x - 1);
      expect(inGap.length).toBeGreaterThan(0);
      const inside = p.filter((q) => q.x > board.x + 1 && q.x < board.x + board.w - 1);
      const padY = Math.max(...inside.map((q) => q.y));
      const channelY = Math.min(...inside.map((q) => q.y));
      expect(padY - channelY, net).toBeGreaterThanOrEqual(8);
      expect(channelY, net).toBeGreaterThan(board.y + 12);
      expect(Math.max(...p.map((q) => q.y))).toBeLessThan(board.y + board.h);
    }
  });

  it('the cathode wire stays on k and does not ride across g_a or yellow_a', () => {
    const note = [
      '- Dragonfly <circuit>',
      '  - Molex male <p:12,gnd_12,gnd_5,5>',
      '  - Green LED <p:a,k> <a:l1>',
      '    - Board <p:g_a@w,g_k@w,yellow_a,yellow_k> <a:landing_b1>',
      '      - Yellow LED <p:a@w,k@w> <a:l2>',
      '      - Red LED <p:a@w,k@w> <a:l3>',
      '  - 12V <p:12v,gnd> <a:12sup1>',
      '    - Constant Current / Constant Voltage 5.00V 0.100A <p:v_in@w,gnd_in@w,v_out,gnd_out> <a:sup2>',
      '      - 5V Bus <p:GND=gnd1,gnd_in,5v_in,5V=v1,-,-,-,-,gnd2,-,-,v2,-,-,-,-,gnd3,gnd4,v4,v3,pt1,pt2,pt3,pt4> <a:5bus1>',
      '',
      '--- data ---',
      '5bus1/grid: 8x4',
      'net.gl1a/colour: green',
      'net.gl1a/pins: l1.a landing_b1.g_a',
      'net.n6/colour: black',
      'net.n6/pins: l1.k landing_b1.g_k',
      'net.n4/colour: yellow',
      'net.n4/pins: landing_b1.yellow_a l2.a',
      'net.n5/colour: black',
      'net.n5/pins: landing_b1.yellow_k l2.k',
      'net.12v/colour: yellow',
      'net.12v/pins: 12sup1.12v sup2.v_in',
      'net.gnd5/colour: black',
      'net.gnd5/pins: 12sup1.gnd sup2.gnd_in',
      'net.5v3/colour: red',
      'net.5v3/pins: sup2.v_out 5bus1.5v_in',
      'net.gnd4/colour: black',
      'net.gnd4/pins: sup2.gnd_out 5bus1.gnd_in',
      'net.n7/colour: red',
      'net.n7/pins: 5bus1.v3 5bus1.v2 5bus1.v1',
      '---',
      '',
    ].join('\n');
    const host = mount(note);
    const n6 = pts(host.querySelector('path.map-pin-wire[data-net="n6"]')?.getAttribute('d') ?? '');
    const y0 = n6[0]!.y;
    const xPin = n6[n6.length - 1]!.x;
    expect(n6.every((q) => Math.abs(q.y - y0) < 1), JSON.stringify(n6)).toBe(true);
    expect(Math.max(...n6.map((q) => q.x))).toBeLessThanOrEqual(xPin + 0.5);
    const red = pts(host.querySelector('path.map-pin-wire[data-net="5v3"]')?.getAttribute('d') ?? '');
    const black = pts(host.querySelector('path.map-pin-wire[data-net="gnd4"]')?.getAttribute('d') ?? '');
    const bus = pill(host, '5V Bus');
    const spanY = (p: { x: number; y: number }[]) => {
      let best = 0;
      let y = 0;
      for (let i = 1; i < p.length; i++) {
        const a = p[i - 1]!;
        const b = p[i]!;
        if (Math.abs(a.y - b.y) > 1) continue;
        const x0 = Math.max(bus.x, Math.min(a.x, b.x));
        const x1 = Math.min(bus.x + bus.w, Math.max(a.x, b.x));
        if (x1 - x0 > best) {
          best = x1 - x0;
          y = a.y;
        }
      }
      return y;
    };
    expect(Math.abs(spanY(red) - spanY(black)), JSON.stringify({ red, black })).toBeGreaterThanOrEqual(6);
  });

  it('route top lifts the end that does not face the gap', () => {
    const host = mount(routed);
    const bus = pill(host, '5V Bus');
    const d = host.querySelector('path.map-pin-wire[data-net="gnd4"]')?.getAttribute('d') ?? '';
    const p = pts(d);
    expect(p[1]!.x).toBeGreaterThan(p[0]!.x);
    expect(Math.min(...p.map((q) => q.y))).toBeLessThan(bus.y);
  });
});
