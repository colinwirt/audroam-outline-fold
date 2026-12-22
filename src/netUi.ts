import type { OutlineFoldDoc } from './types.js';
import {
  addGridPin,
  clearGridPin,
  gridPinTagBody,
  isValidPinName,
  moveGridPin,
  nodePinout,
  pinAnchors,
  renameGridPin,
  setGridPinTagBody,
} from './pinout.js';
import { sliceCircuitRegions } from './circuitRegion.js';
import { readDataFields } from './dataBlock.js';
import { readBuses, throughPinAnchors, wireStroke } from './pinWires.js';
import {
  WIRE_PALETTE,
  addNet,
  deleteNet,
  readNetRecords,
  renameNet,
  setDataField,
  setNetColour,
  setNetExit,
  setNetPinFace,
  setNetPins,
  setNetRoute,
  suggestNetColour,
  suggestNetName,
  type NetRecord,
  type PinSeat,
} from './netEdits.js';

export interface NetUiHost {
  host: HTMLElement;
  getDoc: () => OutlineFoldDoc;
  setDoc: (d: OutlineFoldDoc) => void;
  onChange?: () => void;
  paint: () => void;
  pushUndo: (before: OutlineFoldDoc['trailer'], after: OutlineFoldDoc['trailer']) => void;
  pushPinUndo?: (rec: { owner: string; beforeBody: string; afterBody: string; beforeTrailer: OutlineFoldDoc['trailer']; afterTrailer: OutlineFoldDoc['trailer'] }) => void;
  undo: () => boolean;
  /** Wires-bar Edit data. The host focuses the data pill and reveals `net.<name>`. */
  editData?: (name: string) => void;
  /** Pans the Map so the selected net clears the net bar. */
  reveal?: (net: string, coverTop: number) => void;
  /** A pin or a wire was chosen. The map focuses the board that owns `anchor`. */
  focusAnchor?: (anchor: string) => void;
  /** Called when the Wires toolbar button's visibility changes. */
  onWiresVisibilityChange?: (visible: boolean) => void;
}

export interface NetUi {
  /** Re-applies selection styling and refreshes open panels after a paint. */
  afterPaint(): void;
  restore(trailer: OutlineFoldDoc['trailer']): void;
  restorePin(owner: string, body: string, trailer: OutlineFoldDoc['trailer']): void;
  select(net: string | null, how?: { pan?: boolean }): void;
  /** Right-click menu for one pin: wire, outlet, through-hole, bus, colour name. */
  openPin(anchor: string, clientX: number, clientY: number): void;
  /**
   * Left press on a pin. Pick mode adds or removes it. Otherwise the pin's
   * wire is selected. A following click of the same press is ignored.
   */
  pressPin(anchor: string, seat?: string | null): void;
  /** Tap on an empty dashed grid slot to name a pin there or complete a move. */
  pressSlot(owner: string, cell: string, clientX: number, clientY: number): void;
  hasCircuit(): boolean;
  wiresVisible(): boolean;
  setWiresVisible(on: boolean): void;
  readonly selected: string | null;
}

export function docHasCircuit(doc: OutlineFoldDoc): boolean {
  return sliceCircuitRegions(doc).length > 0;
}

const WIRES_TRACE_SVG =
  '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 16 16" width="16" height="16" aria-hidden="true" focusable="false"><circle cx="3.2" cy="4" r="1.7" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/><path d="M4.9 4h4.3a1.5 1.5 0 0 1 1.5 1.5v5a1.5 1.5 0 0 0 1.5 1.5h.4" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/><circle cx="12.8" cy="12" r="1.7" fill="currentColor"/></svg>';

const cloneTrailer = (t: OutlineFoldDoc['trailer']) => (t ? t.map((s) => ({ ...s })) : t);

