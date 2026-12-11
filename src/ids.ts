declare const writtenIdBrand: unique symbol;
declare const sessionKeyBrand: unique symbol;

/**
 * The authored id written on a line: `<id:x>`, or `<a:x>` (packfold-style anchor). Both
 * tags name the same id. Never a session key.
 */
export type WrittenId = string & { readonly [writtenIdBrand]: true };

/** Runtime identity. Never serialized. */
export type SessionKey = string & { readonly [sessionKeyBrand]: true };

const SESSION_KEY_PREFIX = '__sid-';

/**
 * Regex alternation for the tag names that carry a written id: `<id:x>` and `<a:x>`.
 * Case-sensitive, like `<id:>` always was.
 */
export const ID_TAG_NAMES = 'id|a';

/**
 * A written id or jump target: a letter or digit, then letters, digits, `_`, `-` or `.`
 * (`W4.1`, `EES1.W4.1`, `3bus1.p1`), the same rule as an of4 anchor. `:` is not an id
 * character: it separates a region from the id (`s:b7:3bus1.p1`).
 */
export const ID_CHARS = '[A-Za-z0-9][A-Za-z0-9_.-]*';
export const ID_PATTERN = new RegExp(`^${ID_CHARS}$`);

/** True when `line` carries `id` as `<id:x>` or `<a:x>` (unspaced, as software writes it). */
export function hasIdTag(line: string, id: string): boolean {
  return line.includes(`<id:${id}>`) || line.includes(`<a:${id}>`);
}

export function writtenId(value: string): WrittenId {
  return value as WrittenId;
}

/** The session key for preorder position `n` (1-based). */
export function sessionKey(n: number): SessionKey {
  return `${SESSION_KEY_PREFIX}${n}` as SessionKey;
}

/** A session key read back from a DOM attribute this package wrote. */
export function sessionKeyFromAttribute(value: string): SessionKey {
  return value as SessionKey;
}
