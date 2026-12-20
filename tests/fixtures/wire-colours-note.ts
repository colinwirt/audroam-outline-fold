/**
 * An invented bench note with one net per wire colour, plus pins on no net.
 * Supply nets join a supply output to the inputs it feeds, grounds join grounds,
 * and each signal net joins one output to the input that reads it.
 */
export function wireColoursNote(): string {
  return [
    '- Colour bench <circuit:cb> <id:cb>',
    '  - Supply <p:5v@e,3v3@e,gnd@e> <id:psu>',
    '  - Controller <p:5v@w,3v3@w,gnd@w,sig_a@e,sig_b@e,sig_c@e,sig_d@e,sig_e@e,sig_f@e,spare@s> <id:ctl>',
    '  - Sensor A <p:vcc@w,gnd@w,out@e> <id:sa>',
    '  - Sensor B <p:vcc@w,gnd@w,out@e> <id:sb>',
    '  - Lamp <p:in@w,gnd@w> <id:lmp>',
    '  - Buzzer <p:in@w,gnd@w> <id:bz>',
    '  - Relay <p:in@w,gnd@w> <id:rly>',
    '  - Fan <p:in@w,gnd@w> <id:fan>',
    '',
    '--- layout ---',
    'fontSize: 16',
    '---',
    '',
    '--- data ---',
    'net.5v/colour: orange',
    'net.5v/pins: psu.5v ctl.5v',
    'net.3v3/colour: red',
    'net.3v3/pins: psu.3v3 ctl.3v3 sa.vcc sb.vcc',
    'net.gnd/colour: black',
    'net.gnd/pins: psu.gnd ctl.gnd sa.gnd sb.gnd lmp.gnd bz.gnd rly.gnd fan.gnd',
    'net.a/colour: green',
    'net.a/pins: sa.out ctl.sig_a',
    'net.b/colour: yellow',
    'net.b/pins: sb.out ctl.sig_b',
    'net.c/colour: blue',
    'net.c/pins: ctl.sig_c lmp.in',
    'net.d/colour: white',
    'net.d/pins: ctl.sig_d bz.in',
    'net.e/colour: purple',
    'net.e/pins: ctl.sig_e rly.in',
    'net.f/colour: brown',
    'net.f/pins: ctl.sig_f fan.in',
    '---',
    '',
  ].join('\n');
}
