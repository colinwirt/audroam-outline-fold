import { describe, expect, it } from 'vitest';
import { parse } from '../src/parse.js';
import { toHtml } from '../src/toHtml.js';
import { pillSize, PIN_BOX_PAD } from '../src/mapView.js';
import { nodePinBox } from '../src/pinout.js';

const BOARD = [
  '- Kestrel Mini <circuit> <p:vin=v1@n,gnd=g1..2@s,d0..3@e,a0..a1@w> <a:km1>',
  '  - d0 <r:led1>',
  '- Status LED <a:led1>',
  '- Probe <r:km1.d2>',
  '',
].join('\n');

describe('pin box on the Map and in the Outline', () => {
  it('the pill grows to hold the pin box under the caption', () => {
    const doc = parse(BOARD);
    const box = nodePinBox(doc.nodes[0]!, doc)!;
    const plain = pillSize('Kestrel Mini', { reserveFold: true });
    const sized = pillSize('Kestrel Mini', { reserveFold: true, pinBox: box });
    expect(sized.pinBox).toBe(box);
    expect(sized.h).toBe(plain.h + box.h + PIN_BOX_PAD);
    expect(sized.w).toBeGreaterThanOrEqual(box.w + PIN_BOX_PAD * 2 + sized.foldSlot);
    expect(pillSize('Kestrel Mini', { reserveFold: true, pinBox: null })).toEqual(plain);
  });

  it('the Outline row shows a summary chip, not the tag, and a pin jump is not broken', () => {
    const html = toHtml(parse(BOARD));
    expect(html).toContain('class="of-tag-chip of-tag-p" data-tag="p">9 pins</span>');
    expect(html).not.toContain('&lt;p:');
    expect(html).toMatch(/class="of-jump" href="#id:km1\.d2"/);
  });
});
