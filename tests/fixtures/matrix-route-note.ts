/**
 * An invented key-matrix scanner: a 4x3 matrix of row, column and spare pins and a scanner
 * with its pins on the west and east edges. Each net joins one matrix pin to one scanner
 * pin, and its route says which way the wire leaves both ends.
 */
export const MATRIX_NOTE = [
  '- Matrix bench <circuit:mb> <id:mb>',
  '  - Key matrix <p:r1..4,c1..4,s1..4> <id:km>',
  '  - Scanner <p:o1..4@e,i1..4@w> <id:sc>',
  '',
  '--- data ---',
  'km/grid: 4x3',
  'net.row1/colour: green',
  'net.row1/pins: km.r1 sc.o1',
  'net.col2/colour: orange',
  'net.col2/pins: km.c2 sc.i1',
  'net.col2/route: top',
  'net.col3/colour: blue',
  'net.col3/pins: km.c3 sc.o2',
  'net.col3/route: bottom',
  'net.col4/colour: yellow',
  'net.col4/pins: km.c4 sc.i2',
  'net.col4/route: top',
  'net.spare4/colour: purple',
  'net.spare4/pins: km.s4 sc.o3',
  'net.spare4/route: top',
  'net.spare1/colour: red',
  'net.spare1/pins: km.s1 sc.i3',
  'net.spare1/route: bottom',
  'net.col1/colour: brown',
  'net.col1/pins: km.c1 sc.o4',
  'net.col1/route: bottom',
  '---',
  '',
].join('\n');

export interface MatrixNet {
  name: string;
  route: 'top' | 'bottom' | 'auto';
  /** The matrix pin and the scanner pin the net joins. */
  pins: [string, string];
  /** The end that faces the column gap and leaves sideways because the other end goes round its own pill. */
  sideways?: 'matrix' | 'scanner';
}

export const MATRIX_NETS: MatrixNet[] = [
  { name: 'row1', route: 'auto', pins: ['km.r1', 'sc.o1'] },
  { name: 'col2', route: 'top', pins: ['km.c2', 'sc.i1'] },
  { name: 'col3', route: 'bottom', pins: ['km.c3', 'sc.o2'], sideways: 'scanner' },
  { name: 'col4', route: 'top', pins: ['km.c4', 'sc.i2'], sideways: 'matrix' },
  { name: 'spare4', route: 'top', pins: ['km.s4', 'sc.o3'] },
  { name: 'spare1', route: 'bottom', pins: ['km.s1', 'sc.i3'] },
  { name: 'col1', route: 'bottom', pins: ['km.c1', 'sc.o4'], sideways: 'scanner' },
];

/** The same note with every route line removed. */
export const MATRIX_NOTE_AUTO = MATRIX_NOTE.split('\n').filter((l) => !l.includes('/route:')).join('\n');
