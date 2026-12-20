// @vitest-environment happy-dom
import { afterEach, describe, expect, it } from 'vitest';
import {
  createColourToolbarButton,
  createMapView,
  docHasCircuit,
  mountMapControls,
  parse,
} from '../src/index.js';

const PLAIN_NOTE = [
  '- Alpha <id:1>',
  '  - Beta <id:2>',
  '    - Gamma <id:3>',
  '- Delta <id:4> <color:moss>',
].join('\n');

const CIRCUIT_NOTE = [
  '- Rig <circuit>',
  '  - MCU <p:3V3,GND> <id:mcu>',
  '  - Sensor <p:VCC,GND> <id:sen>',
  '',
  '--- data ---',
  'net.pwr: mcu.3V3, sen.VCC',
  '---',
].join('\n');

afterEach(() => {
  document.body.innerHTML = '';
});

function setupMap(source: string, opts?: { siblingControls?: boolean }) {
  const wrap = document.createElement('div');
  const host = document.createElement('div');
  host.tabIndex = 0;
  host.getBoundingClientRect = () =>
    ({ left: 0, top: 0, width: 800, height: 600, right: 800, bottom: 600, x: 0, y: 0, toJSON() {} } as DOMRect);
  const controls = document.createElement('div');
  controls.id = 'map-controls';
  if (opts?.siblingControls) {
    wrap.append(controls, host);
  } else {
    wrap.append(host);
  }
  document.body.append(wrap);

  let doc = parse(source);
  let layout: any = { version: 1, positions: {}, viewBox: { w: 1200, h: 900 } };
  let focusId: string | null = null;
  const map = createMapView(host, {
    getDoc: () => doc,
    setDoc: (d) => {
      doc = d;
    },
    getLayout: () => layout,
    setLayout: (l) => {
      layout = l;
    },
    getFocusId: () => focusId,
    setFocusId: (id) => {
      focusId = id;
    },
    isActive: () => true,
    nodeColours: true,
    onChange: () => map.paint(),
  });
  const bar = mountMapControls(map, opts?.siblingControls ? controls : host, { levels: true });
  map.bindKeyboard({ controls: opts?.siblingControls ? controls : undefined });
  map.paint();
  return { host, controls, bar, map, getDoc: () => doc, setFocusId: (id: string | null) => { focusId = id; } };
}

