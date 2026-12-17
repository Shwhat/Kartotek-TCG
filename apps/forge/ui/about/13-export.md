# Export

Export turns the open design into a file for the slicer, a drawing program or a picture. Export, Export (Ctrl+E) opens the common Export dialog. Export many (Ctrl+Shift+E) makes one design for many sets, basic lands and watermarks at once.

## Formats

| Format | File | Contents |
|---|---|---|
| Standard 3MF, grouped assemblies | .3mf | Named assemblies and parts, core palette colors and placement without slicer profiles. Slicers may lose names or assignments, split assemblies or move raised parts to the bed. Check alignment, including height. Multiple beds are laid out in the model, not saved as slicer plates. |
| Bambu Studio and OrcaSlicer project | .3mf | One object with one part per element (Base, Symbol or Symbol outline and Symbol fill, Text), slot metadata, bed placement and a preview image. Check imported assignments and profiles before printing. |
| Standard 3MF, one object per part | .3mf | One object per part, each with its palette color and placement. Slicers may import, arrange or color these parts differently; check their alignment and filament assignments before printing. |
| STL, one combined mesh | .stl | Every part in one binary STL. For single-color printing or for slicers without 3MF. |
| STL, one file per color | .zip | One binary STL per filament slot, named with the slot number and color name. All files share the same origin, so they line up when loaded together. |
| OBJ with colors | .zip | An .obj file with one object per part and an .mtl file with one material per filament slot in its palette color. For modelling programs and slicers that read OBJ. |
| AMF with colors | .amf | One object per part, each with the material of its filament slot (name and color). For PrusaSlicer and other slicers that read AMF. |
| SVG top view | .svg | The label from above at its real size in millimetres: the base, then each part on the front as a filled shape in its color, engraved parts as outlines. For cutting machines, laser cutters and drawings. |
| DXF outlines | .dxf | Every outline as a closed polyline in millimetres (AutoCAD R12 format), the base on the layer BASE and each part on a layer named after it. For CAD and laser cutting. |
| PNG picture of the 3D preview | .png | A picture 1600 pixels wide of the 3D preview as it is turned and zoomed. Without WebGL, a picture of the top view. |

Sizes are in millimetres. The label lies flat with its base on the bed and its top facing up. The SVG and DXF show the front only.

## Export dialog

| Option | Default | Notes |
|---|---|---|
| Format | Standard 3MF, grouped assemblies | Remembered for the Export dialog. Existing saved choices remain in use. |
| Printer bed | Bambu Lab H2D (350 x 320) | Where the 3MF places the label: Bambu Lab H2D, Bambu Lab X1, P1, P2, Bambu Lab A1, Bambu Lab A1 mini, Prusa MK4 |
| Include filament colors in the Bambu 3MF | On | Writes palette colors and PLA filament types into the project. Turn off to omit this project-settings file; still check the slicer's active printer, process and filament profiles. |
| File name | {code} - {name} | {code} is the set code, {name} the set name (or the label name), {rarity} the symbol rarity. Characters that cannot be in a file name are removed. |

The options are kept per user.

Bambu Studio 2.9.1.70's command-line importer crashed on tested older project
exports. Fresh 0.39.0 label and drawer project exports imported in its CLI
and in OrcaSlicer 2.5.3 CLI. GUI behavior and other versions were not
established by those tests. Confirm the file opens correctly and review the
imported geometry, profiles and filament assignments before slicing. Grouped standard 3MF avoids project
settings. In a Bambu Studio 2.9.1.70 CLI test it sliced the label as one
filament and did not retain the original part names. OrcaSlicer 2.5.3 CLI
also lost names and assignments. PrusaSlicer 2.9.7 CLI separated parts and
its default moved raised parts to the bed. GUI import behavior remains
unverified. Verify names, filament assignments and alignment in all three
dimensions before slicing. The one-object-per-part format can also import as
separately arranged objects.

## Drawer system export

For a drawer system, choose **Entire system**, **Separate files for all pieces**, or one named assembly in the Export dialog. Printable exports include trays, housings, handles, labels and one project divider per drawer when grooves are enabled. Each drawer's label is a separate object, laid face up for printing. Grouped standard 3MF retains the parts and their core colors; check how the slicer imports and assigns them. Bambu 3MF uses project plate and slot metadata. Standard 3MF lays out additional beds in model coordinates rather than creating slicer plates. Both use the configured width, depth and plate margin. Build height is used for printability checks, not plate placement.

