import type { OutlineFoldDoc } from './types.js';
import { nodePinout, pinAnchors } from './pinout.js';
import { wireStroke } from './pinWires.js';
import {
  WIRE_PALETTE,
  addNet,
  deleteNet,
  readNetRecords,
  renameNet,
  setNetColour,
  setNetPins,
  setNetRoute,
  suggestNetColour,
  suggestNetName,
  type NetRecord,
} from './netEdits.js';

export interface NetUiHost {
  host: HTMLElement;
  getDoc: () => OutlineFoldDoc;
  setDoc: (d: OutlineFoldDoc) => void;
  onChange?: () => void;
  paint: () => void;
  pushUndo: (before: OutlineFoldDoc['trailer'], after: OutlineFoldDoc['trailer']) => void;
  undo: () => boolean;
  /** Pans the Map so the selected net clears the net bar. */
  reveal?: (net: string, coverTop: number) => void;
}

export interface NetUi {
  /** Re-applies selection styling and refreshes open panels after a paint. */
  afterPaint(): void;
  restore(trailer: OutlineFoldDoc['trailer']): void;
  select(net: string | null): void;
  readonly selected: string | null;
}

const cloneTrailer = (t: OutlineFoldDoc['trailer']) => (t ? t.map((s) => ({ ...s })) : t);

