- How to map
  - 1 · Outline basics
    - Each line is a pill
      - Children sit one column to the right
        - and their children one more
    - Indent with two spaces per level
    - Fold a pill to hide its children (+)
      - Folded children stay in the note
    - Levels folds a branch to a chosen depth
      - Right-click a pill, then Levels…
    - Switch between Outline, Text and Map at the top
  - 2 · Components and pins
    - USB serial adapter <p:5v@n,3v3@n,tx@e,rx@e,gnd@s> <id:usb1>
      - <p:…> lists the pins, and @n @e @s @w puts a pin on that edge
      - A written id on the line names the part, so each pin gets an id such as usb1.tx
    - Sensor board <p:vcc@w,tx@e,rx@e,gnd@s> <id:sens1>
  - 3 · Grid layout
    - 2x4 header <p:5v,3v3,gnd,-,tx,rx,-,rst> <id:hdr1>
      - hdr1/grid: 2x4 in the data block lays the pins out as a grid
      - Pins fill left to right, row by row, in <p:…> order
      - A lone - is a blank cell, used to place the pins around it
      - A small dot marks the first pin as pin 1
      - Pins past the last cell are hidden, with a grid-full warning
      - @edge applies only when the part has no grid
    - Prototype board <circuit:proto> <p:gnd1@A1,gnd2@A2,gnd3@A3,gnd4@A4,v5,v33,sda,scl,rst@H4> <id:pb1>
      - pb1/grid: 8x4 is eight columns by four rows
      - @A2 puts a pin in column A, row 2, the way a stripboard is marked
      - Columns are letters (A to Z, then AA) and rows count from 1
      - Pins with an address are placed first
      - The rest fill the free cells in reading order, skipping the taken ones
      - A range such as p1..4@A1 starts at A1 and wraps onto the next row
      - A role works too: vcc=p1@B3
      - Two pins on one cell, or an address outside the grid, give a warning and the later pin takes the next free cell
  - 4 · Wiring
    - A net is one set of joined pins, written in the data block
      - net.gnd/colour: black sets the wire colour
      - net.gnd/pins: usb1.gnd sens1.gnd hdr1.gnd lists the pins
      - net.gnd/route: top or bottom is optional; Auto is the default
      - With top the wire passes the parts in its way over the top, and with bottom under them; a pin facing the gap leaves sideways
      - net.gnd/exit: hdr1.gnd left sends one pin out of that side of its cell, as left, right, up or down
      - A pin in the middle of a grid runs up or down the gaps between the cells
    - On the Map
      - Wires opens the list of nets; pick one to select it
      - Tap a pin, then New wire, to start a net
      - In pick mode, tap each pin to add or remove it, then Done or Cancel
      - The net bar shows the name, colour swatches and Auto, Top, Bottom
        - Each pin chip has an × that takes the pin off the net
        - + Pin goes back to pick mode
        - Edit data opens the net's lines in Text
        - The bin deletes the net, and Undo brings it back
    - New nets get a suggested name and colour
      - 5v orange, 3v3 red, gnd black
      - tx green, rx yellow, rst and en blue
    - In Text, put the caret on a net.gnd/ line to select that net on the Map
    - The ⋯ menu, then Theme, switches between Light and Dark

--- data ---
hdr1/grid: 2x4
pb1/grid: 8x4
net.5v/colour: orange
net.5v/pins: usb1.5v hdr1.5v
net.3v3/colour: red
net.3v3/pins: usb1.3v3 sens1.vcc hdr1.3v3
net.gnd/colour: black
net.gnd/pins: usb1.gnd sens1.gnd hdr1.gnd
net.tx/colour: green
net.tx/pins: usb1.tx sens1.rx hdr1.tx
net.tx/dir: usb1.tx > sens1.rx
net.rx/colour: yellow
net.rx/pins: sens1.tx usb1.rx hdr1.rx
net.rx/dir: sens1.tx > usb1.rx
---
