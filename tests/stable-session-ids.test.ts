// @vitest-environment happy-dom
/**
 * 0.7.15: a session key is a node's identity for the whole session. Typing a new line
 * mints one fresh key; every other node keeps its own. Fold reads node.collapsed only,
 * and the Map draws exactly the nodes in the text, with focus on the line being typed.
 *
 * Each case is typed keystroke by keystroke. A step is a list of [who, line]: `who`
 * names the node a reader would say the line is, so the test knows which key each
 * line must carry. Checked after EVERY keystroke, with the Map reading either the
 * doc's own root or a fresh host parse per change (as Audroam's outline-view does).
 * Fixture text is invented.
 */
import { describe, expect, it } from 'vitest';
import { createMapView, createOutlineDoc, parse, parsedLineOf } from '../src/index.js';
import { isBlankNode } from '../src/sessionIndex.js';
import type { OutlineFoldDoc, OutlineNode } from '../src/index.js';

type Step = [who: string, line: string][];
type Case = { name: string; steps: Step[]; edited: (string | null)[] };

const each = (l: OutlineNode[] | undefined, f: (n: OutlineNode, parent: OutlineNode | null) => void, p: OutlineNode | null = null): void => {
  for (const n of l ?? []) { f(n, p); each(n.children, f, n); }
};

/** Steps that type `line` into the text one character at a time, at row `at`. */
function typeLine(base: Step, at: number, who: string, indent: string, caption: string): Step[] {
  const out: Step[] = [];
  for (let i = 0; i <= caption.length; i++) {
    const s = base.slice();
    s.splice(at, 0, [who, `${indent}- ${caption.slice(0, i)}`]);
    out.push(s);
  }
  return out;
}
function retype(step: Step, who: string, line: string): Step {
  return step.map(([w, l]) => (w === who ? [w, line] : [w, l]) as [string, string]);
}

const PARTS: Step = [
  ['gadgets', '- Gadgets'],
  ['w1', '  - w1 widget <a:w1>'],
  ['parts', '- parts <cloud> <id:7> (+)'],
  ['bolt', '  - bolt'],
  ['nut', '  - nut'],
];

function cases(): Case[] {
  const out: Case[] = [];
  const add = (name: string, steps: Step[], edited: (string | null)[]) => out.push({ name, steps, edited });

  // Reported shape: id-less parent, <a:> child, new child typed, then Enter and a letter.
  {
    const typed = typeLine(PARTS, 2, 'lcd', '  ', 'LCD');
    const last = typed[typed.length - 1]!;
    const blank = last.slice(); blank.splice(3, 0, ['k', '  - ']);
    const k = retype(blank, 'k', '  - k');
    const steps = [PARTS, ...typed, blank, k];
    add('new child under an id-less parent, before a folded <id:> sibling', steps, [null, ...typed.map(() => 'lcd'), 'k', 'k']);
  }
  // Insert at the start of the document.
  {
    const typed = typeLine(PARTS, 0, 'first', '', 'zed');
    add('new first line', [PARTS, ...typed], [null, ...typed.map(() => 'first')]);
  }
  // Insert at the end of the document (after a folded branch).
  {
    const typed = typeLine(PARTS, PARTS.length, 'tail', '', 'end');
    add('new last line after a folded branch', [PARTS, ...typed], [null, ...typed.map(() => 'tail')]);
  }
  // Duplicate captions, all id-less: a new "dup" typed between two others.
  {
    const base: Step = [['d1', '- dup'], ['d2', '- dup'], ['d3', '- dup (+)'], ['d3c', '  - kid'], ['d4', '- dup']];
    const typed = typeLine(base, 2, 'dnew', '', 'dup');
    add('duplicate id-less captions, new one in the middle', [base, ...typed], [null, ...typed.map(() => 'dnew')]);
  }
  // <id:> neighbours on both sides.
  {
    const base: Step = [['x', '- x <id:3>'], ['y', '- y <id:4> (+)'], ['yc', '  - inner'], ['z', '- z <id:5>']];
    const typed = typeLine(base, 1, 'mid', '', 'mid');
    add('new line between <id:> neighbours', [base, ...typed], [null, ...typed.map(() => 'mid')]);
  }
  // Delete a middle line, then a child of a folded branch.
  {
    const s1 = PARTS.filter(([w]) => w !== 'w1');
    const s2 = s1.filter(([w]) => w !== 'bolt');
    add('delete lines', [PARTS, s1, s2], [null, null, null]);
  }
  // Indent, then outdent, a middle line.
  {
    const base: Step = [['a', '- alpha'], ['b', '- beta'], ['c', '- gamma (+)'], ['cc', '  - delta']];
    const ind = retype(base, 'b', '  - beta');
    add('indent then outdent', [base, ind, base], [null, 'b', 'b']);
  }
  // Enter in the middle of a caption: the left half keeps the key, the right half is new.
  {
    const base: Step = [['p', '- top'], ['q', '  - LCDX'], ['r', '- folded (+)'], ['rc', '  - kid']];
    const split: Step = [['p', '- top'], ['q', '  - LCD'], ['n', '  - X'], ['r', '- folded (+)'], ['rc', '  - kid']];
    add('split a caption with Enter', [base, split], [null, 'n']);
  }
  return out;
}

