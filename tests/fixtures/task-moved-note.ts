/** Invented note for the moved `[>]` task state. */
export function taskMovedNote(frontmatter = false): string {
  const body = [
    '- Garden plan',
    '  - [ ] Order seedlings',
    '  - [x] Clear the beds',
    '  - [-] Mend the fence',
    '  - [x] Sharpen tools',
    '  - [>] Buy compost',
    '  - [>40944] Lay the path',
    '  - [ ] Water the herbs',
    '- Shed list',
    '  - [x] Sweep floor',
    '  - [ ] Hang hooks',
    '',
  ].join('\n');
  return frontmatter ? `---\ntitle: Garden\n---\n${body}` : body;
}
