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
- Snap-fit 6 × 2 mm magnets as a screwless alternative for the corners, base and lid.
- Magnet-mounted enclosures for the OLED display and for 25 × 25 mm sensors, and a magnet-mounted fan clip, on the outside (or inside) of any outer panel.
- Boards, bosses and enclosures can be mounted inside the case or on the outside of a panel.
- Individually positioned full or partial dividers with crossing joints and optional wall tabs.
- User-added senseBox mounting holes and JST-PH4 / Qwiic cable outlets.
- Adjustable ventilation slot arrays and paired wall-mount screw holes.
- Movable text, rectangle and ellipse engravings on a separate blue SVG layer.
- Sheet-sized SVG exports with A0–A5 presets or custom material dimensions.
- Material estimates, packed sheet previews, and separate stock per thickness.
- Millimetre SVG exports and thickness-aware corner STL export.
- Fully printed mode: one fused body and a separate screw-on lid as STL files.

Panels start without electronics cutouts. Structural corner screw holes and
optional divider wall slots remain. Add electronics patterns in the Components step.

## Source layout

App shell and UI:

- `src/main.jsx`: entry point; renders `App`.
- `src/App.jsx`: page layout, step navigation and notices.
- `src/SettingsPanel.jsx`: the six workflow steps, one component per step, plus the live problem summary.
- `src/Viewer.jsx`: 3D assembly / cut layout, model status and part counts. The 3D view (`Assembly3D.jsx`, `model3d.js`) is lazy-loaded.
- `src/ExportPanel.jsx`, `src/PrintedExport.jsx`, `src/MaterialExport.jsx`, `src/BundleExport.jsx`: downloads for step 6.
- `src/ProjectControls.jsx`: project name, versions, project library and the project menu.
- `src/NumberField.jsx` (`NumberField`, `MeasureField`), `src/InsertOptions.jsx`, `src/DownloadCard.jsx`: shared controls.
- `src/CutoutEditor.jsx` (Components step and editor dialog), `src/ComponentLibrary.jsx`, `src/PanelEditor.jsx` (panel canvas and custom-cutout drawing), `src/FeatureInspector.jsx`: component placement.
- `src/useComponentEditing.js`: selection and add / move / duplicate / remove / align / centre actions shared by the 2D editor and the 3D view.
- `src/AssemblyEditor.jsx`, `src/editor3d.js`, `src/boardThumbnails.js`, `src/assemblyContext.js`: editing in the 3D view (toolbox, inspector card, picking, dragging and drop previews on panels).
- `src/DividerLayout.jsx`, `src/LevelEditor.jsx`, `src/BaseplateEditor.jsx`: interior and baseplate editors.

State and services:

- `src/useProjectLibrary.js`: working design, autosave, versions and the browser project library.
- `src/usePrintedGeometry.js`: long-lived Manifold worker (`printedCase.worker.js`) that builds printed solids for the latest design only.
- `src/fabrication.js`: the five fabrication methods and the predicates derived from them.
- `src/i18n.js` and `src/locales/de.json`: translations.

Geometry:

- `src/geometry.js`: panel outlines, joints, validation and SVG export.
- `src/corner.js`, `src/levels.js`, `src/levelSupports.js`, `src/fingerJoints.js`, `src/baseplate.js`: part-specific geometry.
- `src/printedCase.js`, `src/printedPanels.js`, `src/threads.js`, `src/levelGrid.js`: Manifold solids for printed parts.
- `src/cutouts.js`, `src/cutout-catalog.json`, `src/customCutout.js`, `src/svgImport.js`, `src/svgContours.js`: cutouts and component patterns.
- `src/material.js`: sheet packing and material estimates.
- `src/polygons.js`, `src/stl.js`, `src/manifoldScope.js`, `src/download.js`: small shared helpers.

Assets and tests:

- `public/reference/corner.stl`: original mesh required by the corner generator.
- `public/reference/sensebox-layouts`: original source patterns and provenance.
- `tests`: geometry and manufacturing consistency checks; `scripts/check-ui.mjs` renders every step.

Run `npm run check` to run the tests, the UI render check and a production build.
`npm run format` applies Prettier formatting.

