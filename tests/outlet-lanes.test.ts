// @vitest-environment happy-dom
import { describe, expect, it } from 'vitest';
import { createMapView, parse } from '../src/index.js';
import { pinWiresSvg, type WirePort } from '../src/pinWires.js';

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

function pts(d: string) {
  const n = (d.match(/-?\d+(?:\.\d+)?/g) ?? []).map(Number);
  const out: { x: number; y: number }[] = [];
  for (let i = 0; i + 1 < n.length; i += 2) out.push({ x: n[i]!, y: n[i + 1]! });
  return out;
}

const esp = [
  '- Bench <id:bench>',
  '  - ESP-11 (?) <p:3V3@n,RX@n,TX@n,GND@n,IO0@w,IO2@w,D2@w,IO5@w,GND_2@w,GND_3@w,IO4@e,3V3_2@e,3V3_3@e> <id:esp>',
  '  - Right <p:a@w,b@w,c@w> <id:right>',
  '',
  '--- data ---',
  'net.n4_I2C/colour: green',
  'net.n4_I2C/pins: esp.3V3 right.a',
  'net.n5/colour: orange',
  'net.n5/pins: esp.RX right.b',
  'net.n6/colour: blue',
  'net.n6/pins: esp.TX right.c',
  '---',
  '',
].join('\n');

describe('top outlets each take a lane', () => {
  it('north pins do not share one run along the row', () => {
    const host = mount(esp);
    const wires = ['n4_I2C', 'n5', 'n6'].map((net) => ({
      net,
      pts: pts(host.querySelector('path.map-pin-wire[data-net="' + net + '"]')?.getAttribute('d') ?? ''),
    }));
    for (const w of wires) {
      expect(w.pts[1]!.x).toBeCloseTo(w.pts[0]!.x, 0);
      expect(w.pts[1]!.y).toBeLessThan(w.pts[0]!.y - 8);
    }
    const lane = wires.map((w) => Math.min(...w.pts.map((p) => p.y)));
    lane.sort((a, b) => a - b);
    expect(lane[1]! - lane[0]!).toBeGreaterThanOrEqual(16);
    expect(lane[2]! - lane[1]!).toBeGreaterThanOrEqual(16);
  });
});

describe('a channel covered by a wide board stays outside it', () => {
  const wide = { x: 0, y: 80, w: 400, h: 160 };
  const child = { x: 180, y: 10, w: 140, h: 60 };
  const gndOut: WirePort = {
    anchor: 'sup.gnd_out', x: 250, y: 200, side: 'e',
    cell: { x: 200, y: 192, w: 70, h: 16 }, grid: wide, pill: wide,
  };
  const gndIn: WirePort = {
    anchor: 'sup.gnd_in', x: 30, y: 200, side: 'w',
    cell: { x: 10, y: 192, w: 70, h: 16 }, grid: wide, pill: wide,
  };
  const src: WirePort = {
    anchor: 'bus.gnd', x: 300, y: 40, side: 'w',
    cell: { x: 280, y: 32, w: 40, h: 16 }, grid: child, pill: child,
  };

  it('does not drop through the board on the way to the right pin', () => {
    const svg = pinWiresSvg(
      [{ net: 'gnd4', colour: 'black', pins: ['bus.gnd', 'sup.gnd_out'] }],
      new Map([['sup.gnd_out', gndOut], ['sup.gnd_in', gndIn], ['bus.gnd', src]]),
      [wide, child],
    );
    const d = /data-net="gnd4"[^>]* d="([^"]*)"/.exec(svg)![1]!;
    const p = pts(d);
    const cuts = (a: { x: number; y: number }, b: { x: number; y: number }) => {
      const x0 = Math.min(a.x, b.x);
      const x1 = Math.max(a.x, b.x);
      const y0 = Math.min(a.y, b.y);
      const y1 = Math.max(a.y, b.y);
      const c = gndIn.cell;
      const throughLabel = x1 >= c.x && x0 <= c.x + c.w && y1 >= c.y && y0 <= c.y + c.h;
      const throughBoard = x1 > wide.x + 1 && x0 < wide.x + wide.w - 1 && y1 > wide.y + 1 && y0 < wide.y + wide.h - 1 && Math.abs(a.x - b.x) < 1;
      return throughLabel || throughBoard;
    };
    for (let i = 1; i < p.length; i++) expect(cuts(p[i - 1]!, p[i]!), JSON.stringify([p[i - 1], p[i]])).toBe(false);
  });
});

describe('a pin on the right does not cross the left labels', () => {
  const board = { x: 200, y: 40, w: 280, h: 140 };
  const left = { x: 0, y: 40, w: 90, h: 70 };
  const gndIn: WirePort = {
    anchor: 'sup.gnd_in', x: 230, y: 130, side: 'w',
    cell: { x: 210, y: 122, w: 56, h: 16 }, grid: board, pill: board,
  };
  const gndOut: WirePort = {
    anchor: 'sup.gnd_out', x: 450, y: 140, side: 'e',
    cell: { x: 410, y: 132, w: 56, h: 16 }, grid: board, pill: board,
  };
  const src: WirePort = {
    anchor: 'left.gnd', x: 90, y: 75, side: 'e',
    cell: { x: 60, y: 67, w: 30, h: 16 }, grid: left, pill: left,
  };

  it('turns around the right pin and stays on that board', () => {
    const svg = pinWiresSvg(
      [{ net: 'gnd4', colour: 'black', pins: ['left.gnd', 'sup.gnd_out'] }],
      new Map([['sup.gnd_in', gndIn], ['sup.gnd_out', gndOut], ['left.gnd', src]]),
      [left, board],
    );
    const d = /data-net="gnd4"[^>]* d="([^"]*)"/.exec(svg)![1]!;
    const p = pts(d);
    const crosses = (a: { x: number; y: number }, b: { x: number; y: number }) => {
      const x0 = Math.min(a.x, b.x);
      const x1 = Math.max(a.x, b.x);
      const y0 = Math.min(a.y, b.y);
      const y1 = Math.max(a.y, b.y);
      const c = gndIn.cell;
      return x1 >= c.x && x0 <= c.x + c.w && y1 >= c.y && y0 <= c.y + c.h;
    };
    for (let i = 1; i < p.length; i++) expect(crosses(p[i - 1]!, p[i]!)).toBe(false);
    expect(p.some((q) => q.y < board.y)).toBe(false);
    expect(p.some((q) => q.x > board.x + board.w + 1)).toBe(false);
    expect(p.some((q) => Math.abs(q.x - gndOut.x) < 1 && Math.abs(q.y - gndOut.y) < 1)).toBe(true);
    const cell = gndOut.cell;
    expect(p.some((q) => q.y >= cell.y + cell.h && q.y <= cell.y + cell.h + 8 && q.x >= cell.x - 1 && q.x <= cell.x + cell.w + 1)).toBe(true);
  });
});