Drawer 3MF, OBJ and AMF exports remove exact zero-area faces when the resulting indexed
topology, winding, vertex links and component count pass the repair checks.
Coordinates are not moved by this repair. If they cannot be repaired safely,
export stops with "[part] has degenerate geometry that cannot be safely repaired
for export." Change the design or export another part. STL uses its existing
mesh path, which can still contain zero-area faces. The drawer Export dialog
warns when an STL format is selected. These
checks do not guarantee slicer behavior or physical fit.

Drawer SVG and DXF are wireframe projections of the current view, not dimensioned cutting outlines; a 3D perspective projection is not to scale. PNG captures the current 2D or 3D view. Hide parts in the preview to exclude them from these view exports; printable exports always include the selected assemblies.

Warning-only mode still exports oversized parts but lists each object and its measured dimensions in Properties; it does not claim that they fit. Automatic splitting caps supported oversized tray and housing pieces with flat faces and checks every exported object against width, depth and height. Housings with screw joints or enclosed magnets cannot be split automatically. Tray cuts run across width or depth only; if height is the limiting axis, splitting stops rather than blocking the usable cavity. Glue the matching faces. There is no designed gap for adhesive, and physical joint strength has not been tested. If a label, handle or holder cannot fit without cutting a functional feature, export stops with an error.

## Export many

Export many makes a copy of one design for every chosen set, basic land and watermark. A set gets its symbol and text; a land or watermark gets its symbol and its name as the text, and a land also its filament color, as when it is picked in the Sets panel. The size, layout, depth, colors and positions stay the same. The rarity stays when the set has it, otherwise the set's common symbol is used.

| Option | Default | Notes |
|---|---|---|
| Build | The open label (or The open divider) | What each copy is made from: the open label or divider, any saved label (Saved label: name), or any divider shape, built in or saved (Divider: name). A divider shape used while a divider is open keeps that divider's layout and takes the shape's size, band, tab and pattern. A divider shape used while a label is open gives a divider with the Divider band layout and the label's colors, depth and text settings. |
| Output | One standard 3MF with assemblies (.3mf) | Or One Bambu Studio project (.3mf), or One file per item (.zip). Existing saved choices remain in use. |
| Plates in the project | Packed onto the printer bed | Packed: the labels are placed in rows from the top left of the bed, 4 mm apart and 5 mm from the edges, and a new plate starts when a plate is full. One plate per item: each label in the middle of its own plate. |
| Format of the files | STL, one combined mesh | For One file per item: every format except the Bambu project and PNG |
| Printer bed | As in the Export dialog | Bed size used for the plates |
| Choose | Sets | Three tabs: **Sets** (the sets of the Sets panel filter that have a symbol), **Basic lands** (Plains, Island, Swamp, Mountain, Forest and Wastes, when the library has them) and **Watermarks** (every other watermark). Each tab shows how many of its items are chosen. Ticks on every tab are kept and exported together. |
| Filter | Empty | Narrows the tab shown by name or code |
| Choose all shown, Choose none | | Tick or clear the items shown on the tab shown |
| Items chosen at the start | The open label's set, land or watermark | The count beside the buttons is the total over all three tabs |

In grouped standard 3MF, each label is a named assembly with core colors. Additional beds are laid out in the model, not saved as slicer plates; arrange the objects and assign filaments in the slicer. The Bambu project uses its own plate and slot metadata. In the zip, each file is named with the File name pattern of the Export dialog. The status bar shows which item is being built. The open label is not changed. The choices, including Build and the tab shown, are kept per user; a saved label that was deleted falls back to the open label.

## What the export contains

Drawer systems with **Removable retention pegs** include two separate stop-peg
objects per drawer. Choose an individual Stop peg in the export scope, Entire
system, or Separate parts. Pegs are oriented top-down and are never fused to the
drawer body. **Export peg fit coupon (STL)** under Assembly > Drawer stops
downloads a separate three-bore coupon and test peg; the coupon is not included
in the assembly export. See [Dividers](/about/dividers) for fit and installation.

The export uses the label as currently built, including parts hidden in the views. A label is rebuilt before export if a change is still being processed. Engraved elements are cut into the base and are not separate parts. Batch projects check indexed mesh edges and winding before saving; failures are reported in the status bar.

## Engineering drawing exports

Use the Drawings tree export controls for PDF, SVG, DXF or PNG engineering sheets, independently of this model export dialog. Choose the current page or all pages. See [Engineering drawings](/about/engineering-drawings). Label and divider faces with exact zero-area triangles are retried without moving their outlines. If the retry cannot be validated, the preview remains available with a warning and printable export is blocked. Printable mesh exports also check indexed edge topology and winding; these checks do not detect every geometric defect. Vector outlines and preview pictures remain available.

For a PNG of the current 3D preview, choose **Transparent background** in the export dialog to include alpha. It retains the current camera, part visibility, colors, and opacity.
