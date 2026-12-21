# Creating a case

Case Lab guides you through six steps, shown at the top of the settings panel:

**Manufacturing → Dimensions → Assembly & fit → Interior → Components → Review & export**

Click a step to jump to it, or use **Previous step** and **Next**. The 3D preview
on the right updates with every change. Problems are listed at the bottom of the
settings panel as soon as they appear, and the preview says whether the case is
ready to export. On a phone, switch between the settings and the preview with
**Preview** and **Back to settings**.

Your work is saved in the browser as you go. **Undo** and **Redo** in the header
(Ctrl+Z / ⌘Z and Ctrl+Shift+Z / ⌘⇧Z) step through your changes.

## 1. Manufacturing

Choose how you will make the case. Each card lists the tools it needs. See
[Case types](case-types.md) for what each method produces.

## 2. Dimensions

- **Case size**: width, depth and total height. Under **Dimension reference**,
  choose whether you enter the **Outer dimensions** or the **Inner dimensions**
  (the room inside).
- **Material thickness**: the sheet thickness for laser-cut parts, the base and
  lid thickness, and the printed wall thickness for printed walls.
- **Include lid**: turn off for an open box.
- **Advanced dimensions**: base and lid chamfer and the corner screw inset.

## 3. Assembly & fit

How the parts hold together.

- **Corner fastening**: the original screw bores, a heat-set insert preset, printed
  metric threads or **Snap-fit magnets 6 × 2 mm**. The panel shows the hole sizes
  and how many magnets you need.
- **Corner geometry and fit**: corner size, groove clearance and moving the corner
  holes inward.
- For **Laser-cut only**, this step sets the target finger width instead.

## 4. Interior

- **Vertical dividers**: add dividers along the width or depth, move each one and
  set how far it reaches: wall to wall, or from a wall to another divider. Choose
  whether they attach to the walls with laser-cut tabs.
- **Horizontal levels** (laser-cut panels + printed corners only): add shelves,
  set their height, plate fabrication (laser cut or printed), fastening and, for
  printed levels, thickness and grid structure.

## 5. Components

Place everything that goes on the panels. Choose a panel in the list or
**Open component editor**.

### Component editor

- **Library** (left): senseBox boards and sensors, holders, enclosures, cable
  openings, ventilation and mounting, engravings, **Draw custom cutout** and
  **Import SVG cutout**. Click an item to place it in the middle of the panel, or
  drag it onto the panel.
- **Panel** (centre): tabs switch between base, lid, walls, dividers and levels.
  Drag components to move them. Shaded areas near the edges and corners are
  reserved and cannot hold components.
- **Inspector** (right): position, rotation and settings of the selected
  component, **Duplicate**, **Remove**, alignment of several components and
  **Centre on panel**.

Walls and the base are shown as seen from outside the case. The lid is shown as
seen from inside, the way it lies on the print bed.

Keyboard: arrow keys move by 1 mm (Shift 10 mm, Alt 0.1 mm), R / Shift+R rotate
by 90°, Delete removes, Ctrl/⌘+D duplicates, Ctrl/⌘+A selects all.

### Editing in the 3D view

You can also place components directly on the 3D model:

- Open **Toolbox** and drag a part onto any panel.
- Click a component to select it, drag it to move it (also onto another panel),
  and drag the blue ring to rotate it.
- **Resize case** shows arrows for changing width, depth and height.
- Hide or ghost a panel under **Parts** to reach components behind it.

### Component types

- **senseBox mounting patterns** with a 3D preview of the board. Set the standoff
  height and choose whether the board sits inside the case or on the outside.
- **Mounting fastener**: plain holes, printed bosses for heat-set inserts,
  printed threads, or through holes for screws and nuts.
- **Cable outlets** for JST-PH4 and Qwiic plugs.
- **Ventilation slots**, **wall mounting holes** and **SKÅDIS mounting**.
- **Engravings**: text, rectangles and ellipses.
- **Custom cutouts**: draw rectangles, circles, ellipses, triangles and freeform
  Bézier paths, or import an SVG.
- **MCU-S2 acrylic plate holder**: printed slide-in rails on the base.
- **Magnet-mounted enclosures**: the OLED display enclosure, the 25 × 25 sensor
  holder and the fan clip. Each holds on with two 6 × 2 mm magnets; the panel
  gets matching blind pockets. Choose **Mounted → Outside** or **Inside the case**.
- **Baseplate extension**: select the base to extend it on any side and shape
  mounting flanges.

## 6. Review & export

Fix any problems listed, then download your files.

- **Laser setup**: laser kerf and the gap between parts on the sheet.
- **Material & SVG sheets**: choose a sheet size (A0–A5 or custom). The preview
  packs the parts onto sheets and estimates the material needed. Each sheet
  downloads as one SVG at real size, with cuts on the red `CUT` layer and
  engravings on the blue `ENGRAVE` layer. Each panel notes which face to lay up.
- **Printed parts**: STL downloads for the body, lid, panels, corners, levels and
  holders, depending on the case type.
- **Download printed parts + project (.zip)**: every STL you need, including one
  file per placed enclosure, plus the project file.
- **Assembly guide**: pick the colour of each material, then **Create assembly
  guide**. The guide has a cover, a list of parts, fasteners and tools, and one
  illustrated step after another in the order that suits your case type and
  components. The preview follows your colours. **Print or save as PDF** opens the
  print dialog (choose "Save as PDF" there; turn on background graphics if the
  colours are missing). **Download guide (.html)** saves one file that opens in any
  browser without a connection. **Download Markdown + images (.zip)** saves the
  guide as `README.md` with its pictures in an `images` folder, ready for a Git
  repository or wiki. The base and the walls have separate colours, except in the
  fused case types, where they print as one body. The guide uses the language of the app, and the
  colours are saved with the project.

## Projects

The project name, **Save version** and **Projects** are in the header.

- **Save version** stores a numbered checkpoint. Open **Version history** to
  restore or download one.
- **Projects** lists every project saved in this browser.
- The **⋯** menu has **New project**, **Open project**, **Download project** (a
  `.sensebox.json` file) and **Reset design**.

Projects are stored only in this browser. Download a copy of important work.
