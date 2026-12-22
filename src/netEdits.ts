import type { OutlineFoldDoc } from './types.js';
import type { TrailerSlot } from './trailingBlocks.js';

export interface NetRecord {
  name: string;
  colour: string;
  pins: string[];
  route: string;
  exits: Record<string, string>;
  /** Where this net uses the hole. Absent means the top of the pin header. */
  faces: Record<string, PinSeat>;
}

/** Top or bottom of the pin header, or the PCB / matrix pad between them. */
export type PinSeat = 'top' | 'pad' | 'bottom';

export const WIRE_PALETTE = ['red', 'black', 'orange', 'yellow', 'green', 'blue', 'purple', 'brown', 'grey', 'white'] as const;

const FIELD_LINE = /^([ \t]*)net\.([^/\s]+)\/([A-Za-z][\w-]*)[ \t]*:[ \t]*(.*?)[ \t\r]*$/;

export function netLineKey(line: string): string | null {
  const m = FIELD_LINE.exec(line);
  return m ? `net.${m[2]}` : null;
}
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
    const rec = out.get(name) ?? { name, colour: '', pins: [], route: '', exits: {}, faces: {} };
    const field = m[2]!.toLowerCase();
    if (field === 'pins') rec.pins = m[3]!.split(/[\s,]+/).filter(Boolean);
    else if (field === 'colour' || field === 'color') rec.colour = m[3]!.trim().toLowerCase();
    else if (field === 'route') rec.route = m[3]!.trim().toLowerCase();
    else if (field === 'exit') {
      rec.exits = {};
      for (const part of m[3]!.split(',')) {
        const [pin, side] = part.trim().split(/\s+/);
        if (pin && side) rec.exits[pin] = side.toLowerCase();
      }
    } else if (field === 'face') {
      rec.faces = {};
      for (const part of m[3]!.split(',')) {
        const [pin, side] = part.trim().split(/\s+/);
        const face = side?.toLowerCase();
        if (pin && (face === 'top' || face === 'pad' || face === 'bottom')) rec.faces[pin] = face;
      }
    }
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

const EXIT_SIDES = new Set(['left', 'right', 'up', 'down']);

/** One pin's leave side. Null removes that pin from the exit line, and removes the line when none remain. */
export function setNetExit(doc: OutlineFoldDoc, name: string, pin: string, side: 'left' | 'right' | 'up' | 'down' | null): boolean {
  if (side && !EXIT_SIDES.has(side)) return false;
  return withData(doc, (lines) => {
    const line = linesOf(lines, name).filter((x) => x.m![3]!.toLowerCase() === 'exit').at(-1);
    const order: string[] = [];
    const map = new Map<string, string>();
    if (line) {
      for (const part of line.m![4]!.split(',')) {
        const [p, s] = part.trim().split(/\s+/);
        if (!p || !s || map.has(p)) continue;
        order.push(p);
        map.set(p, s.toLowerCase());
      }
    }
    if (side) {
      if (!map.has(pin)) order.push(pin);
      map.set(pin, side);
    } else {
      map.delete(pin);
      const at = order.indexOf(pin);
      if (at >= 0) order.splice(at, 1);
    }
    const value = order.filter((p) => map.has(p)).map((p) => `${p} ${map.get(p)}`).join(', ');
    return setField(lines, name, 'exit', value || null);
  });
}

export function setNetPins(doc: OutlineFoldDoc, name: string, pins: readonly string[]): boolean {
  return withData(doc, (lines) => setField(lines, name, 'pins', pins.join(' ')));
}

/** Writes `id/field: value` in the data block. Null removes the line. */
export function setDataField(doc: OutlineFoldDoc, id: string, field: string, value: string | null): boolean {
  return withData(doc, (lines) => {
    const want = field.toLowerCase();
    const hits = lines.map((l, i) => ({ l, i, m: ANY_FIELD.exec(l) })).filter((x) => x.m && x.m[1] === id && x.m[2]!.toLowerCase() === want);
    const out = [...lines];
    if (hits.length) {
      const keep = hits[hits.length - 1]!;
      const drop = new Set(hits.map((x) => x.i));
      if (value !== null) {
        drop.delete(keep.i);
        const indent = /^[ \t]*/.exec(keep.l)![0];
        out[keep.i] = `${indent}${id}/${keep.m![2]}: ${value}`;
      }
      return out.filter((_, i) => !drop.has(i));
    }
    if (value === null) return out;
    const indent = /^([ \t]*)\S/.exec(out.find((l) => l.trim()) ?? '')?.[1] ?? '';
    out.push(`${indent}${id}/${field}: ${value}`);
    return out;
  });
}

