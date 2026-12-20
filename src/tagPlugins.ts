import type { OutlineFoldDoc, OutlineNode } from './types.js';

/** A problem found while reading a plugin tag. The tag is kept as written either way. */
export interface TagDiagnostic {
  severity: 'warning' | 'error';
  code: string;
  message: string;
}

/**
 * A plugin that reads one trailing colon tag (`<p:…>`). The core only peels the tag
 * and keeps it as written; what the body means is up to the plugin.
 */
export interface TagPlugin<M = unknown> {
  /** Tag name without the colon, e.g. `p`. Case-sensitive. */
  tag: string;
  /** Read the tag body into a model. Must not throw: problems are diagnostics. */
  parse(body: string): { model: M; diagnostics: TagDiagnostic[] };
  /** A short text for an Outline chip, or null to show nothing. */
  summary?(model: M, node: OutlineNode, doc: OutlineFoldDoc): string | null;
}

export interface TagRegistry {
  register(plugin: TagPlugin<any>): void;
  forTag(name: string): TagPlugin<any> | null;
  /** Registered tag names, in registration order. */
  names(): string[];
}

const TAG_NAME = /^[a-z][a-z0-9-]*$/;
/** Tag names the core grammar already reads; a plugin may not take them. */
const BUILT_IN = new Set(['id', 'a', 'r', 't', 'kind', 'enc', 'action', 'thread', 'db', 'color', 'colour', 'font', 'style', 'img', 'cloud', 'icon', 'circuit', 'cct']);

export function createTagRegistry(plugins: TagPlugin<any>[] = []): TagRegistry {
  const byName = new Map<string, TagPlugin<any>>();
  const registry: TagRegistry = {
    register(plugin) {
      if (!TAG_NAME.test(plugin.tag)) throw new Error(`tag plugin name "${plugin.tag}" must be lower case letters, digits or -`);
      if (BUILT_IN.has(plugin.tag)) throw new Error(`<${plugin.tag}:> is a built-in tag`);
      if (byName.has(plugin.tag)) throw new Error(`<${plugin.tag}:> already has a plugin`);
      byName.set(plugin.tag, plugin);
    },
    forTag: (name) => byName.get(name) ?? null,
    names: () => [...byName.keys()],
  };
  for (const p of plugins) registry.register(p);
  return registry;
}

/** `< name : body >` at the end of `text`, for any of `names`: [whole match, name, body]. */
export function trailingPluginTag(text: string, names: readonly string[]): RegExpMatchArray | null {
  if (!names.length) return null;
  const alt = names.map((n) => n.replace(/-/g, '\\-')).join('|');
  return text.match(new RegExp(`\\s*<\\s*(${alt})\\s*:\\s*([^<>]*?)\\s*>\\s*$`));
}

/** The plugin tags on a node with the given name, in source order. */
export function nodeTags(node: OutlineNode, name: string): NonNullable<OutlineNode['tags']> {
  return (node.tags ?? []).filter((t) => t.name === name);
}

/** The first `name` tag on the node, read by its plugin. Null when absent or unregistered. */
export function readNodeTag<M>(
  registry: TagRegistry,
  node: OutlineNode,
  name: string,
): { model: M; diagnostics: TagDiagnostic[] } | null {
  const plugin = registry.forTag(name);
  const tag = nodeTags(node, name)[0];
  if (!plugin || !tag) return null;
  return plugin.parse(tag.body) as { model: M; diagnostics: TagDiagnostic[] };
}

/** Outline chip texts for a node's plugin tags, in source order. */
export function tagSummaries(registry: TagRegistry, node: OutlineNode, doc: OutlineFoldDoc): { tag: string; text: string }[] {
  const out: { tag: string; text: string }[] = [];
  for (const t of node.tags ?? []) {
    const plugin = registry.forTag(t.name);
    if (!plugin?.summary) continue;
    const text = plugin.summary(plugin.parse(t.body).model, node, doc);
    if (text) out.push({ tag: t.name, text });
  }
  return out;
}