React, React DOM, Three.js, Lucide React and Manifold are runtime dependencies.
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
Cutouts must leave 1 mm clearance from the assembled side panels and printed
corner footprints, including the full wall thickness on the base and lid. These
reserved areas are shaded in the cutout editor and follow the fabrication mode,
wall thickness and corner size. Insert mounts are checked using their full boss
footprint. The shading is an editing guide and is not included in exports.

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

Set the project name in the header, then choose **Download project** from the
**⋯** menu to save a `.sensebox.json` file. **Open project** restores its name, case dimensions,
insert selection, divider positions and extents, cutouts, engravings, fabrication
settings and material sheet settings. Every new or imported project gets its own
identity in browser local storage, even when names match. **Saved projects** lets
you open, directly download, or delete each project (including its history).
Deletion requires confirmation; deleting the last project starts a fresh project.

**Undo** and **Redo** in the header step back and forward through design changes;
so do Ctrl+Z / ⌘Z and Ctrl+Shift+Z / ⌘⇧Z (or Ctrl+Y). Quick successive changes,
such as a drag or typing a number, undo as one step. Inside a text or number field
the shortcut undoes typing in that field instead. The last 100 steps are kept for
the open project; opening or starting another project starts a fresh undo history.

Edits automatically update a working draft without creating history entries.
Choose **Save version** to create a numbered, timestamped checkpoint manually.
New projects start with no versions. Expand **Version history** to download a
specific version or restore it into the working draft. Restoring preserves all
saved versions and asks before replacing draft changes; choose **Save version**
afterward to record the restored design as a new checkpoint. Drafts survive project
switches and reloads. Existing version histories are retained, and the previous
single-project autosave migrates automatically.
History is kept until the project is deleted; if browser storage fills up, the app
reports the failure and keeps the last successful save. Download the current design
before freeing space by deleting other projects. Browser data can be cleared, so
keep downloaded copies of important work. Files stay on your device and are read locally.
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

The walls and base are drawn as seen from outside the case. The lid is drawn as
seen from inside, which is how its STL looks, since it prints inner face up; the
top edge of the lid drawing is at the back of the case. Projects saved before
this convention are converted when opened: their lid components are mirrored
left to right, with their rotation reversed, so the real lid stays the same
(`lidView` in the project file marks converted projects).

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


## Language, workflow and complete print download

Choose **English / Deutsch** in the header. The initial language follows the
browser; your selection is saved separately from projects. Switching languages
keeps all dimensions, project names, custom level names and engraving text.
UI strings use English source keys with German translations in
`src/locales/de.json`; `src/i18n.js` handles fallback, dynamic messages and dates.
No translation service or network request is required.

The settings follow six steps: **Manufacturing → Dimensions → Assembly & fit →
Interior → Components → Review & export**. The stepper at the top of the panel
shows progress; steps can be selected directly or with **Previous step / Next**,
and the Next button names the following step. The fabrication method is chosen
from cards that list the tools each method needs. Advanced dimensions and corner
geometry are expandable. Manufacturing choices control which assembly and
interior options are available.

Problems are reported while you design: the panel footer lists every validation
problem, and the viewer shows whether the model is ready to export, still
generating printed parts, or needs fixes. On phones the settings and the preview
are separate panes, switched with **Preview** and **Back to settings**.

The project name, **Save version** and **Projects** sit in the header. New, open,
download and reset are in the **⋯** menu; resetting the design asks first.

**Download printed parts + project (.zip)** contains:

- Every required panel, divider, printed level, body and lid as applicable.
- Four corner STL copies for cases assembled with printed corners.
- One two-rail holder STL per placement when the holder is printed separately.
- One `oled-enclosure-N.stl` per placed OLED display enclosure and one
  `sensor-enclosure-N.stl` per placed sensor enclosure and one `fan-clip-N.stl`
  per placed fan clip.
- The current editable `.sensebox.json` project, including material settings.

The archive uses the same geometry as individual downloads. Laser-cut plates
remain SVG downloads outside this ZIP. An entirely laser-cut design without
holders has only the project JSON in its archive. Invalid dimensions or missing
printed geometry block archive creation rather than producing a partial set.

Run `npm test`, `npm run test:ui`, and `npm run build`. The UI check renders all
six steps in both languages and all five manufacturing modes. ZIP tests unzip
the result, inspect its STL entries, and reopen the included project.

## MCU-S2 acrylic plate holder

