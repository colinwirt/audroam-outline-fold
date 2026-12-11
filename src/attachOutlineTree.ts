import {
  isCollapsed,
  setExpandLevel,
  toggleFold,
  type ExpandLevel,
} from './fold.js';
import { sessionKeyFromAttribute, type SessionKey } from './ids.js';
import { shouldFireAction, toggleTask } from './task.js';
import { stripLinkTags } from './taskChrome.js';
import type { OutlineFoldDoc, OutlineNode, TaskToggleEvent } from './types.js';
import { renderLinkPreview } from './linkPop.js';
import { pinAnchors } from './pinout.js';

/** Live-region copy for expand-level keys (pure; unit-tested). */
export function expandLevelAnnouncement(
  level: ExpandLevel | number | string,
): string {
  if (level === '*' || level === 'all') return 'Expanded all';
  const n = typeof level === 'number' ? level : Number(level);
  if (n === 0) return 'Showing top level only';
  return `Showing through level ${n}`;
}

/** Live-region copy for single-node toggle (pure). */
export function foldToggleAnnouncement(
  expanded: boolean,
  title: string,
): string {
  return expanded ? `Expanded: ${title}` : `Collapsed: ${title}`;
}

export interface AttachOutlineTreeOptions {
  /** Current doc snapshot. */
  getDoc: () => OutlineFoldDoc;
  /** Replace doc after a fold mutation (session-local). */
  setDoc: (doc: OutlineFoldDoc) => void;
  /**
   * Re-paint the tree into `rootEl` (typically `innerHTML = toHtml(doc)`).
   * Called by the helper after mutations; also call `api.refresh()` after
   * your own initial / external paint so roving tabindex is applied.
   */
  render: () => void;
  /** Optional polite live region; created under rootEl if omitted. */
  liveEl?: HTMLElement | null;
  /** Class prefix matching toHtml. Default: "of" */
  classPrefix?: string;
  /** Host Unlock stub. If omitted, announces that host auth is required. */
  onUnlock?: (id: string) => void;
  /** Host Decrypt stub. If omitted, announces that host handler is required. */
  onDecrypt?: (id: string) => void;
  /** Task SVG toggle — host owns persist / side effects. */
  onTaskToggle?: (ev: TaskToggleEvent) => void;
  /** Optional action hook on open→done when node.action set. */
  onAction?: (action: string, ev: TaskToggleEvent) => void;
  /** Thread chip click — host navigates. */
  onThreadClick?: (thread: string, node: OutlineNode) => void;
  /** `<t: N>` note-link chip click — host opens the note. */
  onNoteLinkClick?: (pnid: string, node: OutlineNode | null) => void;
  /**
   * A `[label](#id:x)` hop or `<r:x>` jump was followed (0.2.34). The helper has
   * already unfolded its ancestors, focused the row and scrolled it into view;
   * the location hash is left alone. `from` is the row the link sits on.
   */
  onHop?: (id: string, node: OutlineNode, from: OutlineNode | null) => void;
  /** Row focus moved by click or keys (scoped id when mounted through `regionOutlineBridge`). */
  onFocusChange?: (id: string) => void;
  /** When false, task clicks are ignored. Default true. */
  allowTaskToggle?: boolean;
}

export interface AttachOutlineTreeHandle {
  /** Re-apply roving tabindex + restore focus after an external paint. */
  refresh: (focusId?: string | null) => void;
  /** Follow an outside focus: repaint, focus the row and scroll it into view (no `onFocusChange`). */
  focus: (id: string) => void;
  /** Remove listeners and live region created by the helper. */
  detach: () => void;
}

function findTree(rootEl: HTMLElement, prefix: string): HTMLElement | null {
  return (
    rootEl.querySelector<HTMLElement>(`[data-testid="of-tree"]`) ??
    rootEl.querySelector<HTMLElement>(`[role="tree"]`) ??
    rootEl.querySelector<HTMLElement>(`.${prefix}-outline`) ??
    (rootEl.getAttribute('role') === 'tree' ? rootEl : null)
  );
}

