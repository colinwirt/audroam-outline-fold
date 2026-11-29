import { describe, expect, it } from 'vitest';
import {
  cleanIds,
  cleanMarkdown,
  displayTags,
  findNodeById,
  jumpChipLabel,
  mergeKeeping,
  parse,
  resolveJumps,
  serialize,
  toggleFold,
  toggleTaskLine,
  validateDocument,
} from '../src/index.js';
import { stripAnchorId } from '../src/sealedBranch.js';
import { hasIdTag } from '../src/ids.js';
import type { OutlineNode } from '../src/types.js';

/** `<a:x>` is an authored anchor: the same written id as `<id:x>`, kept in the form it was typed. */

const all = (nodes: OutlineNode[]): OutlineNode[] => nodes.flatMap((n) => [n, ...all(n.children ?? [])]);

describe('<a:> anchor tag', () => {
  it('parses into writtenId, like <id:>, and records the tag', () => {
    const doc = parse('- Kettle <a:kettle>\n- Teapot <id:teapot>\n');
    const [a, b] = doc.nodes;
    expect(a!.writtenId).toBe('kettle');
    expect(a!.writtenIdTag).toBe('a');
    expect(a!.title).toBe('Kettle');
    expect(b!.writtenId).toBe('teapot');
    expect(b!.writtenIdTag).toBeUndefined();
    expect(b!.title).toBe('Teapot');
  });

  it('uses the same id characters and spacing rules as <id:>', () => {
    const doc = parse('- One < a : x_1-b >\n- Two <a:-bad>\n- Three <a: >\n');
    expect(doc.nodes[0]!.writtenId).toBe('x_1-b');
    expect(doc.nodes[0]!.title).toBe('One');
    // Not an id value: stays caption text, exactly like `<id:-bad>`.
    expect(doc.nodes[1]!.writtenId).toBeNull();
    expect(doc.nodes[1]!.title).toBe('Two <a:-bad>');
    expect(doc.nodes[2]!.writtenId).toBeNull();
  });

  it('is case-sensitive like <id:> (`<A:x>` is caption text)', () => {
    const doc = parse('- Upper <A:x>\n- Upper id <ID:y>\n');
    expect(doc.nodes[0]!.writtenId).toBeNull();
    expect(doc.nodes[0]!.title).toBe('Upper <A:x>');
    expect(doc.nodes[1]!.writtenId).toBeNull();
  });

  it('peels from the caption in leading and trailing position, after other tags', () => {
    const doc = parse('- <a:lead> Leading\n- [ ] Task <kind:doc> <private> <a:tail>\n- Mug <a:mug>3\n');
    const [lead, task, mug] = doc.nodes;
    expect(lead!.writtenId).toBe('lead');
    expect(lead!.title).toBe('Leading');
    expect(task!.writtenId).toBe('tail');
    expect(task!.kind).toBe('doc');
    expect(task!.title).toBe('Task');
    expect(task!.title).not.toContain('<a:');
    // A typed suffix after the tag does not hide it (same rule as `<id:n>3`).
    expect(mug!.writtenId).toBe('mug');
    expect(mug!.title).not.toContain('<a:');
  });

  it('does not treat `<a href>` or other <a…> text as a tag', () => {
    const doc = parse('- Link <a href="x">here</a>\n- Note <ab:x>\n');
    expect(doc.nodes[0]!.writtenId).toBeNull();
    expect(doc.nodes[0]!.title).toBe('Link <a href="x">here</a>');
    expect(doc.nodes[1]!.writtenId).toBeNull();
  });

  it('round-trips byte-identically for <a:>, <id:> and a mixed doc', () => {
    const texts = [
      '- Kettle <a:kettle>\n  - Spout <a:spout>\n',
      '- Kettle <id:kettle>\n  - Spout <id:spout>\n',
      '- Pantry <a:pantry>\n  - Jar <id:jar>\n  - [x] Lid <kind:doc> <a:lid>\n- Shelf <id:shelf>\n  - Tin <a:tin>\n',
      '- Spaced < a : kettle >\n- Plain <id : pot>\n',
    ];
    for (const text of texts) expect(serialize(parse(text))).toBe(text);
  });

  it('keeps the written form through a rename and an edit', () => {
    const doc = parse('- Kettle <a:kettle>\n- Pot <id:pot>\n');
    doc.nodes[0]!.title = 'Big kettle';
    expect(serialize(doc)).toBe('- Big kettle <a:kettle>\n- Pot <id:pot>\n');
  });

  it('writes (+) on an <a:> line and reads it back as collapsed', () => {
    const text = '- Kettle <a:kettle> (+)\n  - Spout\n- Pot <a:pot>\n  - Lid\n';
    const doc = parse(text);
    expect(doc.nodes[0]!.collapsed).toBe(true);
    expect(doc.nodes[0]!.writtenId).toBe('kettle');
    expect(doc.nodes[0]!.title).toBe('Kettle');
    expect(doc.nodes[1]!.collapsed).toBe(false);
    expect(serialize(doc)).toBe(text);
    const folded = toggleFold(doc, doc.nodes[1]!.sessionKey);
    expect(serialize(folded)).toBe('- Kettle <a:kettle> (+)\n  - Spout\n- Pot <a:pot> (+)\n  - Lid\n');
  });

  it('resolves <r:x> jumps and [label](#id:x) hops to an <a:> node', () => {
    const doc = parse('- Kettle <a:kettle>\n- Go <r:kettle>\n- See [the kettle](#id:kettle)\n');
    const target = findNodeById(doc.nodes, 'kettle');
    expect(target).toBe(doc.nodes[0]);
    expect(resolveJumps(doc.nodes[1]!)).toEqual(['kettle']);
    expect(jumpChipLabel(doc, 'kettle')).toBe('→ Kettle');
    const hop = doc.nodes[2]!.links?.find((l) => l.form === 'markdown');
    expect(hop).toMatchObject({ kind: 'jump', target: 'kettle' });
    expect(findNodeById(doc.nodes, hop!.target)).toBe(doc.nodes[0]);
  });

  it('counts an <a:x> and an <id:x> with the same name as duplicates', () => {
    const r = validateDocument('- One <a:dup>\n- Two <id:dup>\n');
    expect(r.ok).toBe(false);
    expect(r.issues.some((i) => i.code === 'duplicate_node_id')).toBe(true);
    const twoA = validateDocument('- One <a:dup>\n- Two <a:dup>\n');
    expect(twoA.issues.some((i) => i.code === 'duplicate_node_id')).toBe(true);
    const ok = validateDocument('- One <a:one>\n- Two <id:two>\n');
    expect(ok.issues.some((i) => i.code === 'duplicate_node_id')).toBe(false);
  });

  it('on a line with both tags, the trailing one wins (value and form), as with two <id:>', () => {
    const doc = parse('- <id:first> Both <a:second>\n- <a:first2> Both <id:second2>\n');
    expect(doc.nodes[0]!.writtenId).toBe('second');
    expect(doc.nodes[0]!.writtenIdTag).toBe('a');
    expect(doc.nodes[1]!.writtenId).toBe('second2');
    expect(doc.nodes[1]!.writtenIdTag).toBeUndefined();
  });

  it('ticks an <a:> line as a text edit', () => {
    const out = toggleTaskLine('- [ ] Boil <a:boil>\n- [ ] Pour <id:pour>\n', 'boil');
    // The cycle goes open -> pending -> done; only the <a:> line changes.
    expect(out?.text).toBe('- [-] Boil <a:boil>\n- [ ] Pour <id:pour>\n');
  });

  it('cleanIds and cleanMarkdown treat <a:> like <id:>', () => {
    const text = '- Kettle <a:kettle>\n- Pot <a:pot>\n- Go <r:kettle>\n';
    expect(cleanIds(text)).toEqual({ text: '- Kettle <a:kettle>\n- Pot\n- Go <r:kettle>\n', removed: ['pot'], kept: ['kettle'] });
    expect(cleanMarkdown('- Kettle <a:kettle>\n')).toBe('- Kettle\n');
  });

  it('textMerge pairs an <a:> line with its re-serialised form', () => {
    const prev = '- Kettle <a:kettle>\n- Pot <id:pot>\n';
    const norm = serialize(parse(prev));
    expect(mergeKeeping(prev, norm, norm)).toBe(prev);
    const next = '- Kettle <a:kettle>\n- Pot <id:pot>\n- Lid\n';
    expect(mergeKeeping(prev, norm, next)).toBe(next);
  });

  it('stripAnchorId removes an <a:> anchor from a sealed caption and clears the tag', () => {
    const doc = parse('- Inner <a:anc>\n- Other <a:keep>\n');
    const out = stripAnchorId('Secret <a:anc>', doc.nodes, 'anc');
    expect(out.caption).toBe('Secret');
    expect(out.nodes[0]!.writtenId).toBeNull();
    expect(out.nodes[0]!.writtenIdTag).toBeUndefined();
    expect(out.nodes[1]!.writtenId).toBe('keep');
    expect(out.nodes[1]!.writtenIdTag).toBe('a');
  });

  it('displayTags and hasIdTag know the <a:> form', () => {
    expect(displayTags('x < a : k >')).toBe('x <a:k>');
    expect(hasIdTag('- Kettle <a:kettle>', 'kettle')).toBe(true);
    expect(hasIdTag('- Kettle <id:kettle>', 'kettle')).toBe(true);
    expect(hasIdTag('- Kettle <a:kettles>', 'kettle')).toBe(false);
  });

  it('every node of a mixed doc keeps one writtenId per line', () => {
    const doc = parse('- A <a:a1>\n  - B <id:b1>\n    - C <a:c1>\n');
    expect(all(doc.nodes).map((n) => [n.writtenId, n.writtenIdTag ?? 'id'])).toEqual([
      ['a1', 'a'],
      ['b1', 'id'],
      ['c1', 'a'],
    ]);
  });
});