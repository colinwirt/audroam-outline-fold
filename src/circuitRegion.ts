import type { OutlineFoldDoc, OutlineNode } from './types.js';
import { readDataFields, type DataFields } from './dataBlock.js';
import type { TagDiagnostic } from './tagPlugins.js';
import { timeLeafKind } from './timeLeaf.js';
import {
  PIN_CELL_H,
  PIN_GAP,
  layoutPinBox,
  nodePinout,
  parseCellAddress,
  pinAnchor,
  pinBoxOptions,
  type GridCell,
  type PinBoxLayout,
  type PinTarget,
  type PinoutModel,
} from './pinout.js';
import {
  pinColours,
  pinWireDiagnostics,
  readBuses,
  readNets,
  type PinBus,
  type PinWire,
} from './pinWires.js';

export interface CircuitBoardModel {
  node: OutlineNode;
  writtenId: string | null;
  sessionKey: string;
  pinout: PinoutModel;
  diagnostics: TagDiagnostic[];
  pinBox: PinBoxLayout;
  anchors: Map<string, PinTarget>;
}

export interface CircuitRegionModel {
  /** Stable region id: `<circuit:ID>`/`<cct:ID>`, else `root.writtenId`, else `root.sessionKey`. */
  regionId: string;
  /** Unique key per region instance in the document. */
  instanceKey: string;
  /** The `<circuit>` / `<cct>` branch root node. */
  root: OutlineNode;
  /** Subtree nodes belonging strictly to this region (excluding nested circuit regions). */
  nodes: OutlineNode[];
  /** Membership set for O(1) containment checks. */
  nodeSet: ReadonlySet<OutlineNode>;
  /** Typed board models in outline order. */
  boards: CircuitBoardModel[];
  /** Board lookup by node reference. */
  boardByNode: ReadonlyMap<OutlineNode, CircuitBoardModel>;
  /** Board lookup by written id. */
  boardById: ReadonlyMap<string, CircuitBoardModel>;
  /** Derived pin anchors (`owner.pin`) strictly for boards in this region. */
  anchors: ReadonlyMap<string, PinTarget>;
  /** Scoped data-block entries belonging strictly to this region. */
  data: DataFields;
  /** Nets and in-region `<r:>` pin jumps strictly within this region. */
  wires: PinWire[];
  /** Stripboard buses strictly within this region. */
  buses: PinBus[];
  /** Wire diagnostics scoped strictly to this region. */
  diagnostics: TagDiagnostic[];
}

export interface CircuitRegionIndex {
  regions: CircuitRegionModel[];
  byRoot: ReadonlyMap<OutlineNode, CircuitRegionModel>;
  byNode: ReadonlyMap<OutlineNode, CircuitRegionModel>;
  boardFor(node: OutlineNode): CircuitBoardModel | null;
  regionFor(node: OutlineNode): CircuitRegionModel | null;
}

const BUS_RANGE_OWNER = /^([A-Za-z0-9][A-Za-z0-9_.-]*)\.[A-Za-z]{1,3}[1-9]\d{0,2}\.{2}[A-Za-z]{1,3}[1-9]\d{0,2}$/;

const warn = (code: string, message: string): TagDiagnostic => ({ severity: 'warning', code, message });

const pairKey = (a: string, b: string) => (a < b ? `${a}\n${b}` : `${b}\n${a}`);

function inBusRange(col: number, row: number, from: GridCell, to: GridCell): boolean {
  const c1 = Math.min(from.col, to.col);
  const c2 = Math.max(from.col, to.col);
  const r1 = Math.min(from.row, to.row);
  const r2 = Math.max(from.row, to.row);
  return col >= c1 && col <= c2 && row >= r1 && row <= r2;
}

function ownerOfPinToken(token: string): string | null {
  const base = token.endsWith('_') ? token.slice(0, -1) : token;
  const dot = base.lastIndexOf('.');
  return dot > 0 ? base.slice(0, dot) : null;
}

/** Collect nodes belonging to one circuit region, stopping at any nested circuit region root. */
function collectRegionNodes(root: OutlineNode): OutlineNode[] {
  const out: OutlineNode[] = [root];
  const walk = (n: OutlineNode) => {
    for (const c of n.children ?? []) {
      if (c.circuit !== undefined) continue;
      out.push(c);
      walk(c);
    }
  };
  walk(root);
  return out;
}

