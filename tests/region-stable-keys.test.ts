// @vitest-environment happy-dom
/**
 * Rows inside an open sealed region keep one key: `writtenId ?? sessionKey`, scoped by
 * region. Layout and pills read the same key, so rows never stack on one spot and a
 * repaint does not re-key them.
 */
import { beforeAll, describe, expect, it } from 'vitest';
import { createHash } from 'node:crypto';
import {
  parse,
  serialize,
  createKey,
  sealBranch,
  clearKeys,
  setSealCipher,
  createSealSessions,
  createRegionFoldStore,
  regionHostsFromSessions,
  createMapView,
  createSessionIndex,
  parseZoneText,
  type OutlineFoldDoc,
  type OutlineNode,
} from '../src/index.js';
import { regionRowKey } from '../src/regionLayout.js';
import { setArgon2Provider } from '../src/sealedBranch.js';

const PASS = 'invented test phrase';
const CTX = { noteId: 'note-t', ownerId: 'owner-t' };
const SRC = `- Alpha
  - Row one
  - Row two
  - Vault <id:4>
    - Inner child
      - Inner leaf
`;

beforeAll(() =>
  setArgon2Provider(async (pw, salt) => new Uint8Array(createHash('sha256').update(pw).update(salt).digest()) as Uint8Array<ArrayBuffer>),
);

function find(nodes: OutlineNode[] | undefined, id: string): OutlineNode | undefined {
  for (const n of nodes ?? []) {
    if (n.writtenId === id || n.sessionKey === id) return n;
    const h = find(n.children, id);
    if (h) return h;
  }
  return undefined;
}

async function mount(src: string = SRC) {
  clearKeys();
  setSealCipher('a256gcm');
  let doc: OutlineFoldDoc = parse(src, { sessionIds: true });
  const key = await createKey(doc, PASS, { kid: 'k1' });
  await sealBranch(doc, find(doc.nodes, '4')!, key.kid, CTX);
  doc = parse(serialize(doc), { sessionIds: true });
  clearKeys();
  const sessions = createSealSessions({ getDoc: () => doc, ctx: CTX, autoLockMs: 600_000, backoffMs: () => 0, wipeOnPagehide: false });
  const store = createRegionFoldStore();
  const region = sessions.regionFor('4');
  document.body.innerHTML = '';
  const host = document.createElement('div');
  Object.defineProperty(host, 'clientWidth', { value: 1200 });
  Object.defineProperty(host, 'clientHeight', { value: 800 });
  host.getBoundingClientRect = () =>
    ({ left: 0, top: 0, right: 1200, bottom: 800, width: 1200, height: 800, x: 0, y: 0, toJSON() { return {}; } }) as DOMRect;
  document.body.appendChild(host);
  const layout = { version: 1, nodes: {} as Record<string, unknown>, _source: 'auto-pack' };
  const mv = createMapView(host, {
    getDoc: () => doc,
    setDoc: (d) => { doc = d; },
    getLayout: () => layout as never,
    getFocusId: () => '4',
    setFocusId: () => {},
    onChange: () => mv.paint(),
    sessionIndex: createSessionIndex(),
    regionFold: store,
    getRegionHosts: () => regionHostsFromSessions(sessions, doc, store),
  });
  mv.paint();
  await sessions.open(region, PASS);
  mv.paint();
  const zone = () => sessions.get(region).doc!;
  const boxes = () => mv.placedRegions().flatMap((r) => r.boxes);
  const typeZone = (edit: (t: string) => string) => {
    const d = zone();
    const next = parseZoneText(edit(serialize(d)), '4', d);
    d.nodes.splice(0, d.nodes.length, ...next.nodes);
    sessions.markChanged(region);
    mv.paint();
  };
  const regions = () => mv.placedRegions();
  return { mv, host, region, zone, boxes, regions, typeZone, sessions };
}

const EMPTY = `- Alpha
  - Vault <id:4>
`;

/** Pills the Map drew for rows inside regions (the cloud's own fold handle excluded). */
const drawnRowPills = (host: HTMLElement) =>
  [...host.querySelectorAll('g.map-region-node')]
    .filter((g) => !g.classList.contains('map-region-root'))
    .map((g) => g.getAttribute('data-scoped-id'));

