// @vitest-environment happy-dom
import { describe, expect, it } from 'vitest';
import { createMapView, parse } from '../src/index.js';

const note = [
  '- Development <p:out@e> <id:dev>',
  '  - Station <id:st>',
  '    - Board <p:g_1@e,yellow_a@e,yellow_k@e> <id:board>',
  '      - Green LED <p:a@e,k@e> <id:gled>',
  '      - Yellow LED <p:a@e,k@e> <id:yled>',
  '      - Red LED <p:a@e,k@e> <id:rled>',
  '  - Cup <id:cup>',
  '    - Logic <id:logic>',
  '      - AMS <p:in@w,out@e> <id:ams>',
  '  - Wifi <id:wifi>',
  '',
  '--- data ---',
  'net.n4/colour: yellow',
  'net.n4/pins: board.yellow_a yled.a',
  'net.n5/colour: black',
  'net.n5/pins: board.yellow_k yled.k',
  'net.n6/colour: white',
  'net.n6/pins: board.g_1 gled.a',
  'net.orange/colour: orange',
  'net.orange/pins: dev.out ams.out',
  '---',
  '',
].join('\n');

function mount(text: string) {
  document.body.innerHTML = '';
  const doc = parse(text, { sessionIds: true });
  const host = document.createElement('div');
  Object.defineProperty(host, 'clientWidth', { value: 1400 });
  Object.defineProperty(host, 'clientHeight', { value: 900 });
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

function pillOf(host: HTMLElement, title: string) {
  const node = [...host.querySelectorAll('.map-node')].find((n) => n.querySelector('text')?.textContent?.includes(title));
  const pill = node?.querySelector('rect.map-pill');
  return {
    title,
    x: Number(pill?.getAttribute('x')),
    y: Number(pill?.getAttribute('y')),
    w: Number(pill?.getAttribute('width')),
    h: Number(pill?.getAttribute('height')),
  };
}

function paths(host: HTMLElement) {
  return [...host.querySelectorAll('path.map-pin-wire')].map((p) => ({
    net: p.getAttribute('data-net'),
    d: p.getAttribute('d'),
  }));
}

function pts(d: string) {
  const n = (d.match(/-?\d+(?:\.\d+)?/g) ?? []).map(Number);
  const out: { x: number; y: number }[] = [];
  for (let i = 0; i + 1 < n.length; i += 2) out.push({ x: n[i]!, y: n[i + 1]! });
  return out;
}

describe('east pins leave toward the other board', () => {
  it('does not stack the outlets on the far side, and does not open a gap for a wire that is already clear', () => {
    const host = mount(note);
    const yellow = pillOf(host, 'Yellow LED');
    const red = pillOf(host, 'Red LED');
    const cup = pillOf(host, 'Cup');
    const byNet = new Map(paths(host).map((w) => [w.net, pts(w.d ?? '')]));
    for (const net of ['n4', 'n5']) {
      const far = byNet.get(net)!.filter((p) => p.x > yellow.x + yellow.w + 1);
      expect(far, net).toEqual([]);
    }
    const laneX = (net: string) => {
      const xs = byNet.get(net)!.map((p) => Math.round(p.x)).filter((x) => x > yellow.x - 80 && x < yellow.x);
      const counts = new Map<number, number>();
      for (const x of xs) counts.set(x, (counts.get(x) ?? 0) + 1);
      return [...counts.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] ?? 0;
    };
    expect(Math.abs(laneX('n4') - laneX('n5'))).toBeGreaterThanOrEqual(16);
    expect(cup.y - (red.y + red.h)).toBeLessThan(80);
  });
});