function scopeRegionData(allData: DataFields, ownerIds: ReadonlySet<string>): DataFields {
  const scoped: DataFields = new Map();
  const view = allData.get('view');
  if (view) scoped.set('view', view);
  for (const [id, rec] of allData) {
    if (id === 'view') continue;
    if (ownerIds.has(id)) {
      scoped.set(id, rec);
      continue;
    }
    if (id.startsWith('net.')) {
      const busOwner = rec.bus ? BUS_RANGE_OWNER.exec(rec.bus.trim())?.[1] : undefined;
      const pinOwners = (rec.pins ?? '')
        .split(/[\s,]+/)
        .filter(Boolean)
        .map(ownerOfPinToken)
        .filter((o): o is string => o !== null);
      if ((busOwner && ownerIds.has(busOwner)) || pinOwners.some((o) => ownerIds.has(o))) {
        scoped.set(id, rec);
      }
      continue;
    }
    const dot = id.lastIndexOf('.');
    if (dot > 0 && ownerIds.has(id.slice(0, dot))) {
      scoped.set(id, rec);
    }
  }
  return scoped;
}

function regionPinJumps(nodes: readonly OutlineNode[], ownerIds: ReadonlySet<string>): { from: string; to: string }[] {
  const out: { from: string; to: string }[] = [];
  for (const n of nodes) {
    const owner = n.writtenId;
    const p = owner ? nodePinout(n) : null;
    if (!p || !owner) continue;
    const names = new Set(p.model.pins.filter((pin) => !pin.blank).map((pin) => pin.name));
    for (const c of n.children ?? []) {
      if (c.circuit !== undefined) continue;
      const byId = c.writtenId?.startsWith(`${owner}.`) ? c.writtenId.slice(owner.length + 1) : null;
      const pin = byId && names.has(byId) ? byId : names.has(c.title.trim()) ? c.title.trim() : null;
      if (!pin) continue;
      for (const l of c.links ?? []) {
        if (l.kind !== 'jump') continue;
        const targetOwner = ownerOfPinToken(l.target);
        if (targetOwner && !ownerIds.has(targetOwner)) continue;
        out.push({ from: pinAnchor(owner, pin), to: l.target });
      }
    }
  }
  return out;
}

function expandedRegionNetPins(nodes: readonly OutlineNode[], data: DataFields, explicit: readonly string[]): string[] {
  const out = [...explicit];
  const seen = new Set(out);

  for (const bus of readBuses(data)) {
    const owner = nodes.find((n) => n.writtenId === bus.owner);
    if (!owner) continue;
    const pinout = nodePinout(owner);
    if (!pinout) continue;
    const box = layoutPinBox(pinout.model, pinBoxOptions(owner, pinout.model, data));
    if (box.mode !== 'grid') continue;
    for (const pin of box.pins) {
      const col = Math.round((pin.x - PIN_GAP) / (pin.w + PIN_GAP)) + 1;
      const row = Math.round((pin.y - PIN_GAP) / (PIN_CELL_H + PIN_GAP)) + 1;
      if (!inBusRange(col, row, bus.from, bus.to)) continue;
      const anchor = pinAnchor(bus.owner, pin.name);
      if (!seen.has(anchor)) {
        out.push(anchor);
        seen.add(anchor);
      }
    }
  }

  for (let i = 0; i < out.length; i++) {
    const token = out[i]!;
    const face = token.endsWith('_');
    const base = face ? token.slice(0, -1) : token;
    const dot = base.lastIndexOf('.');
    if (dot < 1) continue;
    const owner = base.slice(0, dot);
    const pinName = base.slice(dot + 1);
    const node = nodes.find((n) => n.writtenId === owner);
    if (!node) continue;
    const pinout = nodePinout(node);
    if (!pinout) continue;
    const box = layoutPinBox(pinout.model, pinBoxOptions(node, pinout.model, data));
    if (box.mode !== 'grid') continue;
    const named = box.pins.some((pin) => pin.name === pinName);
    const cell = named ? null : parseCellAddress(pinName);
    if (cell) {
      for (const pin of box.pins) {
        const col = Math.round((pin.x - PIN_GAP) / (pin.w + PIN_GAP)) + 1;
        const row = Math.round((pin.y - PIN_GAP) / (PIN_CELL_H + PIN_GAP)) + 1;
        if (col === cell.col && row === cell.row && pin.face === (face ? 'bottom' : pin.face ?? 'top')) {
          out[i] = pinAnchor(owner, pin.name);
          break;
        }
      }
    }
  }
  return [...new Set(out)];
}

