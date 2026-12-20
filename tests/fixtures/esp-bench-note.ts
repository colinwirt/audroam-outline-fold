
/**
 * An invented ESP8266 programming bench: a 5V bus, a regulator, a 3.3V bus, a USB-serial
 * adapter, an ESP-01 module, a logic level converter and a pull-up resistor pack.
 * Nets join every listed pin, so each net here is one electrical node.
 */
export const ESP_BENCH_COMPONENTS = [
  '- ESP bench <circuit:eb> <id:eb>',
  '  - 5V bus <p:passthrough=p1..4,5V=v1..4,gnd=gnd1..4> <id:b5>',
  '  - AMS1117 <p:v_in@w,gnd_in@w,v_out@e,gnd_out@e> <id:reg>',
  '  - 3.3V bus <p:passthrough=p1..4,3V3=v1..4,gnd=gnd1..4> <id:b33>',
  '  - FTDI232 <p:rx,tx,gnd> <id:ftdi>',
  '  - ESP8266-01 <p:gnd,gpio2,gpio0,rx,tx,ch_pd,rst,vcc> <id:esp>',
  '  - Level converter <p:hv@w,hv1..4@w,gnd_h@w,lv@e,lv1..4@e,gnd_l@e> <id:lvl>',
  '  - Pull-ups 10k <p:r1a@n,r1b@s,r2a@n,r2b@s> <id:pu>',
  '',
  '--- data ---',
  'esp/grid: 4x2',
  '---',
  '',
].join('\n');

export interface BenchNet {
  name: string;
  colour: string;
  pins: string[];
}

/** The wiring the dogfood session builds, in the order it is made. */
export const ESP_BENCH_NETS: BenchNet[] = [
  { name: '5v', colour: 'orange', pins: ['b5.v1', 'b5.v2', 'reg.v_in', 'lvl.hv'] },
  { name: '3v3', colour: 'red', pins: ['reg.v_out', 'b33.v1', 'b33.v2', 'b33.v3', 'esp.vcc', 'lvl.lv', 'pu.r1a', 'pu.r2a'] },
  { name: 'gnd', colour: 'black', pins: ['b5.gnd1', 'reg.gnd_in', 'reg.gnd_out', 'b33.gnd1', 'ftdi.gnd', 'esp.gnd', 'lvl.gnd_h', 'lvl.gnd_l'] },
  { name: 'ftdi_tx', colour: 'green', pins: ['ftdi.tx', 'lvl.hv1'] },
  { name: 'esp_rx', colour: 'green', pins: ['lvl.lv1', 'esp.rx'] },
  { name: 'esp_tx', colour: 'yellow', pins: ['esp.tx', 'lvl.lv2'] },
  { name: 'ftdi_rx', colour: 'yellow', pins: ['lvl.hv2', 'ftdi.rx'] },
  { name: 'en', colour: 'blue', pins: ['pu.r1b', 'esp.ch_pd'] },
  { name: 'rst', colour: 'blue', pins: ['pu.r2b', 'esp.rst'] },
];

/** The finished note: the components plus every net in the data block. */
export function espBenchNote(): string {
  const lines = ESP_BENCH_NETS.flatMap((n) => ['net.' + n.name + '/colour: ' + n.colour, 'net.' + n.name + '/pins: ' + n.pins.join(' ')]);
  return ESP_BENCH_COMPONENTS.replace('esp/grid: 4x2\n---', 'esp/grid: 4x2\n' + lines.join('\n') + '\n---');
}
