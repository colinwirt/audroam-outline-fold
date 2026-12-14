import { describe, it, expect } from 'vitest';
import { trailerBlocks } from '../src/editor/textEditor.js';
import { trailingPillsNote } from './fixtures/trailing-pills-note.js';

describe('trailerBlocks', () => {
  const note = trailingPillsNote();

  it('gives each trailing block its own entry, in note order', () => {
    const blocks = trailerBlocks(note.text);
    expect(blocks.map((b) => b.label)).toEqual(['Payloads', 'Keyring', 'Layout', 'Data']);
    expect(blocks.map((b) => b.key)).toEqual(['payloads#0', 'keyring#0', 'layout#0', 'data#0']);
  });

  it('each block spans exactly its own text', () => {
    const blocks = trailerBlocks(note.text);
    blocks.forEach((b, i) => {
      expect(note.text.slice(b.from, b.to).trimEnd()).toBe(note.blocks[i]);
    });
  });

  it('the blocks are contiguous apart from one newline and end at the note end', () => {
    const blocks = trailerBlocks(note.text);
    for (let i = 1; i < blocks.length; i++) expect(blocks[i]!.from).toBe(blocks[i - 1]!.to + 1);
    expect(blocks[0]!.from).toBe(note.outline.length + 2);
    expect(blocks.at(-1)!.to).toBe(note.text.length);
  });

  it('a long sealed payload stays inside the Payloads entry', () => {
    const long = trailingPillsNote(3000);
    const blocks = trailerBlocks(long.text);
    expect(blocks).toHaveLength(4);
    expect(blocks[0]!.to - blocks[0]!.from).toBeGreaterThan(190_000);
    expect(long.text.slice(blocks[1]!.from, blocks[1]!.from + 15)).toBe('--- keyring ---');
  });

  it('is empty when the note has no trailing block', () => {
    expect(trailerBlocks('- a\n- b\n')).toEqual([]);
    expect(trailerBlocks('')).toEqual([]);
  });

  it('recognises a data-only trailing block as a pill', () => {
    const text = '- a\n\n--- data ---\nnet.12v/colour: yellow\nnet.12v/pins: a.out b.in\n---\n';
    expect(trailerBlocks(text).map((b) => [b.key, b.label, b.editable])).toEqual([
      ['data#0', 'Data', true],
    ]);
  });

  it('numbers repeated block names so each keeps its own key', () => {
    const text = '- a\n--- layout ---\nfontSize: 16\n---\n--- data ---\nx/y: 1\n---\n--- data ---\nx/z: 2\n---\n';
    expect(trailerBlocks(text).map((b) => b.key)).toEqual(['layout#0', 'data#0', 'data#1']);
  });

  it('labels other block names from the header and an unnamed block as Block', () => {
    const text = '- a\n--- layout ---\nfontSize: 16\n---\n--- ct vault ---\nabc\n---\n---\nversion: 1\n---\n';
    expect(trailerBlocks(text).map((b) => b.label)).toEqual(['Layout', 'Ct vault', 'Block']);
  });

  it('keeps an unclosed block in one entry up to the next header', () => {
    const text = '- a\n--- payloads ---\nv:\n  kid: k1\n--- keyring ---\nk1:\n---\n';
    const blocks = trailerBlocks(text);
    expect(blocks.map((b) => b.label)).toEqual(['Payloads', 'Keyring']);
    expect(text.slice(blocks[0]!.from, blocks[0]!.to)).toBe('--- payloads ---\nv:\n  kid: k1');
  });

  it('handles a trailer at the very start of the text', () => {
    const text = '--- layout ---\nfontSize: 16\n---\n';
    const blocks = trailerBlocks(text);
    expect(blocks).toHaveLength(1);
    expect(blocks[0]!.from).toBe(0);
  });
});
