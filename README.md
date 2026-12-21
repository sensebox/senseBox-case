# Case Lab

A browser-based configurator for senseBox cases. Design a case, place your
electronics on its panels, and download ready-to-make files for a laser cutter,
a 3D printer, or both. Everything runs in the browser; no account or server is
needed.

- [Creating a case](docs/workflow.md): the six-step workflow, the component
  editor and the downloads.
- [Case types](docs/case-types.md): the five ways to build a case and what each
  one produces.

## Features

**Case design**

- Five case types: laser-cut panels with printed corners, laser-cut finger
  joints, printed panels with slide-in corners, a fused printed body with
  slide-in walls, and a fully printed body with a separate lid.
- Outer or inner dimensions, sheet and wall thickness, chamfers and an optional
  lid.
- Corner fastening with screws, heat-set inserts (M2–M10), printed metric
  threads or snap-fit 6 × 2 mm magnets.
- Full and partial dividers, and up to twelve horizontal levels (laser cut or
  printed, solid or grid).
- Baseplate extensions with shapeable mounting flanges.

**Components**

- senseBox mounting patterns with 3D previews of the boards, mounted inside the
  case or on the outside of a panel.
- Printed mounting bosses for heat-set inserts or printed threads, or through
  holes for screws and nuts.
- Magnet-mounted printed enclosures: OLED display enclosure, 25 × 25 mm sensor
  holder and fan clip.
- MCU-S2 acrylic plate holder rails.
- Cable outlets for JST-PH4 and Qwiic, ventilation slots, wall-mounting holes
  and SKÅDIS pegboard mounting.
- Engraved text, rectangles and ellipses.
- Custom cutouts drawn from shapes and Bézier paths, or imported from SVG.

**Editing**

- 2D component editor for every panel, divider and level.
- Direct placing, moving, rotating and resizing in the 3D view.
- Live checks for clearances, collisions and part fit.
- Undo and redo, autosave, saved versions and a project library in the browser.
- Project files (`.sensebox.json`) to download and share.
- English and German interface.

**Export**

- Real-size SVG sheets (A0–A5 or custom) with cut and engrave layers, kerf
  compensation, part packing and material estimates.
- STL files for bodies, lids, panels, corners, levels, holders and enclosures.
- An illustrated assembly guide with 3D pictures of every step in your material
  colours, parts, fasteners and tools, to print, save as PDF, or share as HTML or Markdown.
- A single ZIP with every printed part and the project file.

## Run locally

Requires Node.js 22.13 or newer.

```sh
npm ci
npm run dev
```

`npm run build` creates a static site in `dist` that any web host can serve.
`npm run check` runs the tests, a UI render check and a production build.

## Credits

- senseBox mounting patterns from
  [sensebox/lasercut](https://github.com/sensebox/lasercut/tree/paulas-drafts/Layouts)
  (commit `744e3fc`). `scripts/import-sensebox-layouts.py` regenerates the
  catalog from it.
- Logo, colours and the Brix Slab and Lato fonts from the
  [senseBox press kit](https://sensebox.de/de/pressekit).
- Cable outlet sizes from the JST
  [PH](https://www.jst-mfg.com/product/pdf/eng/ePH.pdf) and
  [SH](https://www.jst-mfg.com/product/pdf/eng/eSH.pdf) datasheets; thread pitches
  from the [Bossard metric thread table](https://www.bossard.com/au-en/-/media/bossard-group/website/documents/technical-resources/en/f-079-en.pdf).