function isRowVisible(li: HTMLElement, prefix: string): boolean {
  let p: HTMLElement | null = li.parentElement;
  while (p) {
    if (p.classList.contains(`${prefix}-children`)) {
      const parentLi = p.parentElement;
      if (parentLi?.getAttribute('data-collapsed') === 'true') return false;
    }
    if (
      p.classList.contains(`${prefix}-outline`) ||
      p.getAttribute('role') === 'tree'
    ) {
      break;
    }
    p = p.parentElement;
  }
  return true;
}

function visibleTreeitems(tree: HTMLElement, prefix: string): HTMLElement[] {
  return Array.from(
    tree.querySelectorAll<HTMLElement>('[role="treeitem"]'),
  ).filter((li) => isRowVisible(li, prefix));
}

function nodeTitle(li: HTMLElement, prefix: string): string {
  const t = li.querySelector(`.${prefix}-title`);
  return (t?.textContent ?? li.getAttribute('data-id') ?? 'row').trim();
}

function hasChildren(li: HTMLElement): boolean {
  return li.hasAttribute('aria-expanded');
}

function ensureLiveRegion(
  rootEl: HTMLElement,
  provided: HTMLElement | null | undefined,
  created: { el: HTMLElement | null },
): HTMLElement {
  if (provided) return provided;
  if (created.el && created.el.isConnected) return created.el;
  const el = document.createElement('div');
  el.className = 'of-live visually-hidden';
  el.setAttribute('data-testid', 'of-live');
  el.setAttribute('aria-live', 'polite');
  el.setAttribute('aria-atomic', 'true');
  el.style.cssText =
    'position:absolute;width:1px;height:1px;padding:0;margin:-1px;overflow:hidden;clip:rect(0,0,0,0);white-space:nowrap;border:0';
  rootEl.prepend(el);
  created.el = el;
  return el;
}

function announce(live: HTMLElement, message: string): void {
  // Clear then set so polite SRs re-announce identical strings.
  live.textContent = '';
  requestAnimationFrame(() => {
    live.textContent = message;
  });
}

function syncRoving(
  tree: HTMLElement,
  prefix: string,
  focusId: string | null | undefined,
): void {
  const items = visibleTreeitems(tree, prefix);
  let focusTarget: HTMLElement | null = null;
  if (focusId) {
    focusTarget =
      items.find((li) => li.getAttribute('data-sid') === focusId || li.getAttribute('data-id') === focusId) ?? null;
    if (!focusTarget) {
      // Nearest visible ancestor: walk up from hidden node in full tree.
      const hidden = tree.querySelector<HTMLElement>(
        `[data-sid="${CSS.escape(focusId)}"], [data-id="${CSS.escape(focusId)}"]`,
      );
      let p: HTMLElement | null = hidden?.parentElement ?? null;
      while (p && p !== tree) {
        if (
          p.getAttribute('role') === 'treeitem' &&
          items.includes(p)
        ) {
          focusTarget = p;
          break;
        }
        p = p.parentElement;
      }
    }
  }
  if (!focusTarget) {
    focusTarget =
      items.find((li) => li.tabIndex === 0) ?? items[0] ?? null;
  }
  for (const li of tree.querySelectorAll<HTMLElement>('[role="treeitem"]')) {
    li.tabIndex = -1;
  }
  if (focusTarget) {
    focusTarget.tabIndex = 0;
  }
}

function findNodeById(
  nodes: OutlineNode[],
  id: string,
): OutlineNode | null {
  for (const n of nodes) {
    if (n.sessionKey === id || n.writtenId === id) return n;
    if (n.children?.length) {
      const hit = findNodeById(n.children, id);
      if (hit) return hit;
    }
  }
  return null;
}

/** Ancestors of `target`, nearest first. */
function ancestorsOf(nodes: OutlineNode[], target: OutlineNode): OutlineNode[] {
  const path: OutlineNode[] = [];
  const walk = (list: OutlineNode[]): boolean => {
    for (const n of list) {
      if (n === target) return true;
      if (n.children?.length && walk(n.children)) {
        path.push(n);
        return true;
      }
    }
    return false;
  };
  walk(nodes);
  return path;
}

