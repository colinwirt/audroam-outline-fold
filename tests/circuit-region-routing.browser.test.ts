import { mkdirSync } from 'node:fs';
import { afterEach, describe, expect, it } from 'vitest';
import { openMap, type MapPage } from './helpers/mapPage.js';
import { parse, serialize, toHtml } from '../src/index.js';
import { wireSelfLoop } from '../src/pinWires.js';

let current: MapPage | null = null;
afterEach(async () => { await current?.close(); current = null; });

const MULTI_CIRCUIT_BENCH_NOTE = [
  '- Test bench',
  '  - Lamp circuit <circuit:lamps>',
  '    - Supply plug <p:12v,g12,g5,5v> <a:sp1>',
  '    - Emerald lamp <p:a,k> <a:el>',
  '      - Hub board <p:t1@n,t2@n,ra@n,rk@n,t3@n,u1..6@w,ya@e,yk@e,g1..5@e,ga@s,gk@s,-@s,-@s,-@s> <a:hb1>',
  '        - Ruby lamp <p:a@w,k@w> <a:rl>',
  '        - Amber lamp <p:a@w,k@w> <a:al>',
  '  - Wide unrelated notes branch with a long heading that must never disturb circuit columns',
  '    - Untagged pin text outside any circuit <p:x@e,y@w> <a:ut1>',
  '  - Driver circuit <cct:driver>',
  '    - Relay input <p:v1,v2,v3,g1> <a:ri1>',
  '      - Driver board <p:d1..6@w,o1..6@e> <a:db1>',
  '        - Load bank <p:p1..4@w> <a:lb1>',
  '',
  '--- data ---',
  'net.p1/colour: red',
  'net.p1/pins: sp1.5v hb1.u3',
  'net.g10/colour: black',
  'net.g10/pins: sp1.g12 hb1.g5',
  'net.e1/colour: green',
  'net.e1/pins: el.a hb1.ga',
  'net.e2/colour: black',
  'net.e2/pins: el.k hb1.gk',
  'net.r1/colour: red',
  'net.r1/pins: hb1.ra rl.a',
  'net.r2/colour: black',
  'net.r2/pins: hb1.rk rl.k',
  'net.a1/colour: yellow',
  'net.a1/pins: hb1.ya al.a',
  'net.a2/colour: black',
  'net.a2/pins: hb1.yk al.k',
  'net.d1/colour: red',
  'net.d1/pins: ri1.v1 db1.d1',
  'net.d2/colour: orange',
  'net.d2/pins: ri1.v2 db1.d2',
  'net.d3/colour: green',
  'net.d3/pins: db1.o1 lb1.p1',
  'net.d4/colour: blue',
  'net.d4/pins: db1.o2 lb1.p2',
  '---',
  '',
].join('\n');

interface Pt { x: number; y: number }
interface Rect { x: number; y: number; w: number; h: number }
interface WireDump { region: string; net: string; d: string; pts: Pt[] }

function parsePathSegments(d: string): { a: Pt; b: Pt }[] {
  const tokens = d.match(/[MLQ]|-?\d+(?:\.\d+)?/g) ?? [];
  const segs: { a: Pt; b: Pt }[] = [];
  let i = 0;
  let cur: Pt | null = null;
  while (i < tokens.length) {
    const cmd = tokens[i]!;
    if (cmd === 'M') {
      cur = { x: Number(tokens[i + 1]), y: Number(tokens[i + 2]) };
      i += 3;
    } else if (cmd === 'L') {
      const next = { x: Number(tokens[i + 1]), y: Number(tokens[i + 2]) };
      if (cur) segs.push({ a: cur, b: next });
      cur = next;
      i += 3;
    } else if (cmd === 'Q') {
      const end = { x: Number(tokens[i + 3]), y: Number(tokens[i + 4]) };
      cur = end;
      i += 5;
    } else {
      i++;
    }
  }
  return segs;
}

