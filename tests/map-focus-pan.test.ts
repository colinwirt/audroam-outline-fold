// @vitest-environment happy-dom
import { expect, it, vi } from 'vitest';
import { createMapView, parse } from '../src/index.js';

it('setFocus pans to a node that is off screen and keeps the zoom', async () => {
  document.body.innerHTML = '';
  let doc = parse('- Supply\n- Load\n', { sessionIds: true });
  const host = document.createElement('div');
  Object.defineProperty(host, 'clientWidth', { value: 900 });
  Object.defineProperty(host, 'clientHeight', { value: 600 });
  host.getBoundingClientRect = () =>
    ({ left: 0, top: 0, right: 900, bottom: 600, width: 900, height: 600, x: 0, y: 0, toJSON() { return {}; } }) as DOMRect;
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
    gestures: { labelTextSelect: () => false },
  });
  mv.paint();
  const key = doc.nodes[0]!.sessionKey!;
  const k = mv.cam.k;
  mv.cam.x = -5000;
  mv.cam.y = -5000;
  mv.applyCam();
  const now = { t: 0 };
  vi.spyOn(performance, 'now').mockImplementation(() => now.t);
  mv.setFocus(key);
  now.t = 1000;
  await new Promise((r) => requestAnimationFrame(r));
  expect(mv.cam.k).toBeCloseTo(k, 2);
  expect(mv.cam.x).toBeGreaterThan(-4000);
  expect(mv.cam.y).toBeGreaterThan(-4000);
});