function buildRegionWires(nodes: readonly OutlineNode[], ownerIds: ReadonlySet<string>, data: DataFields): PinWire[] {
  const nets = readNets(data).map((net) => ({ ...net, pins: expandedRegionNetPins(nodes, data, net.pins) }));
  const joined = new Set<string>();
  const netsOf = new Map<string, PinWire[]>();
  for (const net of nets) {
    for (let i = 0; i < net.pins.length; i++) {
      const list = netsOf.get(net.pins[i]!) ?? [];
      list.push(net);
      netsOf.set(net.pins[i]!, list);
      for (let j = i + 1; j < net.pins.length; j++) joined.add(pairKey(net.pins[i]!, net.pins[j]!));
    }
  }
  const out = [...nets];
  const seen = new Set<string>();
  for (const j of regionPinJumps(nodes, ownerIds)) {
    const key = pairKey(j.from, j.to);
    if (joined.has(key) || seen.has(key)) continue;
    seen.add(key);
    const net = (netsOf.get(j.from) ?? []).find((n) => n.pins.includes(j.to));
    out.push({
      net: net?.net ?? null,
      colour: net?.colour ?? '',
      pins: [j.from, j.to],
      ...(net?.route ? { route: net.route } : {}),
      ...(net?.exits ? { exits: net.exits } : {}),
    });
  }
  return out;
}

function buildRegion(root: OutlineNode, allData: DataFields, instanceKey: string): CircuitRegionModel {
  const nodes = collectRegionNodes(root);
  const nodeSet = new Set(nodes);
  const writtenInRegion = new Set<string>();
  const boardEntries: { node: OutlineNode; parsed: NonNullable<ReturnType<typeof nodePinout>> }[] = [];
  const ownerIds = new Set<string>();

  for (const n of nodes) {
    if (n.writtenId) writtenInRegion.add(n.writtenId);
    if (timeLeafKind(n)) continue;
    const parsed = nodePinout(n);
    if (!parsed || !parsed.model.pins.some((pin) => !pin.blank)) continue;
    boardEntries.push({ node: n, parsed });
    if (n.writtenId) ownerIds.add(n.writtenId);
  }

  const data = scopeRegionData(allData, ownerIds);
  const buses = readBuses(data);
  const wires = buildRegionWires(nodes, ownerIds, data);
  const colours = pinColours(wires);
  const diagnostics = pinWireDiagnostics(data, { nodes });

  const boards: CircuitBoardModel[] = [];
  const boardByNode = new Map<OutlineNode, CircuitBoardModel>();
  const boardById = new Map<string, CircuitBoardModel>();
  const anchors = new Map<string, PinTarget>();

  for (const { node, parsed } of boardEntries) {
    const box = layoutPinBox(parsed.model, pinBoxOptions(node, parsed.model, data, colours));
    const boardDiags = [...parsed.diagnostics, ...box.diagnostics];
    const through: GridCell[] = [];
    if (node.writtenId) {
      for (const [key, rec] of data) {
        if (!key.startsWith(node.writtenId + '.')) continue;
        const address = key.slice(node.writtenId.length + 1);
        if (rec.through === undefined) continue;
        const cell = parseCellAddress(address);
        if (String(rec.through).trim().toLowerCase() !== 'yes') {
          boardDiags.push(warn('bad-through', `${key}/through must be yes; it is ignored`));
        } else if (!cell) {
          boardDiags.push(warn('bad-through-address', `${key}/through names no grid address; it is ignored`));
        } else {
          through.push(cell);
        }
      }
    }
    const pinBox: PinBoxLayout = { ...box, diagnostics: boardDiags, through };
    const boardAnchors = new Map<string, PinTarget>();
    if (node.writtenId) {
      for (const pin of parsed.model.pins) {
        if (pin.blank) continue;
        const id = pinAnchor(node.writtenId, pin.name);
        if (!writtenInRegion.has(id) && !anchors.has(id)) {
          const target: PinTarget = { owner: node, pin: pin.name };
          boardAnchors.set(id, target);
          anchors.set(id, target);
        }
      }
    }
    const board: CircuitBoardModel = {
      node,
      writtenId: node.writtenId,
      sessionKey: node.sessionKey,
      pinout: parsed.model,
      diagnostics: boardDiags,
      pinBox,
      anchors: boardAnchors,
    };
    boards.push(board);
    boardByNode.set(node, board);
    if (node.writtenId) boardById.set(node.writtenId, board);
  }

  const regionId = root.circuit || root.writtenId || root.sessionKey;
  return {
    regionId,
    instanceKey,
    root,
    nodes,
    nodeSet,
    boards,
    boardByNode,
    boardById,
    anchors,
    data,
    wires,
    buses,
    diagnostics,
  };
}

