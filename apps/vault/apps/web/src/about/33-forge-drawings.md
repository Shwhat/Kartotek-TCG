# Engineering drawings

Use the **Drawings** workspace tab to open the sheet view. Expand **Drawings** in the Properties tree to adjust drawing settings from any workspace. Use the page selector or the **Pages** group to choose a generated sheet. **Fit page** fits the selected sheet and **Zoom (%)** changes its display size.

## Paper and layout

Choose Letter (8.5 x 11 in), Legal (8.5 x 14 in), Tabloid (11 x 17 in), A4 or A3 in Page setup. Set landscape or portrait orientation and margins from 5 to 40 mm. Drawing scale offers Automatic fit, 1:1, 1:2, 1:4 and 1:10. A fixed scale that exceeds the available paper area reports an error; choose a smaller scale, larger paper or Automatic fit.

Each selected view has its own page. The dimension schedule creates additional pages as needed. Changing paper or display zoom reuses geometry when the design is unchanged. Views are prepared as needed to keep navigation responsive.

## Contents and dimensions

Choose Complete project, Drawer system, Label, Divider or Selected components. For Selected components, expand Components and choose which printable pieces to include. Preview opening positions, cards and cavity indicators do not change printable drawing geometry.

Choose Front, Side, Top, Isometric and Section views independently. For a section, choose X, Y or Z and its position in millimeters. A plane that misses the model reports that there are no intersections.

Show dimensions adds overall projected width and height to the front, side and top views. Set zero to four decimal places. Dimension schedule lists component bounds and origins, design parameters, available pocket information and divider-slot positions and spacing.

These sheets provide overall measurements and a parameter schedule. They do not yet provide a fully verified feature-by-feature manufacturing drawing with individual hole leaders, tolerances, hidden-line removal or section hatching. Inspect dimensions and printable geometry before manufacturing.

## Custom drawing package

Configure a drawing, choose a sheet, and click **Add this page to drawing list**. The custom package in **Pages** keeps the sheet's drawing settings and uses the current project geometry when generating it. **Add to drawing page** in the 3D assembly view saves the captured view directly to the same list.

Use the arrows to reorder pages, **Duplicate** to copy a page, and **Delete** to remove it. **View** opens a saved page, and the checkboxes select pages for export. The package and its selections save with the project.

## Export

Choose PDF, SVG, DXF or PNG in the drawing **Export** group.

- **Current page** exports the active sheet.
- **Custom package** exports the whole drawing list in its current order.
- **Selected pages** exports checked pages from the drawing list in list order.
- **All pages** exports the full automatically generated project set, followed by the custom package including duplicates.

PDF combines pages in one file. Multi-page SVG, DXF and PNG exports use a ZIP with one file per page. SVG and PDF retain vector linework, DXF uses millimeters, and PNG renders the sheet as an image. Choose PDF, SVG or PNG for packages that contain assembly captures.

A failed model rebuild invalidates the previous drawings. Changing paper cannot restore obsolete geometry, and exporting is blocked until drawings match the current design. Correct the reported model settings and reopen Drawings to regenerate.

Drawing settings and the selected page save with the project and project profiles. These exports are separate from printable STL/3MF files and from the ordinary label SVG/DXF top-view exports described in [Export](/about/forge-export).
