// @vitest-environment happy-dom
import { expect, it } from 'vitest';
import { createMapView, parse } from '../src/index.js';
import { readNetRecords } from '../src/netEdits.js';

it('draws pin boards on one canvas, with hole targets and no fold handle', () => {
  document.body.innerHTML = '';
  const doc = parse([
    '- Station',
    '  - Board <p:v1@A1,v2@A2> <id:board>',
    '  - Supply <p:out@e> <id:sup>',
    '',
    '--- data ---',
    'board/grid: 1x2',
    'net.n7/colour: red',
    'net.n7/pins: board.v1 board.v2',
    'net.n7/face: board.v1 pad',
    '---',
    '',
  ].join('\n'), { sessionIds: true });
  const host = document.createElement('div');
  Object.defineProperty(host, 'clientWidth', { value: 900 });
  Object.defineProperty(host, 'clientHeight', { value: 600 });
  document.body.append(host);
  const layout = { version: 1, nodes: {}, _source: 'auto-pack' };
  const mv = createMapView(host, {
    getDoc: () => doc,
    setDoc: () => {},
    getLayout: () => layout,
    getFocusId: () => '',
    setFocusId: () => {},
  });
  mv.paint();
  const canvases = [...host.querySelectorAll<SVGRectElement>('.map-circuit-canvas')];
  expect(canvases.length).toBeGreaterThan(0);
  const onCanvas = (id: string) => canvases.some((c) => {
    const node = [...host.querySelectorAll('.map-node')].find((n) => n.querySelector('.map-board-id')?.textContent === id);
    const pill = node?.querySelector('.map-pill');
    if (!pill) return false;
    const x = Number(pill.getAttribute('x')) + Number(pill.getAttribute('width')) / 2;
    const y = Number(pill.getAttribute('y')) + Number(pill.getAttribute('height')) / 2;
    const cx = Number(c.getAttribute('x'));
    const cy = Number(c.getAttribute('y'));
    return x >= cx && x <= cx + Number(c.getAttribute('width')) && y >= cy && y <= cy + Number(c.getAttribute('height'));
  });
  expect(onCanvas('board')).toBe(true);
  expect(onCanvas('sup')).toBe(true);
  const board = [...host.querySelectorAll<SVGGElement>('.map-node.is-circuit-board')].find((n) => n.querySelector('.map-board-id')?.textContent === 'board');
  expect(board).toBeTruthy();
  expect(board!.querySelector('.map-fold-indicator')).toBeNull();
  expect(board!.querySelector('.map-pill')?.getAttribute('class')).toBe('map-pill');
  const seats = [...board!.querySelectorAll('.map-pin-seat')].map((el) => el.getAttribute('data-pin-seat'));
  expect(seats).toEqual(['top', 'pad', 'bottom', 'top', 'pad', 'bottom']);
  expect(board!.querySelector('.map-pin-seat.is-used')?.getAttribute('data-pin-seat')).toBe('pad');
  const plain = [...host.querySelectorAll('.map-node')].find((n) => !n.classList.contains('is-circuit-board'));
  expect(plain?.querySelector('.map-fold-indicator')).toBeTruthy();
});

it('sibling branches keep separate canvases, and a nested pin chain stays on one', () => {
  document.body.innerHTML = '';
  const doc = parse([
    '- Station 1 Landing',
    '  - Molex <p:a@e> <id:molex>',
    '- wifi',
    '  - 12V <p:v@e> <id:sup>',
    '    - Bus <p:v1@A1> <id:bus>',
    '- Chain',
    '  - Breakout <p:5v@e> <id:brk>',
    '',
    '--- data ---',
    'bus/grid: 1x1',
    '---',
    '',
  ].join('\n'), { sessionIds: true });
  const host = document.createElement('div');
  Object.defineProperty(host, 'clientWidth', { value: 1200 });
  Object.defineProperty(host, 'clientHeight', { value: 800 });
  document.body.append(host);
  const layout = { version: 1, nodes: {}, _source: 'auto-pack' };
  const mv = createMapView(host, {
    getDoc: () => doc,
    setDoc: () => {},
    getLayout: () => layout,
    getFocusId: () => '',
    setFocusId: () => {},
  });
  mv.paint();
  const canvases = [...host.querySelectorAll<SVGRectElement>('.map-circuit-canvas')];
  const box = (id: string) => {
    const pill = host.querySelector<SVGRectElement>(`.map-node[data-id="${id}"] .map-pill`);
    if (!pill) return null;
    const x = Number(pill.getAttribute('x'));
    const y = Number(pill.getAttribute('y'));
    return { x: x + Number(pill.getAttribute('width')) / 2, y: y + Number(pill.getAttribute('height')) / 2 };
  };
  const covers = (canvas: SVGRectElement, id: string) => {
    const at = box(id);
    expect(at).toBeTruthy();
    const x = Number(canvas.getAttribute('x'));
    const y = Number(canvas.getAttribute('y'));
    const w = Number(canvas.getAttribute('width'));
    const h = Number(canvas.getAttribute('height'));
    return at!.x >= x && at!.x <= x + w && at!.y >= y && at!.y <= y + h;
  };
  for (const id of ['molex', 'sup', 'bus', 'brk']) {
    expect(canvases.some((c) => covers(c, id))).toBe(true);
  }
  for (const c of canvases) {
    const power = covers(c, 'sup') || covers(c, 'bus');
    const other = covers(c, 'molex') || covers(c, 'brk');
    expect(power && other).toBe(false);
  }
});

