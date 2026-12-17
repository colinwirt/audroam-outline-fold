// @vitest-environment happy-dom
import { expect, it } from 'vitest';
import { createMapView, parse } from '../src/index.js';
import { readNetRecords } from '../src/netEdits.js';

it('draws pin boards with hole targets and no fold handle, and no circuit outline', () => {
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
  expect(host.querySelector('.map-circuit-canvas')).toBeNull();
  expect(host.querySelector('.map-cloud')).toBeNull();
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

it('boards draw with no circuit outline, and a cloud on the parent is the boundary', () => {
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
  expect(host.querySelector('.map-circuit-canvas')).toBeNull();
  expect(host.querySelector('.map-cloud')).toBeNull();
  for (const id of ['molex', 'sup', 'bus', 'brk']) {
    expect(host.querySelector(`.map-node[data-id="${id}"]`)).toBeTruthy();
  }

  document.body.innerHTML = '';
  const clouded = parse([
    '- Station 1 Landing <cloud>',
    '  - Molex <p:a@e> <id:molex>',
    '- wifi',
    '  - 12V <p:v@e> <id:sup>',
    '',
  ].join('\n'), { sessionIds: true });
  const host2 = document.createElement('div');
  Object.defineProperty(host2, 'clientWidth', { value: 1200 });
  Object.defineProperty(host2, 'clientHeight', { value: 800 });
  document.body.append(host2);
  createMapView(host2, {
    getDoc: () => clouded,
    setDoc: () => {},
    getLayout: () => layout,
    getFocusId: () => '',
    setFocusId: () => {},
  }).paint();
  expect(host2.querySelector('.map-circuit-canvas')).toBeNull();
  const clouds = [...host2.querySelectorAll('.map-cloud')];
  expect(clouds).toHaveLength(1);
  expect(clouds[0]!.getAttribute('data-cloud')).toBeTruthy();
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
  expect(host.querySelector('.map-circuit-canvas')).toBeNull();
  expect(host.querySelector('.map-cloud')).toBeNull();
  expect(pill('dig').w).toBeGreaterThan(0);
  expect(pill('mic').w).toBeGreaterThan(0);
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
