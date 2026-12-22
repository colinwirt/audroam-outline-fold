// @vitest-environment happy-dom
import { describe, expect, it } from 'vitest';
import {
  addGridPin,
  clearGridPin,
  createMapView,
  layoutPinBox,
  moveGridPin,
  nodePinBox,
  parse,
  parsePinout,
  pinBoxSvg,
  renameGridPin,
  serialize,
} from '../src/index.js';
import { readNetRecords } from '../src/netEdits.js';

const boardNote = () => [
  '- Bench <circuit> <id:bench>',
  '  - Proto <p:vcc@A1,-,gnd@C1,sig@A2> <id:brd>',
  '',
  '--- data ---',
  'brd/grid: 3x2',
  'brd.sig/label: colour',
  'net.pwr/colour: red',
  'net.pwr/pins: brd.vcc brd.sig',
  'net.pwr/face: brd.sig pad',
  'net.pwr/exit: brd.sig right',
  '---',
  '',
].join('\n');

describe('grid pin S2 model edits', () => {
  it('layoutPinBox exposes emptySlots for every unoccupied cell and pinBoxSvg marks them tappable', () => {
    const doc = parse(boardNote());
    const box = nodePinBox(doc.nodes[0]!.children![0]!, doc)!;
    expect(box.grid).toEqual({ cols: 3, rows: 2 });
    expect(box.emptySlots?.map((s) => s.cell)).toEqual(['B1', 'B2', 'C2']);
    expect(box.emptySlots?.find((s) => s.cell === 'B1')?.blank).toBe(true);
    const svg = pinBoxSvg(box, 0, 0, { owner: 'brd' });
    expect(svg).toContain('class="map-pin-blank" data-pin-owner="brd" data-pin-slot="B1"');
    expect(svg).toContain('class="map-pin-slot" data-pin-owner="brd" data-pin-slot="B2"');
    expect(svg).toContain('class="map-pin-slot" data-pin-owner="brd" data-pin-slot="C2"');
  });

  it('addGridPin names a pin at an empty slot and writes <p:> addressed in row order', () => {
    const doc = parse(boardNote());
    expect(addGridPin(doc, 'brd', 'B2', 'clk')).toBe(true);
    expect(serialize(doc)).toContain('<p:vcc@A1,gnd@C1,sig@A2,clk@B2>');
    expect(addGridPin(doc, 'brd', 'B2', 'dup')).toBe(false);
    expect(addGridPin(doc, 'brd', 'C2', 'clk')).toBe(false);
    expect(addGridPin(doc, 'brd', 'C2', 'bad name')).toBe(false);
    expect(addGridPin(doc, 'brd', 'D1', 'out')).toBe(false);
  });

  it('renameGridPin renames the pin, preserves role when distinct, and retargets net and field refs', () => {
    const doc = parse(boardNote());
    expect(renameGridPin(doc, 'brd', 'sig', 'sda')).toBe(true);
    const out = serialize(doc);
    expect(out).toContain('<p:vcc@A1,gnd@C1,sda@A2>');
    expect(out).toContain('brd.sda/label: colour');
    const net = readNetRecords(doc).find((n) => n.name === 'pwr')!;
    expect(net.pins).toEqual(['brd.vcc', 'brd.sda']);
    expect(net.faces['brd.sda']).toBe('pad');
    expect(net.exits['brd.sda']).toBe('right');

    const withRole = parse('- Board <circuit> <p:5v=p1@A1> <id:b>\n\n--- data ---\nb/grid: 2x1\n---\n');
    expect(renameGridPin(withRole, 'b', 'p1', 'vin')).toBe(true);
    expect(serialize(withRole)).toContain('<p:5v=vin@A1>');
  });

  it('moveGridPin moves to an empty slot or swaps with an occupied slot in row order', () => {
    const doc = parse(boardNote());
    expect(moveGridPin(doc, 'brd', 'vcc', 'C2')).toBe(true);
    expect(serialize(doc)).toContain('<p:gnd@C1,sig@A2,vcc@C2>');
    expect(moveGridPin(doc, 'brd', 'vcc', 'C1')).toBe(true);
    expect(serialize(doc)).toContain('<p:vcc@C1,sig@A2,gnd@C2>');
    expect(moveGridPin(doc, 'brd', 'vcc', 'C1')).toBe(false);
  });

  it('clearGridPin removes the pin, rewrites in row order, and cleans net and field refs', () => {
    const doc = parse(boardNote());
    expect(clearGridPin(doc, 'brd', 'sig')).toBe(true);
    const out = serialize(doc);
    expect(out).toContain('<p:vcc@A1,gnd@C1>');
    expect(out).not.toContain('brd.sig');
    const net = readNetRecords(doc).find((n) => n.name === 'pwr')!;
    expect(net.pins).toEqual(['brd.vcc']);
    expect(net.faces['brd.sig']).toBeUndefined();
    expect(net.exits['brd.sig']).toBeUndefined();
  });

  it('Map interactive slot add, rename, move, clear each commit as one undo step', () => {
    document.body.innerHTML = '';
    let doc = parse(boardNote(), { sessionIds: true });
    const host = document.createElement('div');
    Object.defineProperty(host, 'clientWidth', { value: 900 });
    Object.defineProperty(host, 'clientHeight', { value: 600 });
    document.body.append(host);
    const layout = { version: 1, nodes: {}, _source: 'auto-pack' };
    const mv = createMapView(host, {
      getDoc: () => doc,
      setDoc: (d) => { doc = d; },
      getLayout: () => layout,
      getFocusId: () => '',
      setFocusId: () => {},
    });
    mv.bindGestures();
    mv.paint();

    const click = (el: Element) => el.dispatchEvent(new MouseEvent('click', { bubbles: true, button: 0 }));

    // 1. Add pin at empty slot B2
    const origText = serialize(doc);
    click(host.querySelector('[data-pin-owner="brd"][data-pin-slot="B2"]')!);
    const addInput = host.querySelector<HTMLInputElement>('.of-pin-menu.is-detail .of-pin-slot-input')!;
    expect(addInput).toBeTruthy();
    addInput.value = 'clk';
    addInput.dispatchEvent(new Event('input', { bubbles: true }));
    const addBtn = [...host.querySelectorAll('.of-pin-menu.is-detail button')].find((b) => b.textContent === 'Add')!;
    click(addBtn);
    expect(serialize(doc)).toContain('<p:vcc@A1,gnd@C1,sig@A2,clk@B2>');

    // Single undo restores exact original <p:> line
    expect(mv.undoMapEdit()).toBe(true);
    expect(serialize(doc)).toBe(origText);
    expect(mv.redoMapEdit()).toBe(true);
    expect(serialize(doc)).toContain('<p:vcc@A1,gnd@C1,sig@A2,clk@B2>');

    // 2. Rename clk -> sck via detail menu
    const clkPin = host.querySelector('.map-pin[data-pin-anchor="brd.clk"]')!;
    clkPin.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, clientX: 50, clientY: 50, button: 2 }));
    const renameBtn = [...host.querySelectorAll('.of-pin-menu.is-detail button')].find((b) => b.textContent === 'Rename')!;
    click(renameBtn);
    const renameInput = host.querySelector<HTMLInputElement>('.of-pin-menu.is-detail .of-pin-slot-input')!;
    renameInput.value = 'sck';
    renameInput.dispatchEvent(new Event('input', { bubbles: true }));
    const saveBtn = [...host.querySelectorAll('.of-pin-menu.is-detail button')].find((b) => b.textContent === 'Save')!;
    click(saveBtn);
    expect(serialize(doc)).toContain('<p:vcc@A1,gnd@C1,sig@A2,sck@B2>');

    // 3. Move sck -> C2
    const sckPin = host.querySelector('.map-pin[data-pin-anchor="brd.sck"]')!;
    sckPin.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, clientX: 50, clientY: 50, button: 2 }));
    const moveBtn = [...host.querySelectorAll('.of-pin-menu.is-detail button')].find((b) => b.textContent === 'Move')!;
    click(moveBtn);
    expect(host.querySelector('.of-net-pick-text')?.textContent).toBe('Move sck (B2)');
    click(host.querySelector('[data-pin-owner="brd"][data-pin-slot="C2"]')!);
    expect(serialize(doc)).toContain('<p:vcc@A1,gnd@C1,sig@A2,sck@C2>');

    // 4. Clear sck
    const movedPin = host.querySelector('.map-pin[data-pin-anchor="brd.sck"]')!;
    movedPin.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, clientX: 50, clientY: 50, button: 2 }));
    const clearBtn = [...host.querySelectorAll('.of-pin-menu.is-detail button')].find((b) => b.textContent === 'Clear')!;
    click(clearBtn);
    expect(serialize(doc)).toContain('<p:vcc@A1,gnd@C1,sig@A2>');

    // Single undo brings sck back at C2
    expect(mv.undoMapEdit()).toBe(true);
    expect(serialize(doc)).toContain('<p:vcc@A1,gnd@C1,sig@A2,sck@C2>');
  });
});
