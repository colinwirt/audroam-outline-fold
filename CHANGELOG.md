# Changelog

## 0.7.53

- Plain `-` items in edge/face pinout layout render as blank NC squares, alongside explicit `-@n`, `-@e`, `-@s`, `-@w` and corner marks. They remain outside pin anchors and wire targets.

## 0.7.49

- Fix wire self-loops on laned edge leads and plain spans, route opposite-side edge pins cleanly outside their pin cell and pill without obscuring pin text, support `-@e` empty edge marks, and add wire self-loop and cell-clearance tests.

## 0.7.48 — 2026-12-19

Moved tasks: `[>]`, `[>N]` and `[>url]` parse and round-trip (Audroam note URLs normalise to `[>N]`; external URLs stay as typed). Moved rows render muted with an arrow glyph and a pill to the managing task (`noteUri` template) or external link. `taskProgress` and `taskProgressLabel` count done and moved tasks as closed with a separate moved count, shown on parent rows in Outline, Text and Map.

## 0.7.47 — 2026-12-19

Wires that share a gap and change row elbow together at the board they leave, a lane apart. The long run stays parallel. When two pins would share a height, the runs stay a lane apart.

## 0.7.46 — 2026-12-18

A wired column opens only for the lanes and the halo in that gap. A quiet column keeps the plain step when another column is busy. Two outlets that turn back around their own cells stay a lane apart.

A clear row is crossed in the open gap. The pin card stays closed while a pin is being added, and it does not offer a landing or a bus. "In use" is reported only when another wire already uses that same place.

## 0.7.45 — 2026-12-17

Each pad is three landing spots: top, pad, and bottom. A hover names the place and the wire already there. While adding a pin, the bar's ^ − v chooses the landing, and a bus starts on the pad. A tap on the cell uses that choice. Wires already on the net stay where they are.

## 0.7.44 — 2026-12-17

A plain chain keeps the ordinary column gap on a map that also has boards. A circuit draws no outline of its own. A cloud on the parent is the boundary, and only when that parent has one. A finger fold stays folded when the phone's follow-up click arrives after a long layout.

## 0.7.43 — 2026-12-17

A circuit canvas follows its boards. The gap between two boards is filled only where they face each other, so the space under a shorter board stays clear.

## 0.7.42 — 2026-12-17

Pin boards under one plain parent share a circuit canvas. A sibling branch with its own boards gets another canvas. The notes between those branches stay outside both.

## 0.7.41 — 2026-12-17

A branch with no boards keeps its full height on a map that also has boards. The column beside one sibling starts under that sibling.

Folding or unfolding a branch with no boards updates the pills that appear, disappear, or move. Boards and their wires stay where they are when every board shifts by the same amount. Folding a board, or a branch that contains a board, still redraws the map.

## 0.7.40 — 2026-12-17

Auto across one open gap is one line when the pins are within a lane of each other, or one square step in that gap when they are not. The step stays between the two boards.

A contact that faces away from its partner turns around that pin's own cell. It stays on that board.

A top-row grid pin runs in the channel under the caption and drops straight down onto the pad. An outer grid pin stands a lane off the board.

A wire whose pins face each other stays on their row when the space between the boards is clear. Another column that sits off that row does not lift the wire onto the pins above it.

## 0.7.39 — 2026-12-17

Auto between two pins that face each other is a straight line, or one square step in the gap when the pins sit at different heights. A step shorter than one lane stays square.

Up or down on an east or west pin that already faces its partner drops one lane at that pin and meets in the same gap.

## 0.7.38 — 2026-12-17

A grid hole has three places a connection can land: `^` the top of the pin header, `−` the PCB or matrix pad, and `v` the bottom of the pin header. A wire records that place on `net.<name>/face`. The pad is its own place, so a power bus can link the pads while a wire still uses either end of the pin. On a touch screen the three places open as buttons. A mouse click on the mark chooses it directly.

Pin boards sit on one circuit canvas. The board keeps its caption and its id. It does not draw a node outline or a fold handle. Outline curves are not drawn between two pin boards. A plain note beside the canvas keeps its outline and its fold handle.

Setting Left or Right on one pin sends that pin around its board on the named side. The pins beside it keep the outlets they had. A wire lane under a board does not slide the board next to it.

## 0.7.37 — 2026-12-16

A double-click zooms toward that point. The second click still counts when it comes at a normal pace, including while it is held down. On a touch screen the second click is kept. A click that follows a finger is still ignored.

A left click while picking a wire adds that pin. On a touch screen the same press adds the pin, and it does not stop at focusing the board. A mouse on that screen stays a mouse click.

## 0.7.36 — 2026-12-16

Pin boards in a circuit sit where the outline puts them. A child is to the right of its parent, and siblings share a column. That layout is there before any wire is written. A loom does not move a board. The wires are drawn on that layout.

## 0.7.35 — 2026-12-16

Follow in text and Show on map land on the circuit board that owns a pin, a wire, or a net. A pin click focuses that board and does not move the camera. Show on map pans to the board and keeps the zoom. A hop to a pin anchor or a net is a live jump.

## 0.7.34 — 2026-12-16

A note with no pin boards packs as a tidy tree again. The parent centres on the whole child stack, and a branch keeps its own height. The columns stay on the ordinary gap.

A circuit of pin boards sits in one region. The boards are placed by the side each wire leaves, and the outline order breaks a tie. The tidy tree places that region as one block. A title with no pins stays a title, so it does not sit in the wire gutter. Folding hides the region.

## 0.7.33 — 2026-12-16

An east pin whose other end is to its left leaves that way. The wires take their own lanes instead of stacking on the far side of the board.

A grid pin leaves toward the other pin, including one in the top row. It does not loop over the board.

Pins along the top of a module each leave on their own lane.

A pin on the right or left leaves on that side and crosses clear of the pin labels. A run that a wide board would cover stays outside that board.

A wire that is already clear of a board does not push that board by the distance between them.

A row of boards sits under the row above it. A deep branch off to the right does not leave a gap between those rows.

A parent's stack is the height of its own children. A board further along the row does not make that stack taller. A title that only crosses into that later column does not hold the next row down.

## 0.7.32 — 2026-12-16

A wire that skips a column leaves clearance only on the board next to it. Boards further down that column keep their ordinary gap.

A bus draws as a link between neighbouring pins, so each pin keeps its name.

A through-hole is both faces of the pin. Which end a wire uses is on that wire (`net.<name>/face: owner.pin bottom`). The pin keeps its name.

A pin under a caption leaves beside the pill before the wire crosses the title.

## 0.7.30 — 2026-12-15

Auto routing takes the nearest clear gap between two columns. It no longer climbs over the highest board in the span, or drops under the lowest, when the pins already have a gap at their own height. A pin whose other end is to its right does not leave to the left.

Set as bus picks the pins of the net. It no longer writes a guessed row. Grid pins of one net on one board draw as those cells, so an L stays an L.

## 0.7.29 — 2026-12-15

Boards are packed with room for the wires on their sides. A wire lane, and its label, no longer runs through the board next to it. The gap between columns follows the wires in that gap.

The net bar keeps colour and Edit data as one icon each. Colour opens a popup, or a drawer along the bottom of a narrow screen.

A wire label sits on its wire, so it moves when the wire moves. Panning the map leaves the selected wire selected.

A grid pin is as wide as its name. The colour name is a second line while that wire is selected, or always, or never, from the Wires list, and each pin can override it. Right-click a pin for its wire, the side it leaves, a through-hole with a top or bottom outlet, and whether the wire is a bus.

## 0.7.28 — 2026-12-15

A wire that goes around a pill uses the same lanes as the wires already on that side, so it no longer sits on the outlet beside it.

## 0.7.27 — 2026-12-15

Parallel wire lanes are 16px apart. A second wire that would share a cell gap leaves the grid beside that board instead of stacking on the first.

## 0.7.26 — 2026-12-15

Each pin chip on the net bar has a leave-side menu: Auto, Left, Right, Up, Down. It writes `net.<name>/exit`. Auto removes that pin from the line.

## 0.7.25 — 2026-12-14

The Text editor handle exposes `openBlock(name)` for direct opening of trailing block pills.

`focusBlock(name)` opens that pill and puts the caret on it. `revealKey(key)` selects the first editor line stored under that key. A net field line's key is `net.<name>`. The wires-bar Edit data button calls those two.

A pin box with a warning draws an amber mark. The mark's tooltip lists the pinout warnings and the wire warnings that name that part or one of its nets.

A wire sent down the left of the first column runs 75px clear of that board. A label that would sit on another wire shifts beside its own wire. Column-skipping wires that overlap take separate lanes, and the longer span stays outside the shorter one.

## 0.7.24 — 2026-12-14

Data-only trailing blocks now create a Data pill in the Text editor. The net bar `Edit data` action opens the Text pane, opens the Data pill, and reveals the selected net's data lines.

## 0.7.23 — 2026-12-14

Bus nets and cell faces: a net can claim a strip of grid cells, `_` can name a cell's underside face, and through-cells can be marked.

Pinout and cell faces

- A cell address may now carry `_` to name the underside face (`A2_`). The address parser keeps that face and `addressPinoutLine` preserves it when it rewrites addressed pin lists.
- A grid pin that came from an underside cell carries that face in its placed metadata and its Map DOM attributes.
- `owner.A2/through: yes` is read from the data block for grid parts. Through-cells are exposed on the pin box model and draw as an overlay on the Map. Values other than `yes`, or non-cell keys, report warnings.

Bus nets

- `net.<name>/bus: owner.A1..H1` (or a column run such as `A1..A4`) is parsed and exposed by `readBuses`.
- Bus ranges expand into pin anchors by grid cell membership, so any pin in a claimed cell joins that net.
- The Map draws a thick bus band across the claimed cells in the net colour.
- Bus syntax errors report `bad-bus-range`.

Wiring and warnings

- A net that names any `_` face token is marked as underside and draws dashed (`stroke-dasharray="7 5"`).
- A cell-face token such as `owner.A2_` is resolved to the matching pin anchor in that cell/face when possible.
- If two nets claim the same cell face and that cell is not marked `through: yes`, diagnostics include `face-net-conflict`.

## 0.7.22 — 2026-12-14

Strict routes pass the parts in their way by the nearest gap, wires in a gap are ordered so they cross less, and a pin can be told which side to leave by.

Wires

- `net.<name>/route: top` or `bottom` now names the side the wire passes whatever is in its way. A column-skipping wire runs in the first gap past the boards between its ends, not under the outermost board of the span. A pin that faces the column gap leaves sideways into it; a pin that cannot, such as one on the far column, goes round its own part on the route side. When both ends face the gap, both still leave the way the route names.
- Wires that share a column gap now take their places across it by where they end: a wire that comes back to its own column stays next to that column, then wires that climb, the one ending highest first, then wires that fall, the one ending lowest first. A wire passing over or under boards counts as ending at the top or the bottom. Runs over or under one board that leave for opposite gaps take separate lanes where they would overlap.
- This changes the paths of nets with no route as well. Wires in a shared gap or over a shared board can sit in a different place, and fewer cross: on invented notes the crossings between wires fell from 54 to 33 (ESP bench), 34 to 10 (stripboard) and 26 to 12 (sensor bench). Every net, routed or not, can move.
- A wire's label now goes on a stretch of its own wire where it covers no other net's wire, pin drop, label, pill or fold handle. When no clean place exists it takes the place that crosses fewest wires, and a second label for a net that already has one is left out rather than put over another wire. Labels on notes with no route can move for the same reason.
- `net.<name>/exit: <owner.pin> left|right|up|down, <owner.pin> …` sends a pin out of that side of its cell. `up` and `down` pass over or under its own part. A side toward the wire's gap leaves straight out, stepping into the gap beside the cell in an inner grid column. A side away from it leaves the cell that way and goes round its part, by the net's route or else the nearer of top and bottom. A wire between two pins of one column that both leave left runs down the gap on the left of that column. Other pins of the net follow the route.
- A pin on an `exit` line that is not on the net gives the warning `bad-exit-pin`, and a side other than left, right, up or down gives `bad-exit-side`. Both are ignored. `pinWireDiagnostics` reports them with `bad-route`. `PinWire` has an optional `exits` map, and `ExitHint` is exported.
- Without an `exit` line, wires are drawn as they are in the rest of this release.

Examples

- The How to map example describes the new route rule in place of the 0.7.21 one and shows an `exit` line.

## 0.7.21 — 2026-12-14

Grid pins can be placed in a named cell, so a large board no longer needs a run of `-` blanks to reach one cell. Every fold on the Map is a change to `node.collapsed`, written into the note the same way in both directions.

Pinout

- `name@A2` puts a pin in column A, row 2, the way a stripboard is marked. Columns are letters (A to Z, then AA…) and rows count from 1. It works with a role (`vcc=p1@B3`), and in either case. An edge such as `@n` has no row, so the two never clash.
- A range with a cell, such as `p1..4@A1`, fills consecutive cells along the row from that cell and wraps onto the next row.
- Pins with a cell are placed first, in the order written. The pins and `-` blanks without one then take the free cells in reading order. A `-@A1` blank holds that cell empty.
- Two pins on one cell, or a cell outside the grid, give a warning in the box's diagnostics (`cell-taken`, `cell-outside-grid`). The later pin takes the next free cell. A cell on a part with no grid gives `cell-without-grid`.
- Pin 1 stays on the first pin written. `@edge` in a grid is still ignored. Grids with no cell written lay out as before.
- `addressPinoutLine(line, cols, rows)` rewrites a `<p:…>` line so every pin carries the address of its cell, in row order. It is exported with `parseCellAddress`, `cellAddress`, `columnLetters` and `parseGridSize`; nothing in the viewer calls it yet.
- The How to map example teaches cell addresses on an 8x4 prototype board.

Wires

- `net.<name>/route: top` or `bottom` now sets the side every pin of the net leaves by, not only the side a column-skipping wire passes. A grid pin in a middle row steps into the row gap, runs along the column gap beside its cell to above or below its part, then out along the lane; it never crosses another pin's label. Wires that share a column gap each take their own place across it. A pin on a box edge goes over the top or under the bottom as well, round the side of the box when the route points away from its edge.
- A net with no route, or an unrecognised one, is drawn as before.

Map folds

- Fold handles, Enter, the level keys `0`–`9` and `*`, the level menu, toolbar Levels and revealing a node all write `node.collapsed` through `setDoc`. Folding adds the `(+)` marker and unfolding removes it, so a fold stays as it is through later edits and saves like any other change.
- The map handle has `fold(ids)`, `unfold(ids)` and `foldTo(level, id?)`. `applyFoldLevel` and `setWholeMapLevel` use the same writer. A call that changes no fold does not call `setDoc`.
- A level acts on the selected node when it has children, on the parent of a selected leaf, and on the line a top-level sealed region hangs from. With nothing selected it acts on the whole map. Nothing inside a sealed region is written; an open region follows the level from its own fold store.
- The selection stays through folds and repaints. A click on empty map space clears it. A fold handle and a sealed region root select their node as well as folding it.
- `wholeMapLevels: 'from-roots'` counts toolbar Levels and whole-map keys from the roots, so Level 1 shows the roots only. The default still counts rows below the roots.
- `createOutlineDoc` no longer has `toggleFold` or `setFoldLevel`, and its `mapOptions` no longer pass `onMainFoldToggle` or `onMainFoldLevel`; `createMapView` no longer reads them.

## 0.7.20 — 2026-12-13

Pin labels on the Map pick black or white text from the pill behind them, and wires can be edited on the Map.

Map

- Pin label text is black or white, whichever contrasts better with the pill fill, in both themes. Every wire colour and pins on no net reach at least 4.5:1.
- Tapping a wire or a pin on a net selects that net: its wire and pins are highlighted and the rest dims. A fixed net bar at the bottom of the Map (a bottom sheet on narrow screens) shows the net name, named colour swatches, route Auto/Top/Bottom, and a chip per pin with × to remove it. Pins listed in data but missing from the outline show as a red "missing" chip. The name can be renamed in place, and the delete icon removes the net.
- Pin menu "New wire" and the bar's "+ Pin" start pick mode. Tapping pins adds or removes them, and the banner "Picking · N" has Done and Cancel. Done writes the net's pins line; a new net gets a name from its pins (5v, 3v3, gnd, 12v, else n1, n2…) and a default colour. A pin already on another net shows "in <net>" and moves to this net when tapped. A note with no data block gets a `--- data ---` block.
- The "Wires" toggle in the Map toolbar lists every net with its swatch, pin count, route and a warning for missing pins. Tapping a row selects that net. Putting the caret on a `net.<name>/` line in the data block selects that net on the Map.
- "Edit data" on the bar opens the Text pane and the Data pill, scrolls to the net's lines and highlights them briefly. A note whose only trailing block is a plain data block shows it as text, and Edit data highlights the lines there.
- Each wire edit is one undo step (Ctrl+Z).
- In View from here, where the Map shows a branch without the note's trailing blocks, the net bar is read-only and pins offer no New wire.
- Wire edits write only `net.*` lines in the data block.
- The Wires toggle in the Map toolbar takes a click in viewers whose map controls are click-through.
- Pins on a net show a stripe in the net colour beside a neutral label; pins on no net stay plain.
- Deleting a net leaves the bar in place with "Deleted <name>" and Undo for 12 seconds. Ctrl+Z restores it too.
- Wire hit areas are 14 units wide, 20 on touch screens, and stay behind the pins.
- The pick banner and the pin menu sit at the bottom centre of the Map, clear of the toolbar and of the pins. The pin menu names the tapped pin.
- Clicking a button on the net bar, pick banner, pin menu or Wires list works every time.
- Quick touch taps on neighbouring pins while picking no longer zoom the Map.
- Selecting a net pans the Map so the net's wires and pins sit above the net bar, and Fit leaves room for the bar. The Map itself does not resize.
- A new net takes its name and colour from the first pin with a known role, read from the role before `=` in the `<p:>` spec or from the pin name: 5v orange, 3v3 red, 12v orange, gnd black, tx green, rx yellow, rst and en (or ch_pd) blue. A name already in use gets a number (gnd2). Other nets stay n1, n2… in blue.
- Light theme: pin pills use the light node colour, and missing-pin warnings use a darker red.

## 0.7.19 — 2026-12-13

Trailing blocks in the text editor each get their own pill, and plain blocks such as data and layout can be edited in place.

Text editor

- Each trailing block (payloads, keyring, layout, data and any other) gets its own pill in place of the single combined pill. Opening one shows only that block, so a long sealed payload no longer opens the others with it. Every block stays read-only and the note text is unchanged. Open state is per editor and is not saved.
- An open plain trailing block (data, layout, other names, unnamed) can be edited in the text editor. Its header and closing fence stay fixed, and a fence or header line typed inside it is refused. Payloads, sealed, enc, keyring and keys blocks stay read-only.

## 0.7.18 — 2026-12-12

Pinout boxes on the Map: `<p:>` lists a part's pins, a trailing `--- data ---` block lays them out and wires them together in colour, and ids may contain `.`.

Pin boxes

- Tag plugins: `createTagRegistry` registers plugins for trailing colon tags. `parse` reads a registered tag into `node.tags`, kept exactly as written, and `serialize` writes it back in the same place on the line. `ParseOptions.tags` picks the registry; the default reads `<p:>`. A tag with no plugin stays caption text.
- `<p:>` pinouts: `<p:role=p1..4@n,gnd=g1@s,d5>` lists pins with optional roles, ranges and edges (`n e s w ne nw se sw`). Bad items give warnings (`parsePinout`, `pinoutDiagnostics`) and the tag is still kept as written.
- Pins are addressable as `owner.pin` (`<r:km1.d2>`) when the line has a written id. These anchors are derived (`pinAnchors`); they are never written into the text, and a written id with the same name wins.
- Map: a node with `<p:>` is a box with the caption on top and the pins on its edges. A child line named after a pin with an `<r:>` jump makes that pin a jump chip. A jump to `owner.pin` focuses the owner and highlights the pin.
- Outline: the tag shows as a summary chip (`5 pins: passthrough 4 · gnd`) and a jump to a pin lands on its owner.
- A `<p:>` placed after the id no longer hides the id, and one placed before `<kind:>` no longer hides the kind.

Layout keys in the `--- data ---` block (read only, kept byte for byte)

- `owner/rot` turns the box by 0, 90, 180 or 270 degrees.
- `owner/grid` lays the pins out as a grid of columns by rows, so `esp1/grid: 4x2` draws a 2x4 header in list order. A lone `-` in the pin list leaves a cell blank: it draws a dashed empty cell and is not counted as a pin, an anchor or a jump target. The first pin of a grid carries a small dot.
- `owner.pin/type` sets a KiCad pin type: power on top, ground at the bottom, inputs left, others right.

Coloured wires

- `net.<name>/pins` lists pin anchors (`bus1.tx esp1.rx`) and `net.<name>/colour` names the wire colour: red, black, green, yellow, orange, blue, white, grey, purple, brown, or a `#rgb` / `#rrggbb` value. A net draws an orthogonal line between its pin ports.
- A pin-to-pin `<r:>` jump that no net joins draws a wire too. It takes the colour of a net that holds both its pins.
- Each wire carries its colour name, and its net name when that differs, as a label on the line. Pins on a coloured net show the colour name after the pin label, and jump chips carry it too. Black wires get a light outline and white wires a dark one, so both read on either theme.

Column routing

- Boards nested under one another sit in columns from left to right, so a chain of parts reads in signal order. A wire between neighbouring columns runs straight from port to port.
- A wire that skips a column passes over or under the boards between. By default it goes below when both ends sit in the lower half of their boards, above when both sit in the upper half, and the shorter way otherwise. `net.<name>/route: top` or `bottom` sets the side.
- Wires step around the fold handles instead of crossing them.

Ids with dots

`<id:W4.1>`, `<a:EES1.W4.1>`, `<r:3bus1.p1>` and `[pin](#id:3bus1.p1)` are read as ids.

