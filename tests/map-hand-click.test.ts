// @vitest-environment happy-dom
import { expect, it } from 'vitest';
import { createMapView, parse } from '../src/index.js';

function mount(text: string) {
  document.body.innerHTML = '';
  let doc = parse(text, { sessionIds: true });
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
  mv.bindGestures();
  return { host, mv };
}

function ptr(type: string, x: number, y: number, extra: PointerEventInit = {}): PointerEvent {
  return new PointerEvent(type, {
    bubbles: true,
    clientX: x,
    clientY: y,
    button: 0,
    buttons: type === 'pointerup' ? 0 : 1,
    pointerId: 1,
    pointerType: 'mouse',
    ...extra,
  });
}

/** Width-corner slop from `rightEdgeKey` (mouse, 18px). A press there resizes instead of panning. */
function onWidthCorner(host: HTMLElement, x: number, y: number): boolean {
  const slop = 18;
  return [...host.querySelectorAll('.map-pill, .map-region-body')].some((pill) => {
    const r = pill.getBoundingClientRect();
    return y >= r.bottom - 14 && y <= r.bottom + slop && x >= r.right - 12 && x <= r.right + slop;
  });
}

/** A point on the map surface, off every pill's width corner. */
function panPoint(host: HTMLElement): { x: number; y: number } {
  for (let y = 24; y <= 576; y += 24) {
    for (let x = 24; x <= 876; x += 24) {
      if (!onWidthCorner(host, x, y)) return { x, y };
    }
  }
  return { x: 24, y: 24 };
}

async function frames(): Promise<void> {
  // Pan is recognised on the first frame and applied on the next.
  await new Promise((r) => requestAnimationFrame(() => r(0)));
  await new Promise((r) => requestAnimationFrame(() => r(0)));
}

async function drift(
  host: HTMLElement,
  x: number,
  y: number,
  dx: number,
  pointerType = 'mouse',
  holdMs = 0,
): Promise<{ x: number; y: number }> {
  const extra = { pointerType };
  host.dispatchEvent(ptr('pointerdown', x, y, extra));
  host.dispatchEvent(ptr('pointermove', x + dx, y, extra));
  await frames();
  if (holdMs) await new Promise((r) => setTimeout(r, holdMs));
  const lift = { x: x + dx, y };
  host.dispatchEvent(ptr('pointerup', lift.x, lift.y, extra));
  return lift;
}

function coarsePointer(): () => void {
  const orig = window.matchMedia.bind(window);
  window.matchMedia = (query: string) =>
    ({
      matches: query.includes('pointer: coarse'),
      media: query,
      onchange: null,
      addListener() {},
      removeListener() {},
      addEventListener() {},
      removeEventListener() {},
      dispatchEvent() { return false; },
    }) as MediaQueryList;
  return () => {
    window.matchMedia = orig;
  };
}

function parentNode(host: HTMLElement): Element {
  const node = [...host.querySelectorAll('.map-node')].find((n) => (n.textContent || '').includes('Parent'));
  if (!node) throw new Error('Parent pill is not on the map');
  return node;
}

it('a fold click that drifts past the pan slop still folds', async () => {
  const { host } = mount('- Parent\n  - Child\n');
  expect(parentNode(host).getAttribute('aria-expanded')).toBe('true');
  const at = panPoint(host);
  const lift = await drift(host, at.x, at.y, 12);
  parentNode(host).querySelector('.map-fold-hit')!.dispatchEvent(
    new MouseEvent('click', { bubbles: true, clientX: lift.x, clientY: lift.y }),
  );
  const again = parentNode(host);
  expect(again.getAttribute('aria-expanded')).toBe('false');
  expect((host.textContent || '').includes('Child')).toBe(false);
});

it('a real pan still swallows the fold click', async () => {
  const { host } = mount('- Parent\n  - Child\n');
  const at = panPoint(host);
  const lift = await drift(host, at.x, at.y, 48);
  parentNode(host).querySelector('.map-fold-hit')!.dispatchEvent(
    new MouseEvent('click', { bubbles: true, clientX: lift.x, clientY: lift.y }),
  );
  expect(parentNode(host).getAttribute('aria-expanded')).toBe('true');
});

it('hand mode zooms on a double-click that drifted into a pan', async () => {
  const { host, mv } = mount('- Parent\n  - Child\n');
  const before = mv.cam.k;
  const at = panPoint(host);
  await drift(host, at.x, at.y, 8);
  await new Promise((r) => setTimeout(r, 30));
  await drift(host, at.x + 2, at.y + 1, 8);
  expect(mv.cam.k).toBeGreaterThan(before);
});

it('zooms when the second click is held past the old release-to-release window', async () => {
  const { host, mv } = mount('- Parent\n  - Child\n');
  const before = mv.cam.k;
  const at = panPoint(host);
  await drift(host, at.x, at.y, 4);
  await new Promise((r) => setTimeout(r, 120));
  await drift(host, at.x + 6, at.y - 4, 4, 'mouse', 250);
  expect(mv.cam.k).toBeGreaterThan(before);
});

it('zooms a mouse double-click on a coarse pointer', async () => {
  const restore = coarsePointer();
  try {
    const { host, mv } = mount('- Parent\n  - Child\n');
    const before = mv.cam.k;
    const at = panPoint(host);
    await drift(host, at.x, at.y, 2);
    await new Promise((r) => setTimeout(r, 40));
    await drift(host, at.x + 3, at.y + 2, 2);
    expect(mv.cam.k).toBeGreaterThan(before);
  } finally {
    restore();
  }
});

