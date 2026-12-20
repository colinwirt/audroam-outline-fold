// @vitest-environment happy-dom
import { describe, expect, it } from 'vitest';
import {
  autoPackPositions,
  cleanMarkdown,
  createMapView,
  docHasCircuit,
  indexCircuitRegions,
  nodePinBox,
  parse,
  pinAnchors,
  pinWires,
  serialize,
  sliceCircuitRegions,
} from '../src/index.js';

function mountMap(text: string) {
  document.body.innerHTML = '';
  const doc = parse(text, { sessionIds: true });
  const host = document.createElement('div');
  Object.defineProperty(host, 'clientWidth', { value: 1600 });
  Object.defineProperty(host, 'clientHeight', { value: 1000 });
  document.body.appendChild(host);
  const layout = { version: 1, nodes: {} as Record<string, unknown>, _source: 'auto-pack' };
  const mv = createMapView(host, {
    getDoc: () => doc,
    setDoc: () => {},
    getLayout: () => layout as never,
    getFocusId: () => '',
    setFocusId: () => {},
  });
  mv.ensurePositions();
  mv.paint();
  return { doc, host, mv };
}

describe('<circuit:ID> / <cct:ID> tag grammar and parser region slicer', () => {
  it('parses <circuit:ID>, <cct:ID>, bare <circuit>, bare <cct>, round-trips spelling, and strips cleanly in cleanMarkdown', () => {
    const text = [
      '- Bench',
      '  - Power <circuit:power> <id:pwr>',
      '    - Supply <p:5v@e,gnd@e> <a:sp1>',
      '  - Lamps <cct:leds>',
      '    - Lamp <p:a@w,k@w> <a:lp1>',
      '  - Bare with id <circuit> <id:bare1>',
      '    - Probe <p:in@w> <a:pr1>',
      '  - Bare cct <cct>',
      '    - Sense <p:s@e> <a:sn1>',
      '',
    ].join('\n');

    const doc = parse(text, { sessionIds: true });
    expect(serialize(doc)).toBe(text);

    const regions = sliceCircuitRegions(doc);
    expect(regions.map((r) => r.regionId)).toEqual(['power', 'leds', 'bare1', doc.nodes[0]!.children![3]!.sessionKey]);
    expect(regions.map((r) => r.boards.map((b) => b.writtenId))).toEqual([['sp1'], ['lp1'], ['pr1'], ['sn1']]);

    const cleaned = cleanMarkdown(text);
    expect(cleaned).not.toContain('<circuit');
    expect(cleaned).not.toContain('<cct');
    expect(cleaned).toContain('- Power');
    expect(cleaned).toContain('- Lamps');
    expect(cleaned).toContain('- Bare with id');
    expect(cleaned).toContain('- Bare cct');
  });

  it('gives duplicate <circuit:ID> regions distinct isolated region instances', () => {
    const text = [
      '- Rig',
      '  - First <circuit:dup>',
      '    - A <p:out@e> <a:a1>',
      '    - B <p:in@w> <a:b1>',
      '  - Second <cct:dup>',
      '    - C <p:out@e> <a:c1>',
      '    - D <p:in@w> <a:d1>',
      '',
      '--- data ---',
      'net.n1/colour: red',
      'net.n1/pins: a1.out b1.in',
      'net.n2/colour: blue',
      'net.n2/pins: c1.out d1.in',
      '---',
      '',
    ].join('\n');

    const doc = parse(text, { sessionIds: true });
    const regions = sliceCircuitRegions(doc);
    expect(regions).toHaveLength(2);
    expect(regions[0]!.regionId).toBe('dup');
    expect(regions[1]!.regionId).toBe('dup');
    expect(regions[0]!.instanceKey).not.toBe(regions[1]!.instanceKey);
    expect(regions[0]!.wires.map((w) => w.net)).toEqual(['n1']);
    expect(regions[1]!.wires.map((w) => w.net)).toEqual(['n2']);
    expect([...regions[0]!.anchors.keys()]).toEqual(['a1.out', 'b1.in']);
    expect([...regions[1]!.anchors.keys()]).toEqual(['c1.out', 'd1.in']);
  });

  it('enforces strict opt-in: untagged pinout notes render nothing as a circuit', () => {
    const untagged = [
      '- Plain bench',
      '  - Supply <p:5v@e,gnd@e> <a:sp1>',
      '    - Load <p:in@w,gnd@w> <a:ld1>',
      '',
      '--- data ---',
      'net.pwr/colour: red',
      'net.pwr/pins: sp1.5v ld1.in',
      'net.gnd/colour: black',
      'net.gnd/pins: sp1.gnd ld1.gnd',
      '---',
      '',
    ].join('\n');

    const doc = parse(untagged, { sessionIds: true });
    expect(sliceCircuitRegions(doc)).toEqual([]);
    expect(docHasCircuit(doc)).toBe(false);
    expect(pinAnchors(doc).size).toBe(0);
    expect(pinWires(doc)).toEqual([]);
    expect(nodePinBox(doc.nodes[0]!.children![0]!, doc)).toBeNull();

    const { host } = mountMap(untagged);
    expect(host.querySelectorAll('.map-pin-ports')).toHaveLength(0);
    expect(host.querySelectorAll('.map-pin-wire')).toHaveLength(0);
    expect(host.querySelectorAll('.map-pin-bus')).toHaveLength(0);
    expect(host.querySelectorAll('.map-node').length).toBeGreaterThanOrEqual(3);
  });

  it('treats <circuit:ID> and <cct:ID> as exact aliases', () => {
    const body = (tag: string) => [
      '- Bench',
      `  - Stage ${tag}`,
      '    - Driver <p:a@e,b@e> <a:d1>',
      '      - Load <p:a@w,b@w> <a:l1>',
      '',
      '--- data ---',
      'net.s1/colour: green',
      'net.s1/pins: d1.a l1.a',
      'net.s2/colour: black',
      'net.s2/pins: d1.b l1.b',
      '---',
      '',
    ].join('\n');

    const a = mountMap(body('<circuit:stage>'));
    const b = mountMap(body('<cct:stage>'));
    const wiresA = [...a.host.querySelectorAll('.map-pin-wire')].map((el) => el.getAttribute('d'));
    const wiresB = [...b.host.querySelectorAll('.map-pin-wire')].map((el) => el.getAttribute('d'));
    expect(wiresA.length).toBe(2);
    expect(wiresA).toEqual(wiresB);
  });

  it('isolates Circuit 1 completely from Circuit 2 and wide unrelated branches in the same note', () => {
    const circuit1Lines = [
      '  - Lamp circuit <circuit:lamps> <id:c1>',
      '    - Supply plug <p:12v,g12,g5,5v> <a:sp1>',
      '    - Emerald lamp <p:a,k> <a:el>',
      '      - Hub board <p:t1@n,ra@n,rk@n,u1..4@w,ya@e,yk@e,g1..3@e,ga@s,gk@s> <a:hb1>',
      '        - Ruby lamp <p:a@w,k@w> <a:rl>',
      '        - Amber lamp <p:a@w,k@w> <a:al>',
    ];
    const circuit1Data = [
      'net.p1/colour: red',
      'net.p1/pins: sp1.5v hb1.u2',
      'net.e1/colour: green',
      'net.e1/pins: el.a hb1.ga',
      'net.e2/colour: black',
      'net.e2/pins: el.k hb1.gk',
      'net.r1/colour: red',
      'net.r1/pins: hb1.ra rl.a',
      'net.a1/colour: yellow',
      'net.a1/pins: hb1.ya al.a',
    ];

    const alone = [
      '- Bench <id:root>',
      ...circuit1Lines,
      '',
      '--- data ---',
      ...circuit1Data,
      '---',
      '',
    ].join('\n');

    const crowded = [
      '- Bench <id:root>',
      ...circuit1Lines,
      '  - Very wide unrelated documentation branch with a long title that spans far across columns <id:wide1>',
      '    - Another extremely wide note pill sitting beside the wide documentation branch <id:wide2>',
      '      - Deep wide child note pill <id:wide3>',
      '  - Driver circuit <cct:driver> <id:c2>',
      '    - Relay input <p:v1,v2,v3,g1> <a:ri1>',
      '      - Driver board <p:d1..6@w,o1..6@e> <a:db1>',
      '        - Load bank <p:p1..4@w> <a:lb1>',
      '',
      '--- data ---',
      ...circuit1Data,
      'net.d1/colour: red',
      'net.d1/pins: ri1.v1 db1.d1',
      'net.d2/colour: orange',
      'net.d2/pins: ri1.v2 db1.d2',
      'net.d3/colour: blue',
      'net.d3/pins: db1.o1 lb1.p1',
      'net.d4/colour: purple',
      'net.d4/pins: db1.o2 lb1.p2',
      '---',
      '',
    ].join('\n');

    const docAlone = parse(alone, { sessionIds: true });
    const docCrowded = parse(crowded, { sessionIds: true });
    const packAlone = autoPackPositions(docAlone, { isNodeCollapsed: () => false });
    const packCrowded = autoPackPositions(docCrowded, { isNodeCollapsed: () => false });

    const ids = ['sp1', 'el', 'hb1', 'rl', 'al'];
    const refA = packAlone.nodes['c1']!;
    const refC = packCrowded.nodes['c1']!;
    for (const id of ids) {
      const a = packAlone.nodes[id]!;
      const c = packCrowded.nodes[id]!;
      expect(Math.round(c.x - refC.x), `${id}.dx`).toBe(Math.round(a.x - refA.x));
      expect(Math.round(c.y - refC.y), `${id}.dy`).toBe(Math.round(a.y - refA.y));
    }

    const idxCrowded = indexCircuitRegions(docCrowded);
    expect(idxCrowded.regions.map((r) => r.regionId)).toEqual(['lamps', 'driver']);
    expect(idxCrowded.regions[0]!.wires.map((w) => w.net)).toEqual(['p1', 'e1', 'e2', 'r1', 'a1']);
    expect(idxCrowded.regions[1]!.wires.map((w) => w.net)).toEqual(['d1', 'd2', 'd3', 'd4']);
  });
});
