import { afterEach, describe, expect, it } from 'vitest';
import { openMap, type MapPage } from './helpers/mapPage.js';
import { THREE_BOARD_CHANNEL_NOTE } from './fixtures/three-board-channel-note.js';

let current: MapPage | null = null;
afterEach(async () => { await current?.close(); current = null; });

interface Rect { x: number; y: number; w: number; h: number }
interface Hit { net: string; what: string }

interface Pin extends Rect { side: string }
type Side = 'n' | 's' | 'e' | 'w';

const END = 4;

const within = (p: { x: number; y: number }, r: Rect, inset: number) =>
  p.x > r.x + inset && p.x < r.x + r.w - inset && p.y > r.y + inset && p.y < r.y + r.h - inset;

/** Which edge of a board a point just outside it lies beyond. */
function edgeNear(p: { x: number; y: number }, r: Rect): Side {
  const d: [Side, number][] = [['w', Math.abs(p.x - r.x)], ['e', Math.abs(p.x - r.x - r.w)], ['n', Math.abs(p.y - r.y)], ['s', Math.abs(p.y - r.y - r.h)]];
  return d.sort((a, b) => a[1] - b[1])[0]![0];
}

/**
 * Pin cells a wire passes through away from its own two ends, and boards a wire
 * crosses: any stretch inside a board that does not join one of the wire's ends,
 * and a stretch at an end that leaves its end pin's board through another edge.
 */
async function crossings(m: MapPage): Promise<Hit[]> {
  const data = await m.page.evaluate(() => {
    const layer = document.querySelector('.map-pin-wires') as SVGGraphicsElement;
    const toMap = layer.getScreenCTM()!.inverse();
    const boards = [...document.querySelectorAll('.map-node')].flatMap((g) => {
      const r = g.querySelector(':scope > rect.map-pill');
      return r ? [{ name: (g.textContent ?? '').trim().split('\n')[0]!, x: Number(r.getAttribute('x')), y: Number(r.getAttribute('y')), w: Number(r.getAttribute('width')), h: Number(r.getAttribute('height')) }] : [];
    });
    const pins = [...document.querySelectorAll('.map-pin[data-pin-anchor]')].map((g) => {
      const b = (g.querySelector('.map-pin-cell') as SVGGraphicsElement).getBoundingClientRect();
      const p = new DOMPoint(b.left, b.top).matrixTransform(toMap);
      const q = new DOMPoint(b.right, b.bottom).matrixTransform(toMap);
      return { name: g.getAttribute('data-pin-anchor')!, side: /map-pin-([nsew])\b/.exec(g.getAttribute('class') ?? '')?.[1] ?? '', x: p.x, y: p.y, w: q.x - p.x, h: q.y - p.y };
    });
    const wires = [...layer.querySelectorAll<SVGPathElement>('.map-pin-wire')].map((w) => {
      const L = w.getTotalLength();
      const pts: { x: number; y: number }[] = [];
      for (let l = 0; l <= L; l += 0.5) {
        const q = w.getPointAtLength(l);
        pts.push({ x: q.x, y: q.y });
      }
      return { net: w.getAttribute('data-net') ?? '', pts };
    });
    return { boards, pins, wires };
  });
  const hits: Hit[] = [];
  for (const { net, pts } of data.wires) {
    const last = pts.length - 1;
    for (let k = 0; k <= last; k++) {
      const l = k * 0.5;
      if (l < END || l > last * 0.5 - END) continue;
      for (const r of data.pins) if (within(pts[k]!, r, 1)) hits.push({ net, what: 'pin ' + r.name });
    }
    const pinAt = (p: { x: number; y: number }) =>
      data.pins.find((r) => p.x >= r.x - 2 && p.x <= r.x + r.w + 2 && p.y >= r.y - 2 && p.y <= r.y + r.h + 2);
    const startPin = pinAt(pts[0]!);
    const endPin = pinAt(pts[last]!);
    for (const r of data.boards) {
      let from = -1;
      const runs: [number, number][] = [];
      pts.forEach((p, k) => {
        const inBoard = within(p, r, 1.5);
        if (inBoard && from < 0) from = k;
        if (from >= 0 && (!inBoard || k === last)) {
          runs.push([from, inBoard ? k : k - 1]);
          from = -1;
        }
      });
      for (const [a, b] of runs) {
        if (a === 0 && b === last) hits.push({ net, what: 'board ' + r.name });
        else if (a === 0) {
          if (!startPin || edgeNear(pts[Math.min(b + 1, last)]!, r) !== startPin.side) hits.push({ net, what: 'board ' + r.name });
        } else if (b === last) {
          if (!endPin || edgeNear(pts[Math.max(a - 1, 0)]!, r) !== endPin.side) hits.push({ net, what: 'board ' + r.name });
        } else hits.push({ net, what: 'board ' + r.name });
      }
    }
  }
  return [...new Map(hits.map((h) => [h.net + h.what, h])).values()];
}

describe('pinout wires on a three-board circuit under an upper sibling board', () => {
  it('keeps every wire out of pin pills and boards it does not end on', async () => {
    current = await openMap(THREE_BOARD_CHANNEL_NOTE, { width: 1800, height: 1200 });
    await current.page.waitForTimeout(600);
    const pills = await current.page.evaluate(() => {
      const out: Record<string, { x: number; y: number; w: number; h: number }> = {};
      for (const g of document.querySelectorAll('.map-node')) {
        const r = g.querySelector(':scope > rect.map-pill');
        if (r) out[(g.textContent ?? '').trim().split('\n')[0]!] = { x: Number(r.getAttribute('x')), y: Number(r.getAttribute('y')), w: Number(r.getAttribute('width')), h: Number(r.getAttribute('height')) };
      }
      return out;
    });
    const upper = pills['Pad board']!;
    const bridge = pills['Bridge board']!;
    expect(upper.y + upper.h).toBeLessThan(bridge.y);
    expect(upper.x).toBeGreaterThan(bridge.x);
    expect(upper.x).toBeLessThan(bridge.x + bridge.w);
    expect(await current.page.locator('.map-pin-wire').count()).toBeGreaterThanOrEqual(11);

    const found = (await crossings(current)).map((h) => h.net + ' crosses ' + h.what);
    expect(found).toEqual([]);
    expect(current.errors).toEqual([]);
  }, 60000);
});
