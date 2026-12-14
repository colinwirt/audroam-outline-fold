import { StateField, type Text } from '@codemirror/state';
import { netLineKey } from '../netEdits.js';

export interface LineRef {
  key: string;
  line: number;
  from: number;
  to: number;
}

export function indexLineKeys(doc: Text): Map<string, LineRef> {
  const first = new Map<string, LineRef>();
  for (let n = 1; n <= doc.lines; n++) {
    const line = doc.line(n);
    const key = netLineKey(line.text);
    if (!key || first.has(key)) continue;
    first.set(key, { key, line: n - 1, from: line.from, to: line.to });
  }
  return first;
}

export const lineKeyField = StateField.define<Map<string, LineRef>>({
  create: (s) => indexLineKeys(s.doc),
  update: (v, tr) => (tr.docChanged ? indexLineKeys(tr.state.doc) : v),
});
