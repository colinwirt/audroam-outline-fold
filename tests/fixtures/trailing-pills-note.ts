/**
 * An invented note for the trailing-block tests: a short outline and one trailing block of
 * each kind. The ciphertext, keyring bytes and nets are generated from a fixed seed; none of
 * it is a real seal or a real note.
 */

function rng(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const B64 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';

/** Wrapped base64 lines of invented bytes. */
export function fakeBase64Lines(lines: number, width: number, seed: number): string[] {
  const next = rng(seed);
  const out: string[] = [];
  for (let i = 0; i < lines; i++) {
    let line = '';
    for (let j = 0; j < width; j++) line += B64[Math.floor(next() * 64)];
    out.push(line);
  }
  return out;
}

export interface TrailingPillsNote {
  /** The whole note. */
  text: string;
  /** The outline part, with no trailing block. */
  outline: string;
  /** Header name of each trailing block, in order. */
  names: string[];
  /** Each trailing block exactly as written, header to closing `---`. */
  blocks: string[];
  /** Everything from the first trailing block to the end. */
  trailer: string;
}

export function trailingPillsNote(ctLines = 400): TrailingPillsNote {
  const outline = [
    '- Bench rig <circuit:rig> <id:rig>',
    '  - Supply <p:v_out@e,gnd@e> <id:sup>',
    '  - Regulator <p:v_in@w,gnd_in@w,v_out@e,gnd_out@e> <a:reg>',
    '  - Logger notes <enc:k1> <id:vault>',
    '  - 3.3V Load <p:vcc@w,gnd@w> <id:ld1>',
    '  - Meter <p:v@w,gnd@w> <id:mtr>',
    '  - Spare parts',
  ].join('\n');
  const ct = fakeBase64Lines(ctLines, 64, 7);
  const kdf = fakeBase64Lines(2, 60, 11);
  const wrap = fakeBase64Lines(2, 60, 13);
  const blocks = [
    ['payloads', [
      '--- payloads ---',
      'vault:',
      '  kid: k1',
      '  alg: of-seal-v3',
      '  ct: -----BEGIN OUTLINE-FOLD SEAL-----',
      ...ct.map((l) => '    ' + l),
      '    -----END OUTLINE-FOLD SEAL-----',
      '---',
    ]],
    ['keyring', [
      '--- keyring ---',
      'k1:',
      '  kdf: ' + kdf[0],
      '    ' + kdf[1],
      '  wrap: ' + wrap[0],
      '    ' + wrap[1],
      '---',
    ]],
    ['layout', [
      '--- layout ---',
      'fontSize: 16',
      'sup:',
      '  w: 240',
      'reg:',
      '  w: 280',
      '---',
    ]],
    ['data', [
      '--- data ---',
      'net.5v/colour: orange',
      'net.5v/pins: sup.v_out reg.v_in',
      'net.3v3/colour: red',
      'net.3v3/pins: reg.v_out ld1.vcc',
      'net.gnd/colour: black',
      'net.gnd/pins: sup.gnd reg.gnd_in reg.gnd_out ld1.gnd',
      '---',
    ]],
  ] as const;
  const texts = blocks.map(([, lines]) => lines.join('\n'));
  const trailer = texts.join('\n\n');
  return {
    text: outline + '\n\n' + trailer + '\n',
    outline,
    names: blocks.map(([n]) => n),
    blocks: texts,
    trailer,
  };
}
