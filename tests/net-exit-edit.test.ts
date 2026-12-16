import { describe, expect, it } from 'vitest';
import { parse, serialize } from '../src/index.js';
import { readNetRecords, setNetExit, setNetPinFace } from '../src/netEdits.js';

const NOTE = [
  '- Bench',
  '',
  '--- data ---',
  'net.5v/colour: red',
  'net.5v/pins: rg.vin sh.hv',
  '---',
  '',
].join('\n');

describe('setNetExit', () => {
  it('writes each pin, keeps the others, and removes the line when the last pin returns to Auto', () => {
    const doc = parse(NOTE);
    expect(setNetExit(doc, '5v', 'sh.hv', 'left')).toBe(true);
    expect(serialize(doc)).toContain('net.5v/exit: sh.hv left');
    expect(setNetExit(doc, '5v', 'rg.vin', 'up')).toBe(true);
    expect(readNetRecords(doc).find((n) => n.name === '5v')!.exits).toEqual({ 'sh.hv': 'left', 'rg.vin': 'up' });
    expect(serialize(doc)).toContain('net.5v/exit: sh.hv left, rg.vin up');
    expect(setNetExit(doc, '5v', 'sh.hv', null)).toBe(true);
    expect(serialize(doc)).toContain('net.5v/exit: rg.vin up');
    expect(setNetExit(doc, '5v', 'rg.vin', null)).toBe(true);
    expect(serialize(doc)).not.toContain('/exit');
    expect(setNetExit(doc, '5v', 'sh.hv', 'sideways' as 'left')).toBe(false);
  });
});

describe('setNetPinFace', () => {
  const note = [
    '- Bench',
    '  - Header <p:v3@C1> <a:bus>',
    '',
    '--- data ---',
    'bus.C1/through: yes',
    'net.5v/colour: red',
    'net.5v/pins: bus.v3 sup.out',
    'net.5v/exit: bus.v3 up',
    'net.sense/pins: bus.v3 meter.in',
    '---',
    '',
  ].join('\n');

  it('records the wire end and leaves the pin name on every net', () => {
    const doc = parse(note);
    expect(setNetPinFace(doc, '5v', 'bus.v3', 'bottom')).toBe(true);
    const text = serialize(doc);
    expect(text).toContain('net.5v/pins: bus.v3 sup.out');
    expect(text).toContain('net.5v/exit: bus.v3 up');
    expect(text).toContain('net.5v/face: bus.v3 bottom');
    expect(text).not.toContain('bus.v3_');
    expect(text).toContain('net.sense/pins: bus.v3 meter.in');
    expect(text).toContain('bus.C1/through: yes');
    expect(text).toContain('<p:v3@C1>');
    expect(readNetRecords(doc).find((n) => n.name === '5v')!.faces).toEqual({ 'bus.v3': 'bottom' });
    expect(setNetPinFace(doc, '5v', 'bus.v3', 'pad')).toBe(true);
    expect(serialize(doc)).toContain('net.5v/face: bus.v3 pad');
    expect(readNetRecords(doc).find((n) => n.name === '5v')!.faces).toEqual({ 'bus.v3': 'pad' });
    expect(setNetPinFace(doc, '5v', 'bus.v3', 'top')).toBe(true);
    const back = serialize(doc);
    expect(back).toContain('net.5v/pins: bus.v3 sup.out');
    expect(back).not.toContain('/face');
  });

  it('puts a renamed underside pin back to its name on that wire only', () => {
    const doc = parse(note.replace('net.5v/pins: bus.v3 sup.out', 'net.5v/pins: bus.v3_ sup.out').replace('net.5v/exit: bus.v3 up', 'net.5v/exit: bus.v3_ up'));
    expect(setNetPinFace(doc, '5v', 'bus.v3_', 'bottom')).toBe(true);
    const text = serialize(doc);
    expect(text).toContain('net.5v/pins: bus.v3 sup.out');
    expect(text).toContain('net.5v/exit: bus.v3 up');
    expect(text).toContain('net.5v/face: bus.v3 bottom');
    expect(text).toContain('net.sense/pins: bus.v3 meter.in');
  });
});
