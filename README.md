# Case Lab

A browser-only React + Vite configurator for laser-cut cases with printed corners.
No database, backend, Drizzle, Next.js or Cloudflare runtime is required.

## Run locally

Requires Node.js 22.13 or newer and npm.

```sh
npm ci
npm run dev
```

Open the URL printed by Vite. Build with `npm run build`, preview with
`npm run preview`, and run geometry tests with `npm test`.
The `dist` directory can be served by any static web host.

## Features

- Interactive Three.js assembly with orbit, zoom, pan, lid and exploded views.
- Adjustable case dimensions, panel thickness, kerf and joint clearance.
- Metric insert presets that adapt printed pockets, corner size and laser-cut screw holes.
- Individually positioned full or partial dividers with crossing joints and optional wall tabs.
- User-added senseBox mounting holes and JST-PH4 / Qwiic cable outlets.
- Adjustable ventilation slot arrays and paired wall-mount screw holes.
- Movable text, rectangle and ellipse engravings on a separate blue SVG layer.
- Sheet-sized SVG exports with A0–A5 presets or custom material dimensions.
- Material estimates, packed sheet previews, and separate stock per thickness.
- Millimetre SVG exports and thickness-aware corner STL export.

Panels start without electronics cutouts. Structural corner screw holes and
optional divider wall slots remain. Add electronics patterns in the Cutouts tab.

## Source layout

- `src/main.jsx`: application controls and downloads.
- `src/geometry.js`: panel outlines, joints, validation and manufacturing exports.
- `src/material.js` and `src/MaterialExport.jsx`: sheet packing, material estimates and SVG sheet downloads.
- `src/corner.js`: shared printed-corner deformation.
- `src/model3d.js` and `src/Assembly3D.jsx`: solid geometry and interactive viewer.
- `src/DividerLayout.jsx`: custom divider positioning.
- `src/CutoutEditor.jsx` and `src/cutouts.js`: component placement and validation.
- `src/cutout-catalog.json`: bundled senseBox mounting patterns.
- `public/reference/corner.stl`: original mesh required by the corner generator.
- `public/reference/sensebox-layouts`: original source patterns and provenance.
- `tests`: geometry and manufacturing consistency checks.

Only React, React DOM, Three.js and Lucide React are runtime dependencies.
Vite and its React plugin are build dependencies. The optional `.openai/hosting.json`
in the hosted checkout identifies the Site; portable ZIPs omit it.

## Manufacturing details

The original corner uses 3 mm grooves from 1.75 to 4.75 mm and 4 mm screw bores.
Sheet thickness plus groove clearance sets groove width; the screw bores retain
their diameter when thickness changes. Reference body size scales the supporting
structure and bores. Without an insert preset, height changes preserve the original 7 mm end features.
Walls are inset into the grooves; divider lengths follow the resulting interior.
Test one corner with a material offcut before making all parts.

Wall-attached dividers have two tabs at each end. Assemble the half-lap grid,
fit the walls over its tabs, then secure the corners. Adhesive can provide
permanent retention. Full dividers span the interior width or depth. In the Dividers tab, select
**2 small + 1 large compartment** for a T-shaped layout, or choose each divider’s
extent from a wall to a full perpendicular divider. Partial dividers follow the
support when it moves or the case resizes. Their internal ends use two tabs and matching slots in the supporting divider,
with the configured joint clearance and kerf compensation. Internal tabs follow
divider thickness and remain enabled when wall tabs are off. Assemble these
connections before fitting the walls; adhesive can provide permanent retention.
Top view, 3D, SVGs, material estimates and compartment counts follow the selected
extents. Adding or removing a divider resets extents to full length.

Kerf expands outside contours and shrinks holes and slots. Chamfer offsets and
radial offsets of near-circular imported curves are approximate. Use kerf 0 if
your laser software compensates. SVGs contain no editing guides. User-added engravings export on the blue
`ENGRAVE` layer; through-cuts remain on the red `CUT` layer.

Choose a sheet size in **Material & SVG sheets** below the viewer. Set an edge
margin and allow or disable 90° rotation (for example, for wood grain). Layout
spacing follows the Fabrication tab. Each download is one sheet at its specified
physical size; preview margins are not exported as cut lines. Parts that do not
fit block sheet exports. Individual panel downloads remain available.

The material estimate groups parts by thickness and reports the number of sheets
and purchased stock area: sheet count × width × height. Utilization compares
kerf-expanded rectangular part bounds with stock area; it does not subtract holes
or chamfers. Packing reserves spacing and margins and uses a greedy rectangular
algorithm, so the result is an estimate rather than the minimum possible usage.

The **Cutouts → Panel / divider** selector includes full and partial dividers.
Their cutouts appear in 3D and SVG exports and are checked against panel edges,
crossing notches and connection slots. Engravings are also available on dividers.

