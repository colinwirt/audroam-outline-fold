import { describe, expect, it } from 'vitest';
import { pinWiresSvg, wireSelfLoop, type PinWire, type WirePort } from '../src/pinWires.js';

const pillA = { x: 0, y: 100, w: 100, h: 60 };
const pillB = { x: 300, y: 100, w: 100, h: 60 };
const edgePort = (anchor: string, x: number, y: number, side: WirePort['side'], pill: typeof pillA): WirePort => ({
  anchor, x, y, side,
  cell: { x: x - 20, y: y - 8, w: 40, h: 16 },
  grid: { x: pill.x, y: pill.y, w: pill.w, h: pill.h },
  pill,
});
const ports = new Map<string, WirePort>([
  ['a.n', edgePort('a.n', 50, 100, 'n', pillA)],
  ['a.s', edgePort('a.s', 50, 160, 's', pillA)],
  ['a.e', edgePort('a.e', 100, 130, 'e', pillA)],
  ['b.w', edgePort('b.w', 300, 130, 'w', pillB)],
  ['b.n', edgePort('b.n', 350, 100, 'n', pillB)],
  ['b.s', edgePort('b.s', 350, 160, 's', pillB)],
]);
const wire = (pins: string[], route?: PinWire['route']): PinWire => ({ net: 'w', colour: 'black', pins, ...(route ? { route } : {}) });
const pathOf = (svg: string) => (/class="map-pin-wire" data-net="w"[^>]* d="([^"]*)"/.exec(svg)![1]!.match(/-?\d+(?:\.\d+)?/g) ?? []).map(Number);
const ys = (svg: string) => pathOf(svg).filter((_, i) => i % 2 === 1);
const draw = (pins: string[], route?: PinWire['route']) => pinWiresSvg([wire(pins, route)], ports, [pillA, pillB]);

