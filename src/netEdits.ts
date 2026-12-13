import type { OutlineFoldDoc } from './types.js';
import type { TrailerSlot } from './trailingBlocks.js';

export interface NetRecord {
  name: string;
  colour: string;
  pins: string[];
  route: string;
}

export const WIRE_PALETTE = ['red', 'black', 'orange', 'yellow', 'green', 'blue', 'purple', 'brown', 'grey', 'white'] as const;

const FIELD_LINE = /^([ \t]*)net\.([^/\s]+)\/([A-Za-z][\w-]*)[ \t]*:[ \t]*(.*?)[ \t\r]*$/;
const ANY_FIELD = /^[ \t]*([A-Za-z0-9][A-Za-z0-9_.-]*)\/([A-Za-z][\w-]*)[ \t]*:[ \t]*(.*?)[ \t\r]*$/;

type RawSlot = Extract<TrailerSlot, { block: 'raw' }>;

function dataSlot(doc: Pick<OutlineFoldDoc, 'trailer'>): RawSlot | null {
  for (const s of doc.trailer ?? []) if (s.block === 'raw' && s.name === 'data') return s;
  return null;
}

/** Every net in the data block, including nets with fewer than two pins, in block order. */
export function readNetRecords(doc: Pick<OutlineFoldDoc, 'trailer'>): NetRecord[] {
  const out = new Map<string, NetRecord>();
  const slot = dataSlot(doc);
  if (!slot) return [];
  for (const line of slot.text.split('\n')) {
    const m = ANY_FIELD.exec(line);
    if (!m || !m[1]!.startsWith('net.')) continue;
    const name = m[1]!.slice(4);
    const rec = out.get(name) ?? { name, colour: '', pins: [], route: '' };
    const field = m[2]!.toLowerCase();
    if (field === 'pins') rec.pins = m[3]!.split(/[\s,]+/).filter(Boolean);
    else if (field === 'colour' || field === 'color') rec.colour = m[3]!.trim().toLowerCase();
    else if (field === 'route') rec.route = m[3]!.trim().toLowerCase();
    out.set(name, rec);
  }
  return [...out.values()];
}

function withData(doc: OutlineFoldDoc, edit: (lines: string[]) => string[]): boolean {
  const trailer = doc.trailer ? [...doc.trailer] : [];
  const i = trailer.findIndex((s) => s.block === 'raw' && s.name === 'data');
  if (i < 0) {
    const lines = edit([]);
    if (!lines.length) return false;
    const block = ['--- data ---', ...lines, '---'].join('\n');
    trailer.push({ block: 'raw', name: 'data', text: block });
    doc.trailer = trailer;
    return true;
  }
  const slot = trailer[i] as RawSlot;
  const all = slot.text.split('\n');
  const body = all.slice(1, -1);
  const next = edit(body);
  if (next.join('\n') === body.join('\n')) return false;
  trailer[i] = { ...slot, text: [all[0]!, ...next, all[all.length - 1]!].join('\n') };
  doc.trailer = trailer;
  return true;
}

const linesOf = (lines: string[], name: string) =>
  lines.map((l, i) => ({ l, i, m: FIELD_LINE.exec(l) })).filter((x) => x.m && x.m[2] === name);

function setField(lines: string[], name: string, field: string, value: string | null): string[] {
  const mine = linesOf(lines, name).filter((x) => x.m![3]!.toLowerCase() === field || (field === 'colour' && x.m![3]!.toLowerCase() === 'color'));
  const out = [...lines];
  if (mine.length) {
    const keep = mine[mine.length - 1]!;
    for (const x of mine) {
      if (value === null) out[x.i] = '';
      else if (x === keep) out[x.i] = `${x.m![1]}net.${name}/${x.m![3]}: ${value}`;
    }
    return value === null ? out.filter((l, i) => !(mine.some((x) => x.i === i))) : out;
  }
  if (value === null) return out;
  const all = linesOf(lines, name);
  const at = all.length ? all[all.length - 1]!.i + 1 : out.length;
  const indent = all.length ? all[0]!.m![1]! : (/^([ \t]*)\S/.exec(out.find((l) => l.trim()) ?? '')?.[1] ?? '');
  out.splice(at, 0, `${indent}net.${name}/${field}: ${value}`);
  return out;
}

export function setNetColour(doc: OutlineFoldDoc, name: string, colour: string): boolean {
  return withData(doc, (lines) => setField(lines, name, 'colour', colour));
}

/** `top` or `bottom` writes the route line; null (Auto) removes it. */
export function setNetRoute(doc: OutlineFoldDoc, name: string, route: 'top' | 'bottom' | null): boolean {
  return withData(doc, (lines) => setField(lines, name, 'route', route));
}

export function setNetPins(doc: OutlineFoldDoc, name: string, pins: readonly string[]): boolean {
  return withData(doc, (lines) => setField(lines, name, 'pins', pins.join(' ')));
}

export function deleteNet(doc: OutlineFoldDoc, name: string): boolean {
  return withData(doc, (lines) => lines.filter((l) => FIELD_LINE.exec(l)?.[2] !== name));
}

const NAME_OK = /^[^/\s:]+$/;

export function renameNet(doc: OutlineFoldDoc, from: string, to: string): boolean {
  if (!NAME_OK.test(to) || from === to) return false;
  if (readNetRecords(doc).some((n) => n.name === to)) return false;
  return withData(doc, (lines) =>
    lines.map((l) => {
      const m = FIELD_LINE.exec(l);
      if (!m || m[2] !== from) return l;
      const at = m[1]!.length + 'net.'.length;
      return l.slice(0, at) + to + l.slice(at + from.length);
    }),
  );
}

/** Adds a net with its pins, a colour and no route, after the last net line. */
export function addNet(doc: OutlineFoldDoc, name: string, pins: readonly string[], colour: string): boolean {
  if (!NAME_OK.test(name) || readNetRecords(doc).some((n) => n.name === name)) return false;
  return withData(doc, (lines) => {
    let at = lines.length;
    for (let i = lines.length - 1; i >= 0; i--) if (FIELD_LINE.test(lines[i]!)) { at = i + 1; break; }
    const indent = /^([ \t]*)\S/.exec(lines.find((l) => l.trim()) ?? '')?.[1] ?? '';
    const out = [...lines];
    out.splice(at, 0, `${indent}net.${name}/colour: ${colour}`, `${indent}net.${name}/pins: ${pins.join(' ')}`);
    return out;
  });
}

/** A name for a new net: a supply name when a pin is named for one, else n1, n2, … */
export function suggestNetName(pins: readonly string[], taken: ReadonlySet<string>): string {
  const hints: [RegExp, string][] = [
    [/(^|[._])(5v|v_?5)($|[._])/i, '5v'],
    [/(^|[._])(3v3|3\.3v|v_?3v3)($|[._])/i, '3v3'],
    [/(^|[._])(gnd|ground|vss)($|[._])/i, 'gnd'],
    [/(^|[._])(12v)($|[._])/i, '12v'],
  ];
  for (const p of pins) {
    const pin = p.slice(p.indexOf('.') + 1);
    for (const [re, name] of hints) if (re.test(pin) && !taken.has(name)) return name;
  }
  for (let i = 1; ; i++) if (!taken.has(`n${i}`)) return `n${i}`;
}