In **Cutouts**, choose ventilation slots, wall mounting holes, or an engraving
object alongside the existing component patterns. Slot pitch is centre-to-centre;
mounting hole spacing is also centre-to-centre. New cutouts share the existing
edge and collision checks and appear as through-holes in 3D. Engravings appear
in the editor, cut layout and sheet previews, but do not remove material in 3D.
Text exports as escaped SVG text fitted to the specified width; convert it to
paths in your laser software to preserve the font. Rectangles and ellipses use
vector outlines. All objects support placement, rotation, duplication and removal.

## senseBox patterns

Seven source SVGs are bundled from https://github.com/sensebox/lasercut/tree/paulas-drafts/Layouts
at commit `744e3fc6972ecbcdfe399e1476c124872c67baaa`. The upstream branch is unchanged.
Patterns retain physical dimensions when moved, rotated or when a case is resized.
The SVG retains source curves; the 3D view samples them for triangulation.
These are mounting-hole patterns, not board-body outlines. The app checks opening
conflicts but does not model PCB bodies or cable bend space.

`python scripts/import-sensebox-layouts.py /path/to/lasercut` can regenerate the
catalog from that branch. This optional maintenance script needs numpy and
svgpathtools; Python is not needed to run or build the app.

Cable outlet defaults use the PHR-4 plug envelope (9.8 x 4.5 mm) and conservative
SHR-04V-S envelope including protrusions (7 x 2.8 mm), with 0.3 mm clearance per
side. All dimensions are editable. They are pass-through holes, not socket mounts
or strain relief. Verify the actual cable before cutting.
Sources: https://www.jst-mfg.com/product/pdf/eng/ePH.pdf and
https://www.jst-mfg.com/product/pdf/eng/eSH.pdf.

## Visual identity

The interface follows the [senseBox press kit](https://sensebox.de/de/pressekit)
and its design guide: green `#62A044`, blue `#00B4E4`, yellow `#FFDD35`,
the colour logo on white, and Brix Slab headings. Lato is used for interface
text, matching the senseBox website. Darker accent variants keep small text
readable. Branding and fonts are bundled locally in `public/brand`.

Asset sources:
- https://sensebox.de/images/pressekit/senseBox_Logo_bunt_schrift_gruen.svg
- https://sensebox.de/images/pressekit/senseBox_Icon_bunt.svg
- https://sensebox.de/css/webfonts/2EF157_0_0.woff2 (Brix Slab Bold)
- https://sensebox.de/css/webfonts/2EF157_1_0.woff2 (Brix Slab Regular)
- https://sensebox.de/css/webfonts/Lato-Regular.woff2

## Project files

Set **Project name** above the configurator, then choose **Download project** to
save a `.sensebox.json` file. **Open project** restores its name, case dimensions,
insert selection, divider positions and extents, cutouts, engravings, fabrication
settings and material sheet settings. Opening replaces the current design; save
it first if you want to keep it. Files stay on your device and are read locally.
Invalid or unsupported files leave the current design unchanged. Designs with
manufacturing warnings can still be saved and reopened for further editing.

## MCU-S2 assembly preview

Adding the MCU-S2 mounting-hole pattern also displays the bundled
`public/reference/sensebox-layouts/MCU-S2.stl` in the assembly view. The Fusion
mesh uses millimetres, with X/Z as the PCB plane and +Y as component height.
Its mounting centres are approximately X ±24.5 / Z ±29 mm; these align with the
catalog's approximately 49 × 58 mm mounting pattern. The imported SVG pattern
has small deviations from this spacing; the board mesh is not stretched.
The board moves and rotates with the cutout and retains its size when the case
changes. The editor offers a visibility toggle and PCB standoff height (3 mm
by default); these settings are saved in project files. The board is for visual
fit checks only, is excluded from manufacturing exports, and does not trigger
automatic collision warnings. The lid must be shown to see components mounted
on it. STL appearance is a single assigned color.

Additional bundled previews include the 25×25 sensor, 25×50 display and matrix,
original MCU, and Eye. Choose display or matrix from **3D model** when editing a
25×50 pattern. Model choice, visibility and standoff persist in project files.
Each asset has its own PCB-plane and mounting-centre transformation; physical
mesh dimensions are preserved. Some components extend below the PCB plane and
need additional standoff clearance.

The original MCU and Eye previews carry alignment warnings in the cutout editor:
their mounting geometry does not confidently match the existing SVG patterns.
As requested, those cutout patterns remain unchanged. The original MCU STL also
appears to contain mainly PCB geometry, so it cannot show all component clearance.

The cutout editor offers **Model rotation X / Y / Z** for each STL preview.
These rotations are relative to the cutout orientation and pivot about the PCB
mounting centre. X/Y tilt the board and Z turns it in the panel plane. They do
not change the laser-cut holes, so verify alignment after changing them.
**Reset model rotation** restores alignment to the preset orientation. All three
angles are saved in project files; older files default to zero rotation.