export function attachNetUi(h: NetUiHost): NetUi {
  const { host } = h;
  if (getComputedStyle(host).position === 'static') host.style.position = 'relative';
  let selected: string | null = null;
  let deleted: { name: string; timer: number } | null = null;
  let pick: { net: string | null; start: string; pins: string[]; seats: Record<string, PinSeat>; colour: string; bus: boolean } | null = null;
  let slotMove: { owner: string; pin: string; fromCell: string } | null = null;

  const el = <K extends keyof HTMLElementTagNameMap>(tag: K, cls: string, text?: string) => {
    const e = document.createElement(tag);
    e.className = cls;
    if (text !== undefined) e.textContent = text;
    return e;
  };

  const bar = el('div', 'of-net-bar');
  bar.hidden = true;
  bar.setAttribute('role', 'toolbar');
  bar.setAttribute('aria-label', 'Net');
  const nameInput = el('input', 'of-net-name');
  nameInput.setAttribute('aria-label', 'Net name');
  nameInput.spellcheck = false;
  const colourBtn = el('button', 'of-net-colour-btn');
  colourBtn.type = 'button';
  colourBtn.title = 'Colour';
  colourBtn.setAttribute('aria-label', 'Colour');
  colourBtn.setAttribute('aria-expanded', 'false');
  const colourDot = el('span', 'dot');
  colourBtn.append(colourDot);
  const swatches = el('div', 'of-net-swatches');
  swatches.hidden = true;
  swatches.setAttribute('role', 'radiogroup');
  swatches.setAttribute('aria-label', 'Colour');
  for (const c of WIRE_PALETTE) {
    const b = el('button', 'of-net-swatch');
    b.type = 'button';
    b.dataset.colour = c;
    b.setAttribute('role', 'radio');
    b.setAttribute('aria-label', c);
    const dot = el('span', 'dot');
    dot.style.setProperty('--sw', wireStroke(c));
    b.append(dot, el('span', 'name', c));
    swatches.append(b);
  }
  const route = el('div', 'of-net-route');
  route.setAttribute('role', 'group');
  route.setAttribute('aria-label', 'Route');
  for (const r of ['auto', 'top', 'bottom'] as const) {
    const b = el('button', '', r === 'auto' ? 'Auto' : r === 'top' ? 'Top' : 'Bottom');
    b.type = 'button';
    b.dataset.route = r;
    route.append(b);
  }
  const chips = el('div', 'of-net-pins');
  const addPin = el('button', 'of-net-btn', '+ Pin');
  addPin.type = 'button';
  const editData = el('button', 'of-net-btn of-net-edit');
  editData.type = 'button';
  editData.title = 'Edit data';
  editData.setAttribute('aria-label', 'Edit data');
  editData.append(pencilIcon());
  const del = el('button', 'of-net-icon', '🗑');
  del.type = 'button';
  del.setAttribute('aria-label', 'Delete net');
  del.title = 'Delete net';
  const deletedMsg = el('span', 'of-net-deleted-msg');
  const undoDelete = el('button', 'of-net-btn of-net-undo', 'Undo');
  undoDelete.type = 'button';
  bar.append(nameInput, colourBtn, swatches, route, chips, addPin, editData, del, deletedMsg, undoDelete);
  host.append(bar);

  const banner = el('div', 'of-net-pick');
  banner.hidden = true;
  const bannerText = el('span', 'of-net-pick-text');
  const done = el('button', '', 'Done');
  done.type = 'button';
  const cancel = el('button', '', 'Cancel');
  cancel.type = 'button';
  let pickSeat: PinSeat = 'top';
  const placeName = (seat: string | null) => (seat === 'pad' ? 'Pad' : seat === 'bottom' ? 'Bottom' : 'Top');
  const seatChoices = (['top', 'pad', 'bottom'] as const).map((seat) => {
    const b = el('button', 'of-net-pick-seat', seat === 'top' ? '^' : seat === 'pad' ? '−' : 'v');
    b.type = 'button';
    b.dataset.seat = seat;
    b.title = placeName(seat);
    b.addEventListener('click', (e) => {
      e.preventDefault();
      e.stopPropagation();
      pickSeat = seat;
      showPickSeat();
    });
    return b;
  });
  const showPickSeat = () => {
    for (const b of seatChoices) b.setAttribute('aria-pressed', b.dataset.seat === pickSeat ? 'true' : 'false');
    if (pick) styleSelection();
  };
  banner.append(bannerText, ...seatChoices, done, cancel);
  host.append(banner);
  const seatTip = el('div', 'of-seat-tip');
  seatTip.hidden = true;
  host.append(seatTip);
  host.addEventListener('pointerover', (e) => {
    const seat = (e.target as Element | null)?.closest?.('[data-pin-seat]');
    if (!seat || !host.contains(seat)) {
      seatTip.hidden = true;
      return;
    }
    const anchor = seat.closest('.map-pin')?.getAttribute('data-pin-anchor') ?? '';
    const which = seat.getAttribute('data-pin-seat');
    const net = which === 'top' || which === 'pad' || which === 'bottom' ? netAtSeat(anchor, which) : null;
    seatTip.textContent = net ? `${placeName(which)} · ${[net.colour, net.name].filter(Boolean).join(' ')}` : `${placeName(which)} · empty`;
    const sr = seat.getBoundingClientRect();
    const hr = host.getBoundingClientRect();
    seatTip.hidden = false;
    seatTip.style.left = Math.max(8, sr.left - hr.left) + 'px';
    seatTip.style.top = Math.max(8, sr.top - hr.top - 22) + 'px';
  });
  host.addEventListener('pointerout', (e) => {
    if ((e.target as Element | null)?.closest?.('[data-pin-seat]')) seatTip.hidden = true;
  });

  const pinMenu = el('div', 'of-pin-menu');
  pinMenu.hidden = true;
  const pinMenuName = el('span', 'of-pin-menu-name');
  const newWire = el('button', '', 'New wire');
  newWire.type = 'button';
  pinMenu.append(pinMenuName, newWire);
  host.append(pinMenu);
  const pinPop = el('div', 'of-pin-menu is-detail');
  pinPop.hidden = true;
  pinPop.setAttribute('role', 'dialog');
  pinPop.setAttribute('aria-label', 'Pin');
  host.append(pinPop);
  let menuPin: string | null = null;
  let popAnchor: string | null = null;
  let popSlot: { owner: string; cell: string } | null = null;

  const panel = el('div', 'of-wires-panel');
  panel.hidden = true;
  panel.setAttribute('role', 'listbox');
  panel.setAttribute('aria-label', 'Wires');
  host.append(panel);
  let toggle: HTMLButtonElement | null = null;

  const nets = () => readNetRecords(h.getDoc());
  const netOf = (name: string | null) => (name ? nets().find((n) => n.name === name) ?? null : null);
  const anchors = () => pinAnchors(h.getDoc());

  function commit(edit: (doc: OutlineFoldDoc) => boolean): boolean {
    if (readOnlyHere()) return false;
    const doc = h.getDoc();
    const before = cloneTrailer(doc.trailer);
    if (!edit(doc)) return false;
    const after = cloneTrailer(doc.trailer);
    h.pushUndo(before, after);
    h.setDoc(doc);
    h.onChange?.();
    h.paint();
    return true;
  }

  function commitPin(owner: string, edit: (doc: OutlineFoldDoc) => boolean): boolean {
    if (readOnlyHere()) return false;
    const doc = h.getDoc();
    const beforeBody = gridPinTagBody(doc, owner);
    if (beforeBody === null) return false;
    const beforeTrailer = cloneTrailer(doc.trailer);
    if (!edit(doc)) return false;
    const afterBody = gridPinTagBody(doc, owner) ?? beforeBody;
    const afterTrailer = cloneTrailer(doc.trailer);
    if (h.pushPinUndo) h.pushPinUndo({ owner, beforeBody, afterBody, beforeTrailer, afterTrailer });
    else h.pushUndo(beforeTrailer, afterTrailer);
    h.setDoc(doc);
    h.onChange?.();
    h.paint();
    return true;
  }

  function ownerPinNames(owner: string): Set<string> {
    const names = new Set<string>();
    for (const [a, target] of anchors()) {
      if (target.owner.writtenId === owner) names.add(target.pin);
      else if (a.startsWith(`${owner}.`)) names.add(a.slice(owner.length + 1));
    }
    return names;
  }

  function netOfPin(anchor: string): string | null {
    return nets().find((n) => n.pins.includes(anchor))?.name ?? null;
  }

  function listsPin(pins: readonly string[] | Set<string>, anchor: string): boolean {
    const has = (t: string) => (pins instanceof Set ? pins.has(t) : pins.includes(t));
    const plain = anchor.endsWith('_') ? anchor.slice(0, -1) : anchor;
    return has(plain) || has(`${plain}_`);
  }

  function plainPin(anchor: string): string {
    return anchor.endsWith('_') ? anchor.slice(0, -1) : anchor;
  }

  /** The net whose wire already ends on this one place, or null when the place is empty. */
  function netAtSeat(anchor: string, seat: PinSeat): NetRecord | null {
    const plain = plainPin(anchor);
    for (const n of nets()) {
      if (!listsPin(n.pins, plain)) continue;
      if (seatOf(n, plain) === seat) return n;
    }
    return null;
  }

  function seatOf(rec: NetRecord | null | undefined, anchor: string): PinSeat {
    const plain = plainPin(anchor);
    if (anchor.endsWith('_')) return 'bottom';
    const face = rec?.faces[plain] ?? rec?.faces[anchor];
    return face === 'bottom' || face === 'pad' ? face : 'top';
  }

  function asSeat(value: string | null | undefined, fallback: PinSeat): PinSeat {
    return value === 'top' || value === 'pad' || value === 'bottom' ? value : fallback;
  }

  /** The selected net when it already uses this pin, on either face. */
  function netListing(anchor: string): string | null {
    const plain = anchor.endsWith('_') ? anchor.slice(0, -1) : anchor;
    if (listsPin(netOf(selected)?.pins ?? [], plain)) return selected;
    return netOfPin(plain) ?? netOfPin(`${plain}_`);
  }

  function styleSelection(): void {
    const svg = host.querySelector('svg.map-svg');
    if (!svg) return;
    const rec = netOf(selected);
    const on = !!rec;
    const pins = new Set(rec?.pins ?? []);
    for (const w of svg.querySelectorAll<SVGElement>('.map-pin-wire, .map-pin-wire-halo')) {
      const net = w.getAttribute('data-net');
      const mine = on && (w.classList.contains('map-pin-wire') ? net === selected : w.nextElementSibling?.getAttribute('data-net') === selected);
      w.classList.toggle('is-net-selected', !!mine);
      w.classList.toggle('map-net-dim', on && !mine);
    }
    for (const t of svg.querySelectorAll<SVGElement>('.map-pin-wire-tag')) t.classList.toggle('map-net-dim', on && !tagIsNet(t, selected));
    for (const p of svg.querySelectorAll<SVGGElement>('.map-pin')) {
      const a = p.getAttribute('data-pin-anchor') ?? '';
      p.classList.toggle('is-net-selected', on && listsPin(pins, a));
      p.classList.toggle('map-net-dim', on && !listsPin(pins, a));
    }
    for (const n of svg.querySelectorAll<SVGGElement>('.map-node')) {
      const hasPin = [...n.querySelectorAll('.map-pin')].some((p) => listsPin(pins, p.getAttribute('data-pin-anchor') ?? ''));
      n.classList.toggle('map-net-dim', on && !hasPin && !n.querySelector('.map-pin-box'));
    }
    for (const s of svg.querySelectorAll<SVGElement>('.map-pin-seat')) {
      s.classList.toggle('is-landing', !!pick && s.getAttribute('data-pin-seat') === pickSeat);
    }
    if (pick) {
      for (const p of svg.querySelectorAll<SVGGElement>('.map-pin')) {
        p.classList.toggle('is-net-selected', listsPin(pick.pins, p.getAttribute('data-pin-anchor') ?? ''));
      }
    }
    for (const s of svg.querySelectorAll<SVGElement>('[data-pin-slot][data-pin-owner]')) {
      s.classList.toggle('is-move-target', !!slotMove && s.getAttribute('data-pin-owner') === slotMove.owner);
    }
    for (const p of svg.querySelectorAll<SVGGElement>('.map-pin[data-pin-cell]')) {
      const sameOwner = !!slotMove && p.getAttribute('data-pin-owner') === slotMove.owner;
      const isSource = sameOwner && p.getAttribute('data-pin') === slotMove!.pin;
      p.classList.toggle('is-move-target', sameOwner && !isSource);
      p.classList.toggle('is-move-source', isSource);
    }
  }

  function tagIsNet(tag: SVGElement, net: string | null): boolean {
    const text = tag.querySelector('text')?.textContent ?? '';
    return !!net && (text === net || text.endsWith(' ' + net));
  }

  function renderBar(): void {
    const rec = netOf(selected);
    if (!rec && deleted && !pick) {
      bar.hidden = false;
      bar.classList.add('is-deleted');
      bar.classList.remove('is-read-only');
      deletedMsg.textContent = `Deleted ${deleted.name}`;
      closeColour();
      return;
    }
    bar.classList.remove('is-deleted');
    if (!rec || pick) {
      bar.hidden = true;
      closeColour();
      return;
    }
    bar.hidden = false;
    const ro = readOnlyHere();
    bar.classList.toggle('is-read-only', ro);
    nameInput.readOnly = ro;
    colourBtn.hidden = ro;
    for (const c of [route, addPin, del]) c.hidden = ro;
    if (ro) closeColour();
    if (document.activeElement !== nameInput) nameInput.value = rec.name;
    colourDot.style.setProperty('--sw', rec.colour ? wireStroke(rec.colour) : 'transparent');
    colourBtn.setAttribute('aria-label', rec.colour ? `Colour ${rec.colour}` : 'Colour');
    for (const b of swatches.querySelectorAll<HTMLButtonElement>('.of-net-swatch')) {
      b.setAttribute('aria-checked', b.dataset.colour === rec.colour ? 'true' : 'false');
    }
    const r = rec.route === 'top' || rec.route === 'bottom' ? rec.route : 'auto';
    for (const b of route.querySelectorAll<HTMLButtonElement>('button')) b.setAttribute('aria-pressed', b.dataset.route === r ? 'true' : 'false');
    chips.textContent = '';
    const known = anchors();
    for (const p of rec.pins) {
      const missing = !known.has(p);
      const chip = el('span', 'of-net-chip' + (missing ? ' is-missing' : ''));
      chip.dataset.pin = p;
      chip.append(el('span', '', missing ? `${p} missing` : p));
      const leave = el('select', 'of-net-exit') as HTMLSelectElement;
      leave.dataset.pin = p;
      leave.setAttribute('aria-label', `${p} leaves`);
      leave.title = 'Side this pin leaves';
      leave.hidden = readOnlyHere();
      for (const [value, label] of [['', 'Auto'], ['left', 'Left'], ['right', 'Right'], ['up', 'Up'], ['down', 'Down']] as const) {
        const opt = el('option', '', label) as HTMLOptionElement;
        opt.value = value;
        leave.append(opt);
      }
      const side = rec.exits[p];
      leave.value = side === 'left' || side === 'right' || side === 'up' || side === 'down' ? side : '';
      chip.append(leave);
      const x = el('button', '', '×');
      x.type = 'button';
      x.dataset.remove = p;
      x.setAttribute('aria-label', `Remove ${p}`);
      x.hidden = readOnlyHere();
      chip.append(x);
      chips.append(chip);
    }
  }

  function pinLabelMode(): 'name' | 'selected' | 'always' {
    const v = (readDataFields(h.getDoc()).get('view')?.['pin-label'] ?? '').trim().toLowerCase();
    return v === 'name' || v === 'always' ? v : 'selected';
  }

  function renderPanel(): void {
    if (panel.hidden) return;
    panel.textContent = '';
    const view = el('div', 'of-wires-view');
    view.append(el('span', '', 'Pin colour'));
    const mode = pinLabelMode();
    for (const [value, label] of [['name', 'Name'], ['selected', 'Selected'], ['always', 'Always']] as const) {
      const b = el('button', '', label);
      b.type = 'button';
      b.dataset.pinLabel = value;
      b.setAttribute('aria-pressed', mode === value ? 'true' : 'false');
      view.append(b);
    }
    panel.append(view);
    const known = anchors();
    for (const n of nets()) {
      const row = el('button', 'of-wires-row');
      row.type = 'button';
      row.dataset.net = n.name;
      row.setAttribute('role', 'option');
      row.setAttribute('aria-selected', n.name === selected ? 'true' : 'false');
      const sw = el('span', 'of-wires-swatch');
      sw.style.background = n.colour ? wireStroke(n.colour) : 'transparent';
      const routeText = n.route === 'top' || n.route === 'bottom' ? n.route : 'auto';
      row.append(sw, el('span', 'of-wires-name', n.name), el('span', 'of-wires-count', String(n.pins.length)), el('span', 'of-wires-route', routeText));
      if (n.pins.some((p) => !known.has(p))) {
        const w = el('span', 'of-wires-warn', '⚠');
        w.setAttribute('aria-label', 'Missing pin');
        row.append(w);
      }
      panel.append(row);
    }
  }

  function forgetDeleted(): void {
    if (!deleted) return;
    clearTimeout(deleted.timer);
    deleted = null;
  }

  function select(net: string | null, how: { pan?: boolean } = {}): void {
    forgetDeleted();
    selected = net && netOf(net) ? net : null;
    pinMenu.hidden = true;
    pinPop.hidden = true;
    popAnchor = null;
    renderBar();
    renderPanel();
    styleSelection();
    if (how.pan !== false && selected && h.reveal && !bar.hidden) h.reveal(selected, bar.getBoundingClientRect().top);
  }

  function renderBanner(): void {
    banner.hidden = !pick && !slotMove;
    const moving = !!slotMove;
    for (const b of seatChoices) b.hidden = moving;
    done.hidden = moving;
    if (slotMove) bannerText.textContent = `Move ${slotMove.pin} (${slotMove.fromCell})`;
    else if (pick) bannerText.textContent = `Picking · ${pick.pins.length}`;
  }

  function endSlotMove(): void {
    if (!slotMove) return;
    slotMove = null;
    renderBanner();
    styleSelection();
  }

  function finishSlotMove(owner: string, targetCell: string): boolean {
    if (!slotMove || slotMove.owner !== owner) return false;
    const { pin, fromCell } = slotMove;
    slotMove = null;
    renderBanner();
    if (targetCell !== fromCell) commitPin(owner, (doc) => moveGridPin(doc, owner, pin, targetCell));
    else styleSelection();
    return true;
  }

  function startPick(net: string | null, first: string | null, bus = false, seat?: PinSeat): void {
    if (readOnlyHere()) return;
    forgetDeleted();
    const rec = netOf(net);
    const pins = rec ? rec.pins.map(plainPin) : first ? [plainPin(first)] : [];
    const seats: Record<string, PinSeat> = {};
    if (rec) {
      for (const pin of rec.pins) {
        const plain = plainPin(pin);
        const face = rec.faces[plain];
        // A bus pick with no chosen seat is Set as bus: the pins already on
        // the net land on the pad. + Pin passes the seat, so those wires stay.
        seats[plain] = pin.endsWith('_') || face === 'bottom' ? 'bottom' : face === 'pad' ? 'pad' : bus && seat === undefined ? 'pad' : 'top';
      }
    }
    if (first) seats[plainPin(first)] = seat ?? (bus ? 'pad' : 'top');
    pickSeat = seat ?? (bus ? 'pad' : 'top');
    showPickSeat();
    pick = { net: rec ? rec.name : null, start: JSON.stringify(h.getDoc().trailer ?? null), pins, seats, colour: rec?.colour ?? '', bus };
    bar.hidden = true;
    pinMenu.hidden = true;
    pinPop.hidden = true;
    popAnchor = null;
    renderBanner();
    styleSelection();
  }

  function endPick(save: boolean): void {
    if (!pick) return;
    const p = pick;
    pick = null;
    renderBanner();
    if (save && p.pins.length) {
      const taken = new Set(nets().map((n) => n.name));
      const name = p.net ?? suggestNetName(p.pins, taken, labelsOf);
      const colour = p.colour || suggestNetColour(p.pins, labelsOf);
      const isNew = !p.net;
      commit((doc) => {
        let any = false;
        const through = p.bus ? throughPinAnchors(doc, readDataFields(doc), p.pins) : new Set<string>();
        for (const other of readNetRecords(doc)) {
          if (other.name === name) continue;
          const kept = other.pins.filter((pin) => {
            const plain = plainPin(pin);
            if (!p.pins.includes(plain) && !p.pins.includes(pin)) return true;
            const taken = p.seats[plain] ?? (p.bus ? 'pad' : 'top');
            if (seatOf(other, pin) !== taken) return true;
            return p.bus && (through.has(plain) || through.has(pin));
          });
          if (kept.length !== other.pins.length && setNetPins(doc, other.name, kept)) any = true;
        }
        if (isNew ? addNet(doc, name, p.pins, colour) : setNetPins(doc, name, p.pins)) any = true;
        for (const pin of p.pins) {
          if (setNetPinFace(doc, name, pin, p.seats[pin] ?? (p.bus ? 'pad' : 'top'))) any = true;
        }
        return any;
      });
      select(name);
      return;
    }
    select(selected);
  }

  function labelsOf(anchor: string): string[] {
    const target = pinAnchors(h.getDoc()).get(anchor);
    if (!target) return [anchor.slice(anchor.indexOf('.') + 1)];
    const spec = nodePinout(target.owner)?.model.pins.find((x) => x.name === target.pin);
    return spec && spec.role !== spec.name ? [spec.role, spec.name] : [target.pin];
  }

  function togglePickPin(anchor: string, seat?: PinSeat): void {
    if (!pick) return;
    const plain = plainPin(anchor);
    const next = seat ?? pick.seats[plain] ?? (pick.bus ? 'pad' : 'top');
    if (pick.pins.includes(plain) && pick.seats[plain] === next) {
      pick.pins = pick.pins.filter((p) => p !== plain);
      delete pick.seats[plain];
    } else {
      if (!pick.pins.includes(plain)) pick.pins.push(plain);
      pick.seats[plain] = next;
    }
    renderBanner();
    styleSelection();
    markOthers();
  }

  function markOthers(): void {
    host.querySelectorAll('.of-net-pick-chip').forEach((c) => c.remove());
    if (!pick) return;
    for (const a of pick.pins) {
      const taken = pick.seats[a] ?? (pick.bus ? 'pad' : 'top');
      const other = nets().find((n) => n.name !== pick!.net && listsPin(n.pins, a) && seatOf(n, a) === taken);
      if (!other) continue;
      const pin = [...host.querySelectorAll<SVGGElement>('.map-pin')].find((p) => p.getAttribute('data-pin-anchor') === a);
      if (!pin) continue;
      const chip = el('div', 'of-net-pick-chip', `in ${other.name}`);
      const pr = pin.getBoundingClientRect();
      const hr = host.getBoundingClientRect();
      chip.style.cssText = `position:absolute;z-index:7;pointer-events:none;font:10px var(--of-font);background:#3a2a10;color:#ffd58a;border-radius:6px;padding:0 4px;left:${pr.left - hr.left}px;top:${pr.bottom - hr.top + 2}px`;
      host.append(chip);
    }
  }

  function editDataFor(name: string): void {
    h.editData?.(name);
  }

  function closeColour(): void {
    swatches.hidden = true;
    colourBtn.setAttribute('aria-expanded', 'false');
  }

  function placeColour(): void {
    const mobile = !!host.ownerDocument.defaultView?.matchMedia('(max-width: 720px)').matches;
    swatches.classList.toggle('is-drawer', mobile);
    swatches.classList.toggle('is-pop', !mobile);
    swatches.style.left = mobile ? '0px' : colourBtn.offsetLeft + 'px';
  }

  function readOnlyHere(): boolean {
    const b = host.ownerDocument.getElementById('view-parent');
    if (!b || b.hidden) return false;
    const label = b.getAttribute('aria-label') ?? '';
    return label === 'Whole note' || label === 'View parent';
  }

  for (const surface of [bar, banner, pinMenu, pinPop, panel]) surface.addEventListener('pointerdown', (e) => e.stopPropagation());

  let fingerDown = false;
  let fingerPress = false;
  let liftKeepsPinPop = false;
  let liftPin = '';
  let liftAt = 0;
  let liftStartedPick: object | null = null;
  host.addEventListener(
    'pointerdown',
    (e) => {
      fingerDown = e.pointerType === 'touch' || e.pointerType === 'pen';
      fingerPress = fingerDown;
      liftKeepsPinPop = false;
      liftPin = '';
      liftStartedPick = null;
    },
    true,
  );

  bar.addEventListener('click', (e) => {
    const t = e.target as Element;
    if (t.closest('.of-net-colour-btn')) {
      const open = swatches.hidden;
      swatches.hidden = !open;
      colourBtn.setAttribute('aria-expanded', open ? 'true' : 'false');
      if (open) placeColour();
      return;
    }
    const sw = t.closest<HTMLElement>('.of-net-swatch');
    if (sw && selected) {
      const name = selected;
      commit((doc) => setNetColour(doc, name, sw.dataset.colour!));
      return;
    }
    const rb = t.closest<HTMLElement>('.of-net-route button');
    if (rb && selected) {
      const name = selected;
      const r = rb.dataset.route!;
      commit((doc) => setNetRoute(doc, name, r === 'auto' ? null : (r as 'top' | 'bottom')));
      return;
    }
    const rm = t.closest<HTMLElement>('[data-remove]');
    if (rm && selected) {
      const name = selected;
      const rec = netOf(name);
      if (rec) commit((doc) => setNetPins(doc, name, rec.pins.filter((p) => p !== rm.dataset.remove)));
      return;
    }
    if (t.closest('.of-net-btn') === editData && selected) editDataFor(selected);
    if (t.closest('.of-net-icon') === del && selected) {
      const name = selected;
      selected = null;
      const did = commit((doc) => deleteNet(doc, name));
      select(null);
      if (did) {
        deleted = { name, timer: window.setTimeout(() => { deleted = null; renderBar(); }, 12000) };
        renderBar();
      }
    }
    if (t.closest('.of-net-undo') && deleted) {
      const name = deleted.name;
      forgetDeleted();
      if (h.undo()) select(name);
      else renderBar();
    }
    if (t.closest('.of-net-btn') === addPin && selected) {
      const bus = (readDataFields(h.getDoc()).get(`net.${selected}`)?.bus ?? '').trim();
      startPick(selected, null, !!bus, bus ? 'pad' : undefined);
    }
  });

  const commitRename = () => {
    if (!selected) return;
    const to = nameInput.value.trim();
    const from = selected;
    if (!to || to === from) {
      nameInput.value = from;
      return;
    }
    if (commit((doc) => renameNet(doc, from, to))) selected = to;
    else nameInput.value = from;
    renderBar();
  };
  bar.addEventListener('change', (e) => {
    const leave = (e.target as Element).closest?.('select.of-net-exit') as HTMLSelectElement | null;
    if (!leave || !selected) return;
    const name = selected;
    const pin = leave.dataset.pin!;
    const side = leave.value;
    commit((doc) => setNetExit(doc, name, pin, side === 'left' || side === 'right' || side === 'up' || side === 'down' ? side : null));
  });
  nameInput.addEventListener('change', commitRename);
  nameInput.addEventListener('keydown', (e) => {
    e.stopPropagation();
    if (e.key === 'Enter') {
      e.preventDefault();
      commitRename();
      nameInput.blur();
    } else if (e.key === 'Escape') {
      nameInput.value = selected ?? '';
      nameInput.blur();
    }
  });

  done.addEventListener('click', () => endPick(true));
  cancel.addEventListener('click', () => {
    if (slotMove) endSlotMove();
    else endPick(false);
  });
  host.ownerDocument.addEventListener('keydown', (e) => {
    if (e.key !== 'Escape') return;
    if (slotMove) {
      e.preventDefault();
      endSlotMove();
    } else if (!pinPop.hidden) {
      e.preventDefault();
      pinPop.hidden = true;
      popAnchor = null;
      popSlot = null;
    }
  });
  newWire.addEventListener('click', () => {
    const p = menuPin;
    pinMenu.hidden = true;
    if (p) startPick(null, p);
  });

  panel.addEventListener('click', (e) => {
    const lab = (e.target as Element).closest<HTMLElement>('[data-pin-label]');
    if (lab?.dataset.pinLabel) {
      const v = lab.dataset.pinLabel;
      commit((doc) => setDataField(doc, 'view', 'pin-label', v === 'selected' ? null : v));
      return;
    }
    const row = (e.target as Element).closest<HTMLElement>('.of-wires-row');
    if (row) select(row.dataset.net ?? null);
  });

  let userWiresVisible: boolean | null = null;
  let lastToggleVisible: boolean | null = null;

  const hasCircuit = (): boolean => docHasCircuit(h.getDoc());
  const wiresVisible = (): boolean => (userWiresVisible !== null ? userWiresVisible : hasCircuit());

  function syncToggleVisibility(): void {
    if (!toggle) return;
    const vis = wiresVisible();
    toggle.hidden = !vis;
    if (!vis && !panel.hidden) {
      panel.hidden = true;
      toggle.setAttribute('aria-pressed', 'false');
    }
    if (lastToggleVisible !== vis) {
      lastToggleVisible = vis;
      h.onWiresVisibilityChange?.(vis);
    }
  }

  function ensureToggle(): void {
    const barEl = host.ownerDocument.querySelector<HTMLElement>('#map-controls .of-map-controls, #map-controls, .of-map-controls');
    const parent = barEl ?? host;
    const all = [...host.ownerDocument.querySelectorAll<HTMLButtonElement>('.of-wires-toggle')];
    for (const extra of all.slice(1)) extra.remove();
    if (all.length) toggle = all[0]!;
    if (toggle) {
      if (toggle.parentElement !== parent && !toggle.closest('.map-overflow-menu')) parent.append(toggle);
      syncToggleVisibility();
      return;
    }
    toggle = el('button', 'of-wires-toggle');
    toggle.type = 'button';
    toggle.innerHTML = WIRES_TRACE_SVG;
    toggle.title = 'Wires';
    toggle.setAttribute('aria-label', 'Wires');
    toggle.setAttribute('aria-pressed', panel.hidden ? 'false' : 'true');
    if (!barEl) toggle.style.cssText = 'position:absolute;top:8px;left:8px;z-index:6';
    toggle.addEventListener('click', () => {
      panel.hidden = !panel.hidden;
      toggle!.setAttribute('aria-pressed', panel.hidden ? 'false' : 'true');
      renderPanel();
    });
    parent.append(toggle);
    syncToggleVisibility();
  }

  let pinPressedAt = 0;
  let pinPressedAnchor = '';
  let slotPressedAt = 0;
  let slotPressedKey = '';

  function openSeatPop(anchor: string): void {
    const node = host.querySelector<SVGGElement>(`.map-pin[data-pin-anchor="${CSS.escape(anchor)}"]`);
    const r = node?.getBoundingClientRect();
    const hr = host.getBoundingClientRect();
    popAt = r ? { x: r.left + r.width / 2, y: r.bottom } : { x: hr.left + 24, y: hr.top + 24 };
    if (!pick) {
      fillPinPop(anchor);
      return;
    }
    pinPop.replaceChildren();
    pinPop.hidden = false;
    placePop();
    const name = node?.getAttribute('data-pin') ?? anchor.slice(anchor.lastIndexOf('.') + 1);
    pinPop.append(el('div', 'of-pin-pop-title', name));
    const row = el('div', 'of-pin-pop-row');
    row.append(el('span', '', 'On'));
    const plain = plainPin(anchor);
    for (const [value, label, tip] of [['top', '^', 'Pin header top'], ['pad', '−', 'PCB or matrix pad'], ['bottom', 'v', 'Pin header bottom']] as const) {
      const b = popButton(label, pick.pins.includes(plain) && pick.seats[plain] === value, () => {
        togglePickPin(anchor, value);
        openSeatPop(anchor);
      });
      b.classList.add('of-pin-seat');
      b.title = tip;
      row.append(b);
    }
    pinPop.append(row);
  }

  /** Land on one place of a pad. Other places on that pad stay with the nets already there. */
  function land(anchor: string, seat: PinSeat): void {
    if (pick) {
      togglePickPin(anchor, seat);
      return;
    }
    const net = netAtSeat(anchor, seat);
    if (net) {
      select(net.name, { pan: false });
      h.focusAnchor?.(anchor);
      return;
    }
    startPick(null, anchor, false, seat);
    h.focusAnchor?.(anchor);
  }

  function pressPin(anchor: string, seat?: string | null): void {
    if (liftKeepsPinPop) return;
    const pickBefore = pick;
    liftPin = fingerPress ? anchor : '';
    liftAt = performance.now();
    liftStartedPick = null;
    try {
      pressPinTap(anchor, seat);
    } finally {
      if (liftPin && !pickBefore && pick) liftStartedPick = pick;
    }
  }

  function pressPinTap(anchor: string, seat?: string | null): void {
    pinPressedAt = performance.now();
    pinPressedAnchor = anchor;
    const node = host.querySelector<SVGGElement>(`.map-pin[data-pin-anchor="${CSS.escape(anchor)}"]`);
    const cell = node?.getAttribute('data-pin-cell') ?? '';
    const owner = node?.getAttribute('data-pin-owner') ?? '';
    if (slotMove) {
      if (cell && owner) finishSlotMove(owner, cell);
      return;
    }
    if (cell) {
      // While picking, the bar's ^ − v is the landing. The band under the
      // pointer is only a few pixels, so a tap must not decide the seat.
      const chosen = pick ? pickSeat : seat;
      if (chosen === 'top' || chosen === 'pad' || chosen === 'bottom') land(anchor, chosen);
      return;
    }
    if (pick) {
      togglePickPin(anchor);
      return;
    }
    const net = netOfPin(anchor);
    if (net) select(net, { pan: false });
    else {
      select(null);
      menuPin = anchor;
      pinMenuName.textContent = anchor;
      pinMenu.hidden = readOnlyHere();
    }
    h.focusAnchor?.(anchor);
  }

  host.addEventListener(
    'pointerup',
    (e) => {
      fingerDown = false;
    },
    true,
  );
  host.addEventListener('pointercancel', () => {
    fingerDown = false;
  }, true);

  host.addEventListener(
    'click',
    (e) => {
      const t = e.target as Element | null;
      if (liftKeepsPinPop) {
        liftKeepsPinPop = false;
        if (t?.closest('.of-pin-menu')) {
          e.preventDefault();
          e.stopPropagation();
        }
        return;
      }
      if (host.dataset.mapGesture === 'pan') {
        delete host.dataset.mapGesture;
        return;
      }
      if (t && !t.closest('.of-net-colour-btn, .of-net-swatches')) closeColour();
      if (!t || t.closest('.of-net-bar, .of-net-pick, .of-wires-panel, .of-pin-menu')) return;
      const pin = t.closest<SVGGElement>('.map-pin[data-pin-anchor]');
      const slot = t.closest<SVGElement>('[data-pin-slot][data-pin-owner]');
      const wire = t.closest<SVGElement>('.map-pin-wire-hit');
      if (slot) {
        const slotOwner = slot.getAttribute('data-pin-owner')!;
        const slotCell = slot.getAttribute('data-pin-slot')!;
        const key = `${slotOwner}.${slotCell}`;
        if (key === slotPressedKey && performance.now() - slotPressedAt < 500) {
          slotPressedAt = 0;
          slotPressedKey = '';
          e.preventDefault();
          e.stopPropagation();
          return;
        }
        e.preventDefault();
        e.stopPropagation();
        openSlotPop(slotOwner, slotCell, e.clientX, e.clientY);
        return;
      }
      if (slotMove) {
        if (pin) {
          const cell = pin.getAttribute('data-pin-cell') ?? '';
          const owner = pin.getAttribute('data-pin-owner') ?? '';
          if (cell && owner) {
            e.preventDefault();
            e.stopPropagation();
            finishSlotMove(owner, cell);
            return;
          }
        }
        endSlotMove();
        return;
      }
      // A finger press already handled this pin on pointerup. The click that
      // follows must not run it again. A click on a different pin still counts.
      const pressed = pin?.getAttribute('data-pin-anchor') ?? '';
      if (pin && pressed === pinPressedAnchor && performance.now() - pinPressedAt < 500) {
        pinPressedAt = 0;
        pinPressedAnchor = '';
        e.preventDefault();
        e.stopPropagation();
        return;
      }
      if (pick) {
        pinMenu.hidden = true;
        pinPop.hidden = true;
        popAnchor = null;
        if (pin) {
          e.preventDefault();
          e.stopPropagation();
          const anchor = pin.getAttribute('data-pin-anchor')!;
          if (pin.getAttribute('data-pin-cell')) land(anchor, pickSeat);
          else togglePickPin(anchor, pickSeat);
        }
        return;
      }
      if (wire) {
        e.preventDefault();
        e.stopPropagation();
        const name = wire.getAttribute('data-net');
        select(name);
        const first = name ? netOf(name)?.pins[0] : '';
        if (first) h.focusAnchor?.(first);
        return;
      }
      if (pin) {
        e.preventDefault();
        e.stopPropagation();
        const anchor = pin.getAttribute('data-pin-anchor')!;
        const seatEl = t.closest('[data-pin-seat]');
        if (seatEl) {
          const seat = asSeat(seatEl.getAttribute('data-pin-seat'), 'top');
          land(anchor, seat);
          return;
        }
        if (pin.getAttribute('data-pin-cell')) {
          openPin(anchor, e.clientX, e.clientY);
          return;
        }
        pressPin(anchor);
        return;
      }
      if (!t.closest('.of-wires-toggle')) {
        if (selected) select(null);
        pinMenu.hidden = true;
        pinPop.hidden = true;
        popAnchor = null;
        popSlot = null;
      }
    },
    true,
  );

  // Caret on a net line in the Data block highlights that net on the Map.
  let lastCaretLine: Element | null = null;
  const onCaret = () => {
    const sel = host.ownerDocument.getSelection();
    const node = sel?.anchorNode;
    const line = (node instanceof Element ? node : node?.parentElement)?.closest('.cm-line');
    if (!line || line === lastCaretLine) return;
    lastCaretLine = line;
    const m = /^\s*net\.([^/\s]+)\//.exec(line.textContent ?? '');
    if (m && netOf(m[1]!)) select(m[1]!);
  };
  host.ownerDocument.addEventListener('selectionchange', onCaret);

  let popAt: { x: number; y: number } | null = null;

  function placePop(): void {
    if (!popAt) return;
    const r = host.getBoundingClientRect();
    pinPop.style.left = Math.max(8, Math.min(popAt.x - r.left, host.clientWidth - 260)) + 'px';
    pinPop.style.top = Math.max(8, Math.min(popAt.y - r.top, host.clientHeight - 40)) + 'px';
  }

  function popButton(label: string, pressed: boolean, run: () => void): HTMLButtonElement {
    const b = el('button', '', label);
    b.type = 'button';
    b.setAttribute('aria-pressed', pressed ? 'true' : 'false');
    b.addEventListener('click', (e) => {
      e.preventDefault();
      e.stopPropagation();
      run();
    });
    return b;
  }

  function openSlotPop(owner: string, cell: string, clientX: number, clientY: number): void {
    if (readOnlyHere() || pick) return;
    if (slotMove) {
      finishSlotMove(owner, cell);
      return;
    }
    pinMenu.hidden = true;
    popAnchor = null;
    popSlot = { owner, cell };
    popAt = { x: clientX, y: clientY };
    pinPop.replaceChildren();
    pinPop.hidden = false;
    placePop();
    pinPop.append(el('div', 'of-pin-pop-title', cell));
    const row = el('div', 'of-pin-pop-row');
    const input = el('input', 'of-pin-slot-input');
    input.type = 'text';
    input.placeholder = 'Pin name';
    input.setAttribute('aria-label', 'Pin name');
    input.spellcheck = false;
    const existing = ownerPinNames(owner);
    const isOk = () => {
      const v = input.value.trim();
      return isValidPinName(v) && !existing.has(v);
    };
    const submit = () => {
      if (!isOk()) {
        input.setAttribute('aria-invalid', 'true');
        return;
      }
      const val = input.value.trim();
      popSlot = null;
      pinPop.hidden = true;
      commitPin(owner, (doc) => addGridPin(doc, owner, cell, val));
    };
    const addBtn = popButton('Add', false, submit);
    addBtn.disabled = true;
    const cancelBtn = popButton('Cancel', false, () => {
      popSlot = null;
      pinPop.hidden = true;
    });
    input.addEventListener('input', () => {
      const ok = isOk();
      addBtn.disabled = !ok;
      input.setAttribute('aria-invalid', input.value.trim() && !ok ? 'true' : 'false');
    });
    input.addEventListener('keydown', (e) => {
      e.stopPropagation();
      if (e.key === 'Enter') {
        e.preventDefault();
        submit();
      } else if (e.key === 'Escape') {
        e.preventDefault();
        popSlot = null;
        pinPop.hidden = true;
      }
    });
    row.append(input, addBtn, cancelBtn);
    pinPop.append(row);
    input.focus();
  }

  function pressSlot(owner: string, cell: string, clientX: number, clientY: number): void {
    slotPressedAt = performance.now();
    slotPressedKey = `${owner}.${cell}`;
    openSlotPop(owner, cell, clientX, clientY);
  }

  function fillPinPop(anchor: string): void {
    popAnchor = anchor;
    popSlot = null;
    pinPop.replaceChildren();
    pinPop.hidden = false;
    placePop();
    const node = host.querySelector<SVGGElement>(`.map-pin[data-pin-anchor="${CSS.escape(anchor)}"]`);
    const name = node?.getAttribute('data-pin') ?? anchor.slice(anchor.lastIndexOf('.') + 1);
    const owner = node?.getAttribute('data-pin-owner') ?? anchor.slice(0, Math.max(0, anchor.lastIndexOf('.')));
    const cell = node?.getAttribute('data-pin-cell') ?? '';
    const netName = netListing(anchor);
    const rec = netName ? netOf(netName) : null;
    const fields = readDataFields(h.getDoc());
    const ro = readOnlyHere();
    const token = rec?.pins.includes(anchor) ? anchor : rec?.pins.includes(`${anchor}_`) ? `${anchor}_` : anchor;
    pinPop.append(el('div', 'of-pin-pop-title', name));
    pinPop.append(el('div', '', rec ? [rec.colour, rec.name, rec.route && rec.route !== 'auto' ? rec.route : ''].filter(Boolean).join(' ') : 'No wire'));
    if (!rec) {
      const nw = popButton('New wire', false, () => startPick(null, anchor));
      nw.hidden = ro;
      pinPop.append(nw);
    } else {
      const routeRow = el('div', 'of-pin-pop-row');
      routeRow.append(el('span', '', 'Route'));
      for (const [value, label] of [['', 'Auto'], ['top', 'Top'], ['bottom', 'Bottom']] as const) {
        const b = popButton(label, (rec.route || '') === value, () => commit((doc) => setNetRoute(doc, rec.name, value === '' ? null : value)));
        b.disabled = ro;
        routeRow.append(b);
      }
      pinPop.append(routeRow);
      const exitRow = el('div', 'of-pin-pop-row');
      exitRow.append(el('span', '', 'Outlet'));
      const current = rec.exits[token] ?? '';
      for (const [value, label] of [['', 'Auto'], ['left', 'Left'], ['right', 'Right'], ['up', 'Up'], ['down', 'Down']] as const) {
        const b = popButton(label, current === value, () => commit((doc) => setNetExit(doc, rec.name, token, value === '' ? null : value)));
        b.disabled = ro;
        exitRow.append(b);
      }
      pinPop.append(exitRow);
    }
    if (cell && owner) {
      const through = (fields.get(`${owner}.${cell}`)?.through ?? '').trim().toLowerCase() === 'yes';
      const hole = el('div', 'of-pin-pop-row');
      hole.append(el('span', '', 'Hole'));
      const choices: [string, boolean, () => void][] = [
        ['Pin', !through, () => commit((doc) => setDataField(doc, `${owner}.${cell}`, 'through', null))],
        ['Through', through, () => commit((doc) => setDataField(doc, `${owner}.${cell}`, 'through', 'yes'))],
      ];
      for (const [label, pressed, run] of choices) {
        const b = popButton(label, pressed, run);
        b.disabled = ro;
        hole.append(b);
      }
      pinPop.append(hole);

      const slotRow = el('div', 'of-pin-pop-row');
      slotRow.append(el('span', '', `Slot ${cell}`));
      const renameBtn = popButton('Rename', false, () => {
        slotRow.replaceChildren();
        const input = el('input', 'of-pin-slot-input');
        input.type = 'text';
        input.value = name;
        input.setAttribute('aria-label', 'Pin name');
        input.spellcheck = false;
        const existing = ownerPinNames(owner);
        const isOk = () => {
          const v = input.value.trim();
          return isValidPinName(v) && (v === name || !existing.has(v));
        };
        const submit = () => {
          const v = input.value.trim();
          if (!isOk()) {
            input.setAttribute('aria-invalid', 'true');
            return;
          }
          if (v === name) {
            fillPinPop(anchor);
            return;
          }
          popAnchor = `${owner}.${v}`;
          commitPin(owner, (doc) => renameGridPin(doc, owner, name, v));
        };
        const saveBtn = popButton('Save', false, submit);
        const cancelBtn = popButton('Cancel', false, () => fillPinPop(anchor));
        input.addEventListener('input', () => {
          const ok = isOk();
          saveBtn.disabled = !ok;
          input.setAttribute('aria-invalid', !ok ? 'true' : 'false');
        });
        input.addEventListener('keydown', (e) => {
          e.stopPropagation();
          if (e.key === 'Enter') {
            e.preventDefault();
            submit();
          } else if (e.key === 'Escape') {
            e.preventDefault();
            fillPinPop(anchor);
          }
        });
        slotRow.append(input, saveBtn, cancelBtn);
        input.focus();
        input.select();
      });
      renameBtn.disabled = ro;
      const moveBtn = popButton('Move', false, () => {
        pinPop.hidden = true;
        popAnchor = null;
        popSlot = null;
        slotMove = { owner, pin: name, fromCell: cell };
        bar.hidden = true;
        pinMenu.hidden = true;
        renderBanner();
        styleSelection();
      });
      moveBtn.disabled = ro;
      const clearBtn = popButton('Clear', false, () => {
        pinPop.hidden = true;
        popAnchor = null;
        popSlot = null;
        commitPin(owner, (doc) => clearGridPin(doc, owner, name));
      });
      clearBtn.disabled = ro;
      slotRow.append(renameBtn, moveBtn, clearBtn);
      pinPop.append(slotRow);
    }
    const own = (fields.get(anchor)?.label ?? fields.get(anchor.replace(/_+$/, ''))?.label ?? '').trim().toLowerCase();
    const shown = own === 'color' ? 'colour' : own;
    const labelRow = el('div', 'of-pin-pop-row');
    labelRow.append(el('span', '', 'Colour name'));
    for (const [value, label] of [['', 'Auto'], ['name', 'Name'], ['colour', 'Colour']] as const) {
      const b = popButton(label, shown === value, () => commit((doc) => setDataField(doc, anchor.replace(/_+$/, ''), 'label', value || null)));
      b.disabled = ro;
      labelRow.append(b);
    }
    pinPop.append(labelRow);
  }

  function openPin(anchor: string, clientX: number, clientY: number): void {
    if (fingerDown) liftKeepsPinPop = true;
    else if (liftPin === anchor && performance.now() - liftAt < 700) {
      if (liftStartedPick && pick === liftStartedPick) {
        pick = null;
        renderBanner();
        styleSelection();
      }
      liftPin = '';
      liftStartedPick = null;
      if (!pick) {
        pinMenu.hidden = true;
        liftKeepsPinPop = true;
      }
    }
    if (pick) {
      pinMenu.hidden = true;
      pinPop.hidden = true;
      popAnchor = null;
      return;
    }
    pinMenu.hidden = true;
    popAt = { x: clientX, y: clientY };
    const netName = netListing(anchor);
    if (netName) selected = netName;
    fillPinPop(anchor);
    renderBar();
    renderPanel();
    styleSelection();
  }

  return {
    afterPaint() {
      ensureToggle();
      if (deleted && netOf(deleted.name)) {
        const back = deleted.name;
        forgetDeleted();
        selected = back;
      }
      if (selected && !netOf(selected)) selected = null;
      renderBar();
      renderPanel();
      renderBanner();
      styleSelection();
      markOthers();
      if (pick) {
        pinPop.hidden = true;
        popAnchor = null;
      } else if (popAnchor && !pinPop.hidden) fillPinPop(popAnchor);
    },
    restore(trailer) {
      const doc = h.getDoc();
      doc.trailer = cloneTrailer(trailer);
      h.setDoc(doc);
      h.onChange?.();
      h.paint();
    },
    restorePin(owner, body, trailer) {
      const doc = h.getDoc();
      setGridPinTagBody(doc, owner, body);
      doc.trailer = cloneTrailer(trailer);
      h.setDoc(doc);
      h.onChange?.();
      h.paint();
    },
    select,
    openPin,
    pressPin,
    pressSlot,
    hasCircuit,
    wiresVisible,
    setWiresVisible(on: boolean) {
      userWiresVisible = !!on;
      ensureToggle();
      syncToggleVisibility();
    },
    get selected() {
      return selected;
    },
  };
}

export type { NetRecord };

function pencilIcon(): SVGSVGElement {
  const ns = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(ns, 'svg');
  svg.setAttribute('width', '15');
  svg.setAttribute('height', '15');
  svg.setAttribute('viewBox', '0 0 16 16');
  svg.setAttribute('aria-hidden', 'true');
  const path = document.createElementNS(ns, 'path');
  path.setAttribute('fill', 'currentColor');
  path.setAttribute('d', 'M11.6 1.6a1.4 1.4 0 0 1 2 2L6.2 11.1 3.4 12l.9-2.8 7.3-7.6zM3.6 12.6l.5-1.6 1.1 1.1-1.6.5z');
  svg.append(path);
  return svg;
}
