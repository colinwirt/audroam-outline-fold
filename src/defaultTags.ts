import { createTagRegistry, type TagRegistry } from './tagPlugins.js';
import { pinoutPlugin } from './pinout.js';

/** The registry `parse` uses when none is passed: `<p:>` pinouts. */
export const defaultTagRegistry: TagRegistry = createTagRegistry([pinoutPlugin]);
