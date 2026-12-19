import { describe, expect, it } from 'vitest';
import { parse, serialize, toHtml, taskProgress, taskProgressLabel, parseLeadingTask, nextTaskState, toggleTask } from '../src/index.js';
import { taskMarkAt } from '../src/task.js';
import { zoneTaskMarks } from '../src/editor/index.js';
import { mapNodeClassNames } from '../src/mapView.js';
import { taskMovedNote } from './fixtures/task-moved-note.js';

const one = (line: string) => parse(`- ${line} <id:a>\n`).nodes[0]!;

describe('[>] moved task state', () => {
  it('parses a bare [>] as moved with no target', () => {
    const n = one('[>] Buy compost');
    expect(n.task).toBe('moved');
    expect(n.movedTo).toBeUndefined();
    expect(n.title).toBe('Buy compost');
  });

  it('parses [>N] as a note id, not matched to a node id', () => {
    const doc = parse('- [>40944] Lay the path <id:a>\n- Other <id:40944>\n');
    expect(doc.nodes[0]!.task).toBe('moved');
    expect(doc.nodes[0]!.movedTo).toBe('40944');
    const html = toHtml(doc);
    expect(html).toContain('data-moved-to="40944"');
    expect(html).not.toContain('data-hop-id="40944"');
  });

  it('turns an Audroam note URL into [>N] on save and keeps other URLs as typed', () => {
    const url = '- [>https://b.audroam.com/view/pnid/40944] Lay the path <id:a>\n';
    expect(parse(url).nodes[0]!.movedTo).toBe('40944');
    expect(serialize(parse(url))).toContain('- [>40944] Lay the path');
    const ext = '- [>https://example.com/t/9] Read the guide <id:a>\n';
    expect(parse(ext).nodes[0]!.movedTo).toBe('https://example.com/t/9');
    expect(serialize(parse(ext))).toContain('- [>https://example.com/t/9] Read the guide');
  });

  it('round-trips [>], [>N] and a non-Audroam URL unchanged', () => {
    const once = serialize(parse(taskMovedNote()));
    expect(once).toContain('- [>] Buy compost');
    expect(once).toContain('- [>40944] Lay the path');
    expect(serialize(parse(once))).toBe(once);
    const ext = serialize(parse('- [>https://example.com/t/9] Read the guide\n'));
    expect(serialize(parse(ext))).toBe(ext);
  });

  it('keeps [ ], [], [-], [x] and [X] as before', () => {
    expect(parseLeadingTask('[] a')?.state).toBe('open');
    expect(parseLeadingTask('[X] a')?.state).toBe('done');
    expect(parseLeadingTask('[-] a')?.state).toBe('pending');
    const out = serialize(parse('- [] a\n- [X] b\n- [-] c\n- [ ] d\n'));
    expect(out).toContain('- [ ] a');
    expect(out).toContain('- [x] b');
    expect(out).toContain('- [-] c');
    expect(out).toContain('- [ ] d');
    expect(parse('- [>]no space\n').nodes[0]!.task).toBeUndefined();
  });

  it('counts [x] and [>] as closed, [-] as pending, and reports moved separately', () => {
    const doc = parse(taskMovedNote());
    expect(taskProgress(doc.nodes)).toEqual({ total: 9, open: 3, pending: 1, done: 3, moved: 2, closed: 5 });
    expect(taskProgressLabel(doc.nodes[0]!)).toBe('4/7 · 2 moved');
    expect(taskProgressLabel(doc.nodes[1]!)).toBe('1/2');
    expect(taskProgressLabel(doc.nodes[0]!.children![0]!)).toBe('');
  });

  it('a click on a moved task reopens it and drops the target', () => {
    expect(nextTaskState('moved')).toBe('open');
    const doc = parse('- [>40944] Lay the path <id:a>\n', { sessionIds: true });
    const key = doc.nodes[0]!.sessionKey!;
    const r = toggleTask(doc, key)!;
    expect(r.to).toBe('open');
    expect(serialize(r.doc)).toContain('- [ ] Lay the path');
  });

  it('Outline: muted row, arrow glyph, moved pill and progress badge', () => {
    const html = toHtml(parse(taskMovedNote()), { noteUri: '/notes/{id}' });
    expect(html.match(/of-task-moved-row/g)?.length).toBe(2);
    expect(html).toContain('aria-label="task moved"');
    expect(html).toContain('href="/notes/40944"');
    expect(html).toContain('title="Moved to #40944"');
    expect(html).toContain('>4/7 · 2 moved<');
    expect(html).toContain('>1/2<');
    const hover = toHtml(parse('- [>5] a\n'), { movedTaskInfo: (id) => (id === '5' ? { title: 'Shed list', state: 'open' } : null) });
    expect(hover).toContain('title="Shed list (open)"');
    const ext = toHtml(parse('- [>https://example.com/t/9] a\n'));
    expect(ext).toContain('of-moved-external');
    expect(ext).toContain('href="https://example.com/t/9"');
    const movedBox = /<button[^>]*of-task-moved[^>]*>/.exec(html)?.[0] ?? '';
    expect(movedBox).toContain('aria-checked="false"');
  });

  it('Outline: the [>N] pill follows the <t:N> template order', () => {
    const layout = parse('---\nlayout:\n  noteUri: https://x.test/n/{id}\n---\n- [>5] a\n');
    expect(toHtml(layout, { noteUri: '/cfg/{id}' })).toContain('href="https://x.test/n/5"');
    expect(toHtml(parse('- [>5] a\n'), { noteUri: '/cfg/{id}' })).toContain('href="/cfg/5"');
    expect(toHtml(parse('- [>5] a\n'))).toMatch(/<button[^>]*data-moved-to="5"/);
  });

  it('Text: [>], [>N] and [>url] are recognised as moved marks', () => {
    expect(taskMarkAt('  - [>] Buy compost')?.state).toBe('moved');
    expect(taskMarkAt('- [>40944] Lay the path')?.state).toBe('moved');
    expect(zoneTaskMarks('- [>] Buy compost')).toEqual({ from: 2, to: 5, glyph: '\u2197' });
    expect(zoneTaskMarks('- [>40944] Lay the path')?.glyph).toBe('\u2197 40944');
    expect(zoneTaskMarks('- [x] done')?.glyph).toBe('\u2611');
    expect(taskMarkAt('- [?] a')).toBeNull();
  });

  it('Map: moved nodes carry the task-moved class', () => {
    expect(mapNodeClassNames({ task: 'moved' })).toContain('task-moved');
    expect(mapNodeClassNames({ task: 'moved' })).not.toContain('task-open');
    expect(mapNodeClassNames({ task: 'open' })).toContain('task-open');
  });
});
