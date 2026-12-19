import { isSealedBranchPayload } from './sealedState.js';
import { nodeIconHtml } from './emoji/icons.js';
import { resolveColour, colourVar } from './nodeColour.js';
import { timeLeafKind } from './timeLeaf.js';
import { isBlankNode } from './sessionIndex.js';
import { captionToHtml, showsAsCode } from './captionRich.js';
import { iconForNode, iconForTask } from './icons.js';
import { jumpChipLabel, movedExternalHref, movedNoteId, noteLinkHref, resolveJumps, stripLinkTags } from './taskChrome.js';
import { noteUriTemplate } from './linkTemplates.js';
import { taskProgressLabel } from './task.js';
import { hasSealed } from './sealed.js';
import { tagSummaries } from './tagPlugins.js';
import { defaultTagRegistry } from './defaultTags.js';
import { pinAnchors } from './pinout.js';
import type { OutlineFoldDoc, OutlineNode, ToHtmlOptions } from './types.js';

function esc(s: string): string {
  return s
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function renderNode(
  node: OutlineNode,
  doc: OutlineFoldDoc,
  opts: Required<Pick<ToHtmlOptions, 'classPrefix' | 'lockedChrome'>> &
    ToHtmlOptions & { ids: Set<string> },
  inherited: { c: string; fill: boolean } | null = null,
  inheritedCode = false,
): string {
  const p = opts.classPrefix;
  // 0.6.6: a blank `- ` line is vertical space in the Outline (not a row: no
  // treeitem, skipped by the keyboard and screen readers). The Map hides it.
  if (isBlankNode(node)) {
    return `<li class="${p}-spacer" role="none" aria-hidden="true" data-blank="true" data-testid="of-spacer"></li>`;
  }
  const flags = node.flags ?? [];
  const open = node.regionState === 'open';
  const locked =
    opts.lockedChrome &&
    !open &&
    (flags.includes('private') || flags.includes('encrypted') || isSealedBranchPayload(node.sealed));
  const icon = iconForNode(node.kind, flags);
  const sealed = hasSealed(node);
  const hasKids = !!(node.children && node.children.length > 0);
  const collapsed = hasKids && node.collapsed;
  const domId = node.writtenId ?? node.sessionKey;
  const ariaLevel = node.depth + 1;
  const interactiveTasks = opts.interactiveTasks !== false;

  // 0.5.19 (EP-34, EP-42): colour bar on the row, named cloud colours its bar.
  // 0.5.20: the branch colour (nearest coloured ancestor or self); time leaves stay green.
  const own = resolveColour(node.color);
  const bc = own ? { c: own, fill: !!node.colorFill } : inherited && node.noFill ? { c: inherited.c, fill: false } : inherited;
  const isTime = !!timeLeafKind(node);
  const colour = isTime ? null : bc?.c ?? null;
  const fill = !!colour && !!bc?.fill;
  const cloudColour = node.cloud ? resolveColour(node.cloud) ?? bc?.c ?? null : null;
  // data-kid only — never put raw ciphertext in the DOM / accessible name.
  const dataAttrs = [
    node.writtenId ? `data-id="${esc(node.writtenId)}"` : '',
    `data-sid="${esc(node.sessionKey)}"`,
    `data-collapsed="${collapsed}"`,
    flags.length ? `data-flags="${esc(flags.join(','))}"` : '',
    node.dbRef ? `data-db-ref="${esc(node.dbRef)}"` : '',
    sealed ? `data-sealed="true"` : '',
    isSealedBranchPayload(node.sealed)
      ? `data-sealed-branch="${open ? 'unlocked' : 'locked'}"`
      : '',
    sealed && node.sealed?.kid ? `data-kid="${esc(node.sealed.kid)}"` : '',
    sealed && node.sealed?.uri ? `data-sealed-uri="${esc(node.sealed.uri)}"` : '',
    sealed
      ? `data-sealed-mode="${node.sealed?.uri && !node.sealed?.ciphertext ? 'remote' : 'inline'}"`
      : '',
    node.regionRoot ? `data-region-root="${esc(node.regionRoot)}"` : '',
    node.cloud ? `data-cloud="${esc(node.cloud)}"` : '',
    colour ? `data-color="${colour}"` : '',
    cloudColour ? `style="--of-cloud-bar: ${colourVar(cloudColour)}"` : '',
    node.task ? `data-task="${esc(node.task)}"` : '',
    node.action ? `data-action="${esc(node.action)}"` : '',
    node.thread ? `data-thread="${esc(node.thread)}"` : '',
    domId ? `data-testid="of-node-${esc(domId)}"` : '',
  ]
    .filter(Boolean)
    .join(' ');

  // Presentational fold chrome — treeitem owns expand/collapse for a11y.
  // Always reserve the fold column so icon/title align for parents and leaves.
  // Chevron (not grammar "(+)") — collapsed points right, expanded rotates down.
  const chevron = `<svg class="${p}-chevron" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" width="16" height="16" aria-hidden="true" focusable="false"><path d="M9 6l6 6-6 6" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
  const foldBtn =
    domId && hasKids
      ? `<button type="button" class="${p}-fold${collapsed ? '' : ` ${p}-fold-expanded`}" data-toggle-fold="${esc(node.sessionKey)}" data-testid="of-fold-${esc(domId)}" tabindex="-1" aria-hidden="true">${chevron}</button>`
      : `<span class="${p}-fold ${p}-fold-leaf" aria-hidden="true"></span>`;

  const unlockBtn = locked
    ? flags.includes('encrypted') || isSealedBranchPayload(node.sealed)
      ? `<button type="button" class="${p}-unlock" data-decrypt="${esc(domId ?? '')}" data-testid="of-decrypt-${esc(domId ?? '')}">Decrypt</button>`
      : `<button type="button" class="${p}-unlock" data-unlock="${esc(domId ?? '')}" data-testid="of-unlock-${esc(domId ?? '')}">Unlock (MFA)</button>`
    : '';

  // Key-name pill on a sealed anchor: blue while locked, green "🔓 k1" while open.
  const kid = isSealedBranchPayload(node.sealed) ? node.sealed?.kid : undefined;
  const kidChip = kid
    ? `<span class="${p}-chip ${p}-chip-${open ? 'g' : 'k'} ${p}-kid-chip" data-testid="of-kid-${esc(domId ?? '')}">${open ? '🔓 ' : ''}${esc(kid)}</span>`
    : '';

  // 0.4.3 (QA C): an open sealed zone gets one small 🔒 Lock now button and More ▾ (Remove
  // seal…) in its header row. The host wires them (data-seal-lock / data-seal-more).
  const zoneTools = kid && open && domId
    ? `<span class="${p}-zone-tools"><button type="button" class="${p}-zone-tool ${p}-zone-lock" data-seal-lock="${esc(domId)}" data-testid="of-zone-lock-${esc(domId)}" aria-label="Lock now" title="Lock now">🔒</button><button type="button" class="${p}-zone-tool ${p}-zone-more" data-seal-more="${esc(domId)}" data-testid="of-zone-more-${esc(domId)}" aria-haspopup="menu" aria-label="More secure zone actions" title="More">More ▾</button></span>`
    : '';

  // Task SVG lead — ASCII `[ ]`/`[x]` stripped from title at parse time.
  let taskChrome = '';
  if (node.task && domId) {
    const checked =
      node.task === 'done' ? 'true' : node.task === 'pending' ? 'mixed' : 'false';
    const taskLabel =
      node.task === 'done'
        ? 'Mark open'
        : node.task === 'pending'
          ? 'Mark done'
          : node.task === 'moved'
            ? 'Moved. Mark open'
            : 'Mark in progress';
    const svg = iconForTask(node.task);
    if (interactiveTasks) {
      taskChrome = `<button type="button" class="${p}-task ${p}-task-${node.task}" data-toggle-task="${esc(node.sessionKey)}" data-testid="of-task-${esc(domId)}" role="checkbox" aria-checked="${checked}" aria-label="${taskLabel}" tabindex="-1">${svg}</button>`;
    } else {
      taskChrome = `<span class="${p}-task ${p}-task-${node.task}" data-testid="of-task-${esc(domId)}" role="checkbox" aria-checked="${checked}" aria-disabled="true">${svg}</span>`;
    }
  }

  const threadChip =
    node.thread && domId
      ? `<button type="button" class="${p}-thread" data-thread="${esc(node.thread)}" data-thread-node="${esc(domId)}" data-testid="of-thread-${esc(domId)}" tabindex="-1">Thread</button>`
      : '';

  const notePattern = doc.frontmatter?.noteUri || opts.noteUri;

  // Moved `[>N]` / `[>url]`: a pill to where the task is now managed. `[>N]` uses
  // the `<t:N>` URL template (layout block, then host option, then default).
  let movedPill = '';
  if (node.task === 'moved' && node.movedTo) {
    const mid = movedNoteId(node.movedTo);
    if (mid) {
      const href = noteLinkHref(noteUriTemplate('noteUri', doc.frontmatter, { noteUri: opts.noteUri }) ?? undefined, mid);
      const info = opts.movedTaskInfo?.(mid);
      const hover = info ? `${info.title}${info.state ? ` (${info.state})` : ''}` : `Moved to #${mid}`;
      const attrs = `class="${p}-moved-link" data-moved-to="${esc(mid)}" data-note-link="${esc(mid)}" data-note-node="${esc(domId ?? '')}" data-testid="of-moved-${esc(mid)}" title="${esc(hover)}"`;
      movedPill = href
        ? `<a ${attrs} href="${esc(href)}" target="_blank" rel="noopener noreferrer">#${esc(mid)}</a>`
        : `<button type="button" ${attrs} tabindex="-1">#${esc(mid)}</button>`;
    } else {
      const ext = movedExternalHref(node.movedTo);
      const label = esc(node.movedTo);
      movedPill = ext
        ? `<a class="${p}-moved-link ${p}-moved-external" data-moved-to="${esc(node.movedTo)}" href="${esc(ext)}" target="_blank" rel="noopener noreferrer" title="${esc(node.movedTo)}">${label}</a>`
        : `<span class="${p}-moved-link ${p}-moved-external" data-moved-to="${esc(node.movedTo)}">${label}</span>`;
    }
  }
  const progress = taskProgressLabel(node);
  const progressBadge = progress
    ? `<span class="${p}-task-progress" data-testid="of-progress">${esc(progress)}</span>`
    : '';
  const noteChips = (node.noteLinks || [])
    .map((pnid) => {
      const href = noteLinkHref(notePattern, pnid);
      const attrs = `class="${p}-note-link" data-note-link="${esc(pnid)}" data-note-node="${esc(domId ?? '')}" data-testid="of-note-link-${esc(pnid)}"`;
      if (!href) {
        return `<button type="button" ${attrs} tabindex="-1">#${esc(pnid)}</button>`;
      }
      return `<a ${attrs} href="${esc(href)}" target="_blank" rel="noopener noreferrer">#${esc(pnid)}</a>`;
    })
    .join('');

  // `<r:x>` jumps (0.2.34): attachOutlineTree moves focus to the node. One whose
  // id is not in the outline stays, muted and inert.
  const jumpChips = resolveJumps(node)
    .map((id) => {
      const ok = opts.ids.has(id);
      const cls = `${p}-jump${ok ? '' : ` ${p}-link-broken`}`;
      return `<a class="${cls}" href="#id:${esc(id)}" data-hop-id="${esc(id)}" data-testid="of-jump-${esc(id)}"${ok ? '' : ' aria-disabled="true"'}>${esc(jumpChipLabel(doc, id))}</a>`;
    })
    .join('');
  // Plugin tags show as a summary chip; the tag text itself is not in the caption.
  const tagChips = tagSummaries(defaultTagRegistry, node, doc)
    .map((s) => `<span class="${p}-tag-chip ${p}-tag-${esc(s.tag)}" data-tag="${esc(s.tag)}">${esc(s.text)}</span>`)
    .join('');
  const code = showsAsCode(node, inheritedCode);
  const caption = !node.title
    ? ''
    : code
      ? `<code class="${p}-code">${esc(node.title).replace(/\n/g, '<br>')}</code>`
      : captionToHtml(stripLinkTags(node.title), {
          hasNode: (id) => opts.ids.has(id),
          noteHref: (pnid) => noteLinkHref(notePattern, pnid),
          nodeId: domId,
        });

  const body = locked
    ? `<div class="${p}-locked-chrome" aria-hidden="true">•••• locked ••••</div>`
    : '';

  // Keep children in the DOM when collapsed (CSS hides). Focus + a11y stable.
  const kids = hasKids
    ? `<ul class="${p}-children" role="group">${node.children!.map((c) => renderNode(c, doc, opts, bc, code)).join('')}</ul>`
    : '';

  const ariaExpanded = hasKids
    ? ` aria-expanded="${collapsed ? 'false' : 'true'}"`
    : '';

  return `<li role="treeitem" class="${p}-node${collapsed ? ` ${p}-collapsed` : ''}${locked ? ` ${p}-locked` : ''}${open ? ` ${p}-region-open` : ''}${node.regionRoot ? ` ${p}-region ${p}-region-${node.regionRoot}` : ''}${node.task ? ` ${p}-has-task` : ''}${node.task === 'moved' ? ` ${p}-task-moved-row` : ''}${node.cloud ? ` ${p}-cloud` : ''}${cloudColour ? ` ${p}-cloud-${cloudColour}` : ''}${colour ? ` ${p}-colour ${p}-colour-${colour}${fill ? ` ${p}-colour-fill` : ''}` : ''}" tabindex="-1" aria-level="${ariaLevel}"${ariaExpanded} ${dataAttrs}>
  <div class="${p}-row">${foldBtn}${taskChrome}${icon}${node.icon ? nodeIconHtml(node.icon, p) : ''}<span class="${p}-title">${caption}${colour ? `<span class="${p}-sr">, ${colour}</span>` : ''}</span>${movedPill}${progressBadge}${threadChip}${noteChips}${jumpChips}${tagChips}${kidChip}${zoneTools}${unlockBtn}</div>
  ${body}${kids}
</li>`;
}