it('a plain branch below a circuit stays outside that canvas', () => {
  document.body.innerHTML = '';
  const doc = parse([
    '- Dragonfly',
    '  - Modules',
    '    - wifi',
    '      - 12V <p:v@e,gnd@e> <id:sup>',
    '        - Bus <p:a@A1,b@A2,c@A3,d@A4,e@A5,f@A6,g@A7,h@A8> <id:bus>',
    '  - tools',
    '    - Digitech bus board leading across to the supply rail <id:dig>',
    '    - Micronta <id:mic>',
    '',
    '--- data ---',
    'bus/grid: 1x8',
    '---',
    '',
  ].join('\n'), { sessionIds: true });
  const host = document.createElement('div');
  Object.defineProperty(host, 'clientWidth', { value: 1400 });
  Object.defineProperty(host, 'clientHeight', { value: 900 });
  document.body.append(host);
  const layout = { version: 1, nodes: {}, _source: 'auto-pack' };
  createMapView(host, {
    getDoc: () => doc,
    setDoc: () => {},
    getLayout: () => layout,
    getFocusId: () => '',
    setFocusId: () => {},
  }).paint();
  const pill = (id: string) => {
    const el = host.querySelector<SVGRectElement>(`.map-node[data-id="${id}"] .map-pill`);
    expect(el, id).toBeTruthy();
    const x = Number(el!.getAttribute('x'));
    const y = Number(el!.getAttribute('y'));
    const w = Number(el!.getAttribute('width'));
    const h = Number(el!.getAttribute('height'));
    return { x, y, w, h, r: x + w, b: y + h };
  };
  const hits = (a: { x: number; y: number; r: number; b: number }, c: SVGRectElement) => {
    const x = Number(c.getAttribute('x'));
    const y = Number(c.getAttribute('y'));
    const r = x + Number(c.getAttribute('width'));
    const b = y + Number(c.getAttribute('height'));
    return a.x < r - 0.5 && x < a.r - 0.5 && a.y < b - 0.5 && y < a.b - 0.5;
  };
  const canvases = [...host.querySelectorAll<SVGRectElement>('.map-circuit-canvas')];
  expect(canvases.length).toBeGreaterThan(0);
  for (const id of ['dig', 'mic']) {
    const box = pill(id);
    expect(canvases.some((c) => hits(box, c))).toBe(false);
  }
});

it('a click on a hole mark writes that seat on the wire', () => {
  document.body.innerHTML = '';
  let doc = parse([
    '- Board <p:v1@A1,v2@A2> <id:board>',
    '',
    '--- data ---',
    'board/grid: 1x2',
    'net.n7/colour: red',
    'net.n7/pins: board.v1 board.v2',
    'net.n7/face: board.v1 pad',
    '---',
    '',
  ].join('\n'), { sessionIds: true });
  const host = document.createElement('div');
  Object.defineProperty(host, 'clientWidth', { value: 900 });
  Object.defineProperty(host, 'clientHeight', { value: 600 });
  document.body.append(host);
  const layout = { version: 1, nodes: {}, _source: 'auto-pack' };
  const mv = createMapView(host, {
    getDoc: () => doc,
    setDoc: (d) => { doc = d; },
    getLayout: () => layout,
    getFocusId: () => '',
    setFocusId: () => {},
  });
  mv.paint();
  const seat = host.querySelector('.map-pin[data-pin-anchor="board.v2"] [data-pin-seat="bottom"]');
  expect(seat).toBeTruthy();
  seat!.dispatchEvent(new MouseEvent('click', { bubbles: true, button: 0 }));
  const rec = readNetRecords(doc).find((n) => n.name === 'n7');
  expect(rec?.faces['board.v1']).toBe('pad');
  expect(rec?.faces['board.v2']).toBe('bottom');
});
