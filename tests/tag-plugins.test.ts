import { describe, expect, it } from 'vitest';
import { parse } from '../src/parse.js';
import { serialize } from '../src/serialize.js';
import { createTagRegistry, readNodeTag, tagSummaries, type TagPlugin } from '../src/tagPlugins.js';
import { defaultTagRegistry } from '../src/defaultTags.js';

const same = (text: string) => expect(serialize(parse(text))).toBe(text);

const echo: TagPlugin<string[]> = {
  tag: 'q',
  parse: (body) => ({ model: body.split('|'), diagnostics: [] }),
  summary: (m) => `${m.length} parts`,
};

describe('tag plugin registry', () => {
  it('registers by name and refuses built-in, duplicate and badly named tags', () => {
    const reg = createTagRegistry([echo]);
    expect(reg.forTag('q')).toBe(echo);
    expect(reg.forTag('z')).toBeNull();
    expect(reg.names()).toEqual(['q']);
    expect(() => reg.register(echo)).toThrow(/already/);
    for (const tag of ['id', 'a', 'r', 't', 'kind', 'cloud']) expect(() => reg.register({ ...echo, tag })).toThrow(/built-in/);
    expect(() => reg.register({ ...echo, tag: 'P' })).toThrow(/lower case/);
  });

  it('the default registry reads <p:>', () => {
    expect(defaultTagRegistry.names()).toEqual(['p']);
  });

  it('parse peels only registered tags into node.tags, as written', () => {
    const reg = createTagRegistry([echo]);
    const n = parse('- Widget <q: a|b > <a:w1>\n', { tags: reg }).nodes[0]!;
    expect(n.title).toBe('Widget');
    expect(n.writtenId).toBe('w1');
    expect(n.tags).toEqual([{ name: 'q', body: 'a|b', source: '<q: a|b >', tail: 1 }]);
    expect(readNodeTag<string[]>(reg, n, 'q')!.model).toEqual(['a', 'b']);
    expect(tagSummaries(reg, n, parse(''))).toEqual([{ tag: 'q', text: '2 parts' }]);
    const plain = parse('- Widget <q: a|b > <a:w1>\n', { tags: createTagRegistry() }).nodes[0]!;
    expect(plain.tags).toBeUndefined();
    expect(plain.title).toBe('Widget <q: a|b >');
  });

  it('an unregistered <word:…> stays caption text', () => {
    const n = parse('- Note <zz:1> <a:n1>\n').nodes[0]!;
    expect(n.title).toBe('Note <zz:1>');
    expect(n.tags).toBeUndefined();
  });

  it('a plugin tag in a code span or mid-caption is caption text', () => {
    for (const body of ['- Write `<p:a1>` like this\n', '- The <p:a1> tag is here\n']) {
      expect(parse(body).nodes[0]!.tags).toBeUndefined();
      same(body);
    }
  });

  it('round-trips plugin tags in any order around the other trailing tags', () => {
    for (const body of [
      '- Board <p:d1..3@n> <a:u1>\n',
      '- Board <a:u1> <p:d1..3@n>\n',
      '- Board <p:d1@n> <kind:doc> <a:u1>\n',
      '- Board <r:u2> <p:d1@n> <kind:doc> <a:u1>\n',
      '- Board <r:u2> <kind:doc> <p:d1@n> <a:u1>\n',
      '- Board <p : d1 , d2@s > <a:u1>\n',
      '- Board <p:d1> <p:d2> <a:u1>\n',
      '- [ ] Board <p:d1> <id:u1> (+)\n  - child\n',
      '- Board <p:d1> <color:pine> <a:u1>\n',
    ]) same(body);
  });

  it('reads the tag past <kind:> and the id, which <p:> used to hide', () => {
    const n = parse('- Board <p:d5@n> <kind:doc> <a:u1>\n').nodes[0]!;
    expect(n.kind).toBe('doc');
    expect(n.writtenId).toBe('u1');
    expect(n.title).toBe('Board');
    const after = parse('- 3.3V Bus <a:3bus1> <p:passthrough=p1..4@n,gnd=g1@s>\n').nodes[0]!;
    expect(after.writtenId).toBe('3bus1');
    expect(after.title).toBe('3.3V Bus');
  });

  it('a changed body is written as <name:body>', () => {
    const doc = parse('- Board <p : d1 > <a:u1>\n');
    doc.nodes[0]!.tags![0]!.body = 'd1..2';
    expect(serialize(doc)).toBe('- Board <p:d1..2> <a:u1>\n');
  });

  it('a fold toggle keeps the tag and the data block byte for byte', () => {
    const text = '- Board <p:d1..2@n> <a:u1>\n  - d1 <r:lamp>\n- Lamp <a:lamp>\n\n--- data ---\nu1/kind: module\nu1.d1/type: output\n---\n';
    const doc = parse(text);
    doc.nodes[0]!.collapsed = true;
    expect(serialize(doc)).toBe(text.replace('<a:u1>\n', '<a:u1> (+)\n'));
    doc.nodes[0]!.collapsed = false;
    expect(serialize(doc)).toBe(text);
  });
});