function collectIds(nodes: OutlineNode[], out = new Set<string>()): Set<string> {
  for (const n of nodes) {
    if (n.writtenId) out.add(n.writtenId);
    if (n.children?.length) collectIds(n.children, out);
  }
  return out;
}

/**
 * Semantic HTML string for an outline doc. Wire via attachOutlineTree /
 * toggleFold / host onUnlock/onDecrypt — this function only emits markup.
 * Sealed ciphertext stays in the JS model; DOM gets `data-kid` / `data-sealed` only.
 * Leading `[ ]`/`[x]` become SVG task chrome (ASCII stripped from title at parse).
 */
export function toHtml(doc: OutlineFoldDoc, options: ToHtmlOptions = {}): string {
  const opts = {
    classPrefix: options.classPrefix ?? 'of',
    lockedChrome: options.lockedChrome ?? true,
    callbacks: options.callbacks,
    ariaLabel: options.ariaLabel,
    interactiveTasks: options.interactiveTasks,
    noteUri: options.noteUri,
    movedTaskInfo: options.movedTaskInfo,
    ids: new Set([...collectIds(doc.nodes), ...pinAnchors(doc).keys()]),
  };
  const p = opts.classPrefix;
  const label = esc(opts.ariaLabel ?? 'Outline');
  const items = doc.nodes.map((n) => renderNode(n, doc, opts)).join('');
  return `<ul role="tree" aria-label="${label}" class="${p}-outline" data-testid="of-tree">${items}</ul>`;
}
