# Case types

Case Lab can build the same case design in five ways. Choose one in the
**Manufacturing** step; you can switch later and your dimensions, dividers and
components are kept. The method decides which parts you download and which
options the later steps offer.

| Case type                                                                            | Tools                    | Parts you make                              | Good for                                             |
| ------------------------------------------------------------------------------------ | ------------------------ | ------------------------------------------- | ---------------------------------------------------- |
| [Laser-cut panels + printed corners](#laser-cut-panels--printed-corners)             | Laser cutter, 3D printer | Sheet panels, 4 printed corners             | Cases you open often; shelves (levels)               |
| [Laser-cut only — finger joints](#laser-cut-only--finger-joints)                     | Laser cutter             | Sheet panels                                | No 3D printer available                              |
| [3D printed panels + slide-in corners](#3d-printed-panels--slide-in-corners)         | 3D printer               | Printed panels, 4 printed corners           | No laser cutter; removable panels                    |
| [Fused body + slide-in walls with cutouts](#fused-body--slide-in-walls-with-cutouts) | 3D printer               | One body, separate walls with openings, lid | Changing connector walls without reprinting the body |
| [Fully 3D printed body + separate lid](#fully-3d-printed-body--separate-lid)         | 3D printer               | One body, one lid                           | Fewest parts                                         |

## Laser-cut panels + printed corners

Base, lid, walls and dividers are cut from sheet material. The walls slide into
the grooves of four 3D printed corners, and the base and lid are screwed to the
corners.

- Corner fastening: the original screw bores, heat-set inserts (M2–M10), printed
  metric threads or snap-fit 6 × 2 mm magnets.
- Corner size, groove clearance and the position of the corner holes are
  adjustable. You can also download the original corner STL.
- The only type with **horizontal levels**: up to twelve shelves that rest on
  ledges built into the corners. Each level can be laser cut or printed, and
  printed levels can be solid or have a square or honeycomb grid.
- Downloads: SVG sheets for the panels, one corner STL to print four times, and
  STLs for any printed levels or holders.

Cut and print one test corner with an offcut of your sheet before making all
parts.

## Laser-cut only — finger joints

Every part is cut from sheet material. The walls have interlocking finger joints
and fit into slots in the base and lid. There are no printed corners and no
corner screws.

- Set the target finger width in **Assembly & fit** (at least twice the sheet
  thickness); the fingers are spaced evenly to match.
- Glue the body joints; leave the lid unglued so it can come off.
- Downloads: SVG sheets only.

Cut a fit sample before cutting the whole case.

## 3D printed panels + slide-in corners

The same construction as the laser-cut case, but every panel is printed flat.
The walls slide into printed corners and the base and lid are fastened to them,
so every panel can be removed again.

- Printed wall thickness is set independently of the base and lid thickness.
- Mounting patterns can get printed bosses for heat-set inserts or printed
  threads.
- The groove clearance starts at 0.2 mm; tune it after a test print.
- Downloads: one STL per panel and divider, and one corner STL to print four
  times.

Fit the inserts while the panels are loose, then assemble the dividers, slide in
the walls and close the base and lid.

## Fused body + slide-in walls with cutouts

Base, corner posts, dividers and the plain walls print as one body. A wall that
has an opening or a mounting pattern prints as a separate panel that slides into
grooves in the body. To change a connector or sensor opening later, you only
reprint that wall.

- Which walls are separate is decided automatically from their components.
  Engraving alone does not make a wall separate.
- The lid holds the slide-in walls in place from above.
- Downloads: the body, the separate walls and the lid.

## Fully 3D printed body + separate lid

Base, walls, corner posts and dividers print as one watertight solid, with a
separate lid. This gives the fewest parts.

- The lid is fastened to the top of the corner posts with screws, inserts,
  printed threads or magnets. Turn off **Include lid** for an open box.
- Mounting patterns can get printed bosses for heat-set inserts or printed
  threads.
- Downloads: one body STL and one lid STL. Print the body base-down and the lid
  flat.

Check the bridges over wall openings and any support needs in your slicer.

## Features available in every case type

- Full and partial dividers.
- Components on the base, lid, walls and dividers: senseBox mounting patterns,
  cable outlets, ventilation slots, wall-mounting holes, SKÅDIS mounting,
  engravings, custom-drawn and imported SVG cutouts.
- Magnet-mounted printed enclosures for the OLED display, 25 × 25 mm sensors and
  a small fan, inside or outside the case.
- An extended baseplate with mounting flanges.
- The complete print download (ZIP) with the project file included.
