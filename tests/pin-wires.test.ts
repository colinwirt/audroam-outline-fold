import { describe, expect, it } from 'vitest';
import { parse } from '../src/parse.js';
import { pinColours, pinJumps, pinWires, readNets, wireStroke } from '../src/pinWires.js';
import { readDataFields } from '../src/dataBlock.js';
import { nodePinBox, pinBoxSvg } from '../src/pinout.js';

const RIG = [
  '- Rig',
  '  - Supply <p:out@e,gnd@e> <a:ps1>',
  '    - out <r:lamp1.a>',
  '  - Lamp <p:a@w,b@e> <a:lamp1>',
  '  - Sensor <p:vcc,sig,-,gnd> <a:sen1>',
  '    - sig <r:lamp1.b>',
  '    - vcc <r:ctl1.rst>',
  '  - Control <p:rst@n,en@s> <a:ctl1>',
  '',
  '--- data ---',
  'sen1/grid: 2x2',
  'net.power/colour: Red',
  'net.power/pins: ps1.out lamp1.a',
  'net.return/colour: black',
  'net.return/pins: ps1.gnd sen1.gnd',
  '---',
  '',
].join('\n');

describe('pin wires', () => {
  it('reads nets from the data block with colour names in lower case', () => {
    const nets = readNets(readDataFields(parse(RIG)));
    expect(nets).toEqual([
      { net: 'power', colour: 'red', pins: ['ps1.out', 'lamp1.a'] },
      { net: 'return', colour: 'black', pins: ['ps1.gnd', 'sen1.gnd'] },
    ]);
  });

  it('collects pin jumps and adds only those no net already joins', () => {
    const doc = parse(RIG);
    expect(pinJumps(doc)).toEqual([
      { from: 'ps1.out', to: 'lamp1.a' },
      { from: 'sen1.sig', to: 'lamp1.b' },
      { from: 'sen1.vcc', to: 'ctl1.rst' },
    ]);
    const wires = pinWires(doc);
    expect(wires.map((w) => [w.net, w.colour, w.pins.join(' ')])).toEqual([
      ['power', 'red', 'ps1.out lamp1.a'],
      ['return', 'black', 'ps1.gnd sen1.gnd'],
      [null, '', 'sen1.sig lamp1.b'],
      [null, '', 'sen1.vcc ctl1.rst'],
    ]);
  });

  it('gives each pin on a coloured net its colour name, written on the pin', () => {
    const doc = parse(RIG);
    const colours = pinColours(pinWires(doc));
    expect(colours.get('ps1.out')).toBe('red');
    expect(colours.get('sen1.gnd')).toBe('black');
    expect(colours.has('sen1.sig')).toBe(false);
    const lamp = doc.nodes[0]!.children![1]!;
    const box = nodePinBox(lamp, doc)!;
    expect(box.pins.find((p) => p.name === 'a')!.colour).toBe('red');
    expect(pinBoxSvg(box, 0, 0, { owner: 'lamp1' })).toContain('>a red<');
    const sensor = doc.nodes[0]!.children![2]!;
    const sbox = nodePinBox(sensor, doc)!;
    expect(sbox.blanks).toHaveLength(1);
    expect(pinBoxSvg(sbox, 0, 0, { owner: 'sen1' })).toContain('>gnd black<');
  });

  it('maps colour names to strokes and keeps unknown names as the connector colour', () => {
    expect(wireStroke('blue')).toBe('#3b82f6');
    expect(wireStroke('#123456')).toBe('#123456');
    expect(wireStroke('teal')).toBe('var(--connector)');
  });
});
