import { describe, expect, it } from 'vitest';
import { trailerBlocks } from '../src/editor/textEditor.js';
import { trailingPillsNote } from './fixtures/trailing-pills-note.js';

describe('trailer block edit ranges', () => {
  const note = trailingPillsNote(8);
  const blocks = trailerBlocks(note.text);

  it('marks payloads and keyring locked, and layout and data editable', () => {
    expect(blocks.map((b) => [b.label, b.editable])).toEqual([
      ['Payloads', false],
      ['Keyring', false],
      ['Layout', true],
      ['Data', true],
    ]);
  });

  it('the body of each block is the content between its header and its closing fence', () => {
    for (const b of blocks) {
      const body = note.text.slice(b.bodyFrom, b.bodyTo);
      expect(note.text.slice(b.from, b.bodyFrom)).toMatch(/^--- .* ---\n$/);
      expect(body.endsWith('\n')).toBe(true);
      expect(note.text.slice(b.bodyTo, b.to).startsWith('---')).toBe(true);
      expect(body.split('\n').some((l) => l.trim() === '---')).toBe(false);
    }
    expect(note.text.slice(blocks[3]!.bodyFrom, blocks[3]!.bodyTo)).toBe(
      'net.5v/colour: orange\nnet.5v/pins: sup.v_out reg.v_in\nnet.3v3/colour: red\nnet.3v3/pins: reg.v_out ld1.vcc\nnet.gnd/colour: black\nnet.gnd/pins: sup.gnd reg.gnd_in reg.gnd_out ld1.gnd\n',
    );
  });

  it('sealed, enc and keys blocks are locked; other names and unnamed blocks are editable', () => {
    const text = '- a\n--- sealed ---\nx\n---\n--- keys ---\nk\n---\n--- info ---\ni\n---\n---\nv: 1\n---\n';
    expect(trailerBlocks(text).map((b) => [b.label, b.editable])).toEqual([
      ['Sealed', false],
      ['Keys', false],
      ['Info', true],
      ['Block', true],
    ]);
  });

  it('an unclosed block has its body up to the next block', () => {
    const text = '- a\n--- layout ---\nfontSize: 16\n--- data ---\nx/y: 1\n---\n';
    const [layout, data] = trailerBlocks(text);
    expect(text.slice(layout!.bodyFrom, layout!.bodyTo)).toBe('fontSize: 16');
    expect(text.slice(data!.bodyFrom, data!.bodyTo)).toBe('x/y: 1\n');
  });
});
