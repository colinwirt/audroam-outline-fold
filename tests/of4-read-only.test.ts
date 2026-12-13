import { describe, expect, it } from 'vitest';
import {
  ReadOnlyDocError,
  cleanCopy,
  cleanIds,
  createOutlineDoc,
  docVersion,
  isOf4,
  parse,
  portableCopy,
  serialize,
} from '../src/index.js';

const BODY = '- Garden <id:garden>\n  - [ ] Water <id:water>\n- Shed\n';
const BLOCK = '--- data ---\nwater/unit: L\n---';

const inLayout = `${BODY}\n--- layout ---\nversion: 4\nwater:\n  w: 200\n---\n`;
const inInfo = `${BODY}\n--- info ---\ntitle: Garden\nversion: 1\n---\n\n${BLOCK}\n`;
const inMeta = `${BODY}\n--- meta ---\nversion: "1"\nunit: L\n---\n`;
const inFrontmatter = `---\nversion: 1\ntitle: Garden\n---\n${BODY}`;

describe('of4 detection', () => {
  it('reads the version key in a layout block', () => {
    expect(parse(inLayout).of4).toEqual({ version: '4', source: 'layout' });
  });

  it('reads it in an info block, a meta block and the top frontmatter', () => {
    expect(parse(inInfo).of4).toEqual({ version: '1', source: 'info' });
    expect(parse(inMeta).of4).toEqual({ version: '1', source: 'meta' });
    expect(parse(inFrontmatter).of4).toEqual({ version: '1', source: 'frontmatter' });
  });

  it('isOf4 and docVersion take text or a parsed document', () => {
    expect(isOf4(inLayout)).toBe(true);
    expect(isOf4(parse(inInfo))).toBe(true);
    expect(docVersion(inMeta)?.version).toBe('1');
    expect(isOf4(BODY)).toBe(false);
    expect(docVersion(parse(BODY))).toBeNull();
  });

  it('a version in a config block, in the outline or in a data block does not count', () => {
    expect(isOf4(`${BODY}\n--- config ---\nversion: 1\n---\n`)).toBe(false);
    expect(isOf4('- notes\n  - version: 1\n')).toBe(false);
    expect(isOf4(`${BODY}\n--- data ---\nversion: 1\n---\n`)).toBe(false);
  });

  it('a node whose id is version is not a version key', () => {
    expect(isOf4('- Release <id:version>\n\n--- layout ---\nversion:\n  w: 200\n---\n')).toBe(false);
  });

  it('a note with no version key is an of-3 note', () => {
    expect(parse(`${BODY}\n${BLOCK}\n`).of4).toBeUndefined();
  });
});

describe('of4 is read, never written', () => {
  it('serialize refuses with a ReadOnlyDocError that names the version', () => {
    for (const text of [inLayout, inInfo, inMeta, inFrontmatter]) {
      const doc = parse(text);
      let err: unknown;
      try { serialize(doc); } catch (e) { err = e; }
      expect(err).toBeInstanceOf(ReadOnlyDocError);
      expect((err as ReadOnlyDocError).code).toBe('of4-read-only');
      expect((err as ReadOnlyDocError).version).toBe(doc.of4!.version);
    }
  });

  it('the copy helpers refuse too', () => {
    expect(() => portableCopy(parse(inLayout))).toThrow(ReadOnlyDocError);
    expect(() => cleanCopy(parse(inLayout))).toThrow(ReadOnlyDocError);
  });

  it('cleanIds returns the text unchanged', () => {
    expect(cleanIds(inLayout)).toEqual({ text: inLayout, removed: [], kept: [] });
  });

  it('parse still gives the tree to read', () => {
    const doc = parse(inInfo);
    expect(doc.nodes.map((n) => n.title)).toEqual(['Garden', 'Shed']);
    expect(doc.trailer?.some((s) => s.block === 'raw' && s.name === 'data')).toBe(true);
  });
});

describe('createOutlineDoc with an of4 note', () => {
  const open = (text: string) => {
    const doc = createOutlineDoc({ text, timers: { set: () => 0, clear: () => {} } });
    const refused: unknown[] = [];
    doc.on('refused', (e) => refused.push(e));
    return { doc, refused };
  };

  it('opens read-only and says which version', () => {
    const { doc } = open(inInfo);
    expect(doc.readOnly).toBe(true);
    expect(doc.of4).toEqual({ version: '1', source: 'info' });
  });

  it('refuses a text edit, reports it, and leaves the text as loaded', () => {
    const { doc, refused } = open(inInfo);
    doc.setText(`${inInfo}- extra\n`);
    expect(doc.getText()).toBe(inInfo);
    expect(doc.rev).toBe(0);
    expect(refused).toEqual([{ action: 'edit', reason: 'read-only', version: '1' }]);
  });

  it('refuses a task tick, a fold toggle and a level change', () => {
    const { doc, refused } = open(`${inInfo.replace('Garden <id:garden>', 'Garden <id:garden> (+)')}`);
    const water = doc.root().nodes[0]!.children![0]!;
    expect(doc.toggleTask(water.sessionKey)).toBeNull();
    const before = doc.getText();
    doc.setText(before.replace('Garden <id:garden> (+)', 'Garden <id:garden>'), { source: 'map', reason: 'text' });
    doc.setText(before.replace('Water <id:water>', 'Water <id:water> (+)'), { source: 'map', reason: 'text' });
    expect(doc.getText()).toBe(before);
    expect(refused).toHaveLength(3);
    expect(doc.getText()).toContain('Water <id:water>');
    expect(doc.getText()).toContain('[ ] Water');
  });

  it('refuses serialise() with a ReadOnlyDocError, so nothing is saved', async () => {
    const { doc } = open(inLayout);
    await expect(doc.serialise()).rejects.toBeInstanceOf(ReadOnlyDocError);
    expect(doc.getText()).toBe(inLayout);
  });

  it('loading another note lifts or applies the restriction', () => {
    const { doc } = open(BODY);
    expect(doc.readOnly).toBe(false);
    doc.setText(inLayout, { source: 'load' });
    expect(doc.readOnly).toBe(true);
    doc.setText(BODY, { source: 'load' });
    expect(doc.readOnly).toBe(false);
    doc.setText(`${BODY}- more\n`);
    expect(doc.getText()).toBe(`${BODY}- more\n`);
  });

  it('an of-3 note with a data block edits and saves, keeping the block', async () => {
    const text = `${BODY}\n${BLOCK}\n`;
    const { doc } = open(text);
    expect(doc.readOnly).toBe(false);
    doc.toggleTask(doc.root().nodes[0]!.children![0]!.sessionKey);
    const saved = await doc.serialise();
    expect(saved.text).toContain('[-] Water');
    expect(saved.text).toContain(BLOCK);
  });
});