describe('isolated <circuit>/<cct> regions and zero-overlap routing in Chromium', () => {
  it('routes multi-circuit note with 0 board crossings, 0 vertical/horizontal overlaps, 0 self-loops, 0 console errors, and untagged opt-out', async () => {
    // Outline + Text smoke check
    const doc = parse(MULTI_CIRCUIT_BENCH_NOTE, { sessionIds: true });
    expect(serialize(doc)).toBe(MULTI_CIRCUIT_BENCH_NOTE);
    const html = toHtml(doc);
    expect(html).toContain('Lamp circuit');
    expect(html).toContain('Driver circuit');

    current = await openMap(MULTI_CIRCUIT_BENCH_NOTE, { viewport: { width: 1600, height: 1000 } });
    expect(current.errors).toEqual([]);

    // Save clean Chromium screenshot of the rendered invented circuit
    mkdirSync('/workspace/mockups', { recursive: true });
    await current.page.screenshot({ path: '/workspace/mockups/pinout-circuit-region-v0754.png' });

    const data = await current.page.evaluate(() => {
      const regions = [...document.querySelectorAll('.map-circuit-wires')].map((g) => g.getAttribute('data-circuit-region') ?? '');
      const untaggedNode = [...document.querySelectorAll('.map-node')].find((n) => n.textContent?.includes('Untagged pin text'));
      const untaggedHasPins = !!untaggedNode?.querySelector('.map-pin-ports, .map-pin');
      const pills: { region: string; x: number; y: number; w: number; h: number }[] = [];
      for (const n of document.querySelectorAll('.map-node')) {
        const r = n.querySelector('rect.map-pill');
        if (!r) continue;
        pills.push({
          region: n.getAttribute('data-circuit-region') ?? '',
          x: Number(r.getAttribute('x')),
          y: Number(r.getAttribute('y')),
          w: Number(r.getAttribute('width')),
          h: Number(r.getAttribute('height')),
        });
      }
      const wires: { region: string; net: string; d: string }[] = [];
      for (const p of document.querySelectorAll<SVGPathElement>('.map-circuit-wires path.map-pin-wire')) {
        const g = p.closest('.map-circuit-wires');
        wires.push({
          region: g?.getAttribute('data-circuit-region') ?? '',
          net: p.getAttribute('data-net') ?? '',
          d: p.getAttribute('d') ?? '',
        });
      }
      return { regions, untaggedHasPins, pills, wires };
    });

    expect(data.regions.length).toBe(2);
    expect(data.untaggedHasPins).toBe(false);
    expect(data.wires.length).toBe(12);

    const parsedWires: (WireDump & { segs: { a: Pt; b: Pt }[] })[] = data.wires.map((w) => {
      const segs = parsePathSegments(w.d);
      const pts: Pt[] = segs.length ? [segs[0]!.a, ...segs.map((s) => s.b)] : [];
      return { ...w, pts, segs };
    });

    // 1. Zero self-loops
    const selfLoops: string[] = [];
    for (const w of parsedWires) {
      const loop = wireSelfLoop(w.pts);
      if (loop) selfLoops.push(`${w.net}: ${loop}`);
    }
    expect(selfLoops).toEqual([]);

    // 2. Zero board crossings (ignoring endpoint stubs entering/leaving the wire's own terminal pins)
    const crossings: string[] = [];
    for (const w of parsedWires) {
      for (let idx = 0; idx < w.segs.length; idx++) {
        const { a, b } = w.segs[idx]!;
        const isTerminal = idx === 0 || idx === w.segs.length - 1;
        const x0 = Math.min(a.x, b.x);
        const x1 = Math.max(a.x, b.x);
        const y0 = Math.min(a.y, b.y);
        const y1 = Math.max(a.y, b.y);
        for (const p of data.pills) {
          if (isTerminal) {
            const end = idx === 0 ? a : b;
            const inThisPill = end.x >= p.x - 1 && end.x <= p.x + p.w + 1 && end.y >= p.y - 1 && end.y <= p.y + p.h + 1;
            if (inThisPill) continue;
          }
          if (x1 > p.x + 2 && x0 < p.x + p.w - 2 && y1 > p.y + 2 && y0 < p.y + p.h - 2) {
            crossings.push(`${w.net} seg ${idx} (${a.x},${a.y} -> ${b.x},${b.y}) crosses pill (${p.x},${p.y},${p.w}x${p.h})`);
          }
        }
      }
    }
    expect(crossings).toEqual([]);

    // 3. Zero overlapping vertical segments (within 2px in x and overlapping y)
    const verts: { net: string; x: number; y0: number; y1: number }[] = [];
    const horizs: { net: string; y: number; x0: number; x1: number }[] = [];
    for (const w of parsedWires) {
      for (const { a, b } of w.segs) {
        if (Math.abs(a.x - b.x) < 0.5 && Math.abs(a.y - b.y) > 2) {
          verts.push({ net: w.net, x: a.x, y0: Math.min(a.y, b.y), y1: Math.max(a.y, b.y) });
        } else if (Math.abs(a.y - b.y) < 0.5 && Math.abs(a.x - b.x) > 2) {
          horizs.push({ net: w.net, y: a.y, x0: Math.min(a.x, b.x), x1: Math.max(a.x, b.x) });
        }
      }
    }
    const vertOverlaps: string[] = [];
    for (let i = 0; i < verts.length; i++) {
      for (let j = i + 1; j < verts.length; j++) {
        const u = verts[i]!;
        const v = verts[j]!;
        if (u.net === v.net) continue;
        if (Math.abs(u.x - v.x) <= 2 && Math.min(u.y1, v.y1) - Math.max(u.y0, v.y0) > 1) {
          vertOverlaps.push(`${u.net} (x=${u.x}, y=${u.y0}..${u.y1}) overlaps ${v.net} (x=${v.x}, y=${v.y0}..${v.y1})`);
        }
      }
    }
    expect(vertOverlaps).toEqual([]);

    // 4. Zero overlapping horizontal segments (within 2px in y and overlapping x)
    const horizOverlaps: string[] = [];
    for (let i = 0; i < horizs.length; i++) {
      for (let j = i + 1; j < horizs.length; j++) {
        const u = horizs[i]!;
        const v = horizs[j]!;
        if (u.net === v.net) continue;
        if (Math.abs(u.y - v.y) <= 2 && Math.min(u.x1, v.x1) - Math.max(u.x0, v.x0) > 1) {
          horizOverlaps.push(`${u.net} (y=${u.y}, x=${u.x0}..${u.x1}) overlaps ${v.net} (y=${v.y}, x=${v.x0}..${v.x1})`);
        }
      }
    }
    expect(horizOverlaps).toEqual([]);
  }, 60_000);
});
