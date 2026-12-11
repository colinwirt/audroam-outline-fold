import { describe, expect, it } from 'vitest';
import { parse, serialize } from '../src/index.js';

const depths = (text: string) => {
  const out: number[] = [];
  const walk = (list: ReturnType<typeof parse>['nodes']) => {
    for (const n of list) {
      out.push(n.depth);
      if (n.children) walk(n.children);
    }
  };
  walk(parse(text).nodes);
  return out;
};

describe('indent below the first line', () => {
  it('a line indented less than the first one is a top-level node', () => {
    expect(depths('  - a\n- b\n')).toEqual([0, 0]);
  });

  it('serialize writes it back without throwing', () => {
    expect(serialize(parse('  - a\n- b\n'))).toBe('- a\n- b\n');
  });

  it('children under the later base indent nest as usual', () => {
    expect(depths('    - a\n  - b\n    - c\n- d\n')).toEqual([0, 0, 1, 0]);
  });

  it('tab and space bases are treated the same way', () => {
    expect(depths('\t- a\n- b\n')).toEqual([0, 0]);
  });

  it('a normal outline is unchanged', () => {
    expect(depths('- a\n  - b\n    - c\n  - d\n- e\n')).toEqual([0, 1, 2, 1, 0]);
  });
});