/**
 * Bind click + keyboard fold/nav on a `toHtml` tree (or a container that
 * holds one). Session-local only — never persists fold. No MFA/crypto.
 */
export function attachOutlineTree(
  rootEl: HTMLElement,
  opts: AttachOutlineTreeOptions,
): AttachOutlineTreeHandle {
  const prefix = opts.classPrefix ?? 'of';
  const createdLive: { el: HTMLElement | null } = { el: null };
  let lastFocusId: string | null = null;

  const getLive = () => ensureLiveRegion(rootEl, opts.liveEl, createdLive);

  let previewPop: { el: HTMLElement; off: AbortController } | null = null;
  const closePreview = () => {
    previewPop?.off.abort();
    previewPop?.el.remove();
    previewPop = null;
  };
  /** 0.6.5: link preview next to an Outline caption link (the Map popover's block). */
  const showOutlinePreview = (a: HTMLAnchorElement) => {
    closePreview();
    const href = a.getAttribute('href') || '';
    const pv = renderLinkPreview({ label: (a.textContent || '').trim() || href, href });
    const pop = document.createElement('div');
    pop.className = 'map-link-pop of-link-preview-pop';
    pop.dataset.kind = 'preview';
    pop.appendChild(pv.el);
    const r = a.getBoundingClientRect();
    pop.style.left = `${Math.max(8, r.left)}px`;
    pop.style.top = `${r.bottom + 6}px`;
    document.body.appendChild(pop);
    const off = new AbortController();
    previewPop = { el: pop, off };
    pv.open.addEventListener('click', () => setTimeout(closePreview, 0), { signal: off.signal });
    document.addEventListener('pointerdown', (ev) => { if (!pop.contains(ev.target as Node)) closePreview(); }, { signal: off.signal, capture: true });
    document.addEventListener('keydown', (ev) => { if (ev.key === 'Escape') { closePreview(); a.focus(); } }, { signal: off.signal });
    pv.open.focus();
  };

  const refresh = (focusId?: string | null) => {
    opts.render();
    const tree = findTree(rootEl, prefix);
    if (!tree) return;
    const id = focusId !== undefined ? focusId : lastFocusId;
    syncRoving(tree, prefix, id);
    if (id) {
      const items = visibleTreeitems(tree, prefix);
      const target =
        items.find((li) => li.getAttribute('data-sid') === id || li.getAttribute('data-id') === id) ??
        items.find((li) => li.tabIndex === 0);
      if (target) {
        // Restore focus after re-paint without scrolling the page.
        target.focus({ preventScroll: true });
        lastFocusId = target.getAttribute('data-sid') || target.getAttribute('data-id');
      }
    }
  };

  const commit = (
    next: OutlineFoldDoc,
    focusId: string | null,
    message?: string,
  ) => {
    opts.setDoc(next);
    lastFocusId = focusId;
    refresh(focusId);
    if (message) announce(getLive(), message);
  };

  let following = false;
  const onFocusShare = (e: FocusEvent) => {
    if (following) return;
    const li = (e.target as HTMLElement | null)?.closest?.<HTMLElement>('[role="treeitem"]');
    const id = li?.getAttribute('data-sid') || li?.getAttribute('data-id');
    if (id && rootEl.contains(li!)) opts.onFocusChange?.(id);
  };
  rootEl.addEventListener('focusin', onFocusShare);
  const focusFromOutside = (id: string) => {
    following = true;
    try {
      lastFocusId = id;
      refresh(id);
      const li = findTree(rootEl, prefix)?.querySelector<HTMLElement>(`[data-sid="${CSS.escape(id)}"], [data-id="${CSS.escape(id)}"]`);
      li?.scrollIntoView?.({ block: 'nearest' });
    } finally {
      following = false;
    }
  };

  const onClick = (e: MouseEvent) => {
    const target = e.target as HTMLElement | null;
    if (!target) return;

    const foldBtn = target.closest<HTMLElement>('[data-toggle-fold]');
    if (foldBtn && rootEl.contains(foldBtn)) {
      e.preventDefault();
      const id = foldBtn.getAttribute('data-toggle-fold');
      if (!id) return;
      const key: SessionKey = sessionKeyFromAttribute(id);
      const doc = opts.getDoc();
      const wasCollapsed = isCollapsed(doc, key);
      const next = toggleFold(doc, key);
      const tree = findTree(rootEl, prefix);
      const li = tree?.querySelector<HTMLElement>(
        `[data-sid="${CSS.escape(id)}"], [data-id="${CSS.escape(id)}"]`,
      );
      const title = li ? nodeTitle(li, prefix) : id;
      commit(
        next,
        id,
        foldToggleAnnouncement(wasCollapsed, title),
      );
      return;
    }

    const taskBtn = target.closest<HTMLElement>('[data-toggle-task]');
    if (taskBtn && rootEl.contains(taskBtn)) {
      e.preventDefault();
      e.stopPropagation();
      if (opts.allowTaskToggle === false) {
        announce(getLive(), 'Task toggle is read-only');
        return;
      }
      const id = taskBtn.getAttribute('data-toggle-task');
      if (!id) return;
      const result = toggleTask(opts.getDoc(), sessionKeyFromAttribute(id));
      if (!result) return;
      const ev: TaskToggleEvent = {
        id,
        from: result.from,
        to: result.to,
        node: result.node,
      };
      commit(result.doc, id, `Task ${result.to}: ${stripLinkTags(result.node.title)}`);
      opts.onTaskToggle?.(ev);
      if (shouldFireAction(result.from, result.to) && result.node.action) {
        const action = result.node.action;
        if (opts.onAction) opts.onAction(action, ev);
        else if (/^https:\/\//i.test(action)) {
          try {
            window.open(action, '_blank', 'noopener,noreferrer');
          } catch {
            /* ignore */
          }
        }
      }
      return;
    }

    const threadBtn = target.closest<HTMLElement>('[data-thread-node]');
    if (threadBtn && rootEl.contains(threadBtn)) {
      e.preventDefault();
      e.stopPropagation();
      const id = threadBtn.getAttribute('data-thread-node') || '';
      const thread = threadBtn.getAttribute('data-thread') || '';
      const node = findNodeById(opts.getDoc().nodes, id);
      if (thread && node) opts.onThreadClick?.(thread, node);
      return;
    }

    const hop = target.closest<HTMLElement>('a[data-hop-id]');
    if (hop && rootEl.contains(hop)) {
      // In-outline link: never change the hash. A link to a missing id is inert.
      e.preventDefault();
      e.stopPropagation();
      if (hop.getAttribute('aria-disabled') === 'true') return;
      followHop(hop.getAttribute('data-hop-id') || '', hop);
      return;
    }

    const noteBtn = target.closest<HTMLElement>('[data-note-link]');
    if (noteBtn && rootEl.contains(noteBtn)) {
      const isLink = noteBtn.tagName === 'A' && noteBtn.hasAttribute('href');
      if (!isLink) e.preventDefault();
      e.stopPropagation();
      const pnid = noteBtn.getAttribute('data-note-link') || '';
      const id = noteBtn.getAttribute('data-note-node') || '';
      const node = id ? findNodeById(opts.getDoc().nodes, id) : null;
      if (pnid) opts.onNoteLinkClick?.(pnid, node);
      return;
    }

    // 0.6.5: a caption link never navigates on click; it opens the preview (only Open navigates).
    const capLink = target.closest<HTMLAnchorElement>('a[href][target="_blank"]');
    if (capLink && rootEl.contains(capLink) && capLink.closest(`.${prefix}-title`) && !capLink.closest('.map-link-preview')) {
      e.preventDefault();
      e.stopPropagation();
      showOutlinePreview(capLink);
      return;
    }

    const unlockBtn = target.closest<HTMLElement>('[data-unlock]');
    if (unlockBtn && rootEl.contains(unlockBtn)) {
      e.preventDefault();
      const id = unlockBtn.getAttribute('data-unlock') || '';
      if (opts.onUnlock) opts.onUnlock(id);
      else announce(getLive(), 'Unlock requires host authentication');
      return;
    }

    const decryptBtn = target.closest<HTMLElement>('[data-decrypt]');
    if (decryptBtn && rootEl.contains(decryptBtn)) {
      e.preventDefault();
      const id = decryptBtn.getAttribute('data-decrypt') || '';
      if (opts.onDecrypt) opts.onDecrypt(id);
      else announce(getLive(), 'Decrypt requires host handler');
      return;
    }

    // Click on row → move roving focus (does not toggle).
    const li = target.closest<HTMLElement>('[role="treeitem"]');
    if (li && rootEl.contains(li) && isRowVisible(li, prefix)) {
      const tree = findTree(rootEl, prefix);
      if (!tree) return;
      for (const item of tree.querySelectorAll<HTMLElement>('[role="treeitem"]')) {
        item.tabIndex = -1;
      }
      li.tabIndex = 0;
      lastFocusId = li.getAttribute('data-id');
      // Don't steal focus from unlock/decrypt buttons.
      if (
        !target.closest('[data-unlock]') &&
        !target.closest('[data-decrypt]')
      ) {
        li.focus({ preventScroll: true });
      }
    }
  };

  /** Unfold the ancestors of `id`, focus its row and scroll it into view. */
  const followHop = (target: string, link: HTMLElement) => {
    let doc = opts.getDoc();
    // A pin anchor (`owner.pin`) lands on the line that owns the pin.
    const pinOwner = target && !findNodeById(doc.nodes, target) ? pinAnchors(doc).get(target)?.owner : undefined;
    const id = pinOwner?.writtenId ?? target;
    const node = id ? findNodeById(doc.nodes, id) : null;
    if (!node) return;
    const fromId = link.closest('[role="treeitem"]')?.getAttribute('data-id') ?? null;
    const from = fromId ? findNodeById(doc.nodes, fromId) : null;
    for (const a of ancestorsOf(doc.nodes, node)) {
      if (a.children?.length && isCollapsed(doc, a.sessionKey)) doc = toggleFold(doc, a.sessionKey);
    }
    commit(doc, id);
    const li = findTree(rootEl, prefix)?.querySelector<HTMLElement>(`[data-sid="${CSS.escape(id)}"], [data-id="${CSS.escape(id)}"]`);
    li?.scrollIntoView?.({ block: 'nearest' });
    opts.onHop?.(id, node, from);
  };

  const onKeyDown = (e: KeyboardEvent) => {
    const tree = findTree(rootEl, prefix);
    if (!tree) return;

    // Only handle when focus is inside the tree (not unlock stubs as primary).
    const active = document.activeElement as HTMLElement | null;
    if (!active || !tree.contains(active)) return;
    // Unlock/Decrypt buttons: let them use Enter/Space natively; fold keys no-op.
    if (
      active.matches('[data-unlock], [data-decrypt], [data-toggle-task], .of-unlock') ||
      active.closest('[data-unlock], [data-decrypt], [data-toggle-task]')
    ) {
      return;
    }

    // A focused link in a row (hop, jump, note): Enter follows it, Space clicks it. No fold.
    const rowLink = active.closest<HTMLElement>('a[data-hop-id], [data-note-link]');
    if (rowLink && (e.key === 'Enter' || e.key === ' ')) {
      if (e.key === ' ') {
        e.preventDefault();
        rowLink.click();
      }
      return;
    }

    const items = visibleTreeitems(tree, prefix);
    if (!items.length) return;

    let current =
      active.closest<HTMLElement>('[role="treeitem"]') ??
      items.find((li) => li.tabIndex === 0) ??
      items[0];
    if (!current || !items.includes(current)) {
      current = items[0];
    }
    const idx = items.indexOf(current);
    const sidAttr = current.getAttribute('data-sid');
    const id = sidAttr || current.getAttribute('data-id');
    const nodeKey = sidAttr ? sessionKeyFromAttribute(sidAttr) : null;
    const doc = opts.getDoc();
    const key = e.key;

    const moveTo = (nextIdx: number) => {
      e.preventDefault();
      const next = items[nextIdx];
      if (!next) return;
      for (const li of items) li.tabIndex = -1;
      next.tabIndex = 0;
      next.focus();
      lastFocusId = next.getAttribute('data-sid') || next.getAttribute('data-id');
    };

    if (key === 'ArrowDown') {
      if (idx < items.length - 1) moveTo(idx + 1);
      else e.preventDefault();
      return;
    }
    if (key === 'ArrowUp') {
      if (idx > 0) moveTo(idx - 1);
      else e.preventDefault();
      return;
    }
    if (key === 'Home') {
      moveTo(0);
      return;
    }
    if (key === 'End') {
      moveTo(items.length - 1);
      return;
    }

    if (key === 'ArrowRight') {
      e.preventDefault();
      if (!nodeKey || !hasChildren(current)) return;
      if (isCollapsed(doc, nodeKey)) {
        const next = toggleFold(doc, nodeKey);
        commit(
          next,
          id,
          foldToggleAnnouncement(true, nodeTitle(current, prefix)),
        );
      } else {
        // Move to first visible child if any.
        const childIdx = idx + 1;
        if (
          childIdx < items.length &&
          current.contains(items[childIdx])
        ) {
          moveTo(childIdx);
        }
      }
      return;
    }

    if (key === 'ArrowLeft') {
      e.preventDefault();
      if (nodeKey && hasChildren(current) && !isCollapsed(doc, nodeKey)) {
        const next = toggleFold(doc, nodeKey);
        commit(
          next,
          id,
          foldToggleAnnouncement(false, nodeTitle(current, prefix)),
        );
        return;
      }
      // Move to parent row if any.
      let p: HTMLElement | null = current.parentElement;
      while (p && p !== tree) {
        if (p.getAttribute('role') === 'treeitem' && items.includes(p)) {
          moveTo(items.indexOf(p));
          return;
        }
        p = p.parentElement;
      }
      return;
    }

    if (key === 'Enter' || key === ' ' || key === '.') {
      if (!nodeKey || !hasChildren(current)) return;
      e.preventDefault();
      const wasCollapsed = isCollapsed(doc, nodeKey);
      const next = toggleFold(doc, nodeKey);
      commit(
        next,
        id,
        foldToggleAnnouncement(wasCollapsed, nodeTitle(current, prefix)),
      );
      return;
    }

    if (key === '*') {
      e.preventDefault();
      const next = setExpandLevel(doc, '*');
      commit(next, id, expandLevelAnnouncement('*'));
      return;
    }

    if (/^[0-9]$/.test(key)) {
      e.preventDefault();
      const level = Number(key) as ExpandLevel;
      const next = setExpandLevel(doc, level);
      commit(next, id, expandLevelAnnouncement(level));
      return;
    }
  };

  const onFocusIn = (e: FocusEvent) => {
    const t = e.target as HTMLElement | null;
    const li = t?.closest?.('[role="treeitem"]') as HTMLElement | null;
    if (li && rootEl.contains(li)) {
      lastFocusId = li.getAttribute('data-sid') || li.getAttribute('data-id');
    }
  };

  rootEl.addEventListener('click', onClick);
  rootEl.addEventListener('keydown', onKeyDown);
  rootEl.addEventListener('focusin', onFocusIn);

  // Initial sync if tree already painted.
  const tree0 = findTree(rootEl, prefix);
  if (tree0) syncRoving(tree0, prefix, lastFocusId);

  return {
    refresh,
    focus: focusFromOutside,
    detach: () => {
      rootEl.removeEventListener('focusin', onFocusShare);
      rootEl.removeEventListener('click', onClick);
      closePreview();
      rootEl.removeEventListener('keydown', onKeyDown);
      rootEl.removeEventListener('focusin', onFocusIn);
      if (createdLive.el?.parentElement === rootEl) {
        createdLive.el.remove();
      }
      createdLive.el = null;
    },
  };
}