In **Cutouts**, select **Base → Printed holders → MCU-S2 acrylic plate holder**.
This adds the supplied `MCUs2_Acryl_holder.stl` rails at their original size,
76 × 83.5 mm and approximately 8.01 mm high. Move, rotate, duplicate or remove
the holder like other placed features. The arrow in the editor indicates the
sliding direction; the rail bottoms sit directly on the baseplate.

Printed bases include the rails as part of the base STL (or fused case body).
On laser-cut bases, the rails appear as separate printed parts, with an STL
download in the export section. Attach these rails to the plate;
the supplied reference does not include fixing holes. No holder outlines or
holes are added to the laser SVG. Placement is saved in projects and versions.

The reference STL is also bundled with the app (restored from the stored mesh
when the reference file was missing); its geometry is unchanged.

The editor checks the holder footprint against plate edges, walls, corners,
dividers, base cutouts, other holders and low levels. Leave additional room
for sliding in the supplied acrylic plate, the MCU and its connectors; those
parts and their insertion path are not modeled or collision-checked.

`src/mcu-holder-mesh.json` preserves the reference STL triangles, translated
to centre XY and place the rail bottoms at Z = 0. A regression test compares
every vertex against the source STL so changes to the reference are detected.

## Inside or outside

Components with a body can sit inside the case or on the outside of their panel:
choose **Mounted → Inside the case / Outside** in the component's settings. This
applies on the base, lid and walls (dividers and levels are inside on both
faces) and is saved with the project. It moves:

- board previews, which stand off the chosen face with their components facing away from it;
- printed mounting bosses, which grow from the chosen face;
- the magnet enclosures and their pockets, which open on the chosen face.

Boards default to inside and the magnet enclosures to outside. Plain cutouts go
through the panel, so they have no side. Inside the case, the enclosure must clear
the walls and corners and fit between the panel and the opposite side.
`src/mountSide.js` holds the rule; tests check every panel and side for the
right face and an unmirrored model.

## Snap-fit magnets

In **Assembly & fit → Corner fastening**, choose **Snap-fit magnets 6 × 2 mm**
instead of a screw insert. Each corner end gets a tight Ø 6.05 × 2.05 mm press-fit pocket (the
same as the OLED enclosure's panel pockets). The base and lid get matching blind
pockets on their inner faces in place of the screw holes; they never go through
the plate. A fully printed body gets pockets under the lid, and the lid gets
matching ones. Corners grow like they do for large inserts when the pocket needs
more wall. Base and lid must be at least 2.65 mm thick to keep a 0.6 mm floor.
Fit the magnets with opposite poles facing each other; the hint shows how many
you need.

Printed panels and bodies contain the real pockets. On laser-cut sheets the
pockets are filled circles on the blue engrave layer: engrave them 2.05 mm deep,
into the inner face for the base and lid and into the outer face for the magnet
enclosures. The laser engraves the face that lies up, and each cut file panel notes which
face that is. A panel is exported as drawn unless its engraving belongs on the
other face: an enclosure mounted outside the lid, engraved text or shapes on the
lid (always on the outer face), or an enclosure mounted inside on a wall or the
base. Then that panel is exported mirrored, with text flipped back so it reads
correctly. Pockets that match their mirror image, such as the corner magnets,
fit either way. A panel that needs engraving on both faces is reported, since a
laser cannot do that in one pass. The 3D view marks them with dark discs.

## OLED display enclosure

Toolbox → **Enclosures → OLED display enclosure** places the printed
`OLED-Gehaeuse.stl` (48 × 30 × 11.1 mm) on the outside of a wall, the base or the
lid. It holds on with two 6 × 2 mm magnets in its snap-fit pockets at (4, 5.75)
and (44, 25.75) on the STL footprint; the two Ø 4.5 mm recesses on the other
diagonal are not for magnets. The panel gets two matching Ø 6.05 × 2.05 mm blind
pockets on its outer face, and nothing is cut through. The panel must be at
least 2.65 mm thick there. The enclosure cannot go on dividers or levels, and the
editor checks that it fits on the panel and stays clear of the printed corners.

Because the magnets sit on a diagonal, the pocket positions depend on whether a
panel's drawing is seen from inside or outside (`enclosureMirror` in
`src/enclosures.js`). A test checks that the magnets of the 3D model land on
the panel pockets on every panel.

## Sensor enclosure 25 × 25

