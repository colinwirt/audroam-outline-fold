/**
 * An invented prototype board marked like a stripboard: 8 columns (A to H) by 4 rows.
 * Column A holds the four ground pins by address, rst sits in the far corner, and
 * the other pins fill the free cells in reading order. Each net joins every pin it
 * lists, and 5v and 3v3 are separate nets.
 */
export const STRIPBOARD_COMPONENTS = [
  '- Stripboard bench <circuit:sbn> <id:sbn>',
  '  - Prototype board <p:gnd1@A1,gnd2@A2,gnd3@A3,gnd4@A4,v5,v33,sda,scl,tx,rx,d1,d2,rst@H4> <id:sb>',
  '  - USB serial adapter <p:5v@n,tx@e,rx@e,gnd@s> <id:usb>',
  '  - Sensor board <p:vcc@w,sda@e,scl@e,gnd@s> <id:sens>',
  '',
  '--- data ---',
  'sb/grid: 8x4',
  '---',
  '',
].join('\n');

/** Where the board's pins land: pin name to cell address. */
export const STRIPBOARD_CELLS: Record<string, string> = {
  gnd1: 'A1', v5: 'B1', v33: 'C1', sda: 'D1', scl: 'E1', tx: 'F1', rx: 'G1', d1: 'H1',
  gnd2: 'A2', d2: 'B2',
  gnd3: 'A3',
  gnd4: 'A4', rst: 'H4',
};

export interface StripNet {
  name: string;
  colour: string;
  pins: string[];
}

export const STRIPBOARD_NETS: StripNet[] = [
  { name: 'gnd', colour: 'black', pins: ['usb.gnd', 'sens.gnd', 'sb.gnd1', 'sb.gnd2', 'sb.gnd3', 'sb.gnd4'] },
  { name: '5v', colour: 'orange', pins: ['usb.5v', 'sb.v5'] },
  { name: '3v3', colour: 'red', pins: ['sens.vcc', 'sb.v33'] },
  { name: 'sda', colour: 'green', pins: ['sens.sda', 'sb.sda'] },
  { name: 'scl', colour: 'yellow', pins: ['sens.scl', 'sb.scl'] },
  { name: 'usb_tx', colour: 'blue', pins: ['usb.tx', 'sb.rx'] },
  { name: 'usb_rx', colour: 'green', pins: ['usb.rx', 'sb.tx'] },
];

export function stripboardNote(): string {
  const lines = STRIPBOARD_NETS.flatMap((n) => ['net.' + n.name + '/colour: ' + n.colour, 'net.' + n.name + '/pins: ' + n.pins.join(' ')]);
  return STRIPBOARD_COMPONENTS.replace('sb/grid: 8x4\n---', 'sb/grid: 8x4\n' + lines.join('\n') + '\n---');
}

/**
 * A small board for the cases that go wrong: two pins on one cell, an address past the
 * last column, an address past the last row, and a range that wraps onto the next row.
 */
export const ADDRESS_FAULTS_NOTE = [
  '- Fault board <circuit:fb>',
  '  - Clash <p:a@B2,b@B2,c,d@A1> <id:clash>',
  '  - Outside <p:e@E1,f@A9,g@C3,h> <id:out>',
  '  - Rail <p:s1..6@C1,t> <id:rail>',
  '',
  '--- data ---',
  'clash/grid: 3x3',
  'out/grid: 3x3',
  'rail/grid: 4x3',
  '---',
  '',
].join('\n');
