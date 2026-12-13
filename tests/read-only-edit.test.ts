// @vitest-environment happy-dom
import { describe, it, expect } from 'vitest';
import { parse, createMapView } from '../src/index.js';
import { serialize } from '../src/serialize.js';

async function paint(text: string, canPersistWidths: boolean) {
  const doc = parse(text);
  const host = document.createElement('div');
  Object.defineProperty(host, 'clientWidth', { value: 1000 });
  Object.defineProperty(host, 'clientHeight', { value: 800 });
  document.body.appendChild(host);
  const layout: any = { version: 1, nodes: {}, _source: 'auto-pack' };
  let cur = doc;
  const mv: any = (createMapView as any)(host, {
    getDoc: () => cur,
    setDoc: (d: any) => { cur = d; },
    getLayout: () => layout,
    getFocusId: () => 'a',
    setFocusId: () => {},
    nodeIcons: true,
    nodeClouds: true,
    nodeColours: true,
    canPersistWidths,
  });
  mv.paint();
  await new Promise((r) => setTimeout(r, 20));
  return { mv, doc: () => cur };
}

const SOURCE = '- Parent <id:a>\n  - Child <id:b>\n';
const EDIT_KEYS = /^(icon|icon-remove|cloud|cloud-color:.*|color:.*|colour-fill|font-code)$/;

describe('read-only Map: the Edit group is not offered and nothing is written', () => {
  it('lists the Edit items when the Map can write', async () => {
    const { mv } = await paint(SOURCE, true);
    const keys = (mv.nodeMenuEntries('a') as Array<{ key: string }>).map((e) => e.key);
    for (const k of ['icon', 'cloud', 'colour-fill', 'font-code']) expect(keys).toContain(k);
    expect(keys.some((k) => k.startsWith('color:'))).toBe(true);
    mv.destroy?.();
  });

  it('offers no colour, cloud, icon or Code item when read-only', async () => {
    const { mv } = await paint(SOURCE, false);
    const edit = (mv.nodeMenuEntries('a') as Array<{ key: string; group: string }>).filter(
      (e) => e.group === 'Edit' || EDIT_KEYS.test(e.key),
    );
    expect(edit).toEqual([]);
    mv.destroy?.();
  });

  it('colour, fill, cloud and icon setters write nothing when read-only', async () => {
    const { mv, doc } = await paint(SOURCE, false);
    const before = serialize(doc());
    mv.setNodeColour('b', 'moss');
    mv.setNodeColourFill('b', true);
    mv.setNodeCloud('b', 'default');
    mv.setNodeIcon('b', 'star');
    mv.setNodeFont('b', 'code');
    expect(serialize(doc())).toBe(before);
    mv.destroy?.();
  });
});