Toolbox → **Enclosures → Sensor enclosure 25 × 25** places the printed
`Sensor-Halter.stl` (28 × 29 × 9 mm) for a 25 × 25 mm senseBox sensor. Its
two Ø 6.15 × 2 mm magnet pockets are in its top end at STL Y = 29, 16 mm apart,
so it stands upright on the panel, 29 mm tall, on a 28 × 9 mm footprint. It holds on with two
6 × 2 mm magnets; the panel gets two matching Ø 6.05 × 2.05 mm blind pockets on
the enclosure's side, and nothing is cut through. Everything else works like the OLED enclosure:
inside or outside, the same 2.65 mm minimum panel thickness and the same
placement checks; inside the case it needs 30 mm of room.

## Fan clip

Toolbox → **Enclosures → Fan clip** places the printed
`Luefter-Clip.stl` (30 × 13 × 31 mm), which holds a small fan upright on the
panel. Its two Ø 6.15 × 2 mm magnet pockets are in its base, at (5, 6.5) and
(21, 6.5) on the STL, 16 mm apart. It holds on with two 6 × 2 mm
magnets; the panel gets two matching Ø 6.05 × 2.05 mm blind pockets on the clip's
side. It works like the other magnet enclosures; inside the case it needs 32 mm
of room.

## Fully 3D printed case

Choose **Fabrication method → Fully 3D printed body + separate lid** above the
viewer. The preview shows the actual generated solids. Download the body and lid
separately; both exports are in millimetres and sit flat at Z = 0. Disable
**Include lid** for an open case. The fabrication choice is saved in project files.

The body joins the base, continuous walls, corner posts and full or partial
dividers into one connected watertight solid. Manifold performs the solid union
and subtraction in a Web Worker. Exports are rejected if cutouts leave disconnected
pieces. Walls extend from the outer envelope to the same interior boundary as the
hybrid design, so they can be thicker than the sheet-thickness setting. The base
and lid use the configured panel thickness; dividers use divider thickness.

Ventilation, mounting and cable cutouts are preserved. Printed dividers have no
assembly tabs, slots or end clearances. Base corner screw holes are omitted;
there are top corner pockets for the separate screw-on lid. These follow the
selected insert bore and depth, or the original bore when no insert is selected.
The lid retains its screw clearance holes. Laser kerf is ignored. SVG engraving
objects and electronics models are not included in printed STLs.

Print the body base-down and the lid flat. Check side-opening bridges and support
requirements in your slicer. This export provides a closed solid mesh, not printer
settings or G-code. The existing hybrid manufacturing option remains available.

### Insert bosses for printed mounting patterns

In fully printed mode, select a mounting pattern in **Cutouts** and choose
**Mounting inserts**. The same M2–M10, Short and Voron presets used for the corner
inserts are available. Each mounting centre gets a tapered boss projecting into
the case, replacing that pattern's through hole with a blind receiving pocket.
This is a pocket for installing a metal insert; screw threads are not printed.

Pocket diameter is the preset d3 and depth is insert length + 1 mm. Boss height
defaults to insert length + 2 mm, leaving 1 mm beneath the pocket, and is editable.
The top radius includes the chart's wall allowance; **Base flare per side** widens
the root for support. The editor checks boss footprints against edges and nearby
openings. The board preview follows boss height, while model rotations remain
independent. Check PCB hole diameter against the selected screw size.

Bosses work on the base, walls, dividers and lid. Lid STL bosses point up for
printing on a flat bed and face inward in the assembled preview. Dividers use
the same face as their electronics preview. Selection, height and flare persist
in project files; the original laser patterns are unchanged in hybrid mode.

## Printed panels with removable walls

Choose **3D printed panels + slide-in corners** under Fabrication method to export
separate printed base, lid, walls and dividers. Print every panel flat, with insert
bosses facing up. Install inserts while the walls are accessible, assemble the
divider joints and wall tabs, slide the walls into the corner grooves, then secure
the base and lid. Download the corner STL separately and print four copies.

The panel outlines, corner grooves and divider joints match the original hybrid
construction. Panel STLs ignore laser kerf. The mode initially sets a zero groove
clearance to 0.2 mm; tune it in Corners after a fit test with your printer. Unlike
the fused-body mode, panels remain individually removable after disassembly.
Insert settings and the fabrication method are saved with the project.

## Importing SVG cutouts

