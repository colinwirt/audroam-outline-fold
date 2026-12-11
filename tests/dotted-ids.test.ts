import { describe, expect, it } from 'vitest';
import { parse } from '../src/parse.js';
import { serialize } from '../src/serialize.js';
import { parseHopTarget } from '../src/captionRich.js';
import { linksTo } from '../src/idAllocator.js';
import { parseRegionRef, parseScopedId, scopeId } from '../src/scopedId.js';
import { ID_PATTERN } from '../src/ids.js';
import { NODE_ID_RE } from '../src/nodeMenu.js';
import { cleanIds } from '../src/clean.js';
import { validateDocument } from '../src/validate.js';
import type { OutlineNode } from '../src/types.js';

const same = (text: string) => expect(serialize(parse(text))).toBe(text);
const flat = (nodes: OutlineNode[], out: OutlineNode[] = []): OutlineNode[] => {
  for (const n of nodes) {
    out.push(n);
    flat(n.children ?? [], out);
  }
  return out;
};

describe('dotted ids', () => {
  it('reads dotted written ids from <id:> and <a:>', () => {
    const doc = parse('- Wire four <id:W4.1>\n- Station wire <a:EES1.W4.1>\n- Bus pin <a:3bus1.p1>\n');
    expect(doc.nodes.map((n) => n.writtenId)).toEqual(['W4.1', 'EES1.W4.1', '3bus1.p1']);
    expect(doc.nodes.map((n) => n.title)).toEqual(['Wire four', 'Station wire', 'Bus pin']);
  });

  it('round-trips dotted ids, jumps and hops byte for byte', () => {
    same('- Wire four <id:W4.1>\n- Station wire <a:EES1.W4.1>\n');
    same('- Lamp <r:3bus1.p1> <a:lamp1>\n- Bus <a:3bus1.p1>\n');
    same('- Lamp <r : EES1.W4.1 > <a:lamp1>\n- Station wire <a:EES1.W4.1>\n');
    same('- Lamp [to the pin](#id:3bus1.p1)\n- Bus <a:3bus1.p1>\n');
    same('- Mid <r:W4.1> caption\n- Wire <id:W4.1>\n');
  });

  it('reads dotted <r:> jumps and #id: hops as links', () => {
    const doc = parse('- Lamp <r:3bus1.p1> <a:lamp1>\n- Note [see](#id:EES1.W4.1)\n');
    expect(doc.nodes[0]!.links).toEqual([{ kind: 'jump', target: '3bus1.p1', form: 'tag', source: '<r:3bus1.p1>' }]);
    expect(doc.nodes[1]!.links).toEqual([{ kind: 'jump', target: 'EES1.W4.1', form: 'markdown', source: '[see](#id:EES1.W4.1)', label: 'see' }]);
    expect(parseHopTarget('#id:W4.1')).toBe('W4.1');
  });

  it('a jump resolves to the node with that dotted id', () => {
    const doc = parse('- Lamp <r:3bus1.p1>\n- Board <a:3bus1>\n  - Pin <a:3bus1.p1>\n');
    const target = doc.nodes[0]!.links![0]!.target;
    const hit = flat(doc.nodes).filter((n) => n.writtenId === target);
    expect(hit.map((n) => n.title)).toEqual(['Pin']);
  });

  it('the id pattern is the of4 anchor pattern', () => {
    for (const ok of ['W4.1', 'EES1.W4.1', '3bus1.p1', 'a', 'a-b_c', '7', 'a.']) expect(ID_PATTERN.test(ok)).toBe(true);
    for (const bad of ['.a', '_a', '-a', 'a:b', 'a b', '']) expect(ID_PATTERN.test(bad)).toBe(false);
    expect(NODE_ID_RE).toBe(ID_PATTERN);
  });

  it('a dot does not start an id, and : is still not an id character', () => {
    for (const body of ['- Row <id:.b>\n', '- Row <a:b:c>\n', '- Row <r:.b>\n']) {
      const n = parse(body).nodes[0]!;
      expect(n.writtenId).toBeNull();
      expect(n.links).toBeUndefined();
      same(body);
    }
  });

  it('dots sit beside the region separator: the region is cut at the last colon', () => {
    expect(scopeId('s:b7', '3bus1.p1')).toBe('s:b7:3bus1.p1');
    expect(parseScopedId('s:b7:3bus1.p1')).toEqual({ region: 's:b7', id: '3bus1.p1' });
    expect(parseScopedId('EES1.W4.1')).toEqual({ region: '', id: 'EES1.W4.1' });
    expect(parseRegionRef('<r:s:b7:W4.1>')).toEqual({ region: 's:b7', id: 'W4.1' });
    expect(parseRegionRef('<r:W4.1>')).toEqual({ id: 'W4.1' });
  });

  it('linksTo tells a dotted id from its prefix', () => {
    expect(linksTo('<r:W4.1>', 'W4.1')).toBe(true);
    expect(linksTo('<r:s:b7:W4.1>', 'W4.1')).toBe(true);
    expect(linksTo('<r:W4.1>', 'W4')).toBe(false);
    expect(linksTo('see #W4.1 here', 'W4')).toBe(false);
    expect(linksTo('see #W4.1 here', 'W4.1')).toBe(true);
    expect(linksTo('ends at #W4.', 'W4')).toBe(true);
    expect(linksTo('ends at #W4', 'W4')).toBe(true);
  });

  it('a dotted id keeps its layout and is a duplicate only of the same dotted id', () => {
    same('- Wide wire <id:W4.1>\n\n--- layout ---\nW4.1:\n  w: 240\n---\n');
    expect(parse('- Wide wire <id:W4.1>\n\n--- layout ---\nW4.1:\n  w: 240\n---\n').nodes[0]!.layout?.w).toBe(240);
    const dup = validateDocument('- A <id:W4.1>\n- B <id:W4.1>\n- C <id:W4>\n');
    expect(dup.issues.filter((i) => i.code === 'duplicate_node_id').length).toBe(1);
  });

  it('cleanIds keeps a dotted id that a jump names and drops one nothing names', () => {
    expect(cleanIds('- Lamp <r:W4.1>\n- Wire <id:W4.1>\n- Spare <id:W5.2>\n')).toEqual({
      text: '- Lamp <r:W4.1>\n- Wire <id:W4.1>\n- Spare\n',
      removed: ['W5.2'],
      kept: ['W4.1'],
    });
  });
});

describe('ids without dots behave as before', () => {
  it('round-trips of-3 ids, jumps and tag spellings', () => {
    for (const body of [
      '- Plants <id:plants>\n- Go <r:plants>\n',
      '- Row <r:b> <t: 5> <r : c> <t:6> <id:a>\n',
      '- Seeds <id : craft-lab>\n',
      '- Version v1.2 of the plan <id:plan>\n',
      '- Ends with a sentence. <id:s1>\n',
    ]) same(body);
  });

  it('a dotted word in the caption is still caption text', () => {
    const n = parse('- Release 0.7.18 notes <id:rel>\n').nodes[0]!;
    expect(n.title).toBe('Release 0.7.18 notes');
    expect(n.writtenId).toBe('rel');
  });
});
