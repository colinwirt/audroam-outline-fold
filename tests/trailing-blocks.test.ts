import { describe, expect, it } from 'vitest';
import { cleanIds, mergeKeeping, parse, peelTrailingSections, serialize, toggleFold, toggleTask } from '../src/index.js';

const BODY = '- Garden <id:garden>\n  - Water <id:water>\n  - Prune\n- Shed\n';

const BLOCKS: Record<string, string> = {
  info: '--- info ---\ntitle: Garden plan\nauthor: Sam\n---',
  config: '--- config ---\ndefaultLevels: 2\nblocks: info, data\n---',
  format: '--- format ---\nwater:\n  colour: blue\n  w: 180\n---',
  data: '--- data ---\nwater/unit: L\nwater/ok: 12\nwater/note: weekly\n---',
  meta: '--- meta ---\ntitle: Garden\nunit: L\n---',
  ct: '--- ct vault ---\nkid: k1\nct: QUJDREVGRw\n---',
  unknown: '--- seasons ---\nspring: sow\nautumn: lift\n---',
};

const roundTrip = (text: string) => serialize(parse(text));

describe('trailing blocks: round trip', () => {
  for (const [name, block] of Object.entries(BLOCKS)) {
    it(`a ${name} block is written back unchanged`, () => {
      const text = `${BODY}\n${block}\n`;
      expect(roundTrip(text)).toBe(text);
    });
  }

  it('info, data, format and layout together keep their text and order', () => {
    const layout = '--- layout ---\nwater:\n  w: 200\n---';
    const text = `${BODY}\n${BLOCKS.info}\n\n${BLOCKS.data}\n\n${BLOCKS.format}\n\n${layout}\n`;
    expect(roundTrip(text)).toBe(text);
  });

  it('a layout block between two raw blocks stays between them', () => {
    const layout = '--- layout ---\nwater:\n  w: 200\n---';
    const text = `${BODY}\n${BLOCKS.data}\n\n${layout}\n\n${BLOCKS.format}\n`;
    expect(roundTrip(text)).toBe(text);
  });

  it('a block with blank lines, indentation and CRLF inside is kept byte for byte', () => {
    const block = '--- data ---\r\n\r\nwater/note:   spaced  \r\n\tindented\r\n---';
    const text = `${BODY}\n${block}\n`;
    expect(roundTrip(text)).toBe(text);
  });

  it('a block that holds a version-looking line in its body is just text', () => {
    const text = `${BODY}\n--- data ---\nnotes: version: 9\n---\n`;
    expect(parse(text).of4).toBeUndefined();
    expect(roundTrip(text)).toBe(text);
  });

  it('the body parses as outline nodes and the blocks do not become nodes', () => {
    const doc = parse(`${BODY}\n${BLOCKS.info}\n\n${BLOCKS.data}\n`);
    expect(doc.nodes.map((n) => n.title)).toEqual(['Garden', 'Shed']);
    expect(doc.trailer?.map((s) => (s.block === 'raw' ? s.name : s.block))).toEqual(['info', 'data']);
  });

  it('a header inside the outline, or a block with no closing fence, is body text', () => {
    const open = `${BODY}\n--- data ---\nwater/unit: L\n`;
    expect(parse(open).trailer).toBeUndefined();
    const inside = '- a\n--- data ---\n- b\n';
    expect(parse(inside).trailer).toBeUndefined();
  });

  it('block names are matched without regard to case or spacing', () => {
    const text = `${BODY}\n---  DATA  ---\nwater/unit: L\n---\n`;
    expect(roundTrip(text)).toBe(text);
  });

  it('peelTrailingSections reports every block, last one first in the outline cut', () => {
    const peeled = peelTrailingSections(`${BODY}\n${BLOCKS.info}\n\n${BLOCKS.data}\n`);
    expect(peeled.outline).toBe(BODY.trimEnd());
    expect(peeled.trailer.map((s) => (s.block === 'raw' ? s.name : s.block))).toEqual(['info', 'data']);
  });
});

describe('trailing blocks: edits keep them', () => {
  const full = `${BODY}\n${BLOCKS.info}\n\n${BLOCKS.data}\n\n${BLOCKS.format}\n\n--- layout ---\nwater:\n  w: 200\n---\n`;

  it('a retitled node leaves every block as written', () => {
    const doc = parse(full);
    doc.nodes[0]!.children![1]!.title = 'Prune roses';
    const out = serialize(doc);
    expect(out).toContain('  - Prune roses');
    for (const b of [BLOCKS.info, BLOCKS.data, BLOCKS.format]) expect(out).toContain(b);
  });

  it('a new last top-level node lands in the outline, before the blocks', () => {
    const doc = parse(full);
    doc.nodes.push({ ...doc.nodes[1]!, title: 'Greenhouse', writtenId: null, sessionKey: 'x' as never, children: undefined });
    const out = serialize(doc);
    expect(out.indexOf('- Greenhouse')).toBeLessThan(out.indexOf('--- info ---'));
    const again = parse(out);
    expect(again.nodes.map((n) => n.title)).toEqual(['Garden', 'Shed', 'Greenhouse']);
    expect(serialize(again)).toBe(out);
  });

  it('a node added through mergeKeeping does not end up inside a block', () => {
    const norm = serialize(parse(full));
    const doc = parse(full);
    doc.nodes.push({ ...doc.nodes[1]!, title: 'Greenhouse', writtenId: null, sessionKey: 'x' as never, children: undefined });
    const merged = mergeKeeping(full, norm, serialize(doc));
    expect(merged.indexOf('- Greenhouse')).toBeLessThan(merged.indexOf('--- info ---'));
    const again = parse(merged);
    expect(again.nodes.map((n) => n.title)).toEqual(['Garden', 'Shed', 'Greenhouse']);
    expect(again.trailer?.filter((s) => s.block === 'raw')).toHaveLength(3);
  });

  it('a Map task tick and a fold keep the blocks', () => {
    const doc = parse(full);
    doc.nodes[0]!.children![0]!.task = 'open';
    const key = doc.nodes[0]!.children![0]!.sessionKey;
    const ticked = toggleTask(doc, key);
    expect(ticked).not.toBeNull();
    const folded = toggleFold(ticked!.doc, doc.nodes[0]!.sessionKey);
    const out = serialize(folded);
    for (const b of [BLOCKS.info, BLOCKS.data, BLOCKS.format]) expect(out).toContain(b);
  });

  it('a block the document gains is written after the blocks it already has', () => {
    const doc = parse(`${BODY}\n${BLOCKS.data}\n`);
    doc.nodes[0]!.layout = { w: 240 };
    const out = serialize(doc);
    expect(out.indexOf('--- data ---')).toBeLessThan(out.indexOf('--- layout ---'));
    expect(out).toContain(BLOCKS.data);
  });

  it('a layout block read next to a raw block still reads its widths', () => {
    const doc = parse(full);
    expect(doc.nodes[0]!.children![0]!.layout?.w).toBe(200);
  });

  it('cleanIds does not touch a block', () => {
    const text = `- Top <id:1>\n\n${BLOCKS.data}\n`;
    expect(cleanIds(text).text).toBe(`- Top\n\n${BLOCKS.data}\n`);
  });
});
