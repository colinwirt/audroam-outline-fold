import type { OutlineFoldDoc } from './types.js';

/** Trailing blocks this package reads and writes itself. */
export type ParsedBlock = 'layout' | 'assets' | 'keyring' | 'keys' | 'payloads';

/**
 * One trailing block in document order. A parsed block stands for its section, which is
 * rebuilt from the document on write. A raw block is any other `--- name ---` section
 * (`info`, `config`, `format`, `data`, `meta`, `ct <name>`, or a name from a later format):
 * its text is kept exactly as read and written back unchanged.
 */
export type TrailerSlot =
  | { block: ParsedBlock }
  | { block: 'raw'; name: string; text: string };

/** Where a document's version key was found. */
export type VersionSource = 'frontmatter' | 'layout' | 'info' | 'meta';

/** A versioned (of4) document. This package reads it and never writes it. */
export interface DocVersion {
  version: string;
  source: VersionSource;
}

/** Header names (lower case, single spaces) of the blocks this package parses. */
const PARSED_NAMES: Readonly<Record<string, ParsedBlock>> = {
  layout: 'layout',
  assets: 'assets',
  keyring: 'keyring',
  keys: 'keys',
  payloads: 'payloads',
  sealed: 'payloads',
  enc: 'payloads',
};

/** Blocks that may carry the `version:` key besides the top frontmatter. */
const VERSION_BLOCKS: Readonly<Record<string, VersionSource>> = {
  layout: 'layout',
  info: 'info',
  meta: 'meta',
};

const NAME = '[A-Za-z][\\w.-]*(?:[ \\t]+[\\w.-]+)*';
/** `--- name ---` */
export const BLOCK_HEADER = new RegExp(`^---[ \\t]*(${NAME})[ \\t]*---[ \\t\\r]*$`);
/** A bare `---` line: the end of a block, or both ends of an unnamed (YAML) block. */
export const BLOCK_FENCE = /^---[ \t\r]*$/;

export function normalBlockName(raw: string): string {
  return raw.trim().replace(/\s+/g, ' ').toLowerCase();
}

export function parsedBlockOf(name: string): ParsedBlock | null {
  return PARSED_NAMES[name] ?? null;
}

export interface TailBlock {
  /** Normalised header name; null for an unnamed `---` … `---` block. */
  name: string | null;
  /** The block exactly as written, from its opening line to its closing `---`. */
  text: string;
  /** Lines between the fences. */
  inner: string;
  /** Everything before the block. */
  before: string;
}

/**
 * The last block of `text`: a closing `---` line, and above it the nearest line that
 * opens a block. Null when `text` does not end in a closed block.
 */
export function findTailBlock(text: string): TailBlock | null {
  const lines = text.split('\n');
  const last = lines.length - 1;
  if (last < 1 || !BLOCK_FENCE.test(lines[last]!)) return null;
  for (let i = last - 1; i >= 0; i--) {
    const line = lines[i]!;
    const head = BLOCK_HEADER.exec(line);
    if (!head && !BLOCK_FENCE.test(line)) continue;
    return {
      name: head ? normalBlockName(head[1]!) : null,
      text: lines.slice(i).join('\n'),
      inner: lines.slice(i + 1, last).join('\n'),
      before: lines.slice(0, i).join('\n'),
    };
  }
  return null;
}

/** `version: x` at the start of a line, as the key of a frontmatter or block body. */
export function scanVersion(body: string): string | null {
  const m = /^version[ \t]*:[ \t]*(\S.*?)[ \t]*$/im.exec(body);
  if (!m) return null;
  const v = m[1]!.replace(/^(["'])(.*)\1$/, '$2').trim();
  return v || null;
}

/** The version a trailing block declares, when it is a block that can. */
export function blockVersion(name: string | null, inner: string): DocVersion | null {
  const source = name === null ? 'frontmatter' : VERSION_BLOCKS[name];
  if (!source) return null;
  const version = scanVersion(inner);
  return version ? { version, source } : null;
}

/** The trailer and version marker of `doc`, for a copy of the document. */
export function carryTrailer(doc: OutlineFoldDoc): Pick<OutlineFoldDoc, 'trailer' | 'of4'> {
  return {
    ...(doc.trailer ? { trailer: doc.trailer } : {}),
    ...(doc.of4 ? { of4: doc.of4 } : {}),
  };
}
