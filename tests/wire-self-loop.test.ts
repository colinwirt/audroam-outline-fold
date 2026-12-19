import { describe, expect, it } from 'vitest';
import { pinWiresSvg, wireSelfLoop, type PinWire, type WirePort } from '../src/pinWires.js';

const at = (x: number, y: number) => ({ x, y });

/** Recover polyline corners from a rounded SVG path (M, Q control points, final L). */
function pathCorners(d: string): { x: number; y: number }[] {
  const tokens = d.match(/[MLQ]|-?\d+(?:\.\d+)?/g) ?? [];
  const pts: { x: number; y: number }[] = [];
  let lastL: { x: number; y: number } | null = null;
  for (let i = 0; i < tokens.length; ) {
    const cmd = tokens[i++];
    if (cmd === 'M') {
      pts.push({ x: Number(tokens[i++]), y: Number(tokens[i++]) });
    } else if (cmd === 'Q') {
      pts.push({ x: Number(tokens[i++]), y: Number(tokens[i++]) });
      i += 2;
      lastL = null;
    } else if (cmd === 'L') {
      lastL = { x: Number(tokens[i++]), y: Number(tokens[i++]) };
    }
  }
  if (lastL) pts.push(lastL);
  return pts;
}

function svgWirePaths(svg: string): { net: string; d: string }[] {
  const out: { net: string; d: string }[] = [];
  const re = /class="map-pin-wire"(?: data-net="([^"]*)")?[^>]* d="([^"]*)"/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(svg))) out.push({ net: m[1] ?? '', d: m[2]! });
  return out;
}

describe('a wire must not loop over itself', () => {
  it('allows an elbow that never meets an earlier stretch', () => {
    expect(wireSelfLoop([at(0, 0), at(40, 0), at(40, 30)])).toBeNull();
  });

  it('allows a lane that continues in the same direction', () => {
    expect(wireSelfLoop([at(0, 0), at(20, 0), at(50, 0), at(50, 10)])).toBeNull();
  });

  it('fails when the stroke runs back along itself', () => {
    expect(wireSelfLoop([at(0, 0), at(40, 0), at(10, 0)])).toMatch(/same line/);
  });

  it('fails when two stretches cross', () => {
    expect(wireSelfLoop([at(0, 0), at(30, 0), at(30, 10), at(10, 10), at(10, -10)])).toMatch(/cross/);
  });

  it('fails when the stroke comes back to a point it already left', () => {
    expect(wireSelfLoop([at(0, 0), at(20, 0), at(20, 10), at(0, 10), at(0, 0)])).toMatch(/cross/);
  });

  it('routed wires including laned bypass routes have zero self-loops', () => {
    const pillA = { x: 0, y: 100, w: 100, h: 60 };
    const pillB = { x: 300, y: 100, w: 100, h: 60 };
    const edge = (anchor: string, x: number, y: number, side: WirePort['side'], pill: typeof pillA): WirePort => ({
      anchor, x, y, side,
      cell: { x: x - 20, y: y - 8, w: 40, h: 16 },
      grid: pill,
      pill,
    });
    const ports = new Map<string, WirePort>([
      ['a.n', edge('a.n', 50, 100, 'n', pillA)],
      ['a.e', edge('a.e', 100, 130, 'e', pillA)],
      ['b.w', edge('b.w', 300, 130, 'w', pillB)],
      ['b.n', edge('b.n', 350, 100, 'n', pillB)],
    ]);
    const wires: PinWire[] = [
      { net: 'tx', colour: 'yellow', pins: ['a.n', 'b.n'], route: 'bottom' },
      { net: 'rx', colour: 'green', pins: ['a.e', 'b.w'], route: 'top' },
    ];
    const svg = pinWiresSvg(wires, ports, [pillA, pillB]);
    const drawn = svgWirePaths(svg);
    expect(drawn).toHaveLength(2);
    for (const w of drawn) {
      expect(wireSelfLoop(pathCorners(w.d)), w.net).toBeNull();
    }
  });
});