Use **Cutouts → Import SVG cutout** to add your own pattern to the selected panel
or divider. Closed paths, rectangles, circles, ellipses and polygons are supported,
including group transforms and sampled Bézier/arc curves. Source units determine
physical size; unitless SVG coordinates use 96 dpi. The width and height controls
refer to the actual imported geometry, excluding unused artboard space.

Imported patterns support dragging, numeric position, rotation, independent width
and height, duplication, removal, and switching between cutting and engraving.
Circular hole patterns also support insert bosses in either printed mode. Other
shapes remain ordinary cutouts. Importing preserves only numeric outlines, not
scripts, embedded images or external references. Uploaded SVG geometry is embedded
in project files, so the original file is not needed when reopening a project.

Convert text and open strokes to closed paths before importing. Nested islands,
overlapping contours, self-intersections, clipping and SVG definitions/references
are rejected with an explanation; simplify the source file first. Curve sampling
means exported outlines approximate the original curves. Engraving remains an SVG
feature and is not included in printed STLs.

## Fused body with selected slide-in walls

Choose **Fused body + slide-in walls with cutouts** under Fabrication method.
The four side walls are classified automatically: a wall with a through-cutout
or mounting insert pattern becomes a removable printed panel. Walls with no
physical cutouts remain fused to the base, corner posts and dividers. Engraving
alone does not detach a wall. Base and lid cutouts do not change wall selection.
Adding, removing or moving cutouts updates the selection and STL downloads.

The body contains top-entry grooves in its corner posts. Removable walls retain
the original panel dimensions and print flat with their insert bosses facing up.
Fit the inserts first, slide the walls down into the body, and attach the lid to
retain them vertically. A lidless case has no vertical wall retention. Check that
bosses and installed electronics can pass any dividers along the insertion path.
Groove clearance defaults to 0.2 mm on initial selection and remains adjustable in
Corners; test the fit with your printer. The base supports the panels from below.

Downloads include one connected body, only the selected wall panels, and a
separate lid when enabled. No separate corners are required. Fused dividers have
no assembly tabs, and removable walls have no divider-tab slots. Preview and
project files retain this fabrication mode. Tests check watertight solids and
body/panel clearance for individual, opposite, adjacent and all-four-wall layouts.

## Printed wall thickness

In printed modes, **Case → Printed wall thickness** controls the actual straight
wall thickness, independently of **Base / lid thickness**. Values from 0.6 to
12 mm are accepted; choose a printable value for your nozzle and material.
Fused wall outer faces align with the base edges. Reducing wall thickness
moves the inner faces outward to increase usable interior space. Removable
slide-in walls retain the inset required by their corner grooves. Corner posts
remain thicker locally for the screw/insert pockets.

This setting applies to fused walls, separate printed panels and mixed-mode
slide-in walls. Grooves, divider end tabs, cutouts and component placement follow
the chosen wall thickness. Laser-cut mode continues to use sheet thickness.
Printed walls no longer include the extra corner-offset material in their
thickness. Older project files without this setting use 3 mm printed walls.

### Moving corner insert pockets inward

**Corners → Hole inward offset** moves each corner pocket and its matching
base/lid screw holes toward the centre of the case along both axes. Pocket
diameter and depth remain unchanged. The displayed centre distance is measured
from the outer edges. Zero restores the original placement; the offset is saved
in project files. Export validation requires at least 1 mm of material around
adjusted pockets. Separate grooved corners have less room for adjustment than
solid posts; increase reference body size if the chosen offset does not fit.

## SKÅDIS mounting

Choose **SKÅDIS screw mounting** under **Ventilation & wall mounting** and add it
to the exterior panel that will face the pegboard. The pair defaults to 4.5 mm
holes for M4 bolts, with spacing selectable in 40 mm steps and orientation in
90° steps. Move it like other cutouts; duplicate it 40 mm vertically for four
mounting points. Corner, wall and cutout clearance checks apply in every
fabrication mode, and the pattern is saved in project files.

Use washers under the bolt heads and wide washers with nuts behind the pegboard;
this requires rear access. Select bolt length for the combined panel and board
thickness plus washers and nut. Leave room inside the case for the heads.
This option generates screw holes; mounting hardware is not modeled or printed.
Physical fit and load capacity have not been tested.

