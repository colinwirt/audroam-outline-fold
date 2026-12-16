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
  expect(host.querySelectorAll('.map-circuit-canvas')).toHaveLength(1);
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