it('a touch double-tap past 300ms does not zoom', async () => {
  const { host, mv } = mount('- Parent\n  - Child\n');
  const before = mv.cam.k;
  const at = panPoint(host);
  await drift(host, at.x, at.y, 2, 'touch');
  await new Promise((r) => setTimeout(r, 340));
  await drift(host, at.x + 2, at.y, 2, 'touch');
  expect(mv.cam.k).toBe(before);
});

it('a mouse click just after a touch is not the second half of a double-click', async () => {
  const { host, mv } = mount('- Parent\n  - Child\n');
  const before = mv.cam.k;
  const at = panPoint(host);
  await drift(host, at.x, at.y, 2, 'touch');
  await new Promise((r) => setTimeout(r, 30));
  await drift(host, at.x, at.y, 2);
  await new Promise((r) => setTimeout(r, 30));
  await drift(host, at.x + 2, at.y, 2);
  expect(mv.cam.k).toBe(before);
});

const PINS = '- Rig <circuit>\n  - Green <p:a@e> <id:green>\n  - Board <p:k@w> <id:board>\n';

function pinEl(host: HTMLElement, anchor: string): Element {
  const pin = host.querySelector('.map-pin[data-pin-anchor="' + anchor + '"]');
  if (!pin) throw new Error('missing pin ' + anchor);
  return pin;
}

/** Browser order: a pointerdown that called preventDefault does not produce a click. */
function press(el: Element, pointerType = 'mouse'): void {
  const down = ptr('pointerdown', 80, 80, { pointerType });
  el.dispatchEvent(down);
  el.dispatchEvent(ptr('pointerup', 80, 80, { pointerType }));
  if (!down.defaultPrevented) el.dispatchEvent(new MouseEvent('click', { bubbles: true, clientX: 80, clientY: 80, button: 0 }));
}

it('a pin click just after New wire still adds the next pin', () => {
  const { host } = mount(PINS);
  press(pinEl(host, 'green.a'));
  const start = [...host.querySelectorAll('.of-pin-menu:not(.is-detail) button')].find((b) => b.textContent === 'New wire');
  if (!start) throw new Error('New wire was not offered');
  start.dispatchEvent(new MouseEvent('click', { bubbles: true }));
  expect(host.querySelector('.of-net-pick-text')?.textContent).toBe('Picking · 1');
  press(pinEl(host, 'board.k'));
  expect(host.querySelector('.of-net-pick-text')?.textContent).toBe('Picking · 2');
});

it('a left click while picking adds the pin on a coarse pointer', () => {
  const restore = coarsePointer();
  try {
    const { host } = mount(PINS);
    pinEl(host, 'green.a').dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, clientX: 40, clientY: 40, button: 2 }));
    const start = host.querySelector('.of-pin-menu.is-detail button');
    if (!start || start.textContent !== 'New wire') throw new Error('New wire was not offered');
    start.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    expect(host.querySelector('.of-net-pick-text')?.textContent).toBe('Picking · 1');
    press(pinEl(host, 'board.k'));
    expect(host.querySelector('.of-net-pick-text')?.textContent).toBe('Picking · 2');
  } finally {
    restore();
  }
});

it('a touch on a pin while picking adds that pin', () => {
  const { host } = mount(PINS);
  pinEl(host, 'green.a').dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, clientX: 40, clientY: 40, button: 2 }));
  const start = host.querySelector('.of-pin-menu.is-detail button');
  if (!start || start.textContent !== 'New wire') throw new Error('New wire was not offered');
  start.dispatchEvent(new MouseEvent('click', { bubbles: true }));
  press(pinEl(host, 'board.k'), 'touch');
  expect(host.querySelector('.of-net-pick-text')?.textContent).toBe('Picking · 2');
});

it('a finger press and the click that follows add a pin once', () => {
  const { host } = mount(PINS);
  pinEl(host, 'green.a').dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, clientX: 40, clientY: 40, button: 2 }));
  const start = host.querySelector('.of-pin-menu.is-detail button');
  if (!start || start.textContent !== 'New wire') throw new Error('New wire was not offered');
  start.dispatchEvent(new MouseEvent('click', { bubbles: true }));
  const pin = pinEl(host, 'board.k');
  const at = { bubbles: true, cancelable: true, clientX: 80, clientY: 80, button: 0, pointerId: 1, pointerType: 'touch' };
  pin.dispatchEvent(new PointerEvent('pointerdown', { ...at, buttons: 1 }));
  pin.dispatchEvent(new PointerEvent('pointerup', { ...at, buttons: 0 }));
  expect(host.querySelector('.of-net-pick-text')?.textContent).toBe('Picking · 2');
  pin.dispatchEvent(new MouseEvent('click', { bubbles: true, clientX: 80, clientY: 80, button: 0 }));
  expect(host.querySelector('.of-net-pick-text')?.textContent).toBe('Picking · 2');
});

it('a pan breaks the double-click, and the next click does not zoom', async () => {
  const { host, mv } = mount('- Parent\n  - Child\n');
  const before = mv.cam.k;
  const at = panPoint(host);
  await drift(host, at.x, at.y, 4);
  await new Promise((r) => setTimeout(r, 40));
  await drift(host, at.x, at.y, 48);
  expect(mv.cam.k).toBe(before);
  await new Promise((r) => setTimeout(r, 40));
  await drift(host, at.x + 2, at.y, 4);
  expect(mv.cam.k).toBe(before);
});
