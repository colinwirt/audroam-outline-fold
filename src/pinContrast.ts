type Rgb = [number, number, number];

const DARK_INK = '#000000';
const LIGHT_INK = '#ffffff';

function parseRgb(value: string): { rgb: Rgb; alpha: number } | null {
  const m = /^rgba?\(\s*([\d.]+)[,\s]+([\d.]+)[,\s]+([\d.]+)(?:[,\s/]+([\d.]+%?))?\s*\)/.exec(value.trim());
  if (m) {
    const a = m[4] === undefined ? 1 : m[4].endsWith('%') ? Number(m[4].slice(0, -1)) / 100 : Number(m[4]);
    return { rgb: [Number(m[1]), Number(m[2]), Number(m[3])], alpha: a };
  }
  const h = /^#([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(value.trim());
  if (!h) return null;
  const s = h[1]!.length === 3 ? [...h[1]!].map((c) => c + c).join('') : h[1]!;
  return { rgb: [0, 2, 4].map((i) => parseInt(s.slice(i, i + 2), 16)) as Rgb, alpha: 1 };
}

function luminance([r, g, b]: Rgb): number {
  const lin = (c: number) => {
    const v = c / 255;
    return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b);
}

/** WCAG contrast ratio between two colours. */
export function contrastRatio(a: Rgb, b: Rgb): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x) as [number, number];
  return (hi + 0.05) / (lo + 0.05);
}

const mix = (top: Rgb, alpha: number, under: Rgb): Rgb => top.map((c, i) => c * alpha + under[i]! * (1 - alpha)) as Rgb;

/**
 * Ink for a label on `fill`: dark on light fills, light on dark fills, whichever
 * contrasts more. `opacity` and `under` give the colour actually painted when the
 * fill is translucent.
 */
export function labelInk(fill: string, opacity = 1, under = '#0a1f28'): string | null {
  const f = parseRgb(fill);
  if (!f) return null;
  const u = parseRgb(under)?.rgb ?? [10, 31, 40];
  const painted = mix(f.rgb, f.alpha * opacity, u);
  const dark = parseRgb(DARK_INK)!.rgb;
  const light = parseRgb(LIGHT_INK)!.rgb;
  return contrastRatio(painted, dark) >= contrastRatio(painted, light) ? DARK_INK : LIGHT_INK;
}

function backgroundBehind(el: Element): string {
  for (let n: Element | null = el; n; n = n.parentElement) {
    const bg = getComputedStyle(n).backgroundColor;
    const p = parseRgb(bg);
    if (p && p.alpha > 0.5) return bg;
  }
  const svgBg = el.closest('svg')?.querySelector(':scope > rect');
  return svgBg ? getComputedStyle(svgBg).fill : '#0a1f28';
}

function inkFor(pin: Element): void {
  const cell = pin.querySelector<SVGRectElement>('.map-pin-cell');
  const label = pin.querySelector<SVGTextElement>('.map-pin-label');
  if (!cell || !label) return;
  const cs = getComputedStyle(cell);
  const ink = labelInk(cs.fill, Number(cs.fillOpacity || '1'), backgroundBehind(cell));
  if (ink) label.style.fill = ink;
}

const hoverBound = new WeakSet<EventTarget>();

/** Sets each pin label's ink from the fill its pill is painted with, again while hovered. */
export function applyPinLabelContrast(root: ParentNode): void {
  for (const pin of root.querySelectorAll<SVGGElement>('.map-pin')) inkFor(pin);
  if (root instanceof EventTarget && !hoverBound.has(root)) {
    hoverBound.add(root);
    const again = (e: Event) => {
      const pin = (e.target as Element | null)?.closest?.('.map-pin');
      if (pin) requestAnimationFrame(() => inkFor(pin));
    };
    root.addEventListener('pointerover', again);
    root.addEventListener('pointerout', again);
  }
}