The grid follows the 40 mm horizontal/vertical spacing and 5 × 15 mm slots
listed by [SKÅDIS accessory maker Just Hanging](https://www.justhangingpegboards.com/pages/pegboard-system).

## Extended baseplate

Select **Base** in the cutout editor to extend its front, right, back and left
sides independently (0–200 mm). The extension vector editor provides five
draggable vertices on each enabled side. Move them inward or outward to shape
the mounting flanges; their positions along each side remain fixed. The grey
case footprint and its corner screw positions cannot be changed by this editor.
Reset extension shape restores the full selected depth at every vertex.

Place mounting cutouts in the extensions using the normal panel editor.
Coordinates remain relative to the case: negative X is left, negative Y is
front. Existing cutouts retain their positions when extensions change.
The outline is included in SVGs, material calculations and printed parts, and
is saved in the project file. In fused cases only the baseplate extends;
walls retain their original footprint. Check the mounting flange fit and
strength with your chosen material before use.

## Laser-cut only: finger joints

Choose **Laser-cut only — finger joints** in Fabrication method. This mode
exports only sheet parts and removes the printed corners and corner screw
holes. Set the target finger width in Case (at least twice the sheet thickness);
the generator adjusts the spacing to produce matching alternating wall fingers.

The walls sit one sheet thickness in from the base perimeter, leaving material
around the through slots. Wall tabs pass into matching slots in the base and
optional lid. Glue the body joints; leave the lid unglued for removal.
Joint clearance enlarges the base/lid slots; the vertical wall fingers use
nominal mating dimensions with laser kerf compensation. Cut a fit sample before
fabricating the complete case.

Dividers, cutouts, engravings, baseplate extensions, material layouts and saved
projects remain available. Physical assembly has not yet been tested.

## Horizontal levels

Use **Levels** to add up to twelve named plates parallel to the base and lid.
Height is measured from the inside floor to the plate underside. Thickness
follows base/lid thickness. Levels are available only with **Laser-cut panels +
printed corners**. Select a level in **Cutouts** to add openings,
mounting patterns or engravings. Levels are included in sheet layouts, individual
SVGs, printed-panel STLs, saved projects and browser autosave.

Each level rests on four small ledges integrated into the existing corners.
Only the regions immediately below the plates change; there are no enlarged
full-height mounting faces or separate brackets. The ledges have sloped
undersides designed for the print orientation. Separate corner STLs are
exported lengthwise, with the outer corner down on the bed; the ramp dimensions
account for that 45° bed orientation. The level contour follows the reference corner’s inner arms and diagonal,
including the configured fit clearance, rather than using square corner notches.

Select **Shelf threaded inserts** in Levels to use any of the metric insert
presets. Receiving diameter, pocket depth (insert length + 1 mm), minimum wall
and a 1 mm pocket floor follow the preset. Shelf clearance holes follow the
thread diameter and screw clearance. Larger inserts enlarge only the local
ledges. Without inserts, use M3 screws suitable for plastic, plate thickness
+ 2 mm long, with the default 2.5 mm pilot holes. Test insert/screw fit first.

Other fabrication methods hide levels and exclude them from geometry and
exports. Saved level settings are retained when switching back to the combined
laser/print method. Keep vertical dividers below the
lowest level. Validation checks plate spacing, ledge interference and cutouts
near supports. Levels do not automatically split vertical dividers; electronics
above shelves still need manual clearance checks. Physical fit and load
capacity have not been tested.

Each level has a **Plate fabrication** selector: laser cut (the default) or a
separate 3D printed plate. Printed levels are omitted from laser sheet packing
and SVG downloads and have their own STL download. They ignore laser kerf and
print flat with bosses facing up. Compatible mounting cutouts on printed levels
can use **Mounting inserts**, with the same pocket dimensions, tapered bosses
and clearance checks as other printed panels. Plate fabrication and cutout
insert choices are retained in project files and browser autosave.

The browser preview uses crease-aware corner normals so planar faces and sharp
edges remain distinct while curved surfaces stay smooth. Canvas resolution is
supersampled on standard-density displays and supports up to 3× pixel density.
These rendering changes do not modify STL geometry.

Printed levels also have independent **Plate thickness** (0.8–20 mm) and
**Plate structure** settings: solid, square grid, or honeycomb grid. Grid cell
openings and rib widths are adjustable. The generator removes only complete
cells inside a solid perimeter and away from corner supports, mounting holes,
cutouts and insert bosses, keeping those areas connected to the grid. These
are through-openings in the exported STL, separate from slicer infill settings.
Thickness is included in level spacing and insert-height clearance checks.
Grid settings and thickness are saved with each level. Check strength for your
components; actual print-time savings depend on slicer settings.


## Printed metric threads and screw-through mounting

**Corner fastening**, **Shelf fastening**, and the cutout **Mounting fastener**
selector offer printed threads from M2 through M10 alongside heat-set inserts.
These are real right-hand helical cavities in the STL, with a 60° profile and
metric coarse pitches from the
[Bossard metric ISO thread table](https://www.bossard.com/au-en/-/media/bossard-group/website/documents/technical-resources/en/f-079-en.pdf).
A radial allowance defaults to 0.15 mm for printer fit; it is adjustable.

Screw length is measured beneath the head. Corner and shelf thread engagement
subtract the plate thickness; cutout bosses subtract the editable mounted-part
thickness. A 0.5 mm tip allowance is included. Bosses retain at least a 1 mm
floor, and length/clearance checks block configurations that do not fit.
Corners with printed threads are generated from the same geometry shown in the
viewer, including when no additional levels are present.

For screws and separate nuts, choose through holes and a metric screw size.
Holes use the selected diameter plus 0.3 mm clearance, with laser kerf applied
where appropriate. Select a screw long enough for the plate, mounted part,
nut and washers; the length check includes an approximate standard nut-height
allowance and one thread pitch, not specific hardware dimensions. Nuts and
washers are not modeled and no captive nut recess is generated.

Printed threads, especially M2–M3, need suitable nozzle/layer settings and a test
print. These are printer-adjusted thread profiles, not a certified ISO tolerance
class or a substitute for metal inserts where strength or repeated assembly
matters. Physical fit and fastening strength have not been tested.

### Component editor

The **Components** step lists every panel with the number of placed components;
choose a panel or **Open component editor** to start. The editor has three columns:

- **Library** (left): boards and sensors, holders, cable openings, ventilation and
  mounting, engravings, plus **Draw custom cutout** and **Import SVG cutout**.
  Click an item to place it at the panel centre (stepping aside from anything
  already there) or drag it onto the panel.
- **Panel** (centre): tabs above switch between base, lid, walls, dividers and
  levels, each showing its component count. Drag components to move them;
  numbered markers match the list on the right.
- **Inspector** (right): with nothing selected, the panel's components and its
  placement warnings; with one component selected, its position and settings plus
  **Duplicate** and **Remove**; with several selected, alignment.
  **Centre on panel** (or centre horizontally / vertically only) moves the
  selection, as a group, onto the middle of the panel.

Keyboard: arrow keys nudge selected components by 1 mm (Shift 10 mm, Alt 0.1 mm),
R / Shift+R rotate them by 90°, Delete removes them, Ctrl/Cmd+D duplicates, Ctrl/Cmd+A selects all, and Escape
clears the selection before closing the editor. Changes are saved immediately;
**Done** closes the editor.

### Editing in the 3D view

Components can also be placed directly on the 3D assembly, in every step except
Review & export:

- **Toolbox** opens the parts over the view: the senseBox boards with pictures of
  their 3D models first, then holders, cable openings, ventilation, mounting and
  engravings. Drag a part onto any panel; the panel under the pointer decides
  where it goes, and a live preview (board model and cutout) follows the pointer.
  Clicking a part places it on the panel in the middle of the view. The holder
  only fits the base, so clicking it always places it there.
- Click a component (or its board model) to select it; the inspector card on the
  right shows the same settings as the 2D editor. The selection is highlighted in
  3D with a filled, framed footprint that flashes briefly, a pin at its centre and
  a blue tint on its board model; hovering a component in the panel list
  highlights it too. Shift-click adds components on
  the same panel to the selection.
- Drag a component to move it. Positions snap to 1 mm; hold Alt for 0.1 mm.
  Dragging a single component onto another panel moves it there (a label names
  the target panel); the holder stays on the base. Dragging anywhere else orbits
  the camera. The inspector's **Panel** list also moves a component to another panel.
- Rotate the selected component by dragging the blue ring around it (15° steps,
  quarter turns for Skadis mounts, hold Alt for 1°), with **90° left / 90° right**
  in the inspector, or with R / Shift+R.
- **Resize case** shows orange arrows on the right (width), front (depth) and top
  (height). Drag them to change the size; a label shows the outer dimension and
  the limits from the Dimensions step apply.
- Click a panel to list its components, or empty space to clear the selection.
  Ghost or hide a panel (double-click, or **Parts**) to reach components behind it.
- With the 3D view focused, the editor keyboard shortcuts apply to the selection;
  without a selection, arrow keys still pan the camera.
- **Open in 2D editor** switches to the component editor for the same panel, for
  example to draw a custom cutout.

### Custom cutout generator

In the component editor, choose **Draw custom cutout**. The editor switches to
drawing mode: the library is replaced by shape tools, the other panels are locked,
and a bar above the canvas offers **Cancel** and **Add cutout to panel**. Add rectangles, squares, circles, ellipses or triangles, then enter dimensions, centre coordinates and rotation. Measurements are in millimetres, with 0.01 mm input steps; shape centres share an origin with X right and Y down. Shapes can also be dragged, duplicated and removed. The preview shows the overall dimensions.

Overlapping shapes merge into a single opening when you choose **Add cutout to panel**. Separate shapes remain separate openings in the same cutout. Curves use polygon approximations with at most 0.005 mm chord deviation; enclosed islands are rejected. Up to 50 shapes are supported, subject to the existing outline complexity limits.

Position the finished cutout using its overall centre in the panel editor. **Edit custom shapes** reopens the original measurements, including after saving and reopening a project. Generated outlines use the existing preview, collision checks, kerf compensation, SVG and printed export pipelines.

The inspector shows a **Complete cutout** silhouette preview. Click a shape in the shape tools or drag it onto the canvas. Select and drag existing shapes; use the corner handle to resize about the centre and the round handle to rotate. Exact numeric measurements remain available in the inspector.

Shift-click shapes or list entries for multiple selection. Selected shapes move together and can be aligned by their centres. The editor also includes undo/redo, duplicate/delete, zoom, pan, fit-to-cutout and optional 1 mm snapping (rotation snaps to 15°). Keyboard shortcuts: Ctrl/Cmd+A selects all, Ctrl/Cmd+D duplicates, Ctrl/Cmd+Z undoes, Ctrl/Cmd+Shift+Z redoes; Delete removes selected shapes. Arrow keys move by 1 mm, Shift+Arrow by 10 mm, and Alt+Arrow by 0.1 mm. Cancel or Escape leaves drawing mode without applying the draft and asks first if shapes were changed.

Selection measurements appear directly on the cutout grid: one selected shape shows its width and height along its rotated axes. Two selected shapes show horizontal and vertical centre spacing. Switch **Measure spacing** to **Bounding edges** to see gaps or overlaps of their projections onto the grid axes. These are axis measurements, not the shortest distance between curved outlines. Rulers update as shapes move or resize and are editing guides only; they do not export.

Click a grid dimension (or focus it and press Enter) to edit it in place. Enter or leaving the field applies a valid value; Escape cancels. Width/height edits resize about the shape centre and preserve square/circle proportions. Spacing edits keep the first selected shape fixed and move the second on the measured axis, preserving its side; coincident centres move in the positive direction. Edge mode edits the displayed gap or overlap, with overlaps limited to the smaller projected extent. Each applied change can be undone.

**Freeform / Bézier paths:** choose **Draw freeform**, click to place corner points, or click and drag to create a point with symmetric curve handles. Click the first point or **Close path** (Enter) to finish; **Undo point** removes the last point, and Escape cancels the draft. A path needs 3–64 points.

Use **Edit points** to drag anchors and Bézier handles. **Smooth point** links the handles, **Independent handles** lets each side move separately, and **Sharp corner** collapses the selected point’s handles. The inspector also offers exact point coordinates, shape-preserving segment splitting, and point removal. Arrow keys move the selected point while editing points. Escape exits point editing before closing the modal.

Rectangles, squares and triangles have a **Corner radius** field. **Convert to editable path** exposes the points of any basic shape. On a freeform path, **Round selected corner** inserts tangent arcs at a sharp corner between straight segments, limiting the requested radius to the available edge lengths. Undo restores the original corner. Curve points and handles are included in project files; previews and exports use sampled closed outlines and the existing merge/validation pipeline. Close or cancel an unfinished path before saving the cutout.