/**
 * Slice every `<circuit>` / `<cct>` plugin region out of a parsed document into
 * its own self-contained, typed `CircuitRegionModel`. Nodes outside any
 * `<circuit>` / `<cct>` subtree are ignored.
 */
const regionIndexCache = new WeakMap<object, CircuitRegionIndex>();

/** Drops the cached circuit index for a document mutated in place. */
export function invalidateCircuitRegions(doc: object): void {
  regionIndexCache.delete(doc);
}

function computeCircuitRegions(
  doc: Pick<OutlineFoldDoc, 'nodes' | 'trailer'>,
  rawData?: DataFields,
): CircuitRegionModel[] {
  const roots: OutlineNode[] = [];
  const walk = (nodes: readonly OutlineNode[] | undefined) => {
    for (const n of nodes ?? []) {
      if (n.circuit !== undefined) roots.push(n);
      walk(n.children);
    }
  };
  walk(doc.nodes);
  if (!roots.length) return [];
  const allData = rawData ?? readDataFields(doc);
  const used = new Set<string>();
  return roots.map((root, idx) => {
    const base = root.writtenId || root.sessionKey || `c${idx}`;
    const key = used.has(base) ? `${base}:${idx}` : base;
    used.add(key);
    return buildRegion(root, allData, key);
  });
}

export function sliceCircuitRegions(
  doc: Pick<OutlineFoldDoc, 'nodes' | 'trailer'>,
  rawData?: DataFields,
): CircuitRegionModel[] {
  return rawData === undefined ? indexCircuitRegions(doc).regions : computeCircuitRegions(doc, rawData);
}

/** Indexed lookup over all circuit regions in a document (cached per doc). */
export function indexCircuitRegions(
  doc: Pick<OutlineFoldDoc, 'nodes' | 'trailer'>,
  rawData?: DataFields,
): CircuitRegionIndex {
  if (rawData === undefined) {
    const cached = regionIndexCache.get(doc);
    if (cached) return cached;
  }
  const regions = computeCircuitRegions(doc, rawData);
  const byRoot = new Map<OutlineNode, CircuitRegionModel>();
  const byNode = new Map<OutlineNode, CircuitRegionModel>();
  for (const r of regions) {
    byRoot.set(r.root, r);
    for (const n of r.nodes) byNode.set(n, r);
  }
  const idx: CircuitRegionIndex = {
    regions,
    byRoot,
    byNode,
    boardFor: (node) => byNode.get(node)?.boardByNode.get(node) ?? null,
    regionFor: (node) => byNode.get(node) ?? null,
  };
  if (rawData === undefined) regionIndexCache.set(doc, idx);
  return idx;
}

/** Wire warnings belonging to one board inside a circuit region. */
export function regionWarningsFor(region: CircuitRegionModel, owner: string): TagDiagnostic[] {
  const mine = new Set(
    region.wires
      .filter((w) => w.net && w.pins.some((p) => p === owner || p.startsWith(owner + '.')))
      .map((w) => w.net as string),
  );
  return region.diagnostics.filter((d) => {
    if (d.message.includes(owner + '.') || d.message.includes(owner + '/')) return true;
    const net = /^net\.([^/\s]+)/.exec(d.message)?.[1];
    return !!net && mine.has(net);
  });
}
