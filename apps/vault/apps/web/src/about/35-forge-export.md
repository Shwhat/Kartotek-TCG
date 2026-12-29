# Forge export

Export turns the open design into a file for the slicer, a drawing program or a picture. Export, Export... (Ctrl+E) opens the common Export dialog. Batch export (Ctrl+Shift+E) makes one design for many sets at once.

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
| File name | {code} - {name} | {code} is the set code, {name} the set name (or the label name), {rarity} the symbol rarity when there is one. Characters that cannot be in a file name are removed. |

The options are kept with the project.

Slicers differ in how they open these files. Before slicing, check the part names, filament assignments and alignment, including height. If the Bambu project does not open in your slicer, use a standard 3MF. The one-object-per-part format can open as separately arranged objects.

## Drawer system export

For a drawer system, choose **Entire system**, **Separate files for all pieces**, or one named assembly in the Export dialog. Printable exports include trays, housings, handles, labels and one project divider per drawer when grooves are enabled. Each drawer's label is a separate object, laid face up for printing. Grouped standard 3MF retains the parts and their core colors; check how the slicer imports and assigns them. Bambu 3MF uses project plate and slot metadata. Standard 3MF lays out additional beds in model coordinates rather than creating slicer plates. Both use the configured width, depth and plate margin. Build height is used for printability checks, not plate placement.

Drawer exports are checked and small faults are repaired first. If a part cannot be repaired, export stops with "[part] has degenerate geometry that cannot be safely repaired for export." Change the design or export another part. STL files are not repaired; the Export dialog says so when an STL format is selected. Look at the result in the slicer before printing.

Drawer SVG and DXF are wireframe projections of the current view, not dimensioned cutting outlines; a 3D perspective projection is not to scale. PNG captures the current 2D or 3D view. Hide parts in the preview to exclude them from these view exports; printable exports always include the selected assemblies.

**Warn me** still exports parts too big for the printer but lists each object and its measured dimensions in Properties; it does not claim that they fit. Automatic splitting caps supported oversized tray and housing pieces with flat faces and checks every exported object against width, depth and height. Housings with screw joints or enclosed magnets cannot be split automatically. Tray cuts run across width or depth only; if height is the limiting axis, splitting stops rather than blocking the usable cavity. Glue the matching faces. There is no gap for the glue, so test the strength of a glued part before you rely on it. If a label, handle or holder cannot fit without cutting a functional feature, export stops with an error.

## Batch export

Batch export makes a copy of one design for every chosen set. Each copy gets the symbol and text of its set. The size, layout, depth, colors and positions stay the same.

| Option | Default | Notes |
|---|---|---|
| Build | The open label (or The open divider) | What each copy is made from: the open label or divider, any saved label (Saved label: name), or any divider shape, built in or saved (Divider: name). A divider shape used while a divider is open keeps that divider's layout and takes the shape's size, band, tab and pattern. A divider shape used while a label is open gives a divider with the Divider band layout and the label's colors, depth and text settings. |
| Output | One standard 3MF with assemblies (.3mf) | Or One Bambu Studio project (.3mf), or One file per item (.zip). Existing saved choices remain in use. |
| Plates in the project | Packed onto the printer bed | Packed: the labels are placed in rows from the top left of the bed, 4 mm apart and 5 mm from the edges, and a new plate starts when a plate is full. One plate per item: each label in the middle of its own plate. |
| Format of the files | STL, one combined mesh | For One file per item: every format except the Bambu project and PNG |
| Printer bed | As in the Export dialog | Bed size used for the plates |
| Choose | Sets | The sets of the Sets panel filter that have a symbol. The **Basic lands** and **Watermarks** tabs are empty in Kartotek for now. |
| Filter | Empty | Narrows the tab shown by name or code |
| Choose all shown, Choose none | | Tick or clear the items shown on the tab shown |
| Items chosen at the start | The open label's set | The count beside the buttons is the total |

In grouped standard 3MF, each label is a named assembly with core colors. Additional beds are laid out in the model, not saved as slicer plates; arrange the objects and assign filaments in the slicer. The Bambu project uses its own plate and slot metadata. In the zip, each file is named with the File name pattern of the Export dialog. The status bar shows which item is being built. The open label is not changed. The choices, including Build and the tab shown, are kept with the project; a saved label that was deleted falls back to the open label.

## What the export contains

Drawer systems with **Removable stop pegs** include two separate stop-peg
objects per drawer. Choose an individual Stop peg in the export scope, Entire
system, or Separate parts. Pegs are oriented top-down and are never fused to the
drawer body. **Export peg test print (STL)** under Housing, Stops and anti-tip guides
downloads a separate peg test print with three holes and a test peg; it is not included
in the assembly export. See [Dividers](/about/forge-dividers-and-drawers) for fit and installation.

The export uses the label as currently built, including parts hidden in the views. A label is rebuilt before export if a change is still being processed. Engraved elements are cut into the base and are not separate parts. If a part of a batch project has a fault, the status bar says so.

## Engineering drawing exports

Use the Drawings tree export controls for PDF, SVG, DXF or PNG engineering sheets, independently of this model export dialog. Choose the current page or all pages. See [Engineering drawings](/about/forge-drawings). When a label or divider has a fault that cannot be repaired, the preview shows a warning and exports for printing are blocked. Outlines and pictures can still be exported.

For a PNG of the current 3D preview, choose **Transparent background** in the export dialog to include alpha. It retains the current camera, part visibility, colors, and opacity.