/** Puts a pin token back to its name, dropping a second copy of the same pin. */
function dropUnderside(value: string, base: string): string {
  const under = `${base}_`;
  let seen = false;
  let out = '';
  for (const t of value.split(/(\s+|,)/)) {
    if (t !== base && t !== under) {
      out += t;
      continue;
    }
    if (seen) continue;
    seen = true;
    out += base;
  }
  return out.replace(/[ \t]{2,}/g, ' ').replace(/\s+,/g, ',').replace(/,\s*,/g, ',').replace(/^[ \t,]+|[ \t,]+$/g, '');
}

/** Rewrites one exit pin, keeping the first side when both faces were named. */
function renameExitPin(value: string, from: string, to: string): string {
  const order: string[] = [];
  const map = new Map<string, string>();
  for (const part of value.split(',')) {
    const [p, s] = part.trim().split(/\s+/);
    if (!p || !s) continue;
    const pin = p === from ? to : p;
    if (!map.has(pin)) order.push(pin);
    if (p === from || !map.has(pin)) map.set(pin, s);
  }
  return order.map((p) => `${p} ${map.get(p)}`).join(', ');
}

/**
 * Which end of a through pin this one wire plugs into. The pin keeps its name.
 * A stored `owner.pin_` on this net is put back to `owner.pin`. The hole and any other net stay as they are.
 */
export function setNetPinFace(doc: OutlineFoldDoc, name: string, pin: string, face: PinSeat): boolean {
  const base = pin.endsWith('_') ? pin.slice(0, -1) : pin;
  if (!base) return false;
  const under = `${base}_`;
  return withData(doc, (lines) => {
    const out = lines.map((l) => {
      const m = FIELD_LINE.exec(l);
      if (!m || m[2] !== name) return l;
      const field = m[3]!.toLowerCase();
      const value = field === 'pins' ? dropUnderside(m[4]!, base) : field === 'exit' ? renameExitPin(m[4]!, under, base) : m[4]!;
      if (value === m[4]) return l;
      return `${m[1]}net.${name}/${m[3]}: ${value}`;
    });
    const order: string[] = [];
    const map = new Map<string, PinSeat>();
    const line = linesOf(out, name).filter((x) => x.m![3]!.toLowerCase() === 'face').at(-1);
    if (line) {
      for (const part of line.m![4]!.split(',')) {
        const [p, s] = part.trim().split(/\s+/);
        const side = s?.toLowerCase();
        if (!p || (side !== 'top' && side !== 'pad' && side !== 'bottom') || map.has(p)) continue;
        order.push(p);
        map.set(p, side);
      }
    }
    if (face === 'top') {
      map.delete(base);
      const at = order.indexOf(base);
      if (at >= 0) order.splice(at, 1);
    } else {
      if (!map.has(base)) order.push(base);
      map.set(base, face);
    }
    const value = order.filter((p) => map.has(p)).map((p) => `${p} ${map.get(p)}`).join(', ');
    return setField(out, name, 'face', value || null);
  });
}

/** Replaces one pin anchor in every net's pins, exit, face and bus lines, plus its own data fields. */
export function retargetPinAnchor(doc: OutlineFoldDoc, from: string, to: string): boolean {
  if (!from || from === to) return false;
  const fromUnder = `${from}_`;
  const toUnder = `${to}_`;
  return withData(doc, (lines) => {
    let changed = false;
    const out = lines.map((l) => {
      const m = ANY_FIELD.exec(l);
      if (!m) return l;
      const indent = /^[ \t]*/.exec(l)![0];
      if (m[1] === from || m[1] === fromUnder) {
        changed = true;
        const key = m[1] === fromUnder ? toUnder : to;
        return `${indent}${key}/${m[2]}: ${m[3]}`;
      }
      const field = m[2]!.toLowerCase();
      if (field !== 'pins' && field !== 'exit' && field !== 'face' && field !== 'bus') return l;
      const next = m[3]!.split(/(\s+|,)/).map((t) => (t === from ? to : t === fromUnder ? toUnder : t)).join('');
      if (next === m[3]) return l;
      changed = true;
      return `${indent}${m[1]}/${m[2]}: ${next}`;
    });
    return changed ? out : lines;
  });
}