function mount(host: 'root' | 'reparse', first: Step) {
  document.body.innerHTML = '';
  const text = (s: Step) => s.map(([, l]) => l).join('\n') + '\n';
  const doc = createOutlineDoc({ text: text(first), wipeOnPagehide: false, autoLockMs: 60_000, debounceMs: 60_000 });
  let hostDoc: OutlineFoldDoc = parse(doc.getText(), { sessionIds: true });
  doc.on('change', () => { hostDoc = parse(doc.getText(), { sessionIds: true }); });
  const shown = () => (host === 'root' ? doc.root() : hostDoc);
  const mapHost = document.createElement('div');
  Object.defineProperty(mapHost, 'clientWidth', { value: 1200, configurable: true });
  Object.defineProperty(mapHost, 'clientHeight', { value: 800, configurable: true });
  document.body.append(mapHost);
  const layout = { version: 1, nodes: {} as Record<string, unknown>, _source: 'auto-pack' };
  const state = { focus: '' };
  const mv = createMapView(mapHost, {
    ...doc.mapOptions(),
    getDoc: shown,
    setDoc: () => {},
    getLayout: () => layout,
    getFocusId: () => state.focus,
    setFocusId: (id: string) => { state.focus = id; },
    onChange: () => mv.paint(),
  });
  return { doc, mv, mapHost, state, shown, text };
}

for (const host of ['root', 'reparse'] as const) {
  describe(`session keys stay with their node while typing (Map reads ${host === 'root' ? 'doc.root()' : 'a fresh host parse'})`, () => {
    for (const c of cases()) {
      it(c.name, () => {
        const m = mount(host, c.steps[0]!);
        const idx = m.doc.sessionIndex();
        const keyOfWho = new Map<string, string>();
        const everSeen = new Set<string>();
        c.steps.forEach((step, i) => {
          const where = `step ${i} ${JSON.stringify(step.map(([, l]) => l))}`;
          if (i > 0) m.doc.setText(m.text(step), { source: 'text' });
          const whoAt = (line: number) => step[line]?.[0] ?? '?';
          const edited = c.edited[i];
          const editedLine = edited ? step.findIndex(([w]) => w === edited) : -1;
          if (edited) m.state.focus = m.doc.keyAtLine(editedLine) ?? '';
          m.mv.paint();

          // (a) identity: every line's key, in both trees, is its node's key from before.
          const now = new Map<string, string>();
          for (const tree of [m.doc.root(), m.shown()]) {
            idx.sync(tree);
            const keys = new Set<string>();
            each(tree.nodes, (n) => {
              const who = whoAt(parsedLineOf(n)!);
              const k = idx.keyOf(n);
              expect(n.sessionKey, `${where}: node.sessionKey is the index key (${who})`).toBe(k);
              expect(keys.has(k), `${where}: key ${k} used twice (${who})`).toBe(false);
              keys.add(k);
              if (now.has(who)) expect(k, `${where}: ${who} has one key in both trees`).toBe(now.get(who));
              now.set(who, k);
            });
          }
          for (const [who, k] of now) {
            if (keyOfWho.has(who)) expect(k, `${where}: ${who} keeps its key`).toBe(keyOfWho.get(who));
            else expect(everSeen.has(k), `${where}: new node ${who} gets a fresh key, not ${k}`).toBe(false);
          }
          for (const [who, k] of now) { keyOfWho.set(who, k); everSeen.add(k); }

          // (b) fold: a (+) line with children is collapsed, read from node.collapsed only.
          const visible = new Set<string>();
          const folded = new Set<string>();
          const tree = m.shown();
          idx.sync(tree);
          each(tree.nodes, (n, p) => {
            const who = whoAt(parsedLineOf(n)!);
            const line = step[parsedLineOf(n)!]![1];
            expect(n.collapsed, `${where}: ${who} collapsed`).toBe(/\(\+\)\s*$/.test(line) && !!n.children?.length);
            if (n.collapsed) folded.add(idx.keyOf(n));
            // The Map hides a blank `- ` line (isBlankNode) and everything under a folded or hidden parent.
            const underShut = !!p && (folded.has(idx.keyOf(p)) || !visible.has(idx.keyOf(p)));
            if (!underShut && !isBlankNode(n)) visible.add(idx.keyOf(n));
          });

          // (c) the Map draws exactly the text's visible nodes, folded ones folded, focus on the edited line.
          const pills = [...m.mapHost.querySelectorAll<SVGGElement>('.map-node[data-sid]')];
          const drawn = pills.map((g) => g.getAttribute('data-sid')!);
          expect(new Set(drawn).size, `${where}: Map draws each key once`).toBe(drawn.length);
          expect([...drawn].sort(), `${where}: Map node set`).toEqual([...visible].sort());
          for (const g of pills) {
            const k = g.getAttribute('data-sid')!;
            expect(g.classList.contains('collapsed'), `${where}: pill ${k} folded`).toBe(folded.has(k));
          }
          if (edited && keyOfWho.get(edited) && visible.has(keyOfWho.get(edited)!)) {
            const focused = m.mapHost.querySelectorAll('.map-node.is-focused');
            expect(focused.length, `${where}: one focused pill`).toBe(1);
            expect(focused[0]!.getAttribute('data-sid'), `${where}: focus on ${edited}`).toBe(keyOfWho.get(edited));
          }
        });
      });
    }
  });
}