export function attachNetUi(h: NetUiHost): NetUi {
  const { host } = h;
  if (getComputedStyle(host).position === 'static') host.style.position = 'relative';
  let selected: string | null = null;
  let deleted: { name: string; timer: number } | null = null;
  let pick: { net: string | null; start: string; pins: string[]; colour: string } | null = null;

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
  const swatches = el('div', 'of-net-swatches');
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
  const editData = el('button', 'of-net-btn', 'Edit data');
  editData.type = 'button';
  const del = el('button', 'of-net-icon', '🗑');
  del.type = 'button';
  del.setAttribute('aria-label', 'Delete net');
  del.title = 'Delete net';
  const deletedMsg = el('span', 'of-net-deleted-msg');
  const undoDelete = el('button', 'of-net-btn of-net-undo', 'Undo');
  undoDelete.type = 'button';
  bar.append(nameInput, swatches, route, chips, addPin, editData, del, deletedMsg, undoDelete);
  host.append(bar);

  const banner = el('div', 'of-net-pick');
  banner.hidden = true;
  const bannerText = el('span', 'of-net-pick-text');
  const done = el('button', '', 'Done');
  done.type = 'button';
  const cancel = el('button', '', 'Cancel');
  cancel.type = 'button';
  banner.append(bannerText, done, cancel);
  host.append(banner);

  const pinMenu = el('div', 'of-pin-menu');
  pinMenu.hidden = true;
  const pinMenuName = el('span', 'of-pin-menu-name');
  const newWire = el('button', '', 'New wire');
  newWire.type = 'button';
  pinMenu.append(pinMenuName, newWire);
  host.append(pinMenu);
  let menuPin: string | null = null;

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

  function netOfPin(anchor: string): string | null {
    return nets().find((n) => n.pins.includes(anchor))?.name ?? null;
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
      p.classList.toggle('is-net-selected', on && pins.has(a));
      p.classList.toggle('map-net-dim', on && !pins.has(a));
    }
    for (const n of svg.querySelectorAll<SVGGElement>('.map-node')) {
      const hasPin = [...n.querySelectorAll('.map-pin')].some((p) => pins.has(p.getAttribute('data-pin-anchor') ?? ''));
      n.classList.toggle('map-net-dim', on && !hasPin && !n.querySelector('.map-pin-box'));
    }
    if (pick) {
      for (const p of svg.querySelectorAll<SVGGElement>('.map-pin')) {
        p.classList.toggle('is-net-selected', pick.pins.includes(p.getAttribute('data-pin-anchor') ?? ''));
      }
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
      return;
    }
    bar.classList.remove('is-deleted');
    if (!rec || pick) {
      bar.hidden = true;
      return;
    }
    bar.hidden = false;
    const ro = readOnlyHere();
    bar.classList.toggle('is-read-only', ro);
    nameInput.readOnly = ro;
    for (const c of [swatches, route, addPin, del]) c.hidden = ro;
    if (document.activeElement !== nameInput) nameInput.value = rec.name;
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
      const x = el('button', '', '×');
      x.type = 'button';
      x.dataset.remove = p;
      x.setAttribute('aria-label', `Remove ${p}`);
      x.hidden = readOnlyHere();
      chip.append(x);
      chips.append(chip);
    }
  }

  function renderPanel(): void {
    if (panel.hidden) return;
    panel.textContent = '';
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

  function select(net: string | null): void {
    forgetDeleted();
    selected = net && netOf(net) ? net : null;
    pinMenu.hidden = true;
    renderBar();
    renderPanel();
    styleSelection();
    if (selected && h.reveal && !bar.hidden) h.reveal(selected, bar.getBoundingClientRect().top);
  }

  function renderBanner(): void {
    banner.hidden = !pick;
    if (pick) bannerText.textContent = `Picking · ${pick.pins.length}`;
  }

  function startPick(net: string | null, first: string | null): void {
    if (readOnlyHere()) return;
    forgetDeleted();
    const rec = netOf(net);
    pick = { net: rec ? rec.name : null, start: JSON.stringify(h.getDoc().trailer ?? null), pins: rec ? [...rec.pins] : first ? [first] : [], colour: rec?.colour ?? '' };
    bar.hidden = true;
    pinMenu.hidden = true;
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
        for (const other of readNetRecords(doc)) {
          if (other.name === name) continue;
          const kept = other.pins.filter((x) => !p.pins.includes(x));
          if (kept.length !== other.pins.length && setNetPins(doc, other.name, kept)) any = true;
        }
        if (isNew ? addNet(doc, name, p.pins, colour) : setNetPins(doc, name, p.pins)) any = true;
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

  function togglePickPin(anchor: string): void {
    if (!pick) return;
    if (pick.pins.includes(anchor)) pick.pins = pick.pins.filter((p) => p !== anchor);
    else {
      pick.pins.push(anchor);
    }
    renderBanner();
    styleSelection();
    markOthers();
  }

  function markOthers(): void {
    host.querySelectorAll('.of-net-pick-chip').forEach((c) => c.remove());
    if (!pick) return;
    for (const a of pick.pins) {
      const other = nets().find((n) => n.name !== pick!.net && n.pins.includes(a));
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

  // Edit data: open the Text pane, open the Data pill, scroll to the net and flash its lines.
  function editDataFor(name: string): void {
    const root = host.ownerDocument;
    const toggleBtn = root.getElementById('view-text');
    if (toggleBtn && toggleBtn.getAttribute('aria-pressed') !== 'true') toggleBtn.click();
    const textPane = root.getElementById('text');
    if (textPane && textPane.clientWidth === 0) textPane.style.width = '420px';
    const go = (tries: number) => {
      const pills = [...root.querySelectorAll<HTMLButtonElement>('.of-trailer-pill')];
      const pill = pills.find((b) => (b.dataset.block ?? '').startsWith('data#'));
      if (!pill) {
        if (!pills.length && flashNetLines(root, name)) return;
        if (tries > 0) setTimeout(() => go(tries - 1), 80);
        return;
      }
      if (pill.getAttribute('aria-expanded') !== 'true') pill.click();
      setTimeout(() => flashNetLines(root, name), 60);
    };
    go(10);
  }

  function flashNetLines(root: Document, name: string): boolean {
    const re = new RegExp(`^\\s*net\\.${name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}/`);
    const lines = [...root.querySelectorAll<HTMLElement>('.cm-line')].filter((l) => re.test(l.textContent ?? ''));
    if (!lines.length) return false;
    lines[0]!.scrollIntoView({ block: 'center' });
    const until = Date.now() + 1600;
    const mark = () => {
      const now = [...root.querySelectorAll<HTMLElement>('.cm-line')].filter((l) => re.test(l.textContent ?? ''));
      for (const l of now) l.classList.toggle('of-net-line-hl', Date.now() < until);
      if (Date.now() < until) setTimeout(mark, 100);
    };
    mark();
    return true;
  }

  function readOnlyHere(): boolean {
    const b = host.ownerDocument.getElementById('view-parent');
    if (!b || b.hidden) return false;
    const label = b.getAttribute('aria-label') ?? '';
    return label === 'Whole note' || label === 'View parent';
  }

  for (const surface of [bar, banner, pinMenu, panel]) surface.addEventListener('pointerdown', (e) => e.stopPropagation());
  bar.addEventListener('click', (e) => {
    const t = e.target as Element;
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
    if (t.closest('.of-net-btn') === addPin && selected) startPick(selected, null);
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
  cancel.addEventListener('click', () => endPick(false));
  newWire.addEventListener('click', () => {
    const p = menuPin;
    pinMenu.hidden = true;
    if (p) startPick(null, p);
  });

  panel.addEventListener('click', (e) => {
    const row = (e.target as Element).closest<HTMLElement>('.of-wires-row');
    if (row) select(row.dataset.net ?? null);
  });

  function ensureToggle(): void {
    const barEl = host.ownerDocument.querySelector<HTMLElement>('#map-controls .of-map-controls, #map-controls, .of-map-controls');
    const parent = barEl ?? host;
    const all = [...host.ownerDocument.querySelectorAll<HTMLButtonElement>('.of-wires-toggle')];
    for (const extra of all.slice(1)) extra.remove();
    if (all.length) toggle = all[0]!;
    if (toggle) {
      if (toggle.parentElement !== parent) parent.append(toggle);
      return;
    }
    toggle = el('button', 'of-wires-toggle', 'Wires');
    toggle.type = 'button';
    toggle.setAttribute('aria-pressed', panel.hidden ? 'false' : 'true');
    if (!barEl) toggle.style.cssText = 'position:absolute;top:8px;left:8px;z-index:6';
    toggle.addEventListener('click', () => {
      panel.hidden = !panel.hidden;
      toggle!.setAttribute('aria-pressed', panel.hidden ? 'false' : 'true');
      renderPanel();
    });
    parent.append(toggle);
  }

  host.addEventListener(
    'click',
    (e) => {
      const t = e.target as Element | null;
      if (!t || t.closest('.of-net-bar, .of-net-pick, .of-wires-panel, .of-pin-menu')) return;
      const pin = t.closest<SVGGElement>('.map-pin[data-pin-anchor]');
      const wire = t.closest<SVGElement>('.map-pin-wire-hit');
      if (pick) {
        if (pin) {
          e.preventDefault();
          e.stopPropagation();
          togglePickPin(pin.getAttribute('data-pin-anchor')!);
        }
        return;
      }
      if (wire) {
        e.preventDefault();
        e.stopPropagation();
        select(wire.getAttribute('data-net'));
        return;
      }
      if (pin) {
        e.preventDefault();
        e.stopPropagation();
        const anchor = pin.getAttribute('data-pin-anchor')!;
        const net = netOfPin(anchor);
        if (net) {
          select(net);
          return;
        }
        select(null);
        menuPin = anchor;
        pinMenuName.textContent = anchor;
        pinMenu.hidden = readOnlyHere();
        return;
      }
      if (!t.closest('.of-wires-toggle')) {
        if (selected) select(null);
        pinMenu.hidden = true;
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
    },
    restore(trailer) {
      const doc = h.getDoc();
      doc.trailer = cloneTrailer(trailer);
      h.setDoc(doc);
      h.onChange?.();
      h.paint();
    },
    select,
    get selected() {
      return selected;
    },
  };
}

export type { NetRecord };