describe('strict route for pins on a box edge', () => {
  it('a pin on the east edge goes over the top or under the bottom as the route says', () => {
    expect(Math.min(...ys(draw(['a.e', 'b.w'], 'top')))).toBeLessThan(pillA.y);
    expect(Math.max(...ys(draw(['a.e', 'b.w'], 'top')))).toBeLessThanOrEqual(pillA.y + pillA.h + 1);
    expect(Math.max(...ys(draw(['a.e', 'b.w'], 'bottom')))).toBeGreaterThan(pillA.y + pillA.h);
    expect(Math.min(...ys(draw(['a.e', 'b.w'], 'bottom')))).toBeGreaterThanOrEqual(pillA.y - 1);
  });

  it('a pin on the north edge with route bottom goes round the side to the bottom, and a south pin with route top goes up', () => {
    const down = ys(draw(['a.n', 'b.n'], 'bottom'));
    expect(Math.max(...down)).toBeGreaterThan(pillA.y + pillA.h);
    expect(pathOf(draw(['a.n', 'b.n'], 'bottom'))[1]).toBe(100);
    expect(pathOf(draw(['a.n', 'b.n'], 'bottom'))[3]).toBeLessThan(100);
    const up = ys(draw(['a.s', 'b.s'], 'top'));
    expect(Math.min(...up)).toBeLessThan(pillA.y);
    expect(pathOf(draw(['a.s', 'b.s'], 'top'))[3]).toBeGreaterThan(160);
  });

  it('a pin that already leaves the way the route says draws the same as with no route', () => {
    expect(draw(['a.n', 'b.n'], 'top')).toBe(draw(['a.n', 'b.n']));
    expect(draw(['a.s', 'b.s'], 'bottom')).toBe(draw(['a.s', 'b.s']));
  });

  it('a wire around the top stays a lane away from the wire on that side', () => {
    const round: PinWire = { net: 'tx', colour: 'yellow', pins: ['a.n', 'b.n'], route: 'bottom' };
    const over: PinWire = { net: 'rx', colour: 'green', pins: ['a.e', 'b.w'], route: 'top' };
    const svg = pinWiresSvg([round, over], ports, [pillA, pillB]);
    const d = (net: string) => new RegExp('data-net="' + net + '"[^>]* d="([^"]*)"').exec(svg)![1]!;
    const pts = (net: string) => {
      const n = (d(net).match(/-?\d+(?:\.\d+)?/g) ?? []).map(Number);
      const out: { x: number; y: number }[] = [];
      for (let i = 0; i + 1 < n.length; i += 2) out.push({ x: n[i]!, y: n[i + 1]! });
      return out;
    };
    const spine = (net: string) => {
      const xs = pts(net).map((p) => p.x).filter((x) => x > pillA.x + pillA.w && x < pillA.x + pillA.w + 40);
      const counts = new Map<number, number>();
      for (const x of xs) counts.set(x, (counts.get(x) ?? 0) + 1);
      return [...counts.entries()].sort((a, b) => b[1] - a[1])[0]![0];
    };
    expect(Math.abs(spine('tx') - spine('rx'))).toBeGreaterThanOrEqual(16);
  });

  it('a north pin reaches the next board through the gap, not round the far side', () => {
    const board = { x: 0, y: 40, w: 140, h: 180 };
    const led = { x: 240, y: 120, w: 110, h: 90 };
    const edge = (anchor: string, x: number, y: number, side: WirePort['side'], pill: typeof board): WirePort => ({
      anchor, x, y, side,
      cell: { x: x - 16, y: y - 8, w: 32, h: 16 },
      grid: { x: pill.x, y: pill.y, w: pill.w, h: pill.h },
      pill,
    });
    const ps = new Map<string, WirePort>([
      ['bd.ra', edge('bd.ra', 50, 40, 'n', board)],
      ['bd.rk', edge('bd.rk', 90, 40, 'n', board)],
      ['led.a', edge('led.a', 240, 155, 'w', led)],
      ['led.k', edge('led.k', 240, 175, 'w', led)],
    ]);
    const svg = pinWiresSvg([
      { net: 'n10', colour: 'red', pins: ['bd.ra', 'led.a'] },
      { net: 'n11', colour: 'black', pins: ['bd.rk', 'led.k'] },
    ], ps, [board, led]);
    const lanes: number[] = [];
    for (const net of ['n10', 'n11']) {
      const n = (new RegExp('data-net="' + net + '"[^>]* d="([^"]*)"').exec(svg)![1]!.match(/-?\d+(?:\.\d+)?/g) ?? []).map(Number);
      const p: { x: number; y: number }[] = [];
      for (let i = 0; i + 1 < n.length; i += 2) p.push({ x: n[i]!, y: n[i + 1]! });
      expect(Math.max(...p.map((q) => q.x)), net).toBeLessThanOrEqual(led.x + 1);
      expect(Math.min(...p.map((q) => q.y)), net).toBeGreaterThan(board.y - 40);
      const gapX = p.filter((q) => q.x > board.x + board.w && q.x < led.x).map((q) => q.x);
      expect(gapX.length, net).toBeGreaterThan(0);
      expect(Math.min(...gapX), net).toBeGreaterThanOrEqual(board.x + board.w + 8);
      expect(Math.max(...gapX), net).toBeLessThanOrEqual(led.x - 8);
      lanes.push(Math.min(...gapX));
    }
    expect(Math.abs(lanes[0]! - lanes[1]!)).toBeGreaterThanOrEqual(16);
  });


  it('an edge pin facing away exits outward and never cuts across its pin cell text or loops', () => {
    const leftBoard = { x: 0, y: 80, w: 120, h: 90 };
    const rightBoard = { x: 260, y: 80, w: 120, h: 90 };
    const makePort = (anchor: string, cell: { x: number; y: number; w: number; h: number }, side: 'w' | 'e', pill: typeof leftBoard): WirePort => ({
      anchor,
      x: side === 'w' ? cell.x : cell.x + cell.w,
      y: cell.y + cell.h / 2,
      side,
      cell,
      grid: pill,
      pill,
    });
    const westCell1 = { x: 4, y: 102, w: 36, h: 16 };
    const westCell2 = { x: 4, y: 122, w: 36, h: 16 };
    const eastCell1 = { x: 340, y: 102, w: 36, h: 16 };
    const eastCell2 = { x: 340, y: 122, w: 36, h: 16 };
    const ps = new Map<string, WirePort>([
      ['l.w1', makePort('l.w1', westCell1, 'w', leftBoard)],
      ['l.w2', makePort('l.w2', westCell2, 'w', leftBoard)],
      ['l.e1', makePort('l.e1', { x: 80, y: 102, w: 36, h: 16 }, 'e', leftBoard)],
      ['r.w1', makePort('r.w1', { x: 264, y: 102, w: 36, h: 16 }, 'w', rightBoard)],
      ['r.e1', makePort('r.e1', eastCell1, 'e', rightBoard)],
      ['r.e2', makePort('r.e2', eastCell2, 'e', rightBoard)],
    ]);
    const corners = (d: string) => {
      const tokens = d.match(/[MLQ]|-?\d+(?:\.\d+)?/g) ?? [];
      const pts: { x: number; y: number }[] = [];
      let lastL: { x: number; y: number } | null = null;
      for (let i = 0; i < tokens.length; ) {
        const cmd = tokens[i++];
        if (cmd === 'M') pts.push({ x: Number(tokens[i++]), y: Number(tokens[i++]) });
        else if (cmd === 'Q') { pts.push({ x: Number(tokens[i++]), y: Number(tokens[i++]) }); i += 2; lastL = null; }
        else if (cmd === 'L') lastL = { x: Number(tokens[i++]), y: Number(tokens[i++]) };
      }
      if (lastL) pts.push(lastL);
      return pts;
    };
    const cutsRect = (a: { x: number; y: number }, b: { x: number; y: number }, r: { x: number; y: number; w: number; h: number }) => {
      const x0 = Math.min(a.x, b.x);
      const x1 = Math.max(a.x, b.x);
      const y0 = Math.min(a.y, b.y);
      const y1 = Math.max(a.y, b.y);
      return x1 > r.x + 0.5 && x0 < r.x + r.w - 0.5 && y1 > r.y + 0.5 && y0 < r.y + r.h - 0.5;
    };
    const wires: PinWire[] = [
      { net: 'w_auto', colour: 'red', pins: ['l.w1', 'r.w1'] },
      { net: 'w_bot', colour: 'blue', pins: ['l.w2', 'r.w1'], route: 'bottom' },
      { net: 'e_auto', colour: 'green', pins: ['l.e1', 'r.e1'] },
      { net: 'e_top', colour: 'yellow', pins: ['l.e1', 'r.e2'], route: 'top' },
    ];
    const svg = pinWiresSvg(wires, ps, [leftBoard, rightBoard]);
    const allCells = [westCell1, westCell2, eastCell1, eastCell2];
    for (const w of wires) {
      const d = new RegExp('data-net="' + w.net + '"[^>]* d="([^"]*)"').exec(svg)![1]!;
      const pts = corners(d);
      expect(wireSelfLoop(pts), w.net).toBeNull();
      for (let i = 1; i < pts.length; i++) {
        for (const c of allCells) {
          expect(cutsRect(pts[i - 1]!, pts[i]!, c), w.net + ' seg ' + (i - 1)).toBe(false);
        }
      }
      if (w.net.startsWith('w_')) {
        expect(pts[1]!.x, w.net).toBeLessThan(leftBoard.x);
      } else {
        expect(pts.at(-2)!.x, w.net).toBeGreaterThan(rightBoard.x + rightBoard.w);
      }
    }
  });

  it('with no route the wires are as they were', () => {
    expect(draw(['a.e', 'b.w'])).toBe(draw(['a.e', 'b.w'], undefined));
    expect(Math.min(...ys(draw(['a.e', 'b.w'])))).toBeGreaterThanOrEqual(pillA.y);
  });
});
