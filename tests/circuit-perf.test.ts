// @vitest-environment happy-dom
import { describe, expect, it } from 'vitest';
import { parse, createMapView, indexCircuitRegions, sliceCircuitRegions } from '../src/index.js';
import { _wireRegionCacheStats } from '../src/mapView.js';

function heavyCircuitNote(extraBranch = 'Unrelated notes'): string {
  const lines = ['- Bench', `  - ${extraBranch}`, '  - Big circuit <circuit:big>'];
  for (let i = 1; i <= 4; i++) {
    lines.push(`    - Source ${i} <p:p1..8@e> <a:s${i}>`);
    lines.push(`      - Sink ${i} <p:p1..8@w> <a:k${i}>`);
  }
  lines.push('', '--- data ---');
  let w = 0;
  for (let i = 1; i <= 4; i++) {
    for (let p = 1; p <= 8; p++) {
      w++;
      lines.push(`net.w${w}/colour: red`);
      lines.push(`net.w${w}/pins: s${i}.p${p} k${i}.p${((p + 2) % 8) + 1}`);
    }
  }
  lines.push('---', '');
  return lines.join('\n');
}

describe('circuit region caching and wire-heavy performance', () => {
  it('memoizes indexCircuitRegions per doc via WeakMap', () => {
    const doc = parse(heavyCircuitNote(), { sessionIds: true });
    const first = indexCircuitRegions(doc);
    const second = indexCircuitRegions(doc);
    expect(second).toBe(first);
    expect(sliceCircuitRegions(doc)).toBe(first.regions);
  });

  it('reuses routed wire SVG for unchanged circuit regions on unrelated repaints', () => {
    const host = document.createElement('div');
    Object.defineProperty(host, 'clientWidth', { value: 1200, configurable: true });
    Object.defineProperty(host, 'clientHeight', { value: 800, configurable: true });
    document.body.appendChild(host);

    let doc = parse(heavyCircuitNote('Notes v1'), { sessionIds: true });
    let layout: Record<string, unknown> = {};
    const api = createMapView(host, {
      getDoc: () => doc,
      setDoc: (d) => { doc = d; },
      getLayout: () => layout, getFocusId: () => '', setFocusId: () => {},
      setLayout: (l) => { layout = l as Record<string, unknown>; },
    });
    api.paint();

    const before = _wireRegionCacheStats();
    // Repainting with the same circuit geometry hits the per-region wire SVG cache.
    api.paint();
    const afterSame = _wireRegionCacheStats();
    expect(afterSame.hits).toBeGreaterThan(before.hits);
    expect(afterSame.misses).toBe(before.misses);

    // Editing an unrelated branch that does not move the circuit boards still hits the wire cache.
    doc = parse(heavyCircuitNote('Notes v2'), { sessionIds: true });
    const t0 = performance.now();
    api.paint();
    const elapsed = performance.now() - t0;
    const afterUnrelated = _wireRegionCacheStats();
    expect(afterUnrelated.hits).toBeGreaterThan(afterSame.hits);
    expect(elapsed).toBeLessThan(150);

    
    host.remove();
  });

  it('routes a 32-wire circuit quickly and caches repeated paints', () => {
    const doc = parse(heavyCircuitNote('Perf bench'), { sessionIds: true });
    const host = document.createElement('div');
    Object.defineProperty(host, 'clientWidth', { value: 1200, configurable: true });
    Object.defineProperty(host, 'clientHeight', { value: 800, configurable: true });
    document.body.appendChild(host);

    let layout: Record<string, unknown> = {};
    const t0 = performance.now();
    const api = createMapView(host, {
      getDoc: () => doc,
      setDoc: () => {},
      getLayout: () => layout, getFocusId: () => '', setFocusId: () => {},
      setLayout: (l) => { layout = l as Record<string, unknown>; },
    });
    api.paint();
    const firstPaintMs = performance.now() - t0;
    expect(host.querySelectorAll('.map-pin-wire').length).toBe(32);
    expect(firstPaintMs).toBeLessThan(500);

    const t1 = performance.now();
    api.paint();
    const cachedPaintMs = performance.now() - t1;
    expect(cachedPaintMs).toBeLessThan(80);
    console.log(`[perf] 32-wire firstPaint=${firstPaintMs.toFixed(1)}ms, cachedPaint=${cachedPaintMs.toFixed(1)}ms`);

    
    host.remove();
  });
});
