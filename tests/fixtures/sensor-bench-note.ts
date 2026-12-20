/**
 * An invented sensor bench: a regulator, a 2x7 level shifter below it with its high side
 * on the left and its low side on the right, and a Wi-Fi module beside the regulator with
 * pins along its top row, its left column and its right column. Power and serial nets drop
 * into the module's top row from above. Net sda joins the shifter's bottom low-side pin to
 * a pin on the module's far column, so it has to pass the module above or below.
 */
const SHIFTER = ['hvx@A1', 'hv4@A2', 'hv3@A3', 'hgnd@A4', 'hv@A5', 'hv2@A6', 'hv1@A7', 'lvx@B1', 'lv4@B2', 'lv3@B3', 'lgnd@B4', 'lv@B5', 'lv2@B6', 'lv1@B7'];
const MODULE = ['v33@A1', 'rx@B1', 'tx@C1', 'gnd@D1', 'io0@A2', 'io2@A3', 'd2@A4', 'io5@A5', 'gnd2@A6', 'gnd3@A7', 'io4@D2', 'v33b@D3', 'v33c@D4'];

export interface BenchNet {
  name: string;
  colour: string;
  pins: string[];
}

export const SENSOR_NETS: BenchNet[] = [
  { name: '5v', colour: 'red', pins: ['reg.vin', 'ls.hv'] },
  { name: '3v3', colour: 'orange', pins: ['reg.vout', 'ls.lv', 'wm.v33'] },
  { name: 'gnd', colour: 'black', pins: ['reg.gnd', 'ls.lgnd', 'wm.gnd'] },
  { name: 'rx', colour: 'green', pins: ['ls.lv3', 'wm.rx'] },
  { name: 'tx', colour: 'yellow', pins: ['ls.lv4', 'wm.tx'] },
  { name: 'io5', colour: 'yellow', pins: ['ls.lv2', 'wm.io5'] },
  { name: 'sda', colour: 'green', pins: ['ls.lv1', 'wm.io4'] },
];

/** A blue interrupt line from the shifter's top low-side pin that climbs the same gap as sda. */
export const CLIMB_NET: BenchNet = { name: 'int', colour: 'blue', pins: ['ls.lvx', 'wm.io2'] };

export interface BenchOptions {
  /** Add the interrupt line that climbs the gap beside sda. */
  climb?: boolean;
  /** Extra data lines, such as exit hints. */
  extra?: string[];
}

/** The nets the bench is drawn with for these options. */
export function sensorNets(o: BenchOptions = {}): BenchNet[] {
  return o.climb ? [...SENSOR_NETS, CLIMB_NET] : SENSOR_NETS;
}

/** The bench with sda routed as given, or with no route line for 'auto'. */
export function sensorBenchNote(route: 'top' | 'bottom' | 'auto' = 'bottom', o: BenchOptions = {}): string {
  return [
    '- Sensor bench <circuit:sb> <id:sb>',
    '  - AMS1117 <p:vin@w,gnd@s,vout@e> <id:reg>',
    '    - Wi-Fi module <p:' + MODULE.join(',') + '> <id:wm>',
    '  - Level shifter <p:' + SHIFTER.join(',') + '> <id:ls>',
    '',
    '--- data ---',
    'ls/grid: 2x7',
    'wm/grid: 4x7',
    ...sensorNets(o).flatMap((n) => ['net.' + n.name + '/colour: ' + n.colour, 'net.' + n.name + '/pins: ' + n.pins.join(' ')]),
    ...(route === 'auto' ? [] : ['net.sda/route: ' + route]),
    ...(o.extra ?? []),
    '---',
    '',
  ].join('\n');
}
