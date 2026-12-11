import { parse } from './parse.js';
import type { DocVersion } from './trailingBlocks.js';
import type { OutlineFoldDoc } from './types.js';

/**
 * Thrown when a versioned (of4) document is asked to be written. This package reads
 * of4 and never writes it: a write would drop what it does not model.
 */
export class ReadOnlyDocError extends Error {
  readonly code = 'of4-read-only';
  readonly version: string;
  constructor(version: string) {
    super(`This note uses format version ${version}. It opens read-only here and is not saved.`);
    this.name = 'ReadOnlyDocError';
    this.version = version;
  }
}

/** The version marker of a document or of note text; null for an of-3 note. */
export function docVersion(source: OutlineFoldDoc | string): DocVersion | null {
  if (typeof source === 'string') {
    try {
      return parse(source).of4 ?? null;
    } catch {
      return null;
    }
  }
  return source.of4 ?? null;
}

/** True for a versioned (of4) document, which this package opens read-only. */
export function isOf4(source: OutlineFoldDoc | string): boolean {
  return docVersion(source) !== null;
}

/** Throws ReadOnlyDocError for an of4 document. */
export function assertWritable(doc: OutlineFoldDoc): void {
  if (doc.of4) throw new ReadOnlyDocError(doc.of4.version);
}