/** Removes a cleared pin anchor from every net's pins, exit and face lines, plus its own data fields. */
export function removePinAnchor(doc: OutlineFoldDoc, anchor: string): boolean {
  if (!anchor) return false;
  const under = `${anchor}_`;
  const match = (t: string) => t === anchor || t === under;
  return withData(doc, (lines) => {
    let changed = false;
    const out: string[] = [];
    for (const l of lines) {
      const m = ANY_FIELD.exec(l);
      if (!m) { out.push(l); continue; }
      if (match(m[1]!)) { changed = true; continue; }
      const field = m[2]!.toLowerCase();
      const indent = /^[ \t]*/.exec(l)![0];
      if (field === 'pins') {
        const all = m[3]!.split(/[\s,]+/).filter(Boolean);
        const kept = all.filter((t) => !match(t));
        if (kept.length !== all.length) {
          changed = true;
          if (kept.length) out.push(`${indent}${m[1]}/${m[2]}: ${kept.join(' ')}`);
          continue;
        }
      } else if (field === 'exit' || field === 'face') {
        const parts = m[3]!.split(',').map((s) => s.trim()).filter(Boolean);
        const kept = parts.filter((part) => !match(part.split(/\s+/)[0] ?? ''));
        if (kept.length !== parts.length) {
          changed = true;
          if (kept.length) out.push(`${indent}${m[1]}/${m[2]}: ${kept.join(', ')}`);
          continue;
        }
      }
      out.push(l);
    }
    return changed ? out : lines;
  });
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

export interface NetHint {
  name: string;
  colour: string;
}

const ROLE_HINTS: [RegExp, NetHint][] = [
  [/(^|[^a-z0-9])(5v|v_?5|\+?5v)($|[^a-z0-9])/i, { name: '5v', colour: 'orange' }],
  [/(^|[^a-z0-9])(3v3|3\.3v|v_?3v3|3v3?)($|[^a-z0-9])/i, { name: '3v3', colour: 'red' }],
  [/(^|[^a-z0-9])(12v)($|[^a-z0-9])/i, { name: '12v', colour: 'orange' }],
  [/(^|[^a-z0-9])(gnd\d*|ground|vss|gnd_[hl])($|[^a-z0-9])/i, { name: 'gnd', colour: 'black' }],
  [/(^|[^a-z0-9])(tx\d*|txd)($|[^a-z0-9])/i, { name: 'tx', colour: 'green' }],
  [/(^|[^a-z0-9])(rx\d*|rxd)($|[^a-z0-9])/i, { name: 'rx', colour: 'yellow' }],
  [/(^|[^a-z0-9])(rst|reset)($|[^a-z0-9])/i, { name: 'rst', colour: 'blue' }],
  [/(^|[^a-z0-9])(en|ch_?pd|enable)($|[^a-z0-9])/i, { name: 'en', colour: 'blue' }],
];

/**
 * The net name and colour a pin suggests. Each label is tried in turn: the role written
 * before `=` in the `<p:>` spec (5V=v1..4), then the pin name itself.
 */
export function netHint(...labels: string[]): NetHint | null {
  for (const label of labels) {
    for (const [re, hint] of ROLE_HINTS) if (re.test(label)) return hint;
  }
  return null;
}

function freeName(base: string, taken: ReadonlySet<string>): string {
  if (!taken.has(base)) return base;
  for (let i = 2; ; i++) if (!taken.has(`${base}${i}`)) return `${base}${i}`;
}

/**
 * A name for a new net: the hint of its first pin that has one, with a numeric suffix
 * when that name is taken, else n1, n2, … `labelsOf` gives a pin anchor's role and name.
 */
export function suggestNetName(
  pins: readonly string[],
  taken: ReadonlySet<string>,
  labelsOf: (anchor: string) => string[] = (a) => [a.slice(a.indexOf('.') + 1)],
): string {
  for (const p of pins) {
    const hint = netHint(...labelsOf(p));
    if (hint) return freeName(hint.name, taken);
  }
  for (let i = 1; ; i++) if (!taken.has(`n${i}`)) return `n${i}`;
}

/** The colour for a new net: the hint of its first pin that has one, else blue. */
export function suggestNetColour(
  pins: readonly string[],
  labelsOf: (anchor: string) => string[] = (a) => [a.slice(a.indexOf('.') + 1)],
): string {
  for (const p of pins) {
    const hint = netHint(...labelsOf(p));
    if (hint) return hint.colour;
  }
  return 'blue';
}