- A written id, anchor or jump target is a letter or digit, then letters, digits, `_`, `-` or `.` (the of4 anchor rule, exported as `ID_CHARS` and `ID_PATTERN`). Before, a tag with a dot in its value was not read and stayed caption text.
- The same rule applies to layout and payload keys, `cleanIds`, text merge, task chrome and Copy jump.
- `:` is still not an id character. A region-scoped id is cut at its last colon, so `s:b7:3bus1.p1` is id `3bus1.p1` in region `s:b7`.
- In free text, `#W4.` followed by a space still links to `W4`; `#W4.1` links to `W4.1`, not `W4`.
- Ids without dots read and write as before.

## 0.7.17 — 2026-12-11

A note with trailing blocks this package does not parse keeps them, a note that declares a format version (of4) opens read-only, and Tab in an open sealed zone no longer loses the caret.

- Trailing `--- name ---` blocks other than `layout`, `assets`, `keyring`, `keys` and `payloads` (`info`, `config`, `format`, `data`, `meta`, `ct <name>`, or any other name) are kept as written in `doc.trailer`, and `serialize` writes them back unchanged, in the order they were read. Before, a lone `info`, `data` or `format` block came back as outline nodes, and two blocks together lost one: `data` then `format` dropped `format`, and `layout` then `data` dropped `data`.
- A block is found from its closing `---` upward, so one block no longer swallows the one above it. A header inside the outline, or a block with no closing `---`, is still body text.
- A copy of a document made by a fold, a task toggle or a Map tick carries its trailing blocks.
- A `version:` key in the leading frontmatter, a trailing `layout`, `info` or `meta` block, or an unnamed trailing `---` block marks the note as of4. `parse` sets `doc.of4` (`{ version, source }`). A version in `config`, `data` or the outline does not count.
- `isOf4` and `docVersion` take note text or a parsed document.
- `serialize`, `portableCopy` and `cleanCopy` throw `ReadOnlyDocError` (`code: 'of4-read-only'`, `version`) for an of4 document, and `cleanIds` returns the text unchanged.
- `createOutlineDoc` gains `readOnly` and `of4`. For a note loaded as of4, `setText`, `toggleTask`, `toggleFold`, `setFoldLevel` and zone edits are refused with a `refused` event (`{ action: 'edit', reason: 'read-only', version }`), the text is not touched, and `serialise()`, `sealNode` and `removeSeal` throw `ReadOnlyDocError`. Loading another note with `source: 'load'` re-checks.
- A line indented less than the first line of the note no longer gets depth -1 (and a `serialize` RangeError). It starts a new base indent at depth 0.
- Tab and Shift-Tab in an unlocked sealed zone keep the caret and the selection. The zone's Tab handler stops the key from reaching the editor, so it never counted as typing: a Map follow that re-asserted the focused row right after the indent moved the caret to that row, usually the zone's first line, and the selection was lost. A follow no longer moves the caret of a zone that has focus and was typed in within the last 1.5 s.

## 0.7.16 — 2026-12-08

An open sealed region no longer draws its own branch twice, and its rows stay where they were placed.

- An unlocked sealed zone starts with the sealed branch itself, which the Map already draws as the outer line (with the open-lock mark). The region no longer draws that row again. The zone's children are the region's top rows, and the connector runs from the outer line to each of them. A zone with no children shows no row inside the region.
- Rows inside a region use one key, the written id or else the session key, for both layout and drawing. Before, the layout asked the page's session index for each row's key and got a new key on every fold view clone, so positions were stored under one key and read under another. Rows without an id stacked on one spot and the connectors looped.

## 0.7.15 — 2026-11-30

A session key is a node's identity for the whole session. A new line gets a fresh key; no other node's key changes.

- The session index is the only place keys are minted. `parse()` still gives each node a place key so a lone tree works, but the index never keeps a place key as an identity: a node it cannot carry gets a fresh key. Before, a line typed above a node took that node's key (two Map pills on one key, the wrong fold and focus).
- Keys are carried across a re-parse by text alignment: written id, then unchanged lines, moved lines, then edited lines paired by likeness within the edit. An unpaired line is new or gone; caption matching is only used for trees with no line information.
- Nodes that already have a key are bound before new ones, so document order never decides who owns a key.

## 0.7.14 — 2026-11-30

`<a:x>` is an authored anchor id, the same as `<id:x>` (the packfold spelling).

- Parse reads `<a:x>` with the same id characters, spacing and leading/trailing positions as `<id:x>`, into the same `writtenId`. The tag never shows in the caption.
- `OutlineNode.writtenIdTag` is `'a'` when the line used `<a:>`; absent means `<id:>`. Serialize writes the id back in the tag it was typed with, so both forms round-trip byte for byte and neither is converted. A minted id is still written `<id:>`.
- `<r:x>` jumps, `#id:x` hops, focus, duplicate-id checks (`<a:x>` and `<id:x>` in one note are duplicates), task ticks, `cleanIds`, text merge, sealed anchors and editor tag styling all accept `<a:>`.
- On a line with both tags, the trailing one wins (value and form), as with two `<id:>` tags.
- The sealed-orphan save message now says restore `<a:x>`.

## 0.7.13 — 2026-11-28

Fold is `node.collapsed`, set from that line's `(+)`. A list of folded ids is not part of the document.

- Each node has `writtenId` (the `<id:>` on the line, or null) and `sessionKey` (runtime only, never written).
- A fold handle toggles that node and does not move focus. Mounted from `createOutlineDoc`, the toggle is a text edit, same as a tick.
- A leaf never gets `(+)`. A level command writes `collapsed` by walk depth.

## 0.7.12 — 2026-11-23

The map follows inline `(+)`, including when a layout `fold+:` list is still in the note.

- A document with any inline `(+)` is read as fold- from those markers only. A leftover `fold-:` or `fold+:` list does not open or close a different set of branches. A note with no inline marker still opens from that list once.
- Toolbar Levels count the walk from the roots. A stale `node.depth` on one sibling no longer leaves that branch open while the branch beside it shuts. A foldable line with no id takes a session id for that level, so it shuts with its siblings. A cloud region's stored fold is set to the same level.

## 0.7.11 — 2026-11-22

Inline `(+)` is the only fold store, and a childless line never gets `(+)`.

- A document that already has an inline `(+)` ignores `fold-:` and `fold+:` on parse. A legacy note with only a fold list, and no inline marker, still opens from that list once.
- Save no longer writes `fold-:` or `fold+:`. The default `collapsedMarker: "(+)"` is omitted. A custom marker is still written. The first save drops a legacy fold list.
- A node with no children never gets `(+)` or the expanded marker, and its id is dropped from the fold list on save.

## 0.7.10 — 2026-11-19

Hand mode zooms on a double-click, and a checkbox tick no longer opens folded branches.

- `gestures.labelTextSelect` (boolean or function, default `true`). When it is `false`, a label press does not stay in browser text-select mode, so a drag pans and a double-click zooms.
- A pointer that drifts a few pixels is still a click. Hand mode zooms, and a fold or task click still lands. A real pan still pans.
- A checkbox tick edits that one line and does not re-parse the map, so an authored `(+)` stays collapsed in the map and in the text.
- Only a primary click or tap on a fold handle toggles it. A right-click, and the click after the level menu or a hold, do not fold.
- Pills animate only when a fold or a level actually changed.

## 0.7.9 — 2026-11-15

Cloud and sealed-region outlines sit close to their pills again. The gap outside the outline stays.

- The space inside a cloud outline is 12px, and inside a sealed region is 14px. The 20px gap outside the outline still keeps neighbouring regions from touching.

## 0.7.8 — 2026-11-14

`font: auto` clears a code font.

- `font: auto` and `<font:auto>` (and the `style:` spellings) clear an own code format. The node follows its parent again, and is ordinary text when no ancestor is code. `text` and `none` still stop inheritance for that node and its children.
- Turning Code off in the Style menu writes `font: auto` on that node's layout entry. Turning it on still writes `font: code`. A sealed-zone row writes `<font:auto>` on the line.

## 0.7.7 — 2026-11-14

A `\n` inside code stays literal, and `<font:code>` paints children on the map.

- A `\n` inside a backtick code block stays the two characters. It no longer becomes a line break in the middle of the code. The `\n` that opens and closes a fenced block still starts the block. `<br>` still breaks a fence into lines.
- `<font:code>` on a node paints its children as code on the map, including the rows inside an open zone and a time or session leaf. `<font:text>` or `<font:none>` on a child still stops it.
- The Map node menu and the host Style menu have a Code item. Turning it on writes `font: code` in that node's layout entry and gives the line an id when it has none. Turning it off removes the entry, so the node follows its parent again. A row inside a sealed zone gets `<font:code>` on the line instead of a layout entry.

## 0.7.6 — 2026-11-13

Code format on a node, and layout entries that leave with the line.

- `<font:code>` or `<style:code>` (and layout `font: code` / `style: code`) paints that node and its children as code. `<font:text>` or `<font:none>` stops the inheritance. A code caption is literal: break tokens and tags inside backticks are not structure.
- Deleting a node removes its layout entry (icon, colour, width, font) from the layout block. The open layout trailer updates in the same edit, and undo brings the entry back with the line. A layout key that still names a line is left as typed, including a position key for a line with no id.
- Cloud and sealed-region outlines sit further off the pills (28px inside, 20px outside) so neighbouring regions no longer touch.
- An id-less row inside an open zone keeps its own caption. A session id on that row is no longer resolved through the main document, which was painting another row's text and leaving the real caption as raw backticks.

## 0.7.5 — 2026-11-13

Clicking the map item that is already focused runs Follow in text again.

- A second click on the focused map item follows that line again, including during the pause after a keystroke. If the caret is already on that line, the editor does not move the selection or scroll. Moving focus to a different item still waits out the typing pause.

## 0.7.4 — 2026-11-13

Follow stays on the node after a fold, and after Alt+Up / Alt+Down.

- Follow in text keeps working after a fold. A fold clones the map tree, and that clone has no parsed line numbers. The session index remembers the last source line of each view key, so `lineOf` still lands when the map syncs that clone. An id-less line and an authored `<id:>` both follow again.
- Alt+Up / Alt+Down swaps source lines without changing the line count. When that hunk is the same lines in a new order, the view key stays on the words, and Follow lands on the pill you click. Typing a new caption on a line still keeps that line's key.

## 0.7.3 — 2026-11-13

One session id series. Fold and Follow name `__sid-N`. An authored `<id:>` stays the written reference.

### One session id for fold and follow

- **One series, `__sid-N`.** Parse, zones, region rows, and Map fold use that id, and the session index adopts it as the view key. Follow in text and `doc.fold` name the same reference. A fold renames a different session id already on the node to that view key. Assigning an authored id moves a fold entry off the session id onto the new id. Reading the index does not write a session id onto a line that does not have one. `__tmp-N` is no longer minted.
- Every node still has a session view key, including a node that already has an authored id. Map paint, hit-testing, focus, and Follow hold that key. The authored id is what serialize writes, and a fold of a node that already has one is stored under that id.

## 0.7.2 — 2026-11-12

Style toolbar enables from session-key Map focus (no need to open the node menu). Colour `…` more button is a swatch-sized circle.

### Style toolbar follows session-key focus; Colour `…` is a swatch-sized circle

- **Style tools (Cloud / Icon / Fill / Colour):** the focused node is resolved through the session index (`nodeForKey` / `focusedNode`), the same lookup the node menu uses, so a Map click or keyboard focus enables the toolbar without opening the menu. A host that tests `node.id === focusId` misses the session view key (`__sid-N`) on id-less and authored-id nodes and leaves the buttons disabled until the menu opens. Holds after a remote rewrite and after expand/collapse.
- **Colour `…` more button** (compact node-menu row, coarse/mobile, and the toolbar Colour palette): a circle matching the neighbouring swatch (`22px` fine, `36px` compact/coarse, `border-radius: 50%`), keeping its accessible name.

## 0.7.1 — 2026-11-12

Follow-in-text always keys on session view ids (prod 0.7.0 off-by-one around authored `<id:>` and id-less siblings). Compact mobile colour menu, a dedicated Colour toolbar button, and colour swatches hidden from the emoji-picker browse view.

### Follow-in-text always keys on session view ids

- **Map ↔ text focus / follow-in-text / camera-follow / scroll-into-view** always key on the session view key (`__sid-N`). An authored `<id:>` is resolved once through the session index's fixed-ref map and is never itself the focus key. This was the prod 0.7.0 off-by-one: focusing `1.1 Written Discussion <id:27>` highlighted the id-less sibling above it; removing the id made follow correct; adding an icon (which mints a persistent `<id:>`) broke it again (same class as QA 42314).
- `setFocusId` and `onFocusChange` now store and emit the view key (`toKey` / `sessionFocus`), not `publicId`. `map.setFocus` returns the view key. `mountTextEditor` defaults `lineOf` to `doc.lineOf` so a line with no `<id:>` still follows, and a just-minted id does not change the key.
- After a host rewrite (adding an icon mints a persistent `<id:>` and a layout trailer) the editor re-applies follow from the current session key. FocusLink is a no-op when the id is unchanged, and CodeMirror would otherwise map the caret through a large replace onto the wrong line.
- Focus transitions (no-id → id, id → no-id, no-id → no-id) key both the previous and the next selection on session view ids. An id-less node's previous state is never a place-number or a stale authored id, which was how a move from an id-less sibling onto `1.1 Written Discussion <id:27>` landed one line above.
- Camera expand-follow looks up pills by session view key (`vkey`). Keyboard expand (`Enter` / `*` / digits) keys `pendingFollow` on `getFocusId()`, never on `n.id`.
- `wireFocus` keeps the FocusLink on the session key: an Outline click's authored `data-id` is resolved once; Map → Outline converts the session key to `hostId` only for the DOM lookup.
- `toRef` / `publicId` remain the host-facing fixed reference for hops, copy-link, tasks and the Map `data-id` attribute. Outline `data-id` is still the authored id.

### Mobile node menu colours, toolbar Colour button, picker search

- **Map node menu on narrow or coarse (touch) viewports (≤600px or `pointer: coarse`):** colour swatches collapse to a compact 2-row strip (~6 finger-size 36px tiles, recent colours first). A `…` button expands the full labelled palette (Forest, Neutral, Bold, Pastel, Deep, Highlighter, Audroam). The menu is always dismissable: tap outside or the dimmed backdrop, or the visible `×` at the top. If the menu is taller than the viewport, it caps to `100dvh` and scrolls inside (`touch-action: pan-y`).
- **Dedicated Colour toolbar button** (`createColourToolbarButton`, `openColourPalette`, `map.toggleColourPalette`): the main way to pick a colour, meant to sit next to fill / cloud / emoji in a host toolbar. Stay-open picks use the existing node-colour undo / style-preview path. Compact 2-row + `…` on mobile, same dismiss rules. Recent colours are remembered (`recentColours` / `rememberColour`).
- **Emoji / icon picker:** colour sections are **hidden in the default browse view**. Typing a search that matches a colour name, alias (`red` → ember) or group (`pastel`, `forest`, `highlighter`) still shows the matching swatches in the results. The toolbar Colour button stays the main pick path.

## 0.7.0 — 2026-11-12

Folds in the 0.6.6 candidate below. **BREAKING** where marked.

### Secure by default: Argon2id keyring, no demo crypto

- **BREAKING: demo crypto removed from the public API.** `demoSeal`, `demoOpen`, `DEMO_PASSPHRASE` and `DEMO_ALG` are no longer exported, `npm run demo:seal` is gone, and `src/demoCrypto.ts` is an internal test fixture excluded from `dist`. Use `createKey` + `sealBranch` + `unlockKey` + `openSealedBranch` (see README "Secure quick start"). A guard test (`tests/no-demo-crypto-public.test.ts`) keeps demo names out of `src/index.ts`, `examples/`, the Pages build and the README.
- **BREAKING: `promptPassphrase` has no `initial` option.** The unlock card is always empty (`autocomplete="current-password"`).
- **BREAKING: Argon2id is the keyring KDF; PBKDF2 writes stopped.** New keys and passphrase changes write `$argon2id$v=19$m=65536,t=3,p=1$<salt>` (64 MiB, t=3, p=1, 16-byte salt) using the bundled `@noble/hashes` 2.4.0, installed automatically. There is no PBKDF2 fallback: with the provider removed, `createKey` throws. PBKDF2 (`kdf=pbkdf2-sha256&i=600000`) keyrings still unlock, forever.
  - Opt-in mobile profile: `createKey(doc, pass, { kdfProfile: 'mobile' })` writes m=32768 (32 MiB), t=4, p=1. The host chooses; there is no heuristic.
  - Readers accept headers at least as strong as either profile, within caps m ≤ 262144 KiB (256 MiB), t ≤ 8, p ≤ 4, salt exactly 16 bytes; anything else is the generic "Can't unlock" `SealError`.
  - `onProgress` and `signal` (rejects with `AbortError`) on `createKey`, `unlockKey`, `unlockKeyring`, `changeKeyringPassphrase`.
  - Named constants: `ARGON2_DEFAULT_PROFILE`, `ARGON2_MOBILE_PROFILE`, `ARGON2_CAPS`, `ARGON2_SALT_BYTES`; `argon2Profile()`, `installDefaultArgon2Provider()`, types `KdfProfile`, `KdfRunOptions`, `KdfWriteOptions`.
- **Default cipher is `a256gcm`** (`DEFAULT_SEAL_CIPHER`); `setSealCipher('xc20p')` opts in to XChaCha20-Poly1305 and `setSealCipher(null)` resets.
- **`SealContext.noteId` / `ownerId` are optional.** of-seal-v3 binds no host ids (AAD is the cipher header); only legacy v1/v2 branches need them and throw `SealError` without. `sealBranch`, `openSealedBranch` and `createSealSessions` default `ctx` to `{}`.
- **New: `mountCreateKeyPrompt`**: new-key card with one empty `type="password"` field, `autocomplete="new-password"`, a hidden username field for password managers (`account`), a strength line, optional Generate, 16-character minimum; nothing is prefilled or kept.
- **Examples and Pages:** `examples/demo-values.json` and every "Demo password" are gone; no example ships ciphertext, a keyring or a password. Formerly locked rows are plain titles. Decryptable copies moved to `tests/fixtures/demo-sealed/` (DEV-ONLY header). New page `examples/secure-quickstart/` walks create key → seal → lock → unlock with your own passphrase, in memory only.
- **README** leads with the production model and a secure quick start; `types.ts` examples use `example.invalid`; `docs/sealed-branches-approval.md` maps its draft names to the exported API.
- **Build:** `npm run build` removes `dist/` first, so stale files (e.g. an old `demoCrypto.js`) never ship.

### Map: `t` cycles task checks on the focused node

- **`t` / `T`** on a focused Map node cycles its task checkbox, using the same write path as a click (`onMainTaskToggle` / `onRegionTaskToggle` / `setDoc`, so undo, serialize and sealed guards still apply). Space stays fold.
- **Cycle:** open `[ ]` → pending `[-]` → done `[x]` → open. The key is recorded at focus-in, per node, and reset when focus moves to a different node: if the node had no checkbox then, the cycle is none → `[ ]` → `[-]` → `[x]` → none; if it already had one, the box is not removed. A time leaf is a no-op (TL6).
- **Read-only:** `allowTaskToggle: false` (same option as Outline) and a locked sealed node are no-ops; the live region announces "Task toggle is read-only" or "Sealed branch is locked". Map keys still only run when the Map owns focus, not while typing in an input, and not with Ctrl/Meta/Alt.
- **Width popover:** while it is open, `t` remains the Fit text mnemonic; the task shortcut applies when that menu is closed.
- New exports: `nextTaskCycle`, `setTask`, `setTaskMark`, `setTaskLine`, `setTaskAtLine`.

### Fix: glued `<r:>` / `<t:>` tag no longer inserts a duplicate line

- A tag with no space before it (`3.92<r:5>`) is still a jump / note tag, but it stays mid-caption so serialize writes the original spacing. `(+)` remains the collapsed-fold marker.
- `mergeKeeping` pairs body lines by node identity (authored id, then session-tree order), not by caption text or jump target. Folding or otherwise writing that line through the Map updates it in place; it never inserts `3.92 <r:5> (+)` beside the original.

### Serialize always walks the tree in pre-order

