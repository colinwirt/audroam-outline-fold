// @vitest-environment happy-dom
import { describe, expect, it } from 'vitest';
import { createMapView, parse } from '../src/index.js';

const note = [
  '- Bench <id:bench>',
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

  it('route top lifts the end that does not face the gap', () => {
    const host = mount(routed);
    const bus = pill(host, '5V Bus');
    const d = host.querySelector('path.map-pin-wire[data-net="gnd4"]')?.getAttribute('d') ?? '';
    const p = pts(d);
    expect(p[1]!.x).toBeGreaterThan(p[0]!.x);
    expect(Math.min(...p.map((q) => q.y))).toBeLessThan(bus.y);
  });
});
