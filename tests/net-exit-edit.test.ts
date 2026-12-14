import { describe, expect, it } from 'vitest';
import { parse, serialize } from '../src/index.js';
import { readNetRecords, setNetExit } from '../src/netEdits.js';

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