- **`serialize` emits a pre-order walk**, including blank `- ` nodes. `mergeKeeping` pairs body lines by node identity (authored id, then session-tree order), which is only safe under that walk. A seeded property test (`tests/serialize-tree-order-070.test.ts`) locks this.
- A lone last-line bullet (`- `) is a blank node: `peelTrailingSections` keeps the trailing space so parse does not treat the bullet as a caption of `-` and serialize does not write `- -`.
- Stale fold ids (including a deleted node's `__tmp-`) are dropped from the layout block. When a fold first writes a layout trailer, `mergeKeeping` no longer leaks `fold-:` into the body without the `--- layout ---` fences.

### Fix: Levels… and fold-to-level resolve session view keys

- The Map's node menu and fold-handle picker look up fold state by `node.id` (authored or `__tmp-`). After session view keys, that lookup was given `__sid-N`, so **Levels… vanished** and a handle right-click opened nothing. The picker now resolves the view key first (and mints a `__tmp-` id on an id-less line, the same way a fold does).

## 0.6.6 candidate (folded into 0.7.0)

### Session view keys for every node; no place-number keys (t2577u)

- **Session index (`createSessionIndex`, `src/sessionIndex.ts`):** every node in a visualisation session gets a fresh view key `__sid-N`, authored `<id:N>` lines included. Fixed references (`<id:N>`, `__tmp-N`, `<r:N>` targets, host focus ids, deep links) resolve to the view key with `resolve()`; `refOf()` / `publicId()` go back. A duplicate authored id never shares a key: the first line owns the ref, the rest are listed in `duplicates()`.
- **Map keys only by view key:** paint, hit-test (`data-sid`), layout, focus, selection, clouds, region anchors, style/width/fold writes. The place-number fallback (`nodeMapKey`, and the unreleased `outlineMapKeys` / `__pos-N` workaround) is **removed**. 40242: an id-less line at place 11 and `<id:11>` no longer share a pill.
- **Host boundary unchanged for lines with ids:** `data-id`, `getFocusId`/`setFocusId`, `onFocusChange`, task/action/hop/note/thread events and the host layout use the line's id. A line with no id is a `__sid-N` there (it used to be its place number). Host layouts are read and written through a view (`viewLayout`) that keeps ids on the host object; entries for id-less lines stay session-only.
- **Never serialized:** view keys live only in the index (not on nodes), the parser rejects ids starting with `_`, and a fold on an id-less line uses a `__tmp-` session id that serialize writes back as the line's `(+)`.
- **Lines are derived, never keys:** `parse()` records each node's 0-based text line; the index keeps key ↔ line (`lineOf`, `keyAtLine`) and carries keys across re-parses by id, then the edit's line map, then caption. `createOutlineDoc` keeps one index re-synced on every parse (`sessionIndex()`, `lineOf()`, `keyAtLine()`) and shares it with the Map through `mapOptions().sessionIndex`. The text editor's Follow uses `lineOf` when given.
- **Blank `- ` lines:** not drawn on the Map (nor in keyboard navigation) until they have content; typing on the line shows the same node (same view key). In the Outline (`toHtml`) a blank line is an `of-spacer` (vertical space, `role="none"`).
- **API:** new `MapViewOptions.sessionIndex`, handle `viewKey()`, `nodeForKey()`, `hostId()`, `sessionIndex()`; `AutoPackOptions.keyOf`; `ResolveMapFocusOptions.keyOf`; exports `createSessionIndex`, `isViewKey`, `isBlankNode`, `parsedLineOf`, `parsedLinesOf`, `VIEW_KEY_PREFIX`. Standalone `autoPackPositions` keys by a unique line id, else a view key. Removed export: `nodeMapKey`.

## 0.6.5 — 2026-11-06

### Shared link labels, yank trailing URL, preview before navigate

- **One `linkText` rule** shared by Outline rows, Map pills and the globe popover: non-empty `[label](url)` keeps the label; otherwise the host without `www.`. A URL in backticks stays literal.
- **Map pill yank:** a label-less link at the end of the node text is removed from the pill and kept on the globe, so the pill is never blank or over-verbose.
- **Outline:** text before a URL stays plain; the link shows the domain or label; the full URL is in the title. Labelled links stay normal size (t2535u).
- **Globe popover:** stacked domain then path at 13px AA (`--map-link-where` on `#13202b`).
- **Link preview before navigate:** Outline link, Map popover row, and Enter open a preview (label, stacked domain/path, full URL, Open ↗ / Copy). Only Open navigates. Same-site notes say "Opens in Audroam". Internal `#id:` / note jumps stay direct — no preview (t2535u).

0.6.4 width panel Copy to / stay-open / unstuck handle are unchanged.


## 0.6.4 — 2026-11-06

### Width panel: two-step Copy to, stay-open panel, unstuck width handle

- **Removed** the one-step "1 line siblings" and "1 line: all at this level" picks.
- **Two-step Copy to (t2502u/t2503u):** set this node's width first (Fit text, 1 line, Wide, Auto, or a drag), then pick **Copy to: siblings** or **Copy to: all at this level**. Copy writes this node's current width state (`w` / `wAuto`, Auto as cleared) onto every node in scope; time leaves are skipped (TL1). One undo step. New exports `isCopyScopeKind`, `copyWidthEntry` (`isOneLineScopeKind` kept as a deprecated alias).
- **Width panel stays open (t2501u):** picks apply and refresh the panel in place (checked state, same position, same focus); Escape and click-away close it.
- **Unstuck width handle (t2501u):** a width drag whose pointerup never arrived (lost capture, release outside, buttonless mouse move) is released, and a corner press on another node ends any stale gesture, so a sibling can start a resize.

## 0.6.3 — 2026-11-06

### Stay-open style preview + style undo/redo; mouse swatches on hybrid devices

- **Node menu stay-open (t2498u):** colour swatches, Fill, Cloud, and icon-remove keep `.map-node-menu` mounted so the user can preview; Escape and outside click still dismiss; Icon… / Copy / Levels and other non-style actions still close. Checked state refreshes in place after each apply.
- **Unified map edit undo (t2499u):** colour / fill / cloud / icon joins the same stack as width picks (`editUndoStack` / `editRedoStack`). Existing Ctrl/⌘+Z and Shift+Ctrl/⌘+Z redo binding undoes and redoes style steps in order, including while the stay-open menu has focus. `undoWidth` / `redoWidth` remain for width-on-top.
- **Mouse swatches on hybrid (t2497u):** mouse (and empty `pointerType`) opens use `data-pointer=fine` (22px) even when `(pointer: coarse)` matches; touch/pen stays 36px.

0.6.2 fill:none / icon visibility / picker clamp / layout __tmp are unchanged.


## 0.6.2 — 2026-11-05

### Fill:none, icon visibility, picker clamp, layout __tmp / mid-line id

- **Fill override:** `fill:none` (and `colorFill` / no-fill) on a node that inherits fill; inherited wash no longer sticks when Fill is turned off.
- **Icon visibility API:** host/node menu can show or hide the node icon independently of colour/fill.
- **Picker:** export `clampPopoverPlace` (measure real size; optional map-host bounds). After search, reset `.of-ep-body` scrollTop so Results are not above the fold. Force `.of-ep-colours[hidden] { display:none }` over inherited flex.
- **Cloud contract:** `commitView` / `mergeKeeping` do not duplicate MITRE siblings (package-level non-dupe).
- **Layout ids:** never write `__tmp-` into layout. `needsPersistentId` mints for layout colour/icon/noFill (not only `w`). `collectLayouts` / `formatLayoutBlock` skip session ids; `parseLayoutBlock` merges duplicate keys (last field wins), flushes unknown top-level lines so orphans do not attach, and ignores session id keys. Mid-line `<id:N>` and trailing form are one node (`sameSourceLine`).

0.6.1 picker scrollport / Fill-on-any-node / hour aliases are unchanged.


## 0.6.1 — 2026-11-05

### Icon picker search + layout; Fill on any node

- **Picker layout:** colour palettes sit with the emoji grid inside a single `.of-ep-body` scrollport (`min-height: 0`, `overflow-x: hidden`). Audroam is reachable; search results are no longer crushed to a hairline under the tab strip. Panel uses `max-height: min(70vh, 480px)` instead of a fixed 380px.
- **Search:** results show for whichever tab is active; colour groups filter by palette name, role id, or label (e.g. `pastel`, `green`, `audroam-danger`). Query aliases map `hour` → clock / o'clock faces (🕐) as well as hourglasses.
- **Fill:** the node menu always offers Fill. Turning Fill on without an own colour promotes the nearest branch colour (else `white`) then sets `colorFill`.

Map stroke tokens from 0.6.0 (MSB-1…MSB-8) are unchanged.



## 0.6.0 — 2026-11-05

### Map stroke baseline (MSB-1…MSB-8, Colin)

Locked Map stroke tokens in map units (scale with zoom normally):

- `--map-stroke-line` **1.4** — connectors, all node borders (open / in-progress / done), cloud outlines, code chips, menu borders
- `--map-stroke-emphasis` **2** — coloured nodes only
- `--map-stroke-focus` **2.5** — blue selection ring only

Also:

- **Removed** `borderSnap.ts` (no zoom compensation, no device-pixel snapping, no 2-device-px minimum) and its tests/exports
- Never a hairline: no Map stroke below 1.4 (softness from colour, not width)
- Check state no longer changes pill width, label weight, or muted fill — checkbox only
- Cloud outline is line (1.4) in a muted tint (`stroke-opacity`)
- Wireframe nodes fill with `--map-bg` (never transparent); a node inside a cloud still uses the plain map background unless Fill is on

Fold handles, icons, and the width grip are unchanged.


## 0.5.30

- Map borders: pill, task and region borders snap to whole device pixels at paint (`borderSnap.ts`, `--map-border-w` / `--map-border-w-strong` set on the host from DPR × zoom), with a 2 device-pixel floor and odd widths on the half pixel. Defaults are a touch heavier (1.5 / 2 css px, were 1.25 / 2). Connector lines are unchanged (1.4).
- Checkbox on a filled node: the box and tick take `--task-ink`, a shade of the fill at >= 3:1 (WCAG non-text), generated per role and theme (`checkboxInk`, `contrastRatio`).
- Palettes: new Neutral (White, Black), Bold, Pastel and Deep groups, solid fills with label ink chosen by contrast and borders shaded to >= 3:1 on each canvas. Forest Lichen moves to gold (#e0b440 / #9a7400) so it no longer sits on Moss. A CIE76 distinctness test guards every group. White in the light theme and Black in the dark theme get a subtle outline.
- Audroam palette: rich colours sampled from the Audroam app CSS lead the row — `audroam-danger` #d9534f, `audroam-success` #5cb85c, `audroam-focus` #2a8a2a, `audroam-steel` #4682b4, `audroam-primary` #337ab7, `audroam-white` #ffffff — then the existing soft tints (all old `audroam-*` names unchanged).
- Role CSS for the new groups is generated from `nodeColour.ts` (`rolesCss()`, `scripts/gen-palette-css.mjs`) between `@gen-roles` markers; a test keeps it in sync.
- Icon picker: the toolbar Icon button is a toggle (`aria-pressed`), the palette stays open across picks, Esc closes it. Map API adds `toggleIconPicker(id?, {toggle})`, `closeIconPicker()`, `isIconPickerOpen()`, `onIconPickerChange(fn)` for host toolbars.
- Icon picker sizing: a compact popover (7 × 40 px tiles, 26 px glyphs, 4 px gaps, 8 px padding, sized to content, max 320 px) on desktop and tablet, anchored under the toggle; the full-width bottom sheet is phone only (coarse pointer and <= 600 px wide).

- Borders: strong border (open tasks, coloured nodes) is always at least 1 device px heavier than the base border (DPR 1: 2 / 3 device px; DPR 2: 3 / 4). Pill x/y are no longer snapped in user units (that only aligned at zoom 1 and shifted pills against their content).
- Icon palette: the phone sheet now detects phones by `min(innerWidth, screen.width)` and overrides the 320px popover cap.
- e2e: border checks read on-screen device px; new `e2e/rich-0530.spec.ts` (checkbox ≥ 3:1 on rich/neutral/bold/deep fills at DPR 1 and 2; whole-device-px borders at DPR 2).

## 0.5.29

- Map: a collapsed node no longer draws a fold ring. The 0.5.20 `map-collapsed-ring` (the grey or branch-colour outer ring) is gone, and so is the gold 2.25 px stroke from `.map-node.collapsed .map-pill`. On sibling task nodes the two stacked into a thick gold border plus a grey halo. The gold ⊕ fold handle already shows hidden children. The pill keeps its normal border (task width included), and selection and focus styling are unchanged.
- Tests: `colour-inherit-0520` now asserts that no ring is drawn, collapsed or expanded, and that the CSS has no ring or gold collapsed stroke. `map-p1-tweaks` (unit and e2e) asserts the same.

## 0.5.28

- Style inside an unlocked secure zone. `setNodeIcon`, `setNodeColour`, `setNodeColourFill`, `setNodeCloud` (newly on the API) and `openIconPicker` take a scoped id (`region:node`). Root cause: they looked the node up with `nodeByKey`, which searches only the main doc, so a zone node was a silent no-op.
- A zone node's style is written **inline** on the child in the zone doc (`<color:…>`, `<cloud>`, a leading icon), so it lands in the sealed body. It is never written to the plaintext layout block (the 0.5.22 by-id store), which would leak sealed content. New `onRegionStyle(scopedId)`; `outlineDoc.mapOptions()` wires it to mark the region dirty so Save & re-seal keeps it. A locked zone is a no-op.
- Zone pills draw their own colour (`has-colour colour-*`, fill, highlighter) and user clouds inside the open zone. The seal chrome keeps its look.
- Width check (no change): a zone node's width goes on the child's own layout, inside the sealed body, not in the plaintext layout block.

## 0.5.27

- e2e only, no source change. Three desktop specs still asserted the old behaviour:
  - `emoji-picker` (since 0.5.22): picking an icon now writes it to the node's layout entry (`water:\n  icon: …`), not into the title line.
  - `map-p1-tweaks` K4 (since 0.5.25): plain pills use the 1.25px wireframe border.
  - `time-leaves` (since 0.5.25): transparent fill, and focus uses the `--map-accent` border (#9ecbff).
- react-live specs need `VITE_BASE=/audroam-outline-fold/react-live/ npm run demo:react:build && npm run build:site:e2e`. A plain `build:site` copies a react-live build with base `/` and its assets 404. Full e2e (chromium, touch-pixel, touch-iphone): 344 passed.

## 0.5.26

- Secure zones: the `:` emoji/clipart typeahead now runs in the zone editor (it was only in the main editor).
- A stored known emoji `:code:` (e.g. `:locked: encryption at rest`) displays as its emoji in the Map label, the Outline HTML, and the text editors (main and zone, including decrypted sealed content). The stored text keeps the code; in the editors the raw code shows while the caret is on it. Unknown codes, clipart names (`:name:` icons), mid-word colons and `code` spans stay as text. New `displayShortcodes()` export; Map loads the emoji table at creation and repaints.
- `audroam-outline-fold/editor` exports `iconTypeahead()` and `shortcodeGlyphs()` so a host Map node editor can wire the typeahead (`attachIconTypeahead()` covers a plain textarea/input). This package has no inline Map node editor of its own.

## 0.5.25

- Wireframe Map by default: nodes are border + text (`--map-node-bg: transparent`) in dark and light; light theme nodes sit on the light canvas with dark ink `#1d2a36` (13.5:1 on `#f3f6f9`), muted `#566676` (5.4:1), accent `#0b5cad` (6.2:1). Only `:fill` (own or inherited) paints a background: the 16% wash is now mixed into the canvas, Highlighter 92% into the canvas, Audroam solid unchanged.
- Uncoloured nodes: neutral 1.25px border (`#7a9bb0` dark 5.8:1, `#7b8a99` light 3.3:1). Time leaves keep the green border; their fill is transparent too, light theme letter `#1f7a33` (5.0:1) and text `#1d2a36`.
- Focus without a fill: 2.5px accent border plus a drop-shadow halo. Code chips follow the theme.

## 0.5.24

- Code regions styled like Slack inline code, Map and Outline alike. Dark: ink `#e8912d` on chip `#1a2f39` (pill `#0c222c`), 1px border `#2c4552`. Light: ink `#b5410f` on pale grey chip `#f2f4f6`, border `#dde2e7`. Radius 3px, padding 2px/4px (Map rect: 4px side pad, rx 3, stroke 1). Fenced blocks get the same chip in block form. Chip and ink ignore the branch fill, including Highlighter and Audroam solid fills.

## 0.5.23

- Map code regions: inline `code` and fenced ``` blocks paint a theme-token background rect (`--map-code-bg`/`--map-code-stroke`, rx 4, 3px pad) behind monospace runs; consecutive fenced lines share one block rect. Not washed by fills; code ink stays light inside Highlighter/Audroam fills. Outline `.of-code` gets the matching `--of-code-bg`/`--of-code-ink`, padding and 4px radius.
- Colour picker (node menu and icon picker) shows one labelled row per palette: Forest, Highlighter, Audroam.
- New Audroam palette, `audroam-green|salmon|peach|sky|aqua|lemon|red|lavender|grey`, sampled from Audroam action-pack `cssStyle.background` values (composited over white); light-theme variants darkened to >=3.2:1. `:fill` paints the sampled colour solid with dark ink. Roles serialise into the layout block colour.
- e2e colour fixture page accepts `?md=<name>.md`; new `code.md` fixture.

## 0.5.22 — 2026-11-04

Node colour and icon in the layout block (Colin, 4 Nov).

- Colour, fill and icon are now stored per node id in `--- layout ---`, next to `w`:
  ```
  r:
    w: 300
    colour: moss:fill
    icon: :star:
  ```
  The key is `color:` or `colour:`, and its spelling is kept. `:fill` adds the wash. The icon is an emoji or `:name:`. An entry may have no `w` (older parsers ignore entries without one).
- Reading: a layout value wins. Inline `<color:…>` / `<colour:…>` and leading icons are still honoured. When a layout value shadows an inline one, the inline one is kept so the line round-trips.
- Map UI writes (node menu Colour / Fill, icon picker, icon remove, and the new handle `setNodeColour` / `setNodeIcon`) go to the layout entry only. They mint an id the same way width writes do, and drop the inline tag they replace. A clear removes the layout key, and an empty entry disappears.
- New colour keys follow the node's old tag spelling, then any `colour` already in the document, and fall back to `color`.
- Inheritance, fill and clouds are unchanged from 0.5.20.

## 0.5.21 — 2026-11-04

Minimal Map thumbnails (spec 20261006-map-node-thumbnails-ux: T4, T5, T6, T13, T16).

- New `<img:key>` node tag, written after `<color:…>`/`<cloud>` and before `<id:…>`. A trailing `--- assets ---` block (between keys and layout) holds `key:` entries with `src`, `w`, `h` (optional `alt`). It round-trips byte for byte, and edited entries are rewritten canonically.
- The image fills the node width (8px inset, 11px radius) and keeps its aspect ratio, capped at 1.25 × width with a centre crop. The default thumb text width is 264. Missing or unsafe sources draw a placeholder.
- Safety: only `att:` (through `resolveImageSrc`), `https:` without userinfo, and raster `data:image/*;base64` are allowed. SVG data is sanitised by a fail-closed allowlist. `data:` is honoured only inside the assets block, and `javascript:` and everything else are refused.
- Editors only (`nodeImages` and persisted widths): Create › Image… in the node menu (file picker), paste onto the selected node, or drop onto a node. Each adds a thumbnail child. Host hook `onImageAdd(file, node) => Promise<{src,w,h}>`; the default is a data URL. Read-only shows none of this.
- A selected thumbnail shows a dashed frame and one square handle at the bottom-right. The handle is the width grip: it sets layout `w`, clamped to 120–480, and the height follows. Thumb nodes have no separate width grip.
- Handle API: `addImage`, `setThumbWidth`, `nodeMenuEntries`.

## 0.5.20 — 2026-11-04

Branch colour (Colin, 4 Nov). Replaces the 0.5.19 per-node-only default (Q13).

- A node colour now paints its whole branch, in Map and Outline. The nearest coloured ancestor wins, and a descendant's own `<color:…>` tag overrides it for its sub-branch. Untagged descendants simply inherit. The `color` field stays per node; only rendering inherits.
- Default `<color:role>` / `<colour:role>` tints only the node borders (Map pill stroke, Outline row bar) and the connector lines in that branch (`map-edge edge-colour edge-colour-<role>`, 60% opacity). No wash. Existing tags render this way.
- New opt-in `:fill` flag, `<color:moss:fill>` (or `<colour:moss:fill>`), adds the wash (Map 16% pill fill / highlighter fluoro; Outline 12% row tint / highlighter title). It is inherited with the colour unless a descendant's own tag overrides it. Round-trips with the spelling kept. New field `OutlineNode.colorFill`.
- Fill toggle: the Map node menu shows **Fill** (off by default) on a node with its own colour. New helper `setColourFill(node, on)` and handle method `setNodeColourFill(id, on)`. Clearing a colour also clears fill.
- Clouds: a plain `<cloud>` on a coloured node or inside a coloured branch takes the branch colour (translucent fill plus thin stroke; Outline cloud bar too). An explicit `<cloud:role>` still wins, and clouds in uncoloured branches stay neutral grey.
- iThoughts look: node fills stay plain unless `:fill`. Coloured clouds are a thin 1px outline in the role with a very light fill (6%, was 14%).
- New collapsed cue: a collapsed node with hidden children gets a rounded `map-collapsed-ring` around the pill in its branch colour (neutral `--of-collapsed-ring` / muted when uncoloured). It goes away on expand.
- Time leaves stay green (no colour class, no coloured connector).
- No way to stop inheritance yet (skipped: it would need new tag grammar).

## 0.5.19 — 2026-11-04

Node colours (Design UX 2026-11-04, EP-31…EP-37), coloured named clouds, and swappable palettes.

- New host option `nodeColours` (default `false`). It adds colour swatches to the node menu and to the icon picker. With `nodeClouds` also on, a cloud root gets **Cloud colour** swatches. Swatches are grouped **Forest** (None first) and **Highlighter**. The left and right arrow keys run across both groups.
- New host option `colourPalette` (default `'forest'`). It picks a named set of `--node-*` tokens and adds `of-palette-<name>` to the host. Tags store the colour **role**, so switching palettes recolours the map without editing the text. A new palette needs only a token table: a label, plus a dark and a light hex for each role. Register it with `registerNodePalette`. Forest ships as the CSS default, and other palettes inject one scoped `<style>`. The Highlighter group is shared by every palette.
- Tag `<color:role>` (`<colour:role>` also works and is kept as typed). It goes before `<cloud…>`, which goes before `<id:>`, with the same spacing rules as other tags. Hex values and unknown names stay as caption text. New field `OutlineNode.color`.
- Forest roles: moss, fern, pine, lichen, bark, plus brighter flicks of water (creek), fire (ember) and rock (slate, stone). Highlighter roles: lemon, lime, flamingo, tangerine, aqua.
- The earlier generic names are read as aliases and written back as the role: red→ember, amber→lichen, green→fern, teal→pine, blue→creek, violet→slate, pink→flamingo, grey/gray→stone.
- Map: a 2px token border and a 16% wash on the pill. Highlighters get a 92% fluoro wash with dark ink text (#0b1a21). The selection ring is a separate offset rect, so a coloured pill keeps its colour when focused. The pill's accessible name ends with the colour label.
- Outline: a 3px inset bar on the row (a dot under `.of-dense`). Highlighter titles get the fluoro background. A screen-reader-only colour name is added. A forced-colors fallback is included.
- Named clouds (`<cloud:creek>` etc.) paint from the palette, including aliases. `<cloud>` and unknown names stay neutral.
- Contrast, tested from the CSS: every edge token is at least 3:1 against the pill and the canvas in both themes. Label text is at least 10:1 on the wash, or dark ink at least 10:1 on a highlighter. Creek (water) differs in hue from the #6cb6ff selection ring.
- Defaults chosen: colour applies to one node only, with no inheritance (Q13). Time leaves ignore colour (Q14). Colour does not tint clipart (Q15).

## 0.5.18 — 2026-11-04

Node icon slot and emoji / Map clipart picker (Design UX 2026-11-04, EP-1…EP-30).

- One icon per node, in a fixed slot after the task box and before the title (beside the kind icon in the Outline). In the text it is the first token after the task marker: a Unicode emoji (stored as the character) or Map clipart as `:name:` (Unicode fallback on export). `<icon:name>` is read as an alias for `:name:` and written back unchanged. A lone emoji title, `:unknown:`, icon-pack names (`:lock:`) and emoji mid-title stay plain text. New field `OutlineNode.icon`.
- **Breaking for hosts that read `node.title`:** a line led by an emoji followed by text now puts that emoji in `node.icon`, not the title. Show `iconGlyph(node.icon)` before the title (the Map, Outline and 3D example do).
- Map node menu (`nodeIcons: true`, opt-in next to `nodeMenu`): `Icon…` opens the panel on the Map tab, `Remove icon` clears; Ctrl/⌘+. opens it for the selected node; `map.openIconPicker(id?)`. Map pills are SVG text, so clipart shows its fallback emoji there.
- Picker: quick row (6 + ＋), 320×360 panel with search, category strip (Recent, Pinned, Unicode groups, Map), Pinned and Recent sections, 8-column grid (7 × 44 px on touch sheet), footer with name, Pin, Remove icon and ?. Keyboard: arrows, Enter, Shift+Enter keeps open, P pins, Tab cycles, Esc steps back to the row then closes, typing goes to search. Live region announces. Reduced motion respected; light theme.
- `:` typeahead (~6 rows, name + keyword match, recent first; Enter/Tab insert, Esc leaves the text, `:pizza:` typed in full resolves) in the CodeMirror text editor and for any textarea via `attachIconTypeahead`. Toolbar button: `createIconToolbarButton`.
- Emoji render with the system font (no bundled images). Names and keywords: Unicode emoji-test 16.0 groups + CLDR 45 English annotations (Unicode licence), in a lazily loaded module (`loadEmojiData`; inlined in `editor.bundle.js`). Map clipart: 20 self-authored `currentColor` SVGs.

- **Cloud regions (EP-38…EP-43).** `<cloud>` / `<cloud:name>` trailing tag on a branch root (Q16) wraps the subtree on the Map in an angled hull: convex hull of the padded (12px), corner-chamfered pills, vertices rounded 6px, single neutral fill (14%) and 1px stroke (`--of-cloud-fill` / `--of-cloud-stroke`). Live on every paint; a folded branch shrinks to its pill; nested clouds inset 6px and paint above the outer one. Sealed / record regions (mapRegion.ts) stay dashed rects with their icon and paint above every cloud. Node menu `Cloud` checkbox (opt-in `nodeClouds: true`). Outline: 3px left bar on cloud rows (`of-cloud`, `data-cloud`). New exports in mapRegion: `cloudHull`, `cloudPath`, `cloudSvg`, `cloudPad`.

## 0.5.17 — 2026-11-04

- Typing in an open secure zone scrolls that zone's caret, and only when the row is outside the visible band. The outer editor's caret stays on the sealed line. A draft-save pause no longer pans the page to that line. A soft keyboard is not treated as visible space: the text pane moves only far enough to put the caret above it, and the window scroll is put back.

## 0.5.16 — 2026-11-04

Seal v3 unlock-screen fixes (Design UX spec). No change to the seal format, save, re-seal or unlock of v1/v2/v3 seals.

- Wrong key and damaged are separate states. A wrong passphrase shows "Wrong passphrase", keeps the field, and shows the back-off ("Try again in 12s"). A seal that fails its checksum shows "Seal is damaged": no retry, no back-off, and it does not count toward the back-off. The explanation sits behind "?". Root cause: `DamagedSealError` does not extend `SealError`, and the session mapped every unlock failure to `bad-pass`. New error code `damaged`, new export `sealErrorCode(err)` for the host's key-picker path.
- `mountUnlockPrompt({ restoreEarlier })`: a host hook that offers "Restore earlier version" on a damaged seal, only when `available()` is true. The host confirms before it overwrites anything.
- New keys: `MIN_NEW_PASSPHRASE` (16), `passphraseStrength` ("Too short" / "OK"), `generatePassphrase()` (5 words from the EFF large wordlist, CC BY 3.0 US, via `crypto.getRandomValues`, unbiased). Unlock never checks length: shorter existing passphrases still open.
- `idleLockText(ms)`: "Locked after {n} min idle" from the note's real `autoLockMs`.
- Shorter wording: zone header "🔓 {label or kid}" (no "Secure zone", no "memory only"), sub line "Unlocked · this tab only" with the old sentence behind "?". "Remove seal" keeps "Keep sealed" as the focused default.
- Labels: `keyLabel(kid)` option on the unlock card, zone chrome and status chip (falls back to the kid; the Map keeps the kid). More ▾ → "Rename…" (`onRename`), and `mountRenameForm` (Label, optional Search content marked "Not encrypted · searchable by the server", device-side secret warning via `looksLikeSecret`). The package stores neither field; the host keeps them outside the outline block.

## 0.5.15

- Map ticks name their row for certain. The Map passes a reference (the row's id, its path from the shown top row, and its title). The doc resolves that reference against a parse of the whole note: first the written `<id:N>` or `__tmp-N` session id, then the path, and last the 0.5.14 ordinal. Every step checks the title. "View from here" now ticks the right line.
- If no candidate carries the row's title, the edit is refused. The text is left untouched and a `refused` event fires, so the host can tell the user. It never edits the wrong line.
- Saving inside an unlocked secure zone (Save & re-seal or the autosave) no longer moves the Text pane. Before, Save blurred the zone, its layout pass ran untracked, and CodeMirror's pin of the pane to the widget's bottom stuck (the flash to the bottom). The caret snap then scrolled to "nearest", which left the caret row at the top edge. Now the pane is always put back, and the caret row returns to the same place on screen.
- New exports: `resolveMapRef` and `mapRefOf`. `onMainTaskToggle` and `toggleTask` take a `MapNodeRef`; a plain number still works as an ordinal.

## 0.5.14 — 2026-11-03

- A Map tick on a row added since the last save, or on a nested row below it, now toggles that row's checkbox in place. Before, the tick looked the row up by a session id in a fresh parse of the text; the host keeps a row's session id across edits, so after an insert the id named another row or none, and the tick did nothing or hit the wrong line. The Map now passes the row's place in its own outline, and the text edit uses that line when no `<id:N>` is written.

## 0.5.13 — 2026-11-03

- Typing on a row at the bottom of a tall open zone no longer scrolls the text pane to the top of the zone. The caret stays on the row being edited.
- A format write-back or a save that rebuilds the zone keeps that caret row on screen. The Save button may take focus; the pane still moves only far enough to show the row.

## 0.5.12 — 2026-11-03

- Typing in an open secure zone no longer scrolls the text pane to the bottom of the zone. The caret stays on the row being edited. A wheel, touch, or drag still moves the pane.
- Follow in text on a row near the top of a tall open zone shows that row. The pane does not stay on the lower half of the zone widget.

## 0.5.11 — 2026-11-03

- A session id is `__tmp-7`. The same series is used on the main outline, in an open secure zone, and in a nested submap. It is not written into the note.
- A width, a payload, a fold that must be saved, or Copy link mints a normal id such as `<id:7>` instead of saving the session id.

## 0.5.10 — 2026-11-03

- Follow in text: map focus on a row inside an open secure zone moves the grey caret to that row, including a row whose id is only a session id and is not written as `<id:>`. The zone does not take keyboard focus.
- Typing in the secure zone keeps the caret on the row being edited. The text pane scrolls only far enough to show that line. It does not jump to the bottom of the pane.

## 0.5.9 — 2026-11-03

- Folding a line typed without a bullet replaces that line. `done` becomes `- done (+)`. The original line is not left in place.
- Tab on the first row after a nested `<enc:>` line indents up to that seal's own indent. It still will not put a child under the seal.
- A checkbox written as `[]` or `[ ]` with no leading `-` draws and ticks in place. The dash is not added.

## 0.5.8 — 2026-11-03

- Map: resizing a pill inside an open sealed region grows it from the column's left edge, and the caption wraps to that width.
- Map: Fit text, 1 line, 1 line siblings, 1 line at this level, Wide, and Auto on a submap pill write that child's `layout.w`. Auto clears it. The host note is not rewritten.
- Follow in text: focus on a node inside an open seal moves the caret to that row in the secure zone, without taking focus.

## 0.5.7 — 2026-11-02

- Map: ticking a checkbox edits that source line. The id on a main-map row is a session id, so the lookup for `<id:>` missed and the map re-serialised the note. `[]` is an open task, but it does not round-trip to `[ ]`, so that re-serialise inserted a new line and left the original. A tick now accepts `[]` and, when the id is only a session id, edits the outline line that id belongs to. Duplicate labels and a line inserted above still hit the clicked line. A missed line is left unchanged.
- Submap: folding a branch inside an open sealed region writes `(+)` into that region's text, the same marker the main map writes. The next unlock stays folded. The cloud pill's own fold is still only on screen.

## 0.5.6 — 2026-11-02

- Map: a task inside an open region uses the same lead as a main pill. The caption starts after the checkbox (`TASK_LEAD`), and a plain caption uses the same side pad. The old region paint added another 12px after the lead, so the check sat on the curve and the caption started late.
- Map: a selected pill inside an open region shows the same corner width grip. Dragging it stores `w` on that child and marks the region dirty, so the next re-seal keeps it.

## 0.5.5 — 2026-11-02

- A layout block left with an empty `fold-:` and `collapsedMarker` no longer grows a second pair when a later write adds a real fold id (unseal, or folding the branch that was just inlined). Those two lines do not round-trip, and the merge was keeping them beside the new `fold-: 12`.

## 0.5.4 — 2026-11-02

- Save & re-seal of a legacy of-seal-v2 payload writes of-seal-v3 even when the plaintext did not change. An unchanged v3 payload is still a no-op.
- Tab and Shift-Tab inside an open sealed zone stay in the zone. Tab from Save, Lock, or the zone help focuses the zone editor. Shift-Tab on a line that is already at the left edge outdents the sealed line in the note.

## 0.5.3 — 2026-11-02

- The text editor hides the locked trailer (payloads, keyring, keys, layout) behind one pill. The pill is closed until opened. The note text is unchanged either way.
- Opening the pill shows that block read-only. A change that starts on the fence is dropped. A change that starts in the outline and runs into the fence still keeps only the outline part, so a paste cannot replace the trailer.
- `protectTrailer: false` leaves the trailer visible and editable, with no pill.

## 0.5.2 — 2026-11-02

- A new seal writes its base64url on one line between the BEGIN and CRC lines. Readers still open a seal wrapped at 76 characters, or any other wrap.

## 0.5.1 — 2026-11-02

- Remove seal tells the host which branch was inlined. The change event carries `unsealed` (the branch id). The zone More button and `removeSeal` both emit it, so a host can allow that payload to leave the note.

## 0.5.0 — 2026-11-02

- of-seal-v3. The envelope binds only its own header: magic, version, alg, HKDF id, salt, kid, seal id, and payload role. Note, owner, node, parent, and caption are not inputs. A block copied out of a note opens with outline-fold and the key.
- Each seal uses a fresh 128-bit seal id, a fresh DEK, and a fresh IV. The DEK wrap is AES-256-GCM with that header as AAD. v1 and v2 still decrypt with their original context, and the next save writes v3.
- Text form: `-----BEGIN OUTLINE-FOLD SEAL-----`, base64url at 76 characters, an 8-hex CRC-32, `-----END OUTLINE-FOLD SEAL-----`. The CRC is checked before decrypt. A miss is "damaged in transit". A decrypt miss is "Can't unlock". Readers ignore indentation, wrapping, CRLF, and leading `> `.
- New Argon2id keyring headers are PHC-style (`$argon2id$v=19$m=65536,t=3,p=1$<salt>`). The wrap AAD is the keyring header. Legacy query headers and v2 wraps still open. Salts under 16 bytes and Argon2id below 32MiB/t=4 are rejected.
- `portableCopy` keeps payloads and the keyring. `cleanCopy` is the visible outline only.
- Spec and vectors: `docs/seal-v3.md`, `tests/seal-v3.test.ts`.
- The text editor marks the caret line (`.cm-activeLine`, grey). With Follow in text on, a Map focus update moves that caret, so the row highlight follows. With Follow off, Map focus leaves the caret row where it is.

## 0.4.20 — 2026-11-02

- Fix (blank list lines multiply on a Map tick or fold): a blank `- ` / `* ` / `+ ` item is a node with an empty caption. `parse` used to drop it, so `serialize(parse(text))` had no such line while the Map view (session id minted onto that line) serialised one. `mergeKeeping` inserted a fresh copy on every `commitView`. The text editor showed the copies; the Map kept the previous single node because a `map` write does not reparse. Repeated ticks and folds are idempotent.
- Argon2id floor is the SR-007 mobile fallback m=32768 (32MiB), t=4. The old 19MiB/t=2 header is rejected. The default profile m=65536, t=3 still passes. A header must meet the default profile or the fallback profile.
- Tests: `blank-dup-0420` (minted view, tick and fold, one blank line). `follow-one-way-0418` caret test is no longer skipped.
- A zone autosave waits for an autosave already in flight, then re-checks the plaintext. `saveNow` and the debounced `save-needed` could both encrypt before either stored `lastAuto`, so the later write replaced the `auto-ct` the failed save had already captured.

## 0.4.17 — 2026-11-02

- A sealed line's visible caption IS its public label: a user-editable, plain-text description. Editing it in the text or the Map updates the payload's `pub` (parse and serialize both sync caption -> `pub`; a blank caption shows "Sealed branch" and drops `pub`). Never refused: fold, tick, drag and rename after a caption edit all save.
- `pub` is outside the ciphertext and not bound into the AEAD (the of-seal-v2 AAD binds the cipher label, not `pub`), so a label change needs no key and leaves `ct` byte-for-byte unchanged. Re-seal of an open branch keeps the live label (no longer restores the label from open time).
- Sealed-save guard: the caption-vs-label rule is removed (also from `validateSealedBranches`). Still strict for real leaks: plaintext children under a locked sealed line, missing id/duplicate id, missing ciphertext or kid, orphaned payloads, bad ct.
- Text merge matches a sealed line by its `<enc:…> <id:…>` tag, so a structural write never duplicates a sealed line.
- Map: the task glyph no longer intercepts pointer events over its hit area (fixes the react-live e2e tick test, red since 0.4.14).

## 0.4.16 — 2026-11-02

- A save error never breaks the Map: the doc owner's root write (`writeRoot`: ids, seal, zone) catches a refused serialise (e.g. the strict sealed-save guard after the sealed line's caption was edited in the text), keeps the text as the user left it, and reports it as the save error in `status()` instead of throwing into the caller. Guard unchanged.
- Tests: `map-task-sealed-0415` adds caption edit → Map tick → editor text `[ ]`→`[-]`, editor ☐ → Map repaint, refused whole-doc commit reported via `onHold` with the Map still painting. CI: the `zone-keys-0413` CSS check reads `dist/` only when built (CI runs tests before build; red since 0.4.13).

## 0.4.15 — 2026-11-02

- Fix (Map checkbox tick lost with `SealedSaveError: sealed line caption is not its public label`): a note can hold a sealed line whose caption is not its public label (e.g. re-captioned in the text). The Map tick did `setDoc(toggleTask(doc))`, so the host re-serialised the whole doc, the strict sealed-save guard (unchanged) refused, the error was thrown into the click and the tick was dropped. Now the tick is a one-character text edit through the doc owner: new pure `toggleTaskLine(text, id)`, `doc.toggleTask(id)`, and `mapOptions()` supplies `onMainTaskToggle`, which `applyTaskToggle` prefers (falls back to `setDoc` for hosts without it). `onTaskToggle` / `onAction` still fire.
- Fix (☐ in the text editor and in an unlocked zone did nothing): since 0.4.12 the marker is a display-only replace widget with no event handling. Now the CodeMirror checkbox-widget pattern: `TaskGlyph.ignoreEvent() → false` (+ `role="checkbox"`, `aria-checked`), and a `taskGlyphs` mousedown handler cycles the marker open → pending → done → open (as the Map) as a normal user edit (`toggleTaskAt`), so it saves like typing; in a zone it goes through the zone listener and marks the session dirty.
- Test host (`tests/_host.mjs`, mirror of the Audroam host): `commitView` reports a refused serialise through `onHold` instead of throwing into the Map's click.
- Tests: `task-click-0415`, `map-task-sealed-0415` (both fail on 0.4.14). Manual real-browser check (not CI): `scripts/manual/follow-check.mjs` (Map → editor follow, pause while typing, Map / editor / zone checkboxes, fold).

## 0.4.14 — 2026-11-02

- Fix (↑ below an open zone jumped to the top of the doc, real browsers only): the zone block widget had vertical CSS margins (`4px 0 8px` from the editor theme, `2px 0` from the stylesheet). CodeMirror measures a block widget with `getBoundingClientRect`, which excludes margins, so every line below the zone sat ~12px lower on screen than in CM's height map. `cursorLineUp` aims half a line above the caret; the height map put that point back on the caret's own line, so CM's vertical scan treated it as line padding and kept stepping up, skipping the zone widget, to the doc start. ↓ was unaffected (it aims below). Fix, the standard CM way: no vertical margin on the block widget (`.cm-content > .of-secure-zone { margin-top: 0; margin-bottom: 0 }`, horizontal indent kept), and the outer editor `requestMeasure()`s once the zone mounts and whenever the zone resizes (`ResizeObserver`). The boundary hook, task glyphs and `estimatedHeight` were not the cause.
- The zone no longer shows blank lines above its root row (`zoneShowRoot` trims them).
- Tests: `zone-arrow-0414` (happy-dom: no vertical margin rule on the widget, re-measure after mount, leading blank trim). Real-browser check (manual, not CI): `scripts/manual/arrow-check.mjs` drives headless Chromium over the built dist, ↑ / ↓ from every line around an open zone, plus after the zone grows.

## 0.4.13 — 2026-11-02

- Fix (zone Tab broke the Map, Save / Lock hung): the zone's `updateListener` re-parsed the zone text with no ids, so every new row was keyed by its preorder position in the Map; position 4 collided with the anchor id `4`, drew `t` as the region root and dropped the header. A zone line as shallow as the root (or above it) also gave the child doc two roots, and `viewer.isDirty()` / `snapshot()` threw inside `sessions.save` before its `try` and inside `lock`; the sealUi buttons `void` those promises, so the status stuck on Unsaved. New pure `parseZoneText` (`src/zoneText.ts`): always one root (malformed lines nest under the nearest shallower line, extra roots under the anchor row), root keeps the anchor id, every id-less row gets a session id (`zN`, `autoId`, never serialised) carried by preorder position while typing.
- Save / Lock always settle: `snap()` never throws (an unsnapshottable viewer reads dirty), `save` runs fully inside `try` with a timeout (`saveTimeoutMs`, default 15 s, `settleWithin` exported); a failed or stuck re-seal tries an encrypted autosave of the open plaintext, then shows `save-failed` with the viewer still open. `lock` never rejects; a failed save keeps the zone open with the edits.
- Editor keys rebuilt on CodeMirror's standard pieces (Colin, structural; bugs 2, 4, 5). What was non-standard and is gone:
  - the open zone was a point block widget after the `<enc>` line, so the anchor line stayed visible next to the zone's own root and CM's vertical motion skipped the widget; it is now a block **replace** decoration over the whole anchor line, from the StateField, with `estimatedHeight`.
  - custom ArrowUp / ArrowDown keymaps in the main text (`zoneNav`, `Prec.high`) that re-implemented line motion with manual line lookups; removed. Main text uses CM's default `cursorLineUp` / `cursorLineDown`. One boundary hook remains: a keyboard move from the line next to an open zone onto it focuses the zone (first line from above, last from below), and ↑ / ↓ at the zone's first / last line hand the caret back.
  - host-provided Enter / Tab hooks (`onEnter`, `onTab`) applied as text splices, a custom Tab (`mainTab`, `indentBreaksTree`, `zoneTab`, `zoneIndentChanges`) and a `Prec.high` Backspace; removed. `onEnter` / `onTab` are now ignored (deprecated).
  - New `outlineKeys` (same keymap in the main text and every zone, document lines only): Tab / Shift-Tab = `indentMore` / `indentLess` with the doc's `indentUnit`; Tab refused (handled, no change) past previous line + 1 unit or under a sealed `<enc:…>` line; always handled so focus never moves. Enter continues the list marker, outdents an empty item, else `insertNewlineAndIndent`. Backspace on an empty item: marker → outdent → join (`emptyItemBackspace`).
  - Edits cannot land on the hidden anchor line of an open zone.
- CSS: `.map-region-locked > rect:not(.map-fold-hit)` also excludes `.map-task-hit`.
- Tests: `zone-keys-0413` (pure zone parse; Tab on a zone task + Save + Lock settle; malformed zone saves; unsnapshottable viewer fails visibly and keeps edits; `settleWithin`; ↑ / ↓ both ways through CM default motion; Tab / Shift-Tab / Enter / Backspace sequences; a structure guard (block replace + estimatedHeight, no custom main-text arrow / Tab / Enter / Backspace handlers); CSS rect guard on src + dist), all through `mountTextEditor(container, doc)` with Audroam's own Enter / Tab hooks.

## 0.4.12 — 2026-11-02

- Fix (Map region tasks, dark square): the zone CSS rule `.map-region-node > rect:not(.map-fold-hit)` painted every rect in a region pill, including the full-height task hit rect, as a bordered dark pill that covered the checkbox glyph. The pill body now carries `.map-region-body` and only it is painted; task/fold hit rects stay transparent.
- One task lead renderer for main Map and region pills (`taskLeadSvg`: hit + 14 px glyph, same markup); region toggles still go through `onRegionTaskToggle` (re-seal path).
- Task glyphs are display only, one decoration (`taskGlyphs`, `zoneTaskGlyphs` kept as alias) in the main editor and every zone editor; stored text stays `[ ]` / `[x]`. A leading `☑` / `☐` typed in a zone or found in an old payload normalises to `[x]` / `[ ]` (`normalizeTaskMarkers`, on zone parse and on sealed-view load).
- Tests: `map-region-task-0412` (region vs main task markup equal, transparent hit, body class, CSS guard), `task-glyphs-0412` (pure normalise, main + zone decoration, typed glyph stored as ASCII, legacy glyph payload).

## 0.4.11 — 2026-11-02

- Fix (bugs D/E, typing reverted / stripped): a structural write-back (zone re-seal on autosave, id fixes, remove seal) re-serialised the whole note, dropping an empty `- ` node the user was writing, trailing spaces and blank lines, and pushed that into the editor. `writeRoot` now applies only the lines the root change touched (`mergeKeeping(prev, normPrev, next)`, new, exported); everything else stays byte for byte.
- Host contract: `commitView` (Map / Outline writes) uses the same merge and is refused while the view doc predates the latest typing (`markView()` after each parse).
- Tests: `keep-typed-0411` (pure merge; edit + Enter + type + empty node + trailing spaces + dirty zone survive autosave and reload byte for byte; Map write keeps them; stale view refused).

## 0.4.10 — 2026-11-02

- Fix (anchor id): a payload never carries the anchor's `<id:N>`. `stripAnchorId` runs on seal (`innerText`), on viewer load and in the re-seal snapshot; a legacy payload that has it opens clean, reads dirty, and the next re-seal writes it without the id.
- Fix (zone Tab): Tab / Shift+Tab in a secure zone always indent / outdent with the zone's own indent unit (`zoneIndentUnit`, `zoneTab`). The host `onTab` goes first; when it declines (null) the built-in edit runs. Neither key ever leaves the zone or moves focus.
- Fix (Map region tasks): rows in an unlocked region draw `- [ ]` / `- [x]` with the main Map's task glyph and hit target (`resolveTask` + `taskGlyphSvg`, now carried on `PlacedBox.task`), and a click toggles through `applyTaskToggle` → `onRegionTaskToggle` (the re-seal path).
- Tests: `anchor-strip-0410` (pure strip, load, re-seal), `zone-tab-0410` (pure unit/changes, no host onTab, host returning null, focus kept), `map-region-task-0410` (glyphs, aria state, click toggles by scoped id).

## 0.4.9 — 2026-11-02

- Fix (C, ids): one id allocator in the doc owner (`createIdAllocator`, `doc.mintId()`, `doc.idsInUse()`) over the root doc, every unlocked region and the anchor ids. A region root row mirrors its anchor and is exempt; any other duplicate (hand-typed in Text or in a zone, or arriving on unlock) keeps the older node's id and renumbers the newer one, or is flagged and left alone when a `<r:…>` / `#id` link names it. New `ids` event (`IdDiagnostic`). Minted ids are never reused.
- Fix (C, zone): the zone's first line is the anchor row and shows without `<id:N>` (`zoneShowRoot`); the parsed zone root always keeps the anchor id (`zoneRootId`). Sealing never wrote the anchor id into the payload (contract test).
- Fix (B4, zone): Enter / Tab / Shift-Tab in a secure zone run the host's `onEnter` / `onTab` on the zone view (`applyEditTo`); Tab used to move focus to the footer buttons.
- Fix (B2, zone): `[ ]` / `[x]` / `[-]` markers render as ☐ / ☑ / ▣ glyph widgets (`zoneTaskGlyphs`); the text is unchanged.
- Fix (B1, zone): a zone widget re-render (width change, refresh) hands the old view's selection and focus to the new view, so the caret no longer vanishes.
- Tests: `zone-049` (real mount: caret survives re-render, glyphs, no keyring/payload in zone before/after save, Tab/Shift-Tab through host onTab, root line) and `ids-049` (anchor mirror, hand-typed duplicate in zone and in Text, minting after unlock, linked duplicate flagged). The 0.4.5 zone tests only grepped source and never mounted a zone.

## 0.4.8 — 2026-11-02

- New `createOutlineDoc({ text, ctx, serializeRoot?, debounceMs?, timers?, ... })`: the single owner
  of the note text, its parsed root and the seal sessions. Events: `change {text, rev, source}`,
  `save-needed {rev, reason}`, `status`, `caret`, `reveal`, `seal`. `serialise()` returns the text
  to persist for a rev (open dirty zones autosave as `auto-ct`, never plaintext; throws
  `SealedStateError` when a zone cannot be shown); the host acks with `saved(rev)` / `failed(rev)`,
  so an edit made while a save is in flight stays dirty. Zone re-seals and Remove seal reach the
  text through the doc (the 0.4.5 bug 11 loss path cannot recur).
- `mountTextEditor(container, outlineDoc, opts)`: the editor binds to the doc instead of a
  `<textarea>` (no value shim, no input events). Key hooks get plain `(text, from, to)` and return
  an edit; new handle methods `selection`, `selectionEnd`, `setReadOnly`. The textarea form stays
  for older hosts.
- Tests: doc-owner contract tests (typing → save-needed → serialise → saved; zone autosave without
  plaintext; failed retry; in-flight edits; Map tick/fold; idle lock while dirty; fresh IVs; no
  textarea; Remove seal) against the Audroam adapter copy.

## 0.4.7

- Data safety (Colin QA): the Text secure zone re-syncs its text when the child doc changes
  outside it (Map/Outline [ ] toggle, restore), so a later keystroke cannot write stale text back.
- Map: [ ] on a row inside an unlocked cloud toggles it via the new `onRegionTaskToggle(scopedId)`
  option (it did nothing: the scoped id is not in the root doc). Hosts mark the region dirty; Save re-seals.
- Tests: zone edit → Save & re-seal → reload → decrypt round trip; the stale-save-hook loss
  mechanism; cloud [ ] toggle round trip.

## 0.4.6

- Text secure zone (data safety): a zone that cannot render no longer throws out of CodeMirror (that aborted the post-unlock refresh and left Text on the raw `<enc>` line while the Map showed the open branch). It renders a recoverable "saving is paused" error with Retry, fires `of-zone-error`, and `TextEditorHandle.zoneProblems()` lists unlocked regions with no working zone so hosts hold saves. Zones also refresh on `save`.

## 0.4.5 — 2026-11-01

- Fix (Text, secure zone): caret visible in the nested zone editor. The main editor's `drawSelection` hides the native caret for every `.cm-content` under it, and the nested view drew none; it now has its own `drawSelection` and `--of-caret` colour.
- Fix (secure zone footer): More ▾ / Lock now were white text on `#fff` in a dark host. `.of-sz-btn` now paints from `--of-sz-btn-bg` / `--of-sz-btn-ink` (dark default, light under `.of-theme-light`).
- Fix (secure zone): the zone edits only the branch outline. Trailing blocks (keyring, nested payloads, keys, layout) are split off (`splitZoneText`) and re-attached on save, never shown or editable.
- Fix (Text): ↑ on the line after an open zone lands on the zone's last line, ↓ on the `<enc>` line enters it, and ↑/↓ at the zone edges leave it. CM vertical motion skipped the block widget.
- Fix (Map): connectors between nodes inside an open region cloud (`innerRegionEdges`), light mint `--of-region-edge` on the dark green.
- Fix (Map): the folded region pill shows only 🔒/🔓 (Unlock tooltip, k1 chip) instead of repeating the anchor caption, and is sized by `foldedRegionPill(fontPx)` so the text no longer crowds the right edge.

## 0.4.4 — 2026-11-01

- Fix (Text): unlocking a sealed branch now shows the nested secure-zone editor. `secureZoneChrome` called `btns.removeChild(moreBtn)` after `moreBtn` had already been moved into the More wrapper, so `SecureZone.toDOM` threw, the refresh transaction was dropped, and the line stayed in the locked green style. Covered with a task-marker line (`- [-] Sealed branch <enc:k1> <id:16>`) happy-dom test.
- Fix (Map): the unlocked sealed anchor pill was a blank white box with a white square. `.map-node.is-unlocked-anchor > rect` painted every rect (pill and fold hit box) a pale fill that hid the light caption. Now only `.map-pill` is styled: the normal dark pill with a green stroke, and the caption reads `🔓 <caption>` while open.
- Map: text inside an open region uses the normal node font size (was a fixed 13px while pills were sized for the node font).
- Map: the `🔓 ` mark is part of the anchor caption that `pillSize` measures, so the pill widens to fit it (replaces the post-paint DOM insert).
- Dev: happy-dom devDependency for DOM tests; `scanEnc` exported for tests.

## 0.4.3 — 2026-11-01

- Fix (P0): typing in Text no longer jumps the caret. `mountTextEditor`'s `setDoc` (also behind the textarea `value` setter) now applies a minimal prefix/suffix diff (`minimalChange`) instead of replacing the whole doc, so selection and history survive a host round-trip.
- Sealed zones: 🔒 Lock and More ▾ tools in the unlocked zone header (Map cloud: `onRegionLock` / `onRegionMore`; Outline: `data-seal-lock` / `data-seal-more`). Map pill reads 🔓 while unlocked; unlock is announced.
- Text: a locked `<enc>` line renders as a green secure zone (`of-cm-sealed-line`); click calls `onUnlockZone(region, el)`.
- Theme vars `--of-seal-bg`, `--of-seal-ink`, `--of-unlocked-ink` for dark hosts.
- Guard: zone refresh kicks are coalesced and skipped on a torn-down view; secure-zone widget destroy is idempotent (suspected source of a `removeChild` NotFoundError after unlock).

## 0.4.2 — 2026-11-01

- Fix: an unlocked sealed branch no longer renders the locked chrome (`•••• locked ••••`, Decrypt chip) above its plaintext. `composeOutlineDoc` marks the anchor clone `regionState: 'open'` and the region root `regionRoot`; `toHtml` draws the key pill (`🔓 k1`) and the green unlocked zone (`of-region-sealed`).
- Fix: the unlock card rules are scoped to `div.of-unlock`, so they no longer restyle the Decrypt chip button; card, button (Cancel label), input and key chips use host-themable `--of-seal-*` / `--of-chip-*` variables.
- Fix: Map Fit and the pan clamp include open region clouds.
- Map: the (+) on a locked sealed pill carries `aria-label`/title `Unlock <kid>`.

## 0.4.1 — 2026-11-01

- Fix: the Map node menu's `Follow in text` item is opt-in (`createMapView({ followMenu: true })`). In 0.4.0 it was on for every host, which put a checkbox first in the menu (Shift+F10 / ContextMenu focused it instead of the first action, Enter toggled it) and opened a menu on read-only lines without an id. The value itself still resolves resume → layout → on.
- New `dist/editor.bundle.js` (`@audroam/outline-fold/editor.bundle`, `loadEditorBundle(url?)`): the text editor with CodeMirror 6 bundled in, so a host imports only outline-fold. `mountTextEditor(textarea, opts)` mounts over a host textarea (value/focus/`input` kept in sync), draws secure zones for unlocked `<enc>` lines (`sessions`, `askPassphrase`), wraps zones at the layout's `autoWidth:` (`autoWidth()`), keeps edits above the trailing fences, and still takes host block widgets via `setRegions()`. The build fails if the bundle keeps any external or CodeMirror import.

## 0.4.0 — 2026-11-01

- Release of sub-map regions, region folding, unseal UX and seal drafts (merged feature/seal-draft). Host API exports: `parseScopedId`, `revealScopedId`, `composeOutlineDoc` (regionFold), `createSealSessions`, `openSealedBranch`, seal-draft helpers and `versionLabels`, `mountUnlockPrompt`; Map handle `setFocus`.


### Unreleased (feature/submap-regions-unseal, mockup pass 04/05)
- Unlocked region cloud: solid 1.5px #3d8a5f border, green tint, radius 12, "🔓 k1" label (resolves the open border question).
- Map node menu: "Follow in text" checkbox item (menuitemcheckbox, ✓), persisted via setFollowInText.
- Inline unlock card per 04; secure zone chrome reordered per 05; status chip "🔓 Unlocked · k1 · re-seals on save".
- New `promptPassphrase()`; examples and react-live use it instead of window.prompt.
- `<r:REGION:N>` refs draw as Map jump chips; click calls setFocus → revealScoped.
- Secure zone: Remove seal moved behind "More ▾", with a confirm step ("This stores the branch as plain text", red confirm), then the passphrase. Keyboard accessible; fits 390px.

## Unreleased — sub-map regions, unseal lifecycle, editor, host API

Spec: `docs/specs/20261101-submap-regions-editor-unseal.md`. Additive; existing exports unchanged.

- P1 host API: `createHostApi()` with typed `on(event)` / `dispatch(command)` (`OFEvent`, `OFCommand`).
- P2 sessions: `createSealSessions()` — one state machine per sealed region (`sealed → unlocking → unlocked → saving`, `error`); save re-seals with the same kid and mode; Lock now; auto-lock after 5 min idle (`autoLock: 5m|90s|off` in the layout block); unlock is per tab; nested branch with an unlocked key asks "Unlock this branch too?"; Remove seal always re-asks the passphrase.
- P3 regions: `createMapView({ getRegionHosts })` / `map.mountRegion()` / `unmountRegion()` draw child instances as clouds and reserve auto-pack room so nothing overlaps; scoped ids `regionId:nodeId`; `resolveRegionRef` (`<r:REGION:N>` → region root while sealed, node once unsealed).
- R1 region folding: region nodes get the normal fold slot, circle-+ handle, folded-count chip, fold-to-level menu and fold keys (←/→, Enter/Space/`.`, `*`, digits, Home/End, Esc back to the anchor) via the existing helpers; an open region gets a root handle that collapses it to its root pill with a count chip and restores the inner fold on unfold. One fold store `createRegionFoldStore()` keyed by scoped id (`regionId:nodeId`, `regionId` for the root), shared by Map (`createMapView({ regionFold })`, `map.regionFold`) and Outline (`regionOutlineBridge` / `composeOutlineDoc` / `commitOutlineFold`); never written into any payload. Record regions (`n:`) persist and resume (`MapResumeState.regionFold`); sealed regions always draw as the root pill (clicking it calls `onRegionUnlock`), and fold state inside an unlocked region is memory-only and wiped on re-lock (`bindRegionFoldToSessions`). `revealInRegions` / `revealScopedId` / `map.revealScoped(id)` unfold the path to a target and stop at the region root while sealed. `regionHostsFromSessions` accepts the store in place of the `folded` callback.
- Unsealed editing UX (seal-edit 04/05, mpe1 Unlock card): `mountUnlockPrompt()` replaces `window.prompt` — key-id title, password field, optional "Paste from 1Password" host callback (no secret handling), Unlock disabled while "Deriving…", back-off message after a wrong passphrase (`backoffMs`, default 1s→30s; `error` event carries `retryAfterMs`; state recovers `error → sealed`), Esc cancels; on screen at 390px (`clampPromptBox`: bottom sheet under 480px, clamped beside the anchor otherwise). Secure zone (`secureZoneChrome`, editor and `mountMemoryViewer`): "Secure zone · k1 · memory only" + `?` help, `Idle lock m:ss` countdown (`sessions.idleRemainingMs()`), unsaved/saved draft status, Lock now / Save & re-seal / Remove seal (always re-asks), dashed zone end. Global chip `mountSealStatusChip`: "🔓 Unlocked · k1 · re-seals on save". Map: unlocked anchor pill tinted green (`.is-unlocked-anchor`), open cloud labelled `🔓 k1`, `k1` chip on the locked pill.
- Text width: region pills, cloud captions and the secure zone wrap at the **host** map's `autoWidth:` (there is no separate `textWidth` key; `autoWidth` is it). An inner document's own layout block is kept byte-for-byte in the sealed payload but ignored for display — the host width wins. Region boxes size from the wrapped heights.
- Focus: `setFocus` command and `focusChange` event (`source: map|outline|editor|command`); `map.setFocus(id)` reveals the path (stops at a sealed region's root) and pans; `createFocusLink()` / `wireFocus()` share one focus state keyed by scoped id between Map, Outline (`attachOutlineTree({ onFocusChange }).focus(id)`) and the editor, with a loop guard. `reveal` / `focus` / `setFocus` commands go to `onFocusCommand`.
- Follow in text: on by default; the editor moves to the focused node and pauses 1.5s while typing (`followInText: false` turns it off). Persisted as `follow: on|off` in the layout block and `MapResumeState.follow`; precedence per-user resume → layout block → on (`resolveFollowInText`, `setFollowInText` writes both). The menu toggle itself is not yet drawn in the map menu.
- Open question: the open cloud keeps its existing dashed border; mockups may want a solid green one.
- P4 editor: optional `@audroam/outline-fold/editor` (CodeMirror 6 peer deps) with the secure-zone widget; `loadOutlineEditor()` imports it lazily.

## 0.3.1 — 2026-10-30

- Fix: Pages/e2e site failed to load any page importing `dist/` (`Failed to resolve module specifier "@noble/ciphers/chacha.js"`). `build:site` now vendors `@noble/ciphers` into `site/vendor/noble-ciphers/` and rewrites the specifier in `site/dist/`. Library `dist/` unchanged.
- Tests: Playwright per-test timeout lowered from 60 s to 15 s.

## 0.3.0 — 2026-10-30

- Sealed branches: format bump to `of-seal-v2` (a256gcm / xc20p, HKDF labels, `<enc:KEYID>`, wrapped `--- keyring ---`); `of-seal-v1` is decrypt-only for migration (`migrateSealedV1`).
- Dependency: `@noble/ciphers` 2.4.0 (exact pin) for XChaCha20-Poly1305; imported as `@noble/ciphers/chacha.js` (2.x ESM subpath).
- **Breaking:** `engines.node` raised from `>=18` to `>=20.19.0` (required by `@noble/ciphers` 2.x). CI already runs Node 22.

## 0.2.44 — 2026-10-16

### Alternate menus: right-click on mouse, long-press on touch / pen
- **Width corner:** a left click (or a still tap) on the corner no longer opens the width menu; it does nothing. Right-click opens it (mouse); a 500 ms long-press opens it (touch on a selected pill, pen). Left-drag / sideways swipe still resize. A long-press lift is swallowed (no select, no resize). `w` still opens it from the keyboard.
- **Fold handle** and **node menu** holds unchanged in meaning (tap folds / selects; right-click or long-press opens), now 500 ms (was 450) via the shared arbiter.
- Right-click on the corner gets `preventDefault` + `stopPropagation` (capture), so neither the browser menu nor a host's own node menu appears there; touch / pen platform long-press menus on the corner are swallowed.
- `.map-width-hit`, `.map-width-grip`, `.map-fold-indicator`: `-webkit-touch-callout: none`, `user-select: none`.

### Shared gesture arbiter (`src/altGesture.ts`)
- `ALT_HOLD_MS` (500), `ALT_RING_MS` (150), `altHoldSlop` (mouse 4 / pen 8 / touch 10 px), `altPressKind`, `altHoldsOpenMenu`, `altDragCommits`, `altArbiterStart` / `Move` / `Tick` / `Cancel` / `AllowsDrag` / `Release`. `LEVEL_HOLD_MS`, `LEVEL_RING_MS`, `levelHoldSlop` and `slopPx` now derive from it (pen hold slop 10 → 8 px).
- Direction-aware commit: a pan / drag / resize starts only when net displacement passes the slop **and** is ≥ 70 % of the path (`ALT_STRAIGHTNESS`); wobble keeps a long-press candidate alive up to 2.5 × slop (`ALT_WOBBLE_CAP`). Used by the canvas pan, label text-hold, fold-handle hold, node-menu hold, width corner hold, mouse/pen corner drag and touch corner swipe.
- A right-button / pen-barrel press never starts a pan, drag or resize.

### Tests
- Unit: `tests/alt-gesture.test.ts` (timing, slop, press kinds, hold → menu, drag → no menu, jitter vs deliberate drag, source wiring). Fold-level tests updated for 500 ms / pen 8 px.
- Playwright: desktop corner left-click no-op / right-click opens / right-drag no resize; touch corner tap no-op / long-press opens / swipe resizes without menu; jittery long-press on a pill opens the node menu without panning; deliberate pan opens no menu. Existing corner tests open the menu by right-click / long-press; hold waits 450 → 650 ms.

## 0.2.43 — 2026-10-16

### Width corner: click is a click
- A mouse press on the corner becomes a resize only after the pointer moves ≥ 4 px (`WIDTH_DRAG_THRESHOLD`, `passedDragThreshold`). A click with less jitter opens the width menu and writes nothing (stored `w` / `w-auto` untouched). Touch keeps its 10 px horizontal-intent gate; a still tap opens the menu and writes nothing.
- A real drag on a 1-line pill (1 line / 1 line siblings / all at this level) keeps the 1-line flag: it is saved as `w-auto: single-line-held` at the dragged width (not re-measured away). Picking **1 line** again restores re-measuring. The drag is still one undo step. `dragEntry`, `isSingleLineMode`, `W_AUTO_SINGLE_LINE_HELD` exported. Older parsers read the `w` fallback.

### Slim + Wider → Wide
- The Width row is now **Wide · Auto**. Wide widens toward the natural one-line width, capped at the single-line cap (map width at 100% − 48, ≤ 1400), never narrower than now; a hand-set `w` (no `w-auto`). `wideEntry` exported.
- Back-compat: `applyWidthPick(id, 'slim')` → Fit text, `'wider'` → Wide (`normalizeWidthPickKind`). Slim / Wider were never persisted as named modes, so saved files need no migration.

### Map-wide Auto width
- New layout-block key `autoWidth: 32ch | 48ch | 64ch | Nch | fit-view` (default 32ch, the old Auto). It sets the wrap Auto uses for every pill with no own `w` / wrapCh; per-node choices override it. `fit-view` ≈ characters that fit the single-line cap. Parsed, merged and serialized; `parseAutoWidth`, `autoWrapCh`, `AUTO_WIDTH_CHOICES` exported.
- The width menu has a third row **Auto width** (`Auto: 32ch`, `Auto: 48ch`, `Auto: 64ch`, `Auto: fit view`, ✓ on the current one) that sets it for the whole map (`setDoc` + `onChange`; not on the width undo stack).

## 0.2.42 — 2026-10-13

- **1 line siblings** is now state on every sibling, not only the ones that wrapped: each pill in scope gets `w-auto: single-line`, so a short sibling that is later edited past one line stays clamped and lines up with the rest (re-measured on render).
- New width pick **1 line: all at this level** (key `v`): the same state on every pill at the pressed pill's depth across the whole outline. `levelScope`, `isOneLineScopeKind` exported; `oneLineEntry(m, { always })`.

## 0.2.41 — 2026-10-13

Clean map: no package-made bold, and secondary chrome behind a `details` option.

### No bold label text
- Open / in-progress task labels are weight 400 (were 600 since 0.2.38, K4). They keep the 2 px task stroke and the task box; done keeps 1 px muted text. Measurement no longer uses the semibold scope for tasks (`isTaskEmphasis` is still exported).
- The time-leaf kind letter `T` / `S` is 400 (was 700); it keeps its green.
- `#N` note-link chips, `→` jump chips and thread chips are 400 on the Map (`.map-note-link`, `.map-jump-link`) and in the Outline (`.of-note-link`, `.of-jump`, `.of-thread`), were 600.
- Bold comes only from the user's caption markup: `<b>` / `<strong>` (tiny HTML allowlist). Markdown `**bold**` is not parsed.
- Unchanged (chrome, not label text): menu tiles, toolbar buttons, the width-undo toast button and the count badge text keep their weights.

### `details` option (default off)
- `createMapView(host, { details })`, `map.setDetails(on)`, `map.details()`. Toggles `.of-details` on the host; CSS shows `.map-fold-count`, `.map-level-key`, `.map-width-key` and `.map-level-count` only under it.
- e2e harness: `examples/e2e-touch/index.html?details=1`.

## 0.2.40 — 2026-10-09

Map **time leaves**: `<kind:time>` and `<kind:session>` records draw as compact green pills (Design UX 2026-10-09 map time leaf, TL1–TL8, LOCKED 2026-10-09; TL8 option A).

### Grammar
- `time` and `session` are kinds: `<kind:time>`, `<kind:session>`. Read with optional spaces (`<kind : time>`, `< kind:session >`, any case), written without spaces, and a typed spelling is kept while the kind is unchanged.
- Colon form only: a bare `<time>` or `<session>` stays caption text, so existing text that reads that way is never turned into a kind on save.
- `NodeKind` lists `'time' | 'session'`.

### Map
- A `time` / `session` line **with no children** is a time leaf: `.map-node.leaf.time-leaf.kind-time` / `.kind-session`. A record with children stays a normal note pill.
- **Size (TL1):** 0.85× the map font (13.5 px on 16, rounded to 0.5 px; a per-node layout `fontSize` is used as written), one line that hugs the caption, and the height that follows from the font (no 44 px minimum). No wrap and no more/less; a stored `w` / `w-auto` does not apply. A caption over 48 characters is cut with `…`; the tooltip has the full text.
- **Kind letter (TL3):** a bold `T` (time) or `S` (session) before the caption, drawn from the kind: `text.map-kind-letter`, `role="img"`, `aria-label` "Time record" / "Session record". The node's accessible name is "Time record, <caption>". A `●` in the caption paints in the letter's green. Everything else (date, `h:mm`, `● open`) is the host's caption, shown as written.
- **Colour (TL2, TL7):** fill `#0e2a22`, border `#2ea043` 1.25 px (light theme `#2b8a3e`), text `#e7ecf1`, letter `#3fb950`. The rules outrank a branch-colour rule, so time stays green.
- **Connector (TL4):** the edge into a time leaf is `.map-edge.edge-time`, 1 px `#2b8a3e`, no opacity.
- **Stacking (TL5):** consecutive time leaves under one parent are 6 px apart (other siblings keep the 14 px gap).
- **States (TL6):** a tap selects; hover brightens the border to `#3fb950`; focus keeps the standard ring. No fold handle, no task box, no width grip.
- **Hold-to-fit:** time leaves are left out. The width popover and `w` do nothing on them, `applyWidthPick` returns false, `1 line siblings` skips them, and the right-edge drag ignores them.
- Keyboard navigation, the package node menu (right-click, hold, `Shift+F10`) and a host's own `contextmenu` work on time leaves as on any pill.

### Tokens
- New: `--time-fill` `#0e2a22`, `--time-stroke` `#2ea043` (light `#2b8a3e`), `--time-stroke-hover` `#3fb950`, `--time-letter` `#3fb950`, `--time-text` `#e7ecf1`, `--time-edge` `#2b8a3e`.

### API
- `mapNodeClassNames({ timeLeaf })`, `pillSize(label, { timeLeaf, fontSize })`, `mapEdgeSvg(d, { timeLeaf })` (now exported).
- `measurePill` options `compactPadY` and `padLeft`.
- Exports: `timeKindOf`, `timeLeafKind`, `timeLeafFontPx`, `timeLeafNodeFontPx`, `timeLeafCaption`, `timeLeafAriaLabel`, `timeLeafPadLeft`, `timeLeafLetterW`, constants `TIME_LEAF_FONT_SCALE`, `TIME_LEAF_PAD_X`, `TIME_LEAF_PAD_Y`, `TIME_LEAF_LETTER_GAP`, `TIME_LEAF_MAX_CH`, `TIME_LEAF_GAP_Y`, `TIME_LEAF_LETTER`, `TIME_LEAF_NAME`, type `TimeLeafKind`.

### Host contract
- Write `<kind:time>` (T records) or `<kind:session>` (S records) on the record line, with no spaces.
- Caption: the compact date, then the duration as `h:mm` or `● open` for a running record, then any real caption, e.g. `Thu 8 Oct · 1:25`, `Fri 9 Oct · ● open`. **Without** a leading `T ` / `S `: the package draws the letter.

### Examples
- Student study: fictional time and session records under Biology and COMP101.
- e2e harness fixture `examples/e2e-touch/time-leaves.md` (fiction).

### Tests
- `tests/time-leaves.test.ts`: parse (both kinds, spacing, case, leading/trailing, bare words literal), round trip and spelling, writer output, helpers, classes, `pillSize`, auto-pack gaps, edge class, CSS tokens and contrast.
- `e2e/time-leaves.spec.ts` (desktop: classes, letter and names, one line at 13.5 px, 6 px stacking, colours, hover, focus ring, branch rule, light theme, no handle, no grip, hold-to-fit exclusion, keyboard, node menu, host `contextmenu`) and `e2e/touch-time-leaves.spec.ts` (phone: classes, tap selects, no popover, fit exclusion, hold opens the node menu).

## 0.2.39 — 2026-10-09

Node menu Open group: **Copy jump** and **Copy link** (node menu M2–M4, M8, M9, M11, LOCKED 2026-10-08).

### Copy jump and Copy link
- **Copy jump** copies the node's in-map jump tag, `<r:id>`, exactly as the package writes it (no spaces). Pasted into another caption it becomes a `→ caption` jump chip.
- **Copy link** copies the full URL that opens the map focused on the node. New `createMapView` option `nodeUri`: a template with `{id}` (http(s) or root-relative, made absolute against the page) or a callback `({ id, node }) => url`. Unset: the current page with `focus=<id>` (other query keys kept, hash dropped). Hidden when no safe http(s) URL can be built (`file:` page, `nodeUri: null` / `''` / `none`, no `{id}`, a callback returning nothing).
- Labels only: no icons and no `↗` (neither opens a window, M4).
- **Lines without an id** get one on the first copy, with the rule widths already use (`assignPersistentId`: a session id is written as it is, otherwise the free 1-based position or the next number; short, no spaces). Only ` <id:N>` is added to that line, through one `setDoc` + `onChange`, so the host marks the document dirty and its save keeps it. Existing ids and the spelling and spacing of typed tags are never changed; a second copy writes nothing.
- **Read-only:** new option `canMintIds` (`boolean` or `() => boolean`; default: `canPersistWidths`, true when unset). When false nothing is minted and, on a line without an id, both items are **hidden** (M11, the locked default). `map.nodeCopyItems(id)` still returns each item's `reason`, for a host that prefers disabled-with-tooltip. A line that has an id copies as usual.
- Clipboard: `navigator.clipboard.writeText`, falling back to a hidden textarea + `execCommand('copy')`. A brief **Copied jump** / **Copied link** (or **Couldn't copy**) at the top of the map, `.map-copied`, `role="status"`, polite, about 1.6 s.
- New option `onCopy(ev)`: `{ kind, key, id, text, minted, ok, reason? }` after every copy.

### Package node menu (opt-in)
- New option `nodeMenu: true`: the package's own node menu with `Levels…` (View group, nodes with children) and the Open group. Off by default, so a host with its own node menu (outline-view `#row-menu`) sees no change.
- Opens on a right-click on the pill (the ± handle keeps the level picker; a label with a text selection keeps the browser menu), a 450 ms touch or pen hold on the pill chrome (ring from 150 ms, 10 px slop; the label keeps text select, L7), and `ContextMenu` / `Shift+F10` for the selected node (M1). Nothing applies (a read-only leaf without an id): no menu, the event stays the host's.
- `role="menu"` named by the caption; `role="group"` per group labelled by a muted 11 px label (`#97a4b2`); `role="separator"` between groups; `role="menuitem"` rows, 32 px (44 px on coarse pointers); hover `#16324a`, focus adds a 2 px `#6cb6ff` inset ring.
- Keys (M8): focus on the first item; `↑` / `↓` wrap, `Home` / `End`, type-ahead by first letter (cycling), `Enter` / `Space`, `→` on `Levels…`, `Esc` (focus back to the map), `Tab` closes.
- One menu at a time: it closes the level picker and the link and width popovers, and `closeMenus()` / opening any of them closes it.
- Not in this release: the ≤ 480 px bottom sheet (M7 P2); the menu is a clamped popover at every width.

### API
- Handle: `nodeCopyItems(id?)`, `copyJump(id?)`, `copyLink(id?)`, `ensureNodeId(id?)`, `openNodeMenu(id?, at?)`, `closeNodeMenu()`, `focusNode(id)` (select, unfold ancestors, follow; for `?focus=` on load).
- Exports: `jumpTagFor`, `nodeFocusHref`, `nodeCopyItems`, `copyText`, `copyTextFallback`, `copiedText`, `nodeMenuKeyAction`, `placeNodeMenu`, `renderNodeMenu`, `mintNodeId`, `previewPersistentId`, `writtenId`, constants `COPY_JUMP_LABEL`, `COPY_LINK_LABEL`, `COPIED_TOAST_MS`, `FOCUS_PARAM`, `NODE_HOLD_SLOP`, `NODE_ID_RE`, `READ_ONLY_REASON`, `NO_LINK_REASON`, types `NodeCopyItem`, `NodeCopyKind`, `NodeCopyResult`, `NodeMenuEntry`, `NodeMenuGroup`, `NodeMenuKeyAction`, `NodeMenuView`, `NodeUriOption`.

### Examples
- Viewer: `nodeMenu: true`, and it reads `?focus=<id>` (selects the node, unfolds its ancestors), which is what Copy link copies. Its own `Shift+F10` → level picker binding is gone: `Shift+F10` opens the node menu and `Levels…` reaches the picker. Keys help and README updated.
- e2e harness: `?nodemenu=1`, `?nodeuri=<template|none>`, `window.__copies`, `window.__sets` (setDoc count, the dirty mark), `window.__loadText(md)`. Fixture `examples/e2e-touch/copy-jump.md` (fiction).

### Tests
- `tests/copy-jump.test.ts`: jump tag, minting (position, next number, session id), no-op with an existing id, typed tag spacing kept byte for byte, read-only, Copy link URLs, item visibility, clipboard fallback, keys, placement, wiring.
- `e2e/copy-jump.spec.ts` (desktop right-click, keyboard, clipboard content, fallback, dirty state after minting, read-only, `nodeUri`, one menu at a time) and `e2e/touch-copy-jump.spec.ts` (phone hold, 44 px rows, tap, minting, read-only). `e2e/pages-viewer.spec.ts`: `Shift+F10` opens the node menu; Copy link round trip through `?focus=`.

## 0.2.38 — 2026-10-09

Day-map P1 tweaks (Design UX 2026-10-09 day-map takeaways, K9 phase P1: K4, K6, K3) and the id-less `(+)` finding.

### Map: open tasks stand out (K4)
- An open `[ ]` or in-progress `[-]` task pill has a 2 px stroke and a semibold (600) label. Done `[x]` drops to 1 px with the muted text colour (`#8b9bab` on the pill, 5.8:1). Plain pills keep 1.5 px.
- A folded pill keeps its gold 2.25 px stroke and a selected pill its 2.5 px focus ring; a cue keeps its own text colour. The task box, its colours and its toggle (open → in progress → done) are unchanged.
- The label is measured at 600 as well, so the pill fits it: `pillSize(label, { semibold })`, and `naturalLineWidth` / `fitTextWidth` / `autoTextWidth` take `{ semibold }`. New export `isTaskEmphasis(state)`.

### Map: folded count (K6)
- A folded node shows how many direct children it hides, beside the gold `+`: `.map-fold-count`, 11 px on the menu surface (`--map-menu-bg`, `--map-menu-stroke`, text colour), `role="img"`, `aria-label` "5 hidden". The pill's label reads "…, collapsed, 5 hidden". Gone when the node is open.
- It starts past the handle's 32 px hit target and takes no pointer events, so it is never part of the handle's hit area. New export `foldCountLabel(n)`.

### Map: `↗` on rows that open a new window (K3)
- `Open #N`, `Open map` and `Open details` (and globe rows to external links) end in a muted `↗` (`.map-link-ext`, `aria-hidden`), and their accessible name ends ", opens in new window", as node menu M4. `Open #N` without a `noteUri` opens nothing and gets no `↗`; hop rows and `→ caption` jump chips never do. New exports `opensNewWindow(row)`, `LINK_EXT_ARROW`.

### `(+)` on a line without an id
- Fold state is keyed by id. After `parse(md)` or `validateDocument(md).doc` a line without `<id:…>` has no id, so the map cannot fold it and its `(+)` stays on the line (`node.foldMark`): it loads open. This is unchanged on purpose: applied without an id, the node would fold but could never be unfolded.
- `validateDocument(md, { sessionIds: true })` (or `{ sessionIds: { prefix } }`) now parses with session ids, so `result.doc` folds those lines and an authored `(+)` loads folded. Ignored for a parsed-doc source. README: "Lines without an id"; the Map example parses with `{ sessionIds: true }`.

### Tests and examples
- `tests/map-p1-tweaks.test.ts`; `e2e/map-p1-tweaks.spec.ts` and `e2e/touch-map-p1-tweaks.spec.ts` (fixture `examples/e2e-touch/day-tweaks.md`, fiction). The e2e harness takes `?parse=validate` and `&ids=session`.
- Lighthouse example: "Paint the gallery rail" is in progress (`[-]`).

## 0.2.37 — 2026-10-09

### Captions keep their list numbers
- A leading list number is now caption text. Before, parse dropped a `1. ` / `12. ` after the bullet (or on its own), so `- 1. Rake the leaves` read as `Rake the leaves` and the number was lost on the next save. Now `- 1. Rake the leaves` and `1. Rake the leaves` both read as `1. Rake the leaves`, serialize writes `- 1. Rake the leaves`, and edits, folds and task ticks keep the number. Only one leading `-`, `*` or `+` bullet (plus its space) is stripped. This is the default; there is no option.
- Task boxes stay leading-only: `- [ ] 2. Prune the roses` is a task with caption `2. Prune the roses`; `- 3. [ ] Oil the gate` is plain text. Behaviour change: a box after a number (`- 1. [ ] x`, `1. [ ] x`) used to become a task because the number was stripped first; it is now caption text.
- Map pills and the Outline show the number as typed; caption rendering has no ordered lists. No other code stripped numbers (serialize, task chrome, clean, validate, captionRich, toHtml and the Map were already number-safe).
- Tests: `tests/list-numbers.test.ts` (parse, serialize round trip, caption edit re-parse, fold/task toggles, `validateDocument`, `captionToHtml` / `toHtml`); `e2e/list-numbers.spec.ts` (fixture `examples/e2e-touch/list-numbers.md`) checks the Map pills and the Outline rows in Chromium.

## 0.2.36 — 2026-10-09

### Map: fixed spaces between words disappearing at some pill widths
- At some pill widths (a stored `w`, a hold-to-fit pick such as Fit text, Slim / Wider, or Auto's orphan widening) the space after a carried-over word was dropped, so `ip addr # interface names` painted `ip addr #` / `interfacenames`. The pixel wrap now keeps a space that is not at the line break; spaces at the break still end the line, and the caption text is never changed.
- Tests: `tests/wrap-space-sweep.test.ts` (width, font size, measurer and wrapCh sweeps, including an inline-code caption at `w: 200`); `e2e/map-wrap-spaces.spec.ts` (fixture `examples/e2e-touch/wrap-spaces.md`) sweeps pill widths in Chromium.

## 0.2.35 — 2026-10-08

### Map: pill widths for reading (hold-to-fit P1)
- The width popover (tap or click a selected pill's bottom-right corner) gains a **Fit** row above **Slim · Wider · Auto**: **Fit text**, **1 line**, **1 line siblings**. Two `role=group` rows (`Fit`, `Width`); this-node items are `menuitemradio` with `✓`, "1 line siblings" is a `menuitem`. Coarse items are at least 46×52 px, fine items 32 px rows.
- **Fit text**: the widest line after wrapping at 60 characters, plus the pads, floor 120. Within 4 px of Auto (or when Auto is already wider) the entry is deleted instead, so no id is minted.
- **1 line**: the longest authored line unwrapped plus the pads, capped at min(1400, the map's width − 48). Authored line breaks keep their own rows; nothing is cut off with "…"; a line past the cap wraps there. It is saved as `w: N` plus the new `w-auto: single-line` layout key (F5a), and every paint re-measures it and refreshes `w`, so the same note is wider on a desktop and still wraps on a phone. The width holds while that caption is being edited. A caption already on one line at Auto is left at Auto.
- **1 line siblings**: 1 line for the pressed pill and every other child of the same parent (forest roots count as siblings), each its own width. Descendants are untouched.
- Slim, Wider, Fit text and a drag remove `w-auto` (a hand-set width wins); Auto removes both keys.
- One pick = one batched `setDoc` + `onChange` and one undo step, however many pills changed. A drag is a step too. Ids stay lazy: only pills that get a `w` are given one, and an undo takes back ids its step minted.
- Undo: a toast "N widths changed · Undo" (`role=status`, about 8 s, pauses on hover or focus, ✕ to dismiss, never takes focus). In view mode `Ctrl/⌘+Z` and `Shift+Ctrl/⌘+Z` undo and redo width steps; when the map is editing, or there is no width step, the keys are left alone.
- Keyboard: `w` opens the width popover for the selected node, focused on its current item, with key hints; `t` Fit text, `l` 1 line, `s` 1 line siblings, `a` Auto; arrows, `Home` / `End`, `Enter` / `Space`, `Esc` as before.
- Camera: a width pick keeps the pressed pill's left edge and vertical centre where they were, with zoom unchanged, and keeps that pill in view.
- Announcements in the polite `.map-live` region, e.g. "Bring gloves… and 3 siblings on 1 line." or "Widths restored."
- New `createMapView` options: `canPersistWidths` (false: session-only widths, no ids, no `setDoc` / `onChange`) and `onWidthStep(step)` (return true to keep width steps on the host's own undo stack). New handle methods: `openWidthMenu(id?)`, `applyWidthPick(id, kind)`, `undoWidth()`, `redoWidth()`. New exports: `naturalLineWidth`, `fitTextWidth`, `autoTextWidth`, `FIT_TEXT_CH`, the `mapFit` helpers (`oneLineEntry`, `fitTextEntry`, `singleLineCap`, `singleLineWidth`, `stepEntry`, `sameWidth`, `siblingScope`, `widthPickAnnouncement`, `widthToastText`, `widthMenuKeyItem`, `WIDTH_MENU_KEYS`, `WIDTH_HELP_LINES`, constants) and types `MapWidthStep`, `WidthEntry`, `WidthPickKind`. `NodeLayout` and `MapPoint` gain `wAuto`.
- `parseLayoutBlock` / `formatLayoutBlock` read and write `w-auto:` after `w:` (an entry still needs `w`, which older parsers keep using).
- Not in this release (P2): the grip hold that opens the popover in slide mode, and the fold-handle picker's Child widths row.
- Viewer example: the Keys help lists the width lines.
- Tests: `tests/map-fit.test.ts` (w-auto round trip, measures, decisions, words, wiring); `e2e/map-widths.spec.ts` and `e2e/touch-map-widths.spec.ts` (fixture `examples/e2e-touch/widths.md`); `e2e/touch-map.spec.ts` now expects six popover items at 46×52.

### Map: the level picker opens from the fold handle only; one menu at a time (L9 amended, node menu M1)
- A right-click or hold on the fold handle (±) opens only the level picker. The package calls `preventDefault` and `stopPropagation` (and `stopImmediatePropagation`) on that `contextmenu`, in the capture phase on the map host, so a host's own `contextmenu` listener never sees it. Before, the listener ran in the bubble phase on any `.map-node` and only called `preventDefault`, so a host menu on the same element opened as well: one right-click, two menus.
- A right-click on the pill, label or canvas, and a touch long-press on the pill, are left untouched for the host (its node menu). The package no longer special-cases a label with a text selection: keeping the browser menu there (Copy) is the host's call, as node menu M1 asks.
- `ContextMenu` and `Shift+F10` are left to the host too: the package no longer opens the picker for the selected node, and no longer calls `preventDefault` on them.
- A `contextmenu` anywhere outside the handle and the picker closes every open package menu (picker, link popover, width popover) and still reaches the host. A right-click inside the link or width popover or the map controls is left alone.
- Opening the picker closes the link and width popovers first.
- New `map.closeMenus()`: closes the picker, the link popover and the width popover. A host calls it before it opens its own menu. `map.openLevelMenu(id)` (already public) is the route for a host node menu's `Levels…` item: it opens the picker anchored at that node's handle and returns false on a leaf.
- New export `levelContextAction` (type `LevelContextAction`): the pure decision behind the `contextmenu` listener (`open`, `own`, `close`, `pass`).
- Viewer example: it has no node menu, so it binds `ContextMenu` / `Shift+F10` itself and opens the picker for the selected node with `map.openLevelMenu()`.
- Tests: `tests/fold-level-menu.test.ts` (decision table, capture-phase and handle-only wiring, `closeMenus`); `e2e/fold-level.spec.ts` (handle right-click never reaches a host listener, pill right-click reaches it untouched, an open picker closes on a right-click elsewhere, `Shift+F10` / `ContextMenu` open nothing, `openLevelMenu` / `closeMenus`); `e2e/touch-fold-level.spec.ts` (touch long-press `contextmenu` on the pill reaches the host, on the handle it is kept); `e2e/pages-viewer.spec.ts` (the viewer's own `Shift+F10`).

## 0.2.34 — 2026-10-08

### Map: #N and thread chips open the link popover
- A click, tap, `Enter` or `Space` on a `#N` note chip or a thread chip now opens the same popover as the globe (same classes, right of the chip, camera pans to fit, open through pan and zoom, same ways to close). Before, a `#N` chip opened a new tab straight away and a thread chip called `onThread` straight away.
- `#N` rows: `Open #N`, `Open map`, `Open details`, each with its destination's host muted (or its path when same-site); each opens a new tab with `rel="noopener noreferrer"` and fires `onNoteLink` with `open: 'note' | 'map' | 'details'`. Without a noteUri, `Open #N` only fires `onNoteLink`. No `Go to #N`: N is a note number, never a node id (removed during 0.2.34).
- Thread row: `Open thread`, which fires `onThread`.
- Each `#N` chip in a caption opens its own popover (`data-note-index`). The SVG anchor stays, so middle-click and Ctrl/Cmd/Shift-click still open the note in a new tab straight away (and fire `onNoteLink`).
- One implementation for the globe, `#N` and thread chips. New exports: `renderLinkPopRows`, `captionLinkRows`, `noteLinkRows`, `noteLinkWhere`, `threadRows`, type `LinkPopRow`. The popover carries `data-kind` (`links`, `note`, `thread`) and each row `data-row`.
- Link popover placement uses exact px (CI fonts put the globe at x.5, so the rounded gap read 8.5 px); the fitted edge is exactly 8 px inside.
- Tests: `tests/note-pop.test.ts`, `e2e/note-pop.spec.ts`, `e2e/touch-note-pop.spec.ts` (fixture `examples/e2e-touch/notes.md`); `touch-map` and `map-controls` now expect the popover for these chips. Link popover e2e waits for the camera to settle instead of sleeping.

### Links: `<r:id>` jumps, `[label](#pnid:N)` note links, typed `node.links`
- New `<r:id>` tag: a jump to the node with `<id:id>`, the tag twin of `[label](#id:id)`. Same id characters as `<id:>`; read with spaces like every tag (`<r : x>`), with its spelling kept (`<r:x>` when the software adds it).
- `<t:N>` and `<r:id>` typed at the start or in the middle of a caption (`ask <t:41> about rota`) stay where they were typed, spelling and spaces included. Before, serialize moved them into the tag group. They are part of `node.title`, still read into `noteLinks` / `links`, and left out of the shown caption (`displayCaption`, new `stripLinkTags`, `toHtml`). Only tags after the caption form the tag group; tags the software adds go there. Taking N out of `noteLinks` still drops its tag wherever it was typed. Lines in standard order round-trip byte for byte as before.
- New `[label](#pnid:N)`: a note link like `<t:N>` (digits). It stays in the caption as written; the Map gives it a `#N` chip with the same popover rows and keeps the label on the pill; `toHtml` draws it as an `of-note-link`.
- `node.links`: every link on a line, typed `{ kind: 'note' | 'jump', target, form: 'tag' | 'markdown', source, label? }` (tags in source order, then markdown links). `noteLinks` and `noteLinkTags` are unchanged. Exports `NodeLink`, `resolveJumps`, `findNodeById`, `jumpChipLabel`, `parseNoteTarget`, `markdownLinkSpans`.
- `#id:` hop targets take the `<id:>` characters only (`[A-Za-z0-9][A-Za-z0-9_-]*`; `.` and `:` used to be accepted, though no id can contain them). `clean` matches the same set and follows `<r:…>` too.
- Ids stay lazy: the parser never writes one. Session ids skip ids a jump names; `serialize` writes a session id only when a jump points at it.
- An unresolved jump or hop stays visible, muted and inert (`of-link-broken`, `.map-jump-hit.is-broken`, `data-broken` popover row).
- Map: `<r:id>` draws a `→ caption` chip (target's first line, 24 chars; `→ id` when missing). The chip, `Enter`/`Space` on it, or a hop row selects the target, unfolds its ancestors and pans to it. New `createMapView` option `onHop(id, from)`.
- Outline: `toHtml` draws `<r:id>` as `a.of-jump[data-hop-id]`; `attachOutlineTree` follows `a.of-hop` / `a.of-jump` on click, `Enter` or `Space` without a hash change (unfolds ancestors, focuses and scrolls the row) and calls the new `onHop(id, node, from)` option.

### `#N` popover: Open map and Open details
- URL templates `noteMapUri` (default `/notes/{id}/map`) and `noteDetailsUri` (default `/notes/{id}/details`), same shape as `noteUri` (`{id}` / `{pnid}`, http(s) or root-relative). Taken from the layout block or frontmatter first, then the `createMapView` option of the same name, then the default. `none` in the layout block, or `null` / `''` as an option, hides the row. `formatLayoutBlock` writes them back.
- Exports `noteUriTemplate`, `noteLinkHrefs`, `DEFAULT_NOTE_MAP_URI`, `DEFAULT_NOTE_DETAILS_URI`, types `NoteUriKey`, `NoteUriOptions`.

### Map: thread pill inside the node
- The thread pill sits in the chip row after the caption's widest line (thread, `#N`, then jump chips), inside the node, and `pillSize` reserves its width (`thread`, `jumps` options; `mapChipPieces`, `mapChipSpan`, `THREAD_CHIP_LABEL`, `THREAD_CHIP_H`). It was drawn over the node's top-right edge. Fill `--map-menu-bg`, stroke `--map-menu-stroke`, muted 11 px label; same hit target.
- A caption whose only links are `#pnid:` gets no globe badge.

### Outline: Thread chip and light theme
- `button.of-thread` is styled like the `#N` and jump chips (0.75 rem, 600, no border or background, `--of-muted`, hover and focus from theme variables) instead of the browser's default button.
- Under `.of-theme-light` the Outline gets light `--of-text`, `--of-muted`, `--of-accent`, `--of-stroke` and the new `--of-hop` / `--of-hop-hover` (hop links and jump chips; dark values unchanged). Map labels keep theirs.
- A caption `[label](#pnid:N)` in the Outline reads as a caption link, not a chip.

### Tests
- `tests/links.test.ts`, `tests/link-templates.test.ts`, `tests/thread-pill.test.ts`, `tests/jumps-render.test.ts`; `e2e/jumps.spec.ts`, `e2e/touch-jumps.spec.ts` (fixture `examples/e2e-touch/jumps.md`, Outline via `?view=outline`); note-pop specs expect the three rows; `jumps.spec.ts` checks the Outline chips in dark and light (`?theme=light`).

## 0.2.33 — 2026-10-08

### Map link popover (globe badge): restyle
- Styled by classes in `outline-fold.css` instead of inline `cssText`, in the fold-level menu's language: same surface, border, radius, shadow and 14 px `--of-font` (was 13 px monospace), 32 px rows (44 px on touch), hover and focus highlight, gold focus ring.
- New shared tokens `--map-menu-bg`, `--map-menu-stroke`, `--map-menu-hover`, `--map-menu-shadow` (dark defaults, the values the level menu already used); the level menu reads them too, so it looks the same. Neither has light-theme values yet.
- Each link is a menu row: label in the text colour, no underline, and a muted destination after it. External links show the host (`example.org`, no `www.`); same-site links show the file or folder they open (`?doc=../potholes/potholes.md` → `potholes.md`); a hop link (`#id:…`) shows only its label. Nothing is shown when the label already says it.
- `role="menu"` with `menuitem` rows (was `role="dialog"`). The first row gets focus on open; arrows, `Home` / `End`, `Enter` / `Space`; `Esc` or `Tab` closes and focus goes back to the map.
- Placed inside the map host, to the right of the globe with an 8 px gap and centred on it, so it never covers the pill's caption or the pill above. When that would cross the map's right, top or bottom edge, the camera pans just enough to bring it 8 px inside (smooth, immediate with reduced motion, zoom unchanged). It moves with the globe through pan and zoom. Was fixed to the page below the globe's left edge. New `placeLinkPop`, `LINK_POP_GAP`, `LINK_POP_INSET`.
- Closing: a tap or click outside it without a drag (anywhere on the page), `Esc`, `Tab`, or following a link; the globe's node folding away also closes it. A pan, pinch or wheel zoom keeps it open (it used to close on pan), and so does a drag that starts outside it. 180 ms fade (class `is-closing`; none with reduced motion).
- Unchanged: hop links select their node; external links open in a new tab with `rel="noopener noreferrer"`.
- New exports: `linkPopWhere`, `renderLinkPop`, `placeLinkPop`.
- Tests: `tests/link-pop.test.ts`, `e2e/link-pop.spec.ts` and `e2e/touch-link-pop.spec.ts` (fixture `examples/e2e-touch/links.md`).

## 0.2.32 — 2026-10-08

### Map handle and connectors (phases 2 and 3)
- `--map-handle-bg` (default `transparent`) fills the − ring. The + glyph uses `--map-handle-glyph-on-gold` (`#0a1f28`), so it stays opaque when `--map-bg` has alpha.
- A halo under the − ring and dash in `--map-halo`, default `--map-bg` at 85%, taken from the nearest `--map-bg`. It paints before the stem, so the stub stays 8 px.
- `--connector-casing` (default `transparent`): when a host sets it, every edge and stem gets a 3.2 px casing underneath, all casings before any line.
- `.of-theme-light`: light canvas, connector, gold and glyph tokens; connector and gold meet 3:1 in both themes.

### Fold to level
- `seedDefaultFold(doc, { rule })` and `hasSavedFold(doc)`: with no `(+)` and no `fold-` / `fold+` list, the first view is level 1 (each root and its children). `cold-start` keeps the older rule; `all` leaves it open.
- `foldLevelPicker(doc, id)`: the picker model (items, key hints, counts, current level, sameAsAll / disabled), `foldLevelNeedsConfirm` (All above 1,500 nodes), `foldLevelSkipsAnimation` (above 300 changes), live-region text.
- Tests pin L16: a level folds every node at and below the boundary, so the next + shows one level.

### Map: fold-to-level picker (spec 20261006 L1–L16, backlog P2 + P3)
- Hold a fold handle 450 ms to open Fold · 1 · 2 · 3 · All. A ring fills from 150 ms. Movement past 10 px (touch) or 4 px (mouse) before then, a second finger, or a pan or pinch cancels the hold, so drag-to-pan and the label text hold work as before. A short tap or click still toggles once; the lift that opens the menu never toggles.
- Touch: keep the finger down and slide onto an item, lift to apply. Lifting anywhere else keeps the menu open for a tap. Tiles are at least 44 px; the phone gets a 10 ms buzz where supported.
- Right-click a fold handle or a foldable pill opens the same menu (rows: Fold, Level 1, Level 2, Level 3, All, with counts and key hints). A label with selected text keeps the browser menu. `ContextMenu` or `Shift+F10` opens it for the selected node.
- In the menu: arrows (wrap, skip disabled), `Home` / `End`, `Enter` / `Space`, the hint key (`0` `1` `2` `3` `*`), `Esc` / `Tab` close and focus goes back to the map. The current level is checked; levels deeper than the branch are disabled.
- All above 1,500 nodes asks first: `Show all 1,641` / `Cancel`.
- Apply uses `setExpandLevel(doc, level, { under })` in one `setDoc`, fold state only (no id written into a caption). The handle stays in place (L10): the camera follows it, zoom does not change, and an expand pans only enough to keep the shown branch in view. FLIP is skipped above 300 changes. The result is read out in a polite `.map-live` region, e.g. "Branches folded to level 1. 11 items hidden."
- Foldable nodes carry `aria-haspopup="menu"`.
- Levels toolbar (P3, opt-in): `mountMapLevels(map, el)` or `mountMapControls(map, el, { levels: true })` adds `Levels 1 2 3 All` for the whole map, with the current level pressed. The Pages viewer shows it.
- Handle methods: `openLevelMenu`, `closeLevelMenu`, `applyFoldLevel`, `setWholeMapLevel`, `currentWholeMapLevel`, `onPaint`. Pure helpers in `foldLevelMenu` are exported.
- The menu's levels row is a `role="group"` with `data-row="levels"`; a second row (hold-to-fit Child widths) can sit beside it later.
- Not yet: the "Whole map to level ▸" menu entry (L8), an edit-menu entry (D4), undo (host).

### Map gestures
- Fix: a mouse press in the first 700 ms after page load was ignored as a touch ghost (`lastFingerDown` started at 0).

### Saved view (package side)
- New `savedView` helpers: capture, exact restore, anchored fit, slot pick, focus choice, anchor when the focus is folded away or gone, start source, live text, and the v2 localStorage record (a v1 record loads with its folds and without its camera).

### Tag spacing
- Readers are lenient for every colon tag (`<id:>`, `<t:>`, `<kind:>`, `<enc:>`, `<action:>`, `<thread:>`, `<db:>`): optional whitespace around the colon and just inside the brackets (`<id : craft-lab>`, `<t: 41609 >`). Parse, the `taskChrome` helpers, `cleanIds`, `cleanMarkdown` and `validateDocument` all read them. Bare words (`<doc>`, `<private>`) stay exact.
- Storage keeps every tag as the author typed it, spaces included. Only tags the software generates use the no-space form: a note link with no stored spelling is written `<t:N>` (was `<t: N>`), a host id `<id:x>`.
- New `OutlineNode.tagSpellings` (id, kind, action, thread, db) beside `noteLinkTags`; serialize writes a kept spelling back while it still names the node's value, so fold and tick leave the line's tags as they were.
- Display is clean: new `displayTags(text)` (render only) shows every colon tag as `<name:value>`; `captionToHtml`, `captionVisibleText`, `captionStyleRuns` and the Map pill text use it. Code spans stay literal. Also exported: `canonTag`.
- `tests/tag-spacing.test.ts`.

### Tests
- `tests/map-handle-tokens.test.ts`, `tests/map-default-fold.test.ts`, `tests/fold-level.test.ts`, `tests/fold-level-menu.test.ts`, `tests/saved-view.test.ts`; `e2e/fold-level.spec.ts` (mouse, right-click, keyboard, toolbar, confirm) and `e2e/touch-fold-level.spec.ts` (hold, drag-to-level, slop, second finger, tap, label hold) on the `examples/e2e-touch/levels.md` fixture; `e2e/pages-viewer.spec.ts` checks the halo, casing and light tokens in the viewer.

## 0.2.31 — 2026-10-08

**Breaking:** the short `<word>` id form is removed (see Parse). Use `<id:N>`.

### Pages viewer
- A click on **Map** while the outline is still loading is kept. Before this, the end of loading switched the viewer back to Outline.
- The viewer parses with `sessionIds: true`. An outline written without `<id:…>` tags now gets fold handles and task boxes in Outline, the same as one with ids. Examples with an id on every line are unchanged.

### Parse: `<script>` and inline code stay text (breaking: short ids removed)
- A bare `<word>` is caption text, not a tag. Before, `tryShortId` / `tryShortIdTrailing` read any `<word>` at the start or end of a line as a short id, so `- inject <script>` parsed as id `script`, title `inject`, and serialize wrote `- inject <id:script>`. A `<script>` mid-line went too: the typed-suffix rule (for `<id:n>3`) peeled everything after the last `>` when the text before it ended in *any* `<…>`, so `the <script> tag` became id `script`, title `the tag`. A `<script>` after a real `<id:lab3>` replaced that id.
- Only the known tags are read: `<id:…>`, `<t: N>`, `<kind:…>`, `<enc:…>`, `<action:…>`, `<thread:…>`, and the flag and kind words (`<private>`, `<encrypted>`, `<db>`, `<doc>`, …). The typed-suffix rule now needs one of those (or a fold marker) before the suffix.
- **Breaking: the short id form is removed.** A bare `<word>` (`<design>`, `<script>`, `<br>`) is never an id, at the start, middle or end of a line; it stays in the caption and round-trips byte for byte. Use `<id:N>`. Ids are lazy integers, written only when a link needs one, so a bare-word id had no use and only caused misreads. There is no option to turn it back on. An outline that used `- Title <design>` now shows `<design>` in the caption, and a `fold-:`/`fold+:` or layout entry keyed `design` no longer matches a line: change the line to `- Title <id:design>` to keep the link.
- Inline code is literal. Nothing between backticks is read as a tag, id, note link, flag or fold marker (`` `<script>` ``, `` `<id:7>` ``, `` `(+)` ``), and `captionToHtml` does not turn a URL or markdown link inside backticks into a link.
- Display was already safe: `captionToHtml` escapes an unknown tag as text. Tests now pin that `<script>` renders as `&lt;script&gt;`, is never an element and is never dropped.

### Fold marker on a line without an id
- `- Plain caption (+)` now round-trips byte for byte with or without session ids. Before, `parse` without `sessionIds` read the `(+)` and `serialize` dropped it, because it only wrote a marker for a node with an id. Folding is the inline marker; it never writes an id.
- New `OutlineNode.foldMark` (`'collapsed'` | `'expanded'`): set by parse only on a node left without an id, written back by serialize. With session ids the fold stays in `doc.fold` as before. `assignPersistentId` moves a `foldMark` into `doc.fold` when it gives the node an id.
- The document's expanded marker on an id-less line round-trips the same way.

### Clean
- `cleanIds` and `cleanMarkdown` leave anything inside backticks alone, as parse does: `` `<id:9>` `` is not stripped, and a `#id:` inside code does not keep an id.

### Map pill: only a lone link line is hoisted
- `captionWithoutLinks` (the Map pill text) removed every bare URL and every markdown link, label included, and left them to the globe popover. `Slides at https://… before Friday` showed as `Slides at before Friday`.
- Now only a line that is nothing but one link (a lone bare URL or a lone `[label](url)`) leaves the pill. A URL inside a sentence stays in the pill text; a markdown link inside a sentence keeps its label. The globe still lists every link (`captionLinks` is unchanged), so they stay one tap away.
- New export from `captionRich`: `isLoneLinkLine(line)`.
- `tests/caption-rich.test.ts`: `Index · this map · [Open](…)` now keeps `Open` in the pill (it used to expect the label dropped).

### Map: fold handle and connectors (phase 1)
Design UX spec `20261007-map-fold-handle-connector-polish-ux.md`, locked 2026-10-07 with defaults H1–H10. Phase 1 is H1, H2, H3 (a), H5 and H7.
- Child connectors start at the outer edge of the fold handle's ring (`foldCx + r + ring stroke / 2`, which is pill edge + 26.8 px with the default slot) instead of the pill edge. No line runs under the handle any more, so seven children no longer bunch up behind the −. A node without a handle still starts at its pill edge.
- Every foldable node has the same 8 px stem from the pill edge to the handle's inner rim, folded or expanded. Before, the expanded stem ran to the far rim and was lost among the child lines.
- The expanded − is see-through (`fill: none`). It used to be hard-coded black (`fill="#000"` in `mapView.ts` and `fill: #000` in the css, from `a1619fd`), which read as a hole on `--map-bg`. With the lines starting outside the ring it doesn't need to hide anything.
- `.map-edge` and `.map-fold-stem` no longer have `opacity: .85`, so connectors show at full `--connector` contrast.
- Unchanged: paint order (edges, pills, stem, handle, hit rect), `FOLD_SLOT` 34, the 32 × 32 fold hit area and its centre, and node positions.
- New exports from `mapView`: `FOLD_R`, `FOLD_RING_W`, `foldHandleGeometry`, `connectorStartX`, `childConnectorPath`, `foldStemSvg`, `foldHandleSvg`, `foldChromeSvg`, `mapEdgeSvg`. Paint uses them, and the tests check them.
- Not yet (phases 2 and 3 of the same spec): `--map-handle-bg` (opt-in solid disc, default transparent), `--map-handle-glyph-on-gold` for the + glyph, a `--map-halo` casing under the − ring and dash, opt-in `--connector-casing`, a stated ≥ 3:1 `--connector` contrast target, and light-theme tokens.
- The fold animation still draws edges at their final place and fades them in while pills slide. With the new start, the fan's join point sits just past the handle's final position for the first part of the slide, as it sat at the pill edge before. It meets the handle when the slide ends.

### Examples
- New outline, `examples/lighthouse/lighthouse.md`: a lighthouse keeper's week, with task boxes, two done, and Tuesday folded with `(+)`. It has no `<id:…>` tags or layout block. Linked from the README, the landing page, the demos index and the fixtures page, with a twin in `examples/fixtures/`.

### Tests
- `tests/literal-text.test.ts`: `<script>`, `<em>`, `<br>` and backticked tags stay literal through parse, serialize, fold, tick and render; a real `<id:…>` is never replaced; outline-view's minted-id chain keeps a leading or trailing `<script>`.
- `tests/outline-fold.test.ts`: `<design>`, `<script>`, `<br>` at the start, middle and end of a line, before `(+)` and next to `<id:7>`, round-trip byte for byte.
- `tests/fold-mark.test.ts`: an inline `(+)` (and custom collapsed / expanded markers) on an id-less line round-trips with and without session ids, under fold- and fold+.
- `tests/pill-url-hoist.test.ts`: a URL in a sentence stays on the pill; a lone URL line is hoisted.
- `tests/clean.test.ts`: tags inside backticks survive `cleanIds` and `cleanMarkdown`.
- `tests/examples.test.ts`: every example outline validates with no errors, and an outline without ids round-trips byte for byte through `parse(text, { sessionIds: true })` and `serialize`.
- `e2e/pages-viewer.spec.ts`: the lighthouse outline gets a session id, task box and fold handle on every row in the viewer, and **Handoff text** stays free of ids. A **Map** click made while the outline is still loading is kept.
- `tests/map-fold-handle.test.ts`: a node with children starts every connector at the handle's outer rim; a node without a handle starts at its pill edge; the stem is the same for folded and expanded, runs 8 px to the inner rim and paints before the handle; no `#000` in the handle markup or css; no opacity on connectors or stems; `FOLD_RING_W` matches the css ring stroke. `tests/outline-fold-css.test.ts` now expects the expanded circle to be `fill: none`.
- `e2e/pages-viewer.spec.ts`: on the lighthouse Map, the root's seven connectors start at the handle's outer rim, the − and + have the same 8 px stub, the fold hit is still 32 × 32 on the handle centre, the − circle's computed fill is `none`, and edges and stems have computed opacity 1.
- `examples/e2e-touch/fixture.md`: the globe pill's link is now a lone URL line under its caption (`key 1004\nhttps://…`). A URL inside a sentence stays on the pill since this release, which made the pill long enough to push its globe off screen after a pinch.

## 0.2.30 — 2026-10-06

### Map: single-tap activation on touch
- The click swallow after a pan, pinch or touch tap is one-shot. It expires after 400 ms, only covers about 30 px around the point where the finger lifted, and the next press clears it. Cancel, blur and a hidden page clear it too. Before this, the first tap on a fold handle, task box, globe, `#N` chip or popover button after a pan was eaten.
- `zoomAt` and `resetCam` stop a running spring-back, Fit or glide first, so −/+ zoom the camera shown at that moment and no later frame overwrites it.
- New export `bindTap(el, fn)`. Touch and pen activate on `pointerup` (a press that started on the button and moved < 10 px), and the click that follows is ignored. Mouse and keyboard keep `click`. One activation per tap, including after a fling, when the browser can drop the click. `mountMapControls`, the resize popover, and the example hosts' − / + / Fit use it.
- In-map handles (fold handle, task box, body more/less, globe, `#N` chip, thread chip) use the same rule on touch and pen: they activate on `pointerup` and ignore the click that follows within 800 ms. A tap right after a fling, when the browser drops the click, now lands. A pan end never activates a handle (the swallow record still applies). Mouse keeps `click`; keyboard is unchanged.
- `touch-action: manipulation` on `.of-map-controls`, its buttons, and the popover buttons (and the example toolbars), so quick repeated taps don't become a double-tap zoom.
- The map ignores a press on its own controls: `.of-map-controls` inside the host gets no `preventDefault`, pointer capture or double-tap zoom. Controls and the resize popover inside the host survive `paint()`.
- Touch capture is lazy: the host captures a finger only once a pan or pinch is recognised (or a corner press turns into a width drag), so a tap still reaches the pill's own handler.
- No glide from any gesture that had two fingers down. A second finger drops the one-finger velocity samples. The finger-lift-after-pinch behaviour is unchanged (gesture spec amendment 2026-10-05).

### Map: resize popover
- The popover opens above and left of the corner, so the finger doesn't cover it, and flips below only when there's no room. It is measured and kept fully inside the map, 8 px from every edge.
- Buttons are at least 44 × 44 px. Items are `menuitemradio`. The current choice shows `✓` and `aria-checked` (Auto when the pill has no stored width).
- Esc closes it. Arrow keys move between items, and Enter / Space on an item no longer reach the map's fold keys.

### Outline text
- A note link keeps the spelling it was written with. `<t:1002>` stays `<t:1002>` and `<t: 1002>` stays `<t: 1002>` through parse, serialize, a fold toggle and a task tick. Before this, serialize wrote every link as `<t: N>`, so a fold or a tick in the Map rewrote `<t:N>` tags across the whole body. Parse keeps the spelling in the new optional `node.noteLinkTags` (id → tag, only when it isn't `<t: N>`). A link the host adds, or a kept spelling that no longer names the id, is written as `<t: N>`. Leading and mid-caption links still move to the trailing slot, and a repeated id still writes one tag (spelled as its first occurrence).
- A character typed right after a closing tag or fold marker (`<id:n>3`, `(+)3`) no longer hides the token. The id and fold state still parse, and the character stays on the caption. (Shipped in `7349c83` without an entry.)

### Lazy ids
- `parse(text, { sessionIds: true })` gives every line without `<id:…>` a session id (`node.autoId: true`) from `nextAutoId`, which skips ids already on lines and keys in the payloads and layout blocks, so sparse ids (`<id:2>`, `<id:5>`) never collide. A `(+)` on such a line folds it. Without the option parse is unchanged.
- Serialize does not write a session id. A fold toggle on an id-less outline changes only the `(+)` marker: the text round-trips byte for byte otherwise.
- A width (`assignPersistentId`, or a `layout.w` at serialize), a payload, or a fold+ entry writes the node's session id onto its line; it is already unique, so fold state and map keys keep pointing at it.
- Serialize leaves out a `--- layout ---` block that would only hold defaults (fold- with no ids, `collapsedMarker: "(+)"`, no widths or other keys). Under fold- a session id stays off the `fold-:` list; the line's `(+)` carries it.

### Clean
- `cleanIds(text)` removes `<id:…>` tags nothing points at and returns `{ text, removed, kept }`. An id stays when a payloads or layout entry is keyed by it, a `#id:` link names it, or a fold+ list holds it. A fold- entry whose line already ends with `(+)` is redundant: the id and the entry both go. Everything else in the text, line endings included, is left as written.
- `cleanMarkdown(text, { tasks? })` returns a plain markdown list (`- ` bullets, two spaces per level): captions and task boxes only, with no ids, note links, kind / flag / action / thread / enc tags, fold markers, or layout and payload blocks. Grammar tags a translation moved into a caption are dropped too.

### Examples
- Plain-language pass on the demo outlines, fixtures, READMEs and the Pages viewer. All example names, places and numbers are made up.
- Locked rows in the examples hold real demo ciphertext, sealed by `npm run demo:seal`, instead of `ct: PLACEHOLDER`. When an outline has them, the viewer shows **Unlock** and `Demo password: 123`. The password comes from `examples/demo-values.json` (the demo values provider), never from the outline text. `examples/_shared/unlock.js` replaces `unlockStub.js`. `DEMO_PASSPHRASE` stays as a sample constant for tests.
- Test sample text uses a made-up garden-club outline with note ids 1001+. Structure, link spellings and assertions are unchanged.
- The cafe 2D and 3D maps load one outline, `examples/cafe-map.md`. Its two locked rows (Supplier accounts, Alarm monitoring contact) carry real payloads sealed by `npm run demo:seal` with the demo password. Both pages show **Unlock** and `Demo password: 123`, and a click on a locked node opens just that row.
- The 3D map draws a caption label under every sphere (`CSS2DRenderer`). Locked rows show `🔒 locked`, then the opened text. The page never had label code; spheres were the only output. Leaves get their own x slot, so siblings from different branches no longer sit on top of each other, and the camera backs off until the tree fits.
- The 2D map lists its labels as canvas fallback content, scales clicks when the canvas is shrunk, and drops the blank row after each open branch.

### Tests
- Playwright projects `touch-pixel` (Pixel 7) and `touch-iphone` (iPhone 13 profile), both Chromium with touch, drive CDP touch events against `examples/e2e-touch`: −/+/Fit and popover single taps (fresh, after a slow pan, after a fling, after Fit, edge pills, repeated and double taps), taps on map handles after a pan or pinch and 60 / 200 ms after a fling, swallow expiry, and the pinch-lift regression (no camera motion after the last finger lifts).
- `e2e/cafe-maps.spec.ts`: 3D labels present, visible, inside the window and not overlapping (1400 × 900, and 1024 × 700 with every branch open); locked rows in both maps show caption + `🔒 locked` and open with the demo password.
- `tests/examples.test.ts`: every private / encrypted row in an example outline has a sealed payload; the cafe maps load `examples/cafe-map.md`.

## 0.2.29 — 2026-10-04

### Notes
- The layout block accepts `noteUri`. `{id}` is the `<t:N>` id, and the chip opens that http(s) or root-relative link in a new tab.

## 0.2.28 — 2026-10-04

### Map
- A task checkbox sits in the left pad. The caption starts just after the box.
- A `<t:N>` link draws as `#N` on the caption line. The outline chip uses the same label.

## 0.2.27 — 2026-10-04

### Tasks
- The map draws a gold dash for a pending task. A click cycles open, then pending, then done.
- Outline task buttons use `aria-checked="mixed"` while a task is pending.

## 0.2.26 — 2026-10-04

### Tasks
- A leading `[]` is an open task, the same as `[ ]`.
- A leading `[-]` is a pending task. An en dash or minus inside the brackets counts too.
- A leading `☐` is an open task. `☑`, `☒`, and `✓` are done. The saved text uses `[ ]`, `[x]`, or `[-]`.

## 0.2.25 — 2026-10-04

### Styles
- `dist/outline-fold.css` is the default outline and map paint. Link it before host CSS.
- A collapsed fold circle is solid gold. An expanded circle stays black so the dash stays visible.

## 0.2.24 — 2026-10-04

### Examples
- The Pages viewer and the React live demo fill the window. Zoom is − / + / Fit on the map.

### Map
- Pinching at maximum zoom stays on the pinch point. The scale cap no longer draws the unclamped pinch position, which flung the map off screen.
- The link globe sits in the top-right corner, flush with the top of the pill.
- The child connector runs through the fold circle.
- A pill taller than its expanded children no longer overlaps the sibling above it.
- The expanded fold circle is opaque black, so the connector does not cover the yellow dash.

## 0.2.23 — 2026-10-03

### Map
- The link globe sits on the pill’s top-right corner, clear of the fold handle.
- A connector runs from the pill edge through the fold handle. Expanded, it joins the child edge.

## 0.2.22 — 2026-10-03

### Outline text
- `fold-`, `fold+`, `collapsedMarker`, `expandedMarker`, and `fontSize` may live in the trailing `--- layout ---` block, beside per-node `w:` widths.
- `serialize` writes those keys there. The outline text starts with the first bullet, so a note summary is that line. A leading `---` block still parses, and layout keys win when both are present.

## 0.2.21 — 2026-10-02

### Map
- Captions are left-aligned inside the pill.
- The fold handle sits outside the right border. Expanded nodes use an open circle with a minus. Collapsed nodes keep the filled plus.
- The resize mark sits outside the bottom-right corner. On a mouse it shows while the pointer is in that corner. On touch it arms from that corner and appears once the drag is sideways.
- An http(s) URL stays whole, including parentheses, so the link is not cut at the column width.
- Folding reuses caption measurements instead of measuring every character with a layout flush.
- A canvas pan cancels the browser drag-select at pointer-down so the highlight does not grow across the map.

### Map pill width
- Each pill has a handle on its right edge. Dragging it sets the caption column width and wraps the text to that width.
- The width is stored in the outline text as a `--- layout ---` block (`id:` / `w:`), not in a sidecar file.
- An id is written on the outline line only when a layout width or sealed payload needs a stable key. Until then a node is addressed by its 1-based position, and that integer is not added to the caption.
- Auto ids are plain integers (`<id:3>`). Existing word ids still parse.
- Auto width widens a little when the last line is one leftover word, or much shorter than the two, three, or four lines above it. A line break stays its own line.
- A tap on the bottom-right corner opens Slim, Wider, and Auto. Wider adds a small step. Auto clears the stored width. A drag still sets the width directly.
- Sibling pills share the left edge of the painted caption. The stored x is still the pill centre.
- Opening a map, and Reset view, pin that outline to the left of the panel. Fit still frames the whole diagram.

## 0.2.20 — 2026-10-01

### Map caption links
- A pill with a markdown or https link shows a globe. The popup uses the link caption when there is one.
- The pill text leaves the markdown link out.
- The popup fades when you pan or tap away.
- Demos index no longer links the empty shared viewer.

## 0.2.16 — 2026-09-29

### Map keyboard: single stable focus owner (regression fix, 0.2.12–0.2.15)

**Root cause.** Node click focused the per-node `<g tabindex>`; the same click's
`onChange → paint()` rewrote `host.innerHTML`, detaching that `<g>` so DOM focus
fell to `<body>`. The post-paint restore then checked `host.contains(oldNode)` on
the now-detached element (always false), so focus was never restored and the
keydown gate (`mapKeyboardShouldHandle`, no body fallback since 0.2.12) rejected
every arrow / digit / `.` / Space / Enter. Only the first key after re-clicking the
*already* selected node (no repaint) worked, which is why it looked key-specific.

**Fix.**
- The map **host** is the only focus owner: `tabindex="0"` (upgrades `-1`),
  `role="tree"`; nodes are **not** focusable (`role="treeitem"`, stable `id`,
  `aria-selected`) and the host carries **`aria-activedescendant`** → selected node.
  Paint never destroys the host, so focus survives every repaint.
- Focus snapshot is a **boolean taken before** the DOM rebuild
  (`mapHostOwnsFocus`); `mapPaintFocusAction` decides `none | keep | focus-host`
  (never steals from a textarea; re-focuses the host, never a node).
- **Keydown bound on the host** (plus the optional mode button) instead of
  `document`; modifier chords (Ctrl/Meta/Alt) are left to the browser.
- Canvas background pointerdown also focuses the host (pan `preventDefault`
  suppressed native focus). Space is always swallowed on the host (no page scroll).
- Keyboard fold / digits / `*` now run camera follow like circle-+ (selection and
  newly shown kids stay in view).
- New exports: `mapHostOwnsFocus`, `mapPaintFocusAction`, `mapNodeDomId`.
  `mapPaintShouldRestoreFocus` kept (deprecated alias).

### react-live / Pages viewer
- Host focus-visible outline CSS; build stamp now shows **git sha**
  (`data-testid="pkg-stamp"` / `pkg-git`).
- Typing in the textarea no longer resets in-memory (cold-start / resume) fold to
  the text frontmatter unless the fold line itself changed.
- Cafe fixture: 3-line caption `staff-close` and a 35-line body node
  `staff-handbook` (more/less); generator template synced (fiction only).

### Stability gate (CI)
- Playwright headless Chromium e2e (`e2e/`, `npm run test:e2e`) against locally
  built site/ served under `/audroam-outline-fold/` (react-live + Pages viewer):
  click → host focus + activedescendant + ring; every arrow (incl. edge no-ops);
  Space/Enter/`.` fold; `1`/`2`/`3` depth; textarea typing never drives Map and
  keeps focus; textarea ↔ map round trips; re-click same node; label drag-select +
  pan; pill hit-test (fails on overlays); version + sha stamps.
- `ci.yml` job `e2e`; `pages.yml` runs e2e before upload and a post-deploy
  `verify` job against the live Pages URL (waits for stamp == version + sha).
- Unit tests: `tests/map-focus-owner.test.ts`.

## 0.2.15 — 2026-09-29

### Caption breaks: literal `\n` / `\r` / `\r\n` escapes

Design lock follow-up (react-live dogfood): markdown captions are single-line in the
textarea, so typing `\n` stores two characters (backslash + n), not a real LF.
`normalizeCaptionBreaks` now converts those literal escapes **and** real LF/CR/CRLF
plus `<br>`/`<nr>` before wrap/measure/paint (Map) and `captionToHtml` (Outline).
SVG multi-`tspan` paint path was already fine once wrap saw real LFs.


### Map selection focus ring (focusId → `is-focused`)

Click/arrow selection sets `focusId` and keyboard works, but the pill ring used
`:focus-visible` only — mouse click and programmatic `focus()` after paint did not
paint the accent stroke. Paint now adds `is-focused` (+ `aria-current`) from
`focusId`; demo CSS styles `.map-node.is-focused .map-pill` (accent ring). Collapsed
gold stroke yields to the focus accent when selected.

## 0.2.14 — 2026-09-29

### Map camera follow — proportion + disableable recentre + edit ensure

Design amend #2 (Colin): replace binary fully-off and comfort-inset aggressive follow.

- **Visible fraction** of focus pill: ≥ **~0.6** keep → no-op; below → gentle **ensure-visible**; **recentre** when `cameraRecentre` on and fraction **≲ 0.25** (or expand kids mostly off-screen)
- **`cameraRecentre`** option (default **on**): off disables group recentre; ensure-visible for focus still runs
- **Edit mode** (`isEditing` / `getEditRegion` / `ensureEditVisible()`): always gentle-ensure edit node + caret region — even when recentre off
- **Expand hint:** with recentre on, kids mostly off-screen → frame focus + new kids (~60% bias)
- Kept: viewport clamp; manual pan wins until next follow trigger; resume camera on load unchanged
- Helpers: `visibleFractionOfRect`, `followActionForFocus`, `followActionForExpand`

## 0.2.13 — 2026-09-29

### Map / Outline caption rich newlines + tiny HTML

Design lock (Colin treat-now): normalize break tokens **before** wrap/measure/paint, and allow a tiny safe HTML subset for emphasis.

- Breaks: `\n` / `\r` / `\r\n` / `<br>` / `<br/>` / `<nr>` (any case) → line breaks; collapse 3+ LFs to one blank line
- Allowlist: `<b>`/`<strong>`, `<i>`/`<em>` (no attributes); everything else stripped (inner text kept) or escaped at render
- Shared helpers: `normalizeCaptionBreaks`, `captionVisibleText`, `captionStyleRuns` / `parseTinyHtmlRuns`
- Map: measure counts **visible** chars; SVG paint uses `font-weight` / `font-style` on tspans
- Outline `captionToHtml` / `toHtml`: same normalize + allowlist (`<br>` + bold/italic); markdown links unchanged
- `displayCaption` preserves newlines (horizontal ws only)

### Map camera follow + viewport guard

Design lock (Colin treat-now): keep painted content on-screen and follow focus/expand.

- **Clamp** pan/zoom so viewport always intersects content + ~56px padding (no empty infinity)
- **Focus change** (click / arrows): ease focus into view when clipped or far; no jump if already comfortable
- **Expand children** (fold / `.` / Space / digits): after auto-pack, frame focus + newly visible kids, centroid biased ~60% toward focus
- Manual pan/wheel wins until the next follow trigger; resume camera on load unchanged (follow only after user acts)

### Map focus-on-click (fix 0.2.12 over-tight gate)

Clicking a Map node (pill / fold-slot / task / more / thread) now `focus()`es the map host (or pill) **before** paint so arrows / digits / `.` / Space / Enter work after select. Still: paint does **not** steal focus from textarea/editor; `mapKeyboardShouldHandle` still rejects `TEXTAREA`/`INPUT`/`SELECT`/contenteditable.

## 0.2.12 — 2026-09-29

### Map keyboard only when Map has focus

`createMapView` no longer steals focus on every `paint()`/`onChange` (that made react-live jump focus into Map after each editor keystroke). Map digit / fold / arrow keys run only when focus or the event target is inside the map host (or the Map mode button) — not while typing in a textarea/input. Pan-vs-selection fix from 0.2.11 kept.

## 0.2.11 — 2026-09-29

### Map pan no longer drag-selects text

Panning the canvas (pointer drag on background / pinch) clears `window.getSelection()` and temporarily sets `user-select: none` on the map host so the gesture does not paint a huge accidental text range. Intentional drag-select on node labels for copy is unchanged (`pointerdown` on `.map-node` still skips the pan path).

## 0.2.10 — 2026-09-29

### Map digits relative to selection

Digit keystrokes (`0`–`9` / `*`) when a Map node is selected now expand/collapse **relative to that node** via `setExpandLevel(doc, n, { under: focusId })`:

- `1` = expand the selected node (show its children); deeper foldables collapse
- `2`+ = show that many levels under the selection
- `0` = collapse the selected subtree
- `*` = expand all foldables under the selection
- Outside the subtree: fold state unchanged
- Digits still require a selection (Design lock)

### Map label text selection

Pill labels allow native browser text selection / copy. Click still focuses the node for keyboard (digits / fold keys). Text drag does **not** fold — fold stays on circle-+ / fold-slot only. Paint is skipped when a selection intersects the node so the range is not wiped.

Absolute `setExpandLevel(doc, n)` (Outline / cold-start seed) unchanged.

## 0.2.9 — 2026-09-29

### Map scrapbook body — generous ~30-line clip + more/less

Design lock (Colin compromise): journal/scrapbook leaves show a **generous ~30-line** product clip (not a harsh 6, not unlimited-by-default). **“more”** expands that pill’s body to full text (up to soft engine safety); **“less”** returns to ~30. Soft safety remains **~500 lines / ~50k chars** for pathological paste only.

- `DEFAULT_MAX_LINES = 30`; `bodyExpanded` on layout/resume nudges
- “more” / “less” hit target in text region — **orthogonal** to child fold (circle-+ / `.` / Space / Enter)
- Auto-pack **reflows** on more/less; wrapCh default 32 (per-node wider OK; no auto-bump on expand)
- Pages viewer + react-live persist `bodyExpanded` in localStorage resume
- No WYSIWYG (display + select only)

### Kept from 0.2.8

FOLD_SLOT 34, task SVG chrome, click≠fold, cold-start lineage seed, resume fold+camera, react-live single-paint FLIP.

## 0.2.8 — 2026-09-29

Scrapbook pack: multi-line wrap, lineage height cold-start, localStorage resume, click≠fold, task SVG + action/thread. SHA `ce98930`.
