import type { OutlineFoldDoc } from './types.js';

/** Fields per anchor from `--- data ---` blocks: `anchor/field: value`. */
export type DataFields = Map<string, Record<string, string>>;

const FIELD_LINE = /^[ \t]*([A-Za-z0-9][A-Za-z0-9_.-]*)\/([A-Za-z][\w-]*)[ \t]*:[ \t]*(.*?)[ \t\r]*$/;

/**
 * Read the document's `data` blocks (kept as written in `doc.trailer`). The anchor is
 * everything before the first `/` and may contain dots. Later lines win. Lines that do
 * not have that shape are skipped. The text is never changed.
 */
export function readDataFields(doc: Pick<OutlineFoldDoc, 'trailer'>): DataFields {
  const out: DataFields = new Map();
  for (const slot of doc.trailer ?? []) {
    if (slot.block !== 'raw' || slot.name !== 'data') continue;
    const lines = slot.text.split('\n').slice(1, -1);
    for (const line of lines) {
      const m = FIELD_LINE.exec(line);
      if (!m) continue;
      const rec = out.get(m[1]!) ?? {};
      rec[m[2]!.toLowerCase()] = m[3]!;
      out.set(m[1]!, rec);
    }
  }
  return out;
}
