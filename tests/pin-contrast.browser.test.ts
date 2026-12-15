import { afterEach, describe, expect, it } from 'vitest';
import { openMap, type MapPage } from './helpers/mapPage.js';
import { wireColoursNote } from './fixtures/wire-colours-note.js';

let current: MapPage | null = null;
afterEach(async () => { await current?.close(); current = null; });

interface Sample { label: string; text: string; colour?: string; textColour: string; fill: string; ratio: number }

async function samples(page: MapPage['page'], selector: string, cellSel: string): Promise<Sample[]> {
  return page.evaluate(([selector, cellSel]) => {
    const parse = (s: string) => {
      const m = /rgba?\(([^)]+)\)/.exec(s);
      const p = m![1]!.split(/[,\s/]+/).filter(Boolean).map(Number);
      return { rgb: p.slice(0, 3), a: p.length > 3 ? p[3]! : 1 };
    };
    const lum = (c: number[]) => {
      const [r, g, b] = c.map((v) => { const x = v / 255; return x <= 0.04045 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4; });
      return 0.2126 * r! + 0.7152 * g! + 0.0722 * b!;
    };
    const bgOf = (el: Element) => {
      const r = el.closest('svg')?.querySelector(':scope > rect');
      return r ? parse(getComputedStyle(r).fill).rgb : [10, 31, 40];
    };
    return [...document.querySelectorAll(selector)].map((node) => {
      const cell = node.querySelector(cellSel)!;
      const text = node.querySelector('text')!;
      const cs = getComputedStyle(cell);
      const f = parse(cs.fill);
      const alpha = f.a * Number(cs.fillOpacity || '1');
      const under = bgOf(cell);
      const fill = f.rgb.map((c, i) => c * alpha + under[i]! * (1 - alpha));
      const ink = parse(getComputedStyle(text).fill).rgb;
      const [hi, lo] = [lum(fill), lum(ink)].sort((a, b) => b - a) as [number, number];
      return { label: node.getAttribute('data-pin-anchor') ?? '', text: text.textContent ?? '', colour: node.getAttribute('data-pin-colour') ?? '', textColour: getComputedStyle(text).fill, fill: cs.fill, ratio: (hi + 0.05) / (lo + 0.05) };
    });
  }, [selector, cellSel] as const);
}

for (const light of [false, true]) {
  describe(`pin label contrast (${light ? 'light' : 'dark'} theme, invented note)`, () => {
    it('every pin label, on every wire colour and on pins with no net, is at least 4.5:1 against its pill', async () => {
      current = await openMap(wireColoursNote(), { light });
      const pins = await samples(current.page, '.map-pin', '.map-pin-cell');
      expect(pins.length).toBeGreaterThan(20);
      const colours = new Set(pins.map((p) => p.colour || 'none'));
      for (const c of ['red', 'black', 'orange', 'green', 'yellow', 'blue', 'blue', 'white', 'purple', 'brown', 'none']) expect(colours).toContain(c);
      const low = pins.filter((p) => p.ratio < 4.5).map((p) => `${p.label} "${p.text}" ${p.textColour} on ${p.fill} = ${p.ratio.toFixed(2)}`);
      expect(low).toEqual([]);
    }, 60_000);

    it('wire colour-name labels are at least 4.5:1 against their tag', async () => {
      current = await openMap(wireColoursNote(), { light });
      const tags = await samples(current.page, '.map-pin-wire-tag', 'rect');
      expect(tags.length).toBeGreaterThan(5);
      expect(tags.filter((t) => t.ratio < 4.5).map((t) => `${t.text} ${t.ratio.toFixed(2)}`)).toEqual([]);
    }, 60_000);
  });
}

describe('pin label contrast on recoloured pills', () => {
  it('picks dark ink on light pill fills and light ink on dark pill fills', async () => {
    current = await openMap(wireColoursNote());
    const page = current.page;
    const fills: Record<string, string> = { red: '#e0302f', black: '#151515', orange: '#f0801a', green: '#2faa3f', yellow: '#e6bc00', blue: '#3b82f6', white: '#f5f5f5' };
    for (const [name, fill] of Object.entries(fills)) {
      await page.evaluate((fill) => {
        for (const c of document.querySelectorAll<SVGElement>('.map-pin-cell')) c.style.fill = fill;
        for (const p of document.querySelectorAll('.map-pin')) p.dispatchEvent(new PointerEvent('pointerover', { bubbles: true }));
      }, fill);
      await page.waitForTimeout(80);
      const pins = await samples(page, '.map-pin', '.map-pin-cell');
      const low = pins.filter((p) => p.ratio < 4.5);
      expect(low.map((p) => `${name}: ${p.textColour} ${p.ratio.toFixed(2)}`)).toEqual([]);
      const ink = pins[0]!.textColour;
      const expectDark = ['red', 'orange', 'green', 'yellow', 'blue', 'white'].includes(name);
      expect(ink, name).toBe(expectDark ? 'rgb(0, 0, 0)' : 'rgb(255, 255, 255)');
    }
  }, 60_000);
});
