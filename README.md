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
- Individually positioned dividers with half-lap joints and optional wall tabs.
- User-added senseBox mounting holes and JST-PH4 / Qwiic cable outlets.
- Millimetre SVG exports and thickness-aware corner STL export.

Panels start without electronics cutouts. Structural corner screw holes and
optional divider wall slots remain. Add electronics patterns in the Cutouts tab.

## Source layout

- `src/main.jsx`: application controls and downloads.
- `src/geometry.js`: panel outlines, joints, validation and manufacturing exports.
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
structure and bores. Height changes preserve the original 7 mm end features.
Walls are inset into the grooves; divider lengths follow the resulting interior.
Test one corner with a material offcut before making all parts.

Wall-attached dividers have two tabs at each end. Assemble the half-lap grid,
fit the walls over its tabs, then secure the corners. Adhesive can provide
permanent retention. Dividers span the full interior width or depth.

Kerf expands outside contours and shrinks holes and slots. Chamfer offsets and
radial offsets of near-circular imported curves are approximate. Use kerf 0 if
your laser software compensates. SVGs contain no editing guides or labels.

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