/** Every zone row except the zone's own root row, scoped by region. */
function zoneRowsBelowRoot(zone: OutlineFoldDoc, region: string): string[] {
  const out: string[] = [];
  const walk = (l: OutlineNode[] | undefined) => l?.forEach((n) => { out.push(`${region}:${n.writtenId ?? n.sessionKey}`); walk(n.children); });
  zone.nodes.forEach((root) => walk(root.children));
  return out;
}

const overlap = (a: { x: number; y: number; w: number; h: number }, b: { x: number; y: number; w: number; h: number }) =>
  a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;

describe('open sealed region: one stable row key', () => {
  it('regionRowKey is writtenId, else sessionKey', () => {
    expect(regionRowKey({ title: 'a', depth: 0, writtenId: '7' as never, sessionKey: '__sid-3' as never, collapsed: false })).toBe('7');
    expect(regionRowKey({ title: 'a', depth: 0, writtenId: null, sessionKey: '__sid-3' as never, collapsed: false })).toBe('__sid-3');
  });

  it('box keys are the zone rows scoped by region, and stay put across repaints', async () => {
    const t = await mount();
    const want = zoneRowsBelowRoot(t.zone(), t.region);
    const first = t.boxes().map((b) => b.key);
    expect(want.length).toBe(2);
    expect(first.sort()).toEqual([...want].sort());
    t.mv.paint();
    t.mv.paint();
    expect(t.boxes().map((b) => b.key).sort()).toEqual(first);
    // Fold state is node.collapsed only: no fold-id list on the zone doc.
    expect(JSON.stringify(t.zone())).not.toMatch(/fold[+-]?:|foldIds|collapsedIds/);
    t.sessions.destroy();
  });

  it('rows lay out as a tree: children right of their parent, no two rows on one spot', async () => {
    const t = await mount();
    const check = () => {
      const bs = t.boxes();
      for (let i = 0; i < bs.length; i++) for (let j = i + 1; j < bs.length; j++) expect(overlap(bs[i]!, bs[j]!), `${bs[i]!.key} vs ${bs[j]!.key}`).toBe(false);
      const byKey = new Map(bs.map((b) => [b.key, b]));
      for (const b of bs) if (b.parent) expect(b.x).toBeGreaterThan(byKey.get(b.parent)!.x + byKey.get(b.parent)!.w - 1);
    };
    check();
    t.typeZone((s) => s.replace(/(\n\s*- Inner leaf[^\n]*)/, '$1\n  - Added after'));
    check();
    t.typeZone((s) => s.replace(/(\n)(\s*- Inner child)/, '$1  - Added above\n$2'));
    check();
    expect(t.boxes().length).toBe(4);
    t.sessions.destroy();
  });
});

describe('open sealed region: zone root is not drawn twice', () => {
  it('hides the zone root row inside the region and joins its children to the outer anchor', async () => {
    const t = await mount();
    const root = t.zone().nodes[0]!;
    const rootKey = `${t.region}:${root.writtenId ?? root.sessionKey}`;
    expect(t.boxes().map((b) => b.key)).not.toContain(rootKey);
    expect(drawnRowPills(t.host)).not.toContain(rootKey);
    expect(t.boxes().map((b) => b.title).sort()).toEqual(['Inner child', 'Inner leaf']);
    const top = t.boxes().filter((b) => b.depth === 0);
    expect(top.map((b) => b.title)).toEqual(['Inner child']);
    expect(top[0]!.parent).toBeUndefined();
    // One edge from the outer anchor into the region, to the top row.
    const edges = t.regions().flatMap((r) => r.edges);
    expect(edges.length).toBe(1);
    expect(Math.round(edges[0]![2])).toBe(Math.round(top[0]!.x));
    // The outer anchor line is still drawn once, with the unlock mark.
    const outer = [...t.host.querySelectorAll('g.map-node')].filter((g) => g.getAttribute('data-id') === '4');
    expect(outer.length).toBe(1);
    expect(outer[0]!.textContent).toContain('Vault');
    t.sessions.destroy();
  });

  it('an unlocked zone with no children draws no row inside the region', async () => {
    const t = await mount(EMPTY);
    expect(t.zone().nodes.length).toBe(1);
    expect(t.zone().nodes[0]!.children ?? []).toEqual([]);
    expect(t.boxes()).toEqual([]);
    expect(drawnRowPills(t.host)).toEqual([]);
    expect(t.regions().flatMap((r) => r.edges)).toEqual([]);
    t.sessions.destroy();
  });
});