describe('compact Map toolbar (0.7.50)', () => {
  it('renders live zoom % reset button that updates on zoom and resets to 100%', () => {
    const { bar, map } = setupMap(PLAIN_NOTE);
    const zoomBtn = bar.querySelector<HTMLButtonElement>('.of-zoom-reset');
    expect(zoomBtn).not.toBeNull();
    // Initial resetCam fits 1200x900 into 800x600 (~61%), so readout is live and marked zoomed.
    expect(zoomBtn!.textContent).toBe(`${Math.round(map.cam.k * 100)}%`);
    expect(zoomBtn!.classList.contains('is-zoomed')).toBe(true);

    zoomBtn!.click();
    expect(map.cam.k).toBeCloseTo(1, 5);
    expect(zoomBtn!.textContent).toBe('100%');
    expect(zoomBtn!.classList.contains('is-zoomed')).toBe(false);

    map.zoomBy(1.2);
    expect(zoomBtn!.textContent).toBe('120%');
    expect(zoomBtn!.classList.contains('is-zoomed')).toBe(true);

    zoomBtn!.click();
    expect(map.cam.k).toBeCloseTo(1, 5);
    expect(zoomBtn!.textContent).toBe('100%');
    expect(zoomBtn!.classList.contains('is-zoomed')).toBe(false);
  });

  it('binds r and Ctrl/Cmd+0 to reset zoom to 100% without breaking inputs or other keys', () => {
    const { host, map } = setupMap(PLAIN_NOTE);
    host.focus();
    map.resetZoom();
    map.zoomBy(1.4);
    expect(map.cam.k).toBeGreaterThan(1.1);

    const rEv = new KeyboardEvent('keydown', { key: 'r', bubbles: true, cancelable: true });
    host.dispatchEvent(rEv);
    expect(rEv.defaultPrevented).toBe(true);
    expect(map.cam.k).toBeCloseTo(1, 5);

    map.zoomBy(1 / 1.4);
    expect(map.cam.k).toBeLessThan(0.9);
    const ctrl0 = new KeyboardEvent('keydown', { key: '0', ctrlKey: true, bubbles: true, cancelable: true });
    host.dispatchEvent(ctrl0);
    expect(ctrl0.defaultPrevented).toBe(true);
    expect(map.cam.k).toBeCloseTo(1, 5);

    map.zoomBy(1.4);
    const cmd0 = new KeyboardEvent('keydown', { key: '0', metaKey: true, bubbles: true, cancelable: true });
    host.dispatchEvent(cmd0);
    expect(cmd0.defaultPrevented).toBe(true);
    expect(map.cam.k).toBeCloseTo(1, 5);

    // Input inside host must not be hijacked.
    const input = document.createElement('input');
    host.append(input);
    input.focus();
    map.zoomBy(1.4);
    const inputEv = new KeyboardEvent('keydown', { key: 'r', bubbles: true, cancelable: true });
    input.dispatchEvent(inputEv);
    expect(inputEv.defaultPrevented).toBe(false);
    expect(map.cam.k).toBeGreaterThan(1.1);
  });

  it('fixes the .of-map-controls focus trap for both nested and sibling controls', () => {
    for (const siblingControls of [false, true]) {
      document.body.innerHTML = '';
      const { bar, map } = setupMap(PLAIN_NOTE, { siblingControls });
      map.resetZoom();
      const zoomIn = bar.querySelector<HTMLButtonElement>('button[aria-label="Zoom in"]')!;
      zoomIn.click();
      zoomIn.focus();
      expect(map.cam.k).toBeGreaterThan(1.1);

      // Pressing r while toolbar button is focused resets zoom to 100%.
      const rEv = new KeyboardEvent('keydown', { key: 'r', bubbles: true, cancelable: true });
      zoomIn.dispatchEvent(rEv);
      expect(rEv.defaultPrevented).toBe(true);
      expect(map.cam.k).toBeCloseTo(1, 5);

      // Pressing + while toolbar button is focused zooms in.
      const plusEv = new KeyboardEvent('keydown', { key: '+', bubbles: true, cancelable: true });
      zoomIn.dispatchEvent(plusEv);
      expect(plusEv.defaultPrevented).toBe(true);
      expect(map.cam.k).toBeGreaterThan(1.1);

      // Pressing Ctrl+0 while toolbar button is focused resets zoom.
      const ctrl0 = new KeyboardEvent('keydown', { key: '0', ctrlKey: true, bubbles: true, cancelable: true });
      zoomIn.dispatchEvent(ctrl0);
      expect(ctrl0.defaultPrevented).toBe(true);
      expect(map.cam.k).toBeCloseTo(1, 5);

      // Enter / Space stay with the focused button (not swallowed by map fold).
      const enterEv = new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true });
      zoomIn.dispatchEvent(enterEv);
      expect(enterEv.defaultPrevented).toBe(false);
    }
  });

  it('renders icon-only Colour button with swatch-ring SVG and tints center dot to focused node colour', () => {
    const { bar, map, setFocusId } = setupMap(PLAIN_NOTE);
    const btn = createColourToolbarButton({ map });
    bar.append(btn);

    expect(btn.textContent).toBe('');
    expect(btn.getAttribute('aria-label')).toBe('Colour');
    expect(btn.title).toBe('Colour');
    expect(btn.querySelectorAll('svg circle').length).toBe(2);
    expect(btn.style.getPropertyValue('--tint')).toBe('');

    setFocusId('4');
    map.paint();
    expect(btn.style.getPropertyValue('--tint')).toBe('var(--node-moss)');
    expect(btn.dataset.colour).toBe('moss');

    setFocusId('1');
    map.paint();
    expect(btn.style.getPropertyValue('--tint')).toBe('');
    expect(btn.dataset.colour).toBeUndefined();
  });

  it('renders icon-only conditional Wires button: hidden on plain map, shown on circuit map, toggleable via API', () => {
    // Plain map
    const plain = setupMap(PLAIN_NOTE);
    expect(docHasCircuit(plain.getDoc())).toBe(false);
    expect(plain.map.hasCircuit()).toBe(false);
    expect(plain.map.wiresVisible()).toBe(false);
    const plainToggle = document.querySelector<HTMLButtonElement>('.of-wires-toggle')!;
    expect(plainToggle).not.toBeNull();
    expect(plainToggle.textContent).toBe('');
    expect(plainToggle.getAttribute('aria-label')).toBe('Wires');
    expect(plainToggle.title).toBe('Wires');
    expect(plainToggle.querySelector('svg')).not.toBeNull();
    expect(plainToggle.hidden).toBe(true);

    const events: boolean[] = [];
    plain.map.onWiresVisibleChange((v) => events.push(v));
    plain.map.setWiresVisible(true);
    expect(plain.map.wiresVisible()).toBe(true);
    expect(plainToggle.hidden).toBe(false);
    expect(events).toEqual([true]);

    plain.map.setWiresVisible(false);
    expect(plain.map.wiresVisible()).toBe(false);
    expect(plainToggle.hidden).toBe(true);
    expect(events).toEqual([true, false]);

    // Circuit map
    document.body.innerHTML = '';
    const circuit = setupMap(CIRCUIT_NOTE);
    expect(docHasCircuit(circuit.getDoc())).toBe(true);
    expect(circuit.map.hasCircuit()).toBe(true);
    expect(circuit.map.wiresVisible()).toBe(true);
    const circuitToggle = document.querySelector<HTMLButtonElement>('.of-wires-toggle')!;
    expect(circuitToggle.hidden).toBe(false);
  });
});
