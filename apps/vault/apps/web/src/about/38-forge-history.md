# Forge history

What changed in Forge while it still had its own version number, up to 0.39.0. Since Kartotek 0.65.0 there is one version, and new changes to Forge are in the [Release notes](/about/release-notes). Some features named here, such as refreshing a symbol library, uploading fonts and signing in to Forge itself, belonged to the separate Forge program that Kartotek replaced.

## 0.39.0 (2026-12-08): Grouped standard 3MF

- Add a grouped standard 3MF without slicer profiles and make it the default
  for new export preferences and batch projects. Existing saved choices remain.
- Preserve 3MF, OBJ and AMF mesh coordinate precision instead of rounding to six decimals.
- Remove exact zero-area faces from drawer 3MF, OBJ and AMF meshes when repair
  checks pass; report unsafe repairs instead of exporting them. STL is unchanged.
- Warn that drawer STL exports can contain zero-area triangles.
- Fixed: some aligned holes created zero-area faces and inconsistent winding;
  unsafe face retries now warn in previews and block printable exports.
- Identify Bambu-compatible exports as Forge files instead of native Bambu
  files; fresh sample projects imported in Bambu and Orca CLI tests.
- Check batch project mesh topology and report export failures.
- Check part names, filament assignments and alignment including height.
  CLI imports can split assemblies, move raised parts or lose assignments.
  Multiple beds are model positions, not slicer plates. GUI behavior remains
  unverified.

## 0.38.3 (2026-12-08): Clarify export checks

- Fixed: warn that project colors include PLA filament types and that slicer
  profiles, part assignments and placement need checking. Document current
  importer and mesh-validation limitations.

## 0.38.2 (2026-12-07): Center dowels and resize rear walls

- Fixed: center press and slip dowel holes in the actual rear wall. Dowel holes
  may not align with housings printed before this version; verify or reprint.
- Fixed: resize the rear wall when joint requirements decrease, without going
  below its selected minimum or other hardware requirements. Older designs keep
  their prior wall as the minimum, which can be lowered in Rear magnets.

## 0.38.1 (2026-12-07): Center screw-pocket holes

- Fixed: center screw bores on pocket seats and align the matching insert pilots.
  The thicker rear wall can shift screw or dowel holes; verify fit with housings
  printed before this version or reprint matching housings.

## 0.38.0 (2026-12-07): Housing dowels and pocket blends

- Add independent Gridfinity top sockets and bottom feet to drawer housings.
- Add optional press-fit and slip-fit dowel holes for side-by-side or stacked
  housings, with independent pin dimensions, fits and offsets. Dowels align but
  do not positively retain housings.
- Add optional rounded or chamfered pointed screw pockets with a shared size
  based on conservative clearances. Test physical fit and driver access.

## 0.37.0 (2026-12-07): Optional peg flange

- Turn the peg flange off for straight round or square pins with matching straight
  bores and fit coupons. Existing designs retain their flanges. Test pin fit and
  removal in a physical print.

## 0.36.0 (2026-12-07): Adjustable round and square stop pegs

- Add square pegs and matching square holes, with hole sizes from 3.8 to 8 mm
  and a separate adjustment for the matching peg fit. The fit coupon adapts to
  the chosen shape and dimensions. Existing designs retain their 4 mm round pegs.
- Remove the three recurring stop advice warnings. Physical fit, removal,
  retention and loaded anti-tip capture still require testing.

## 0.35.0 (2026-12-07): Independent guides and flush stop pegs

- Separate stop and anti-tip switches and expose guide projection, gap, setback
  and lead-in. Preserve legacy guide dimensions when opening saved designs.
- Recess peg heads flush with the inside floor, add a removal notch and match
  peg and coupon height to floor thickness. Previously printed raised-head pegs
  are not interchangeable. Physically test fit, removal, retention and lift
  resistance; the mechanism is not load-rated.

## 0.34.2 (2026-12-07): Accessible drawer-stop settings

- Keep retained depth and peg-hole diameter visible and editable while stops are
  disabled, including after a rejected enable. Correct the dimensions before
  trying again; inactive settings do not add geometry. Safety checks remain
  unchanged.

## 0.34.1 (2026-12-07): Actionable drawer-stop clearance errors

- Replace the combined anti-tip/peg warning with the specific failing dimension,
  measured clearance, required limit and corrective setting.
- Accept exact inclusive wall-thickness and 0.15 mm peg-tip clearance minima
  despite floating-point rounding; preserve the physical safety limits.

## 0.34.0 (2026-12-07): Removable drawer stops

- Add optional rear-corner retention pegs, solid mounting pads and blind housing
  tracks with adjustable retained depth, 15 mm by default. Existing and new
  designs keep stops disabled until selected.
- Use revised anti-tip guides while stops are enabled: 3 mm projection, 0.3 mm
  clearance, 1 mm setback and a 2 mm lead-in. Refuse incompatible guide, wall,
  magnet, slot and print-splitting configurations.
- Export separate head-down pegs and a three-bore fit coupon. Keep pegs attached
  to drawer preview movement and clamp opening at the actual stop.
- Size tracks for the drawer's full lateral play, giving 4.9 mm width at the
  default clearance. Fit, installation access, wear and loaded strength require
  physical tests; the mechanism is not load-rated.

## 0.33.22 (unreleased): Housing screw joints

- Replace rear bridge connectors with optional configurable rear screw pockets and heat-set insert pilots for matching side-by-side or stacked housings. Preserve inner magnet placement when thickening the rear wall, and report the required screw-length range. Hardware fit, driver access and joint strength require physical test prints.

## 0.33.21 (unreleased): Geometry diagnostics

- Report lazy Manifold evaluation and mesh extraction time in opt-in geometry diagnostics, including worker operations.

## 0.33.20 (unreleased): Selective drawer shaping

- Reuse unchanged front and handle shaping groups when drawer quantities or other shaping inputs change.

## 0.33.19 (unreleased): Repeated label preview buffers

- Share preview geometry for matching labels assigned to multiple drawers without changing printable parts.

## 0.33.18 (unreleased): Repeated tray preview buffers

- Share preview geometry between matching drawer trays while keeping their positions, visibility and printable meshes independent.

## 0.33.17 (unreleased): Inactive magnet settings

- Avoid rebuilding assemblies and tray templates when changing magnet dimensions with no magnets enabled.

## 0.33.16 (unreleased): Magnet adjustment performance

- Reuse unaffected front and handle shaping when changing magnet cavities.

## 0.33.15 (unreleased): Label title changes

- Avoid rebuilding label and divider geometry when changing a title while a set is selected.

## 0.33.14 (unreleased): Label ring construction

- Reuse unchanged outline ring trees between label construction and meshing.

## 0.33.13 (unreleased): Label part mesh reuse

- Reuse matching label and divider part meshes across preview edits with bounded storage.

## 0.33.12 (unreleased): Label preview buffers

- Retain byte-identical label and divider preview meshes across geometry edits.

## 0.33.11 (unreleased): Geometry diagnostics

- Identify changed label and assembly preview dependencies in opt-in cache diagnostics.

## 0.33.10 (unreleased): Layout metadata performance

- Avoid rebuilding assemblies when only the name or preset identity of an assigned row-based layout changes.

## 0.33.9 (unreleased): Default text color performance

- Avoid rebuilding assemblies when a default text color is unused by their assigned designs.

## 0.33.8 (unreleased): Assembly grouped color performance

- Reuse assembly geometry when changing text or mana colors without changing group membership.

## 0.33.7 (unreleased): Assembly mana color performance

- Reuse assembly geometry when changing a single mana color group in assigned labels or dividers.

## 0.33.6 (unreleased): Assembly text color performance

- Reuse assembly geometry when changing a single text color group in assigned labels or dividers.

## 0.33.5 (unreleased): Assembly symbol color performance

- Reuse assembly geometry when changing assigned label or divider symbol and grid filament colors.

## 0.33.4 (unreleased): Assembly color performance

- Reuse assembly geometry when changing assigned label or divider base filament colors.

## 0.33.3 (unreleased): Detailed tray responsiveness

- Prepare and build perforated trays in the cancellable geometry worker using the existing polygon operations.

## 0.33.2 (unreleased): Drawer label performance

- Reuse unchanged tray and shaped-front geometry after edits to embedded drawer labels.
- Reuse matching label and project-divider templates across drawer rebuilds and refresh them when short names or assets change.
- Build detailed drawer trays and trim tray front walls in a background worker to reduce workspace blocking.
- Reduce preview geometry buffers with indexed flat shading on supported WebGL devices, without changing printable meshes.
- Reuse label and divider preview geometry for base, symbol and grid color changes, and text or mana color changes that preserve grouping.
- Retain unchanged text, symbol and mana outlines across geometry edits with bounded caches.
- Add opt-in developer diagnostics for geometry, selected 2D Boolean operations, caching and rendering.

## 0.33.1 (unreleased): Drawer preview performance

- Reuse drawer geometry for filament and card appearance changes.
- Reuse identical label generation within a drawer assembly while preserving printable placements.
- Reuse unchanged shaped fronts and handles when editing assigned project labels.
- Reuse unchanged tray templates across drawer builds, including row, column and pull-out changes.

## 0.33.0 (unreleased) Forge

- Adopts the ManaWorks identity for the workspace and newly generated exports. Existing installations, project format identifiers and designs carry forward.
- Adds two built-in Arcane Core symbols to the Layout symbol source menu.
- Reuses unchanged assembly geometry when switching design sections, avoiding unnecessary preview rebuilds.
- Shapes drawer fronts and handle fillets in a background worker to keep the workspace responsive during this expensive stage.

The installed version is shown at the top of this guide.

## 0.32.0 (2026-11-30): Top loader label lock and angled grip finishing

- Link the Assembly Toploader preset to the holder, exact top-loader label dimensions, and layered preview. Rotate holder dimensions and card-back artwork with the drawer.
- Size the label holder from the front face. Keep the purchased-knob mount below the label and add a choice of countersunk or counterbored screw-head seats.
- Round the top and bottom edges of the angled pull in the printable mesh. Retire Bar, Knob, and Recessed grip from the style picker while retaining saved geometry.
- Make each drawer's part visibility group collapsible. Show a card inside the sleeve with a clear front and solid colored back.
- Group Orientation with Starting preset, place Divider slots after the divider shape, and put settings exports in the Export menu. Retire the Card catalog starting preset.

## 0.31.0 (2026-11-30): Drawer finishing and card previews

- Extend anti-tip guides to the housing ceiling while retaining 0.4 mm of clearance above the drawer.
- Blend nearly flush fronts into the tray. Match housing outside edges and upper inside corners to the front style, with square lower inside corners.
- Offer a rounded or chamfered inside top rim and add an adjustable screw hole and countersink for a purchased knob.
- Replace manual card preview dimensions with Top loader, Sleeve only, and Card only presets. Bundle card backs from the Cardbacks folder and add independent opacity controls for the card, sleeve, and loader.
- Move Divider slots to Dividers while keeping the groove settings in the drawer design and applying automatic divider sizing.

## 0.30.0 (2026-11-30): Assembly controls and print previews

- Move the starting preset and front controls into Assembly. Offer Surface and Recessed, and preserve saved front geometry until a new style is selected.
- Group divider part visibility and opacity, collapse drawer opening controls, and snap the example card to a divider when selected.
- Add angled pull grip blending and improve handle rendering at the drawer front.
- Add transparent backgrounds for 3D PNG exports, remove duplicate menu entries and trim the Properties panel.
- Add housing anti-tip guides above the drawer side walls.

## 0.29.0 (2026-11-30): Project saves, divider controls and 3D navigation

- Download project files when the native file picker is unavailable. Keep server storage and supported native file saving available.
- Repair point contacts in the Mountain symbol and its base pocket so both meshes can be exported.
- Open drawer 1-1 halfway by default. Select divider preview slots by number and fit dividers automatically to 3 mm below the housing ceiling, with a manual height option.
- Restore filament colors, part opacity and drawer label assignments from settings JSON.
- Add an orientation cube to each 3D preview and simplify the label holder and pull handle names in the parts list.

## 0.28.2 (2026-11-30): Audit fixes and drawing documentation

- Protect saved stores after read failures, keep failed label saves out of the saved list, and retain the unsaved marker for edits made during saving.
- Restore the previous project after rejected imports. Invalidate drawings after build failures and block stale geometry from being displayed or exported.
- Validate curved-pull grip clearance for automatic profiles and limit fillets by projection, including short knobs.
- Repair inconsistent triangle winding on closed label meshes. Surface invalid topology and block unsafe printable exports; Mountain mesh repair remains open.
- Add the engineering drawing guide and reconcile capabilities, export instructions and handoff. Add PR browser/Go validation and update Playwright to 1.65.1.

### Previously omitted drawing history

- PR #15 (commit 618bd2c) added engineering sheets, projections, sections and vector/raster exports.
- PR #16 (0d937be) moved drawings from the popup into a zoomable workspace.
- PR #17 (8c9bd83) added paper pagination and project drawing settings in Properties.
- PR #25 (e57a6b7) cached drawing models and projections and deferred rendering to improve responsiveness.

These merged changes lacked separate release-note entries. Their source history is recorded here without inventing retrospective release numbers. The first three retained 0.19.0 in package metadata; the performance change retained 0.25.0.

## 0.28.1 (2026-11-30): Front and housing junctions

- Narrow frameless fronts to fit inside the normal openings, preserving the selected housing wall thickness without side or top cutouts.
- Align front and holder bottom borders with the tray bottom to eliminate the exposed strip at their join. Side/top front gap and tray clearance remain independent; the bottom follows tray clearance.
- Fit holders and project labels to the narrower front, including reopened designs, while retaining separate handles and closed printable drawer bodies.

## 0.28.0 (2026-11-30): Settings tree and housing controls

- Add Expand all and Collapse all for the complete settings tree and each main section, preserving the current design, view and expansion choices through panel updates.
- Separate housing construction from drawer-front settings. Replace the normal overlap and alignment checkboxes with one Front style selector and retain custom front width under Advanced.
- Apply frame-width limits only to active frames. Report any frame-width adjustment when switching to framed fronts, and restore the previous selection if the requested frame cannot fit.

## 0.27.1 (2026-11-30): Housing clearance and blend ridges

- Level the lower housing opening through both recessed front positions, removing the step where front gap and tray clearance differed.
- Keep front edge gap and tray clearance independent. Recessed fronts, holders and bottom-aligned handles follow the front gap; trays keep their configured clearance.
- Build handle blends from the actual profile at each depth to remove the ridge at the end of the blend, preserving separate handle coloring and closed printable meshes.

## 0.27.0 (2026-11-30): Adjustable preview positions

- Add per-drawer opening, divider depth and lift, and example-card depth and lift under Model visibility and opacity.
- Switch every position between percent and millimeters while keeping its physical distance. Full opening uses the tray length; depth uses usable interior length; lift uses the object's height.
- Move the divider and card with their drawer. Retain per-drawer settings in project files, server saves, profiles and autosaves, and provide Reset this drawer.
- Update display transforms directly, preserving the camera and render geometry. Printable mesh exports retain the same geometry.

## 0.26.0 (2026-11-30): Independent housing wall thickness

- Add Housing wall thickness to Housing construction, defaulting to 3 mm for the side, top, bottom and shared walls.
- Keep this thickness with overlap on or off and when changing tray wall thickness.
- Derive front overlap and opening height from the housing wall. Remove the hidden front surround thickness setting.
- Validate printable wall thickness and the room required for recessed frames and their edge gaps. New drawer designs use a 1 mm frame width.
- Save, reopen, undo and redo retain the housing wall setting.

## 0.25.0 (2026-11-29): Several labels and dividers per project

- A project holds a list of labels and a list of dividers, with Add, Duplicate, Rename, Delete and Add saved labels or dividers in the Labels and Dividers groups.
- Each drawer chooses one of the project's labels; editing a label updates every drawer that uses it.
- Create from sets makes one label per set, land or watermark and fills the drawers top row first.
- Drawers no longer choose saved labels directly; copy them into the project with Add saved labels.

## 0.24.0 (2026-11-29): Visibility and part menu

- Show all and Hide all in Model visibility and opacity.
- Right-click a part in the visibility list or the 3D preview to show only it, show all, hide it or change its color.
- Handle color sets the filament slot of the drawer handles.

## 0.23.0 (2026-11-29): Front edges, handle fillets and automatic edge sizes

- Front edges rounds or chamfers the top, left and right edges of each drawer front on its face and back; the bottom edge stays square.
- Front corner radius rounds the front's top corners; the framed housing recess follows it.
- Every handle blends into the front with a fillet, set by Fillet to front.
- Automatic edge sizes (on by default) sets the tray, front and fillet sizes from the wall, front and handle thickness.
- The curved pull has a smoother cross-section.

## 0.22.0 (2026-11-29): Divider bottom offset

- Divider bottom offset raises the divider's bottom edge above the drawer floor, from the drawer clearance up to the bottom of the grooves, without moving its top.
- Fixed: some dividers and labels had open faces where pattern holes were cut off by the same border (for example the slot pattern on a shorter divider), which slicers may report as a broken mesh.

## 0.21.1 (2026-11-29): Card backs

- Card back offers only the bundled WUBRG back and the Generic card. Card images can no longer be uploaded; images uploaded by earlier versions can still be deleted in Library, Uploads.

## 0.21.0 (2026-11-29): Interchangeable drawers and frameless fronts

- Front position replaces Recess fronts into housing, with Surface, Recessed with frame and Recessed without frame. Without a frame, the front reaches over the housing walls on the top and sides while the housing below the front stays unchanged.
- New drawers and new projects use Recessed without frame.
- Fixed: in housings with several columns or rows, fronts were off center and drawers from different slots were different parts. Every front is now the same size and centered on its tray, so any drawer fits any slot.

## 0.19.1 (2026-11-29): Drawer export and rim fixes

- Fixed: exporting an entire drawer system could stop with "Base 1-1 is not a closed mesh" for some labels, such as basic land labels.
- Fixed: a drawer label's base, symbol and text could be merged into one part in the drawer export, losing their separate colors.
- Drawer labels are laid face up for printing in drawer exports.
- Fixed: a rear wall thicker than the side walls had a flat ledge at the top of its inside rim instead of the rounded or chamfered blend.

## 0.19.0 (2026-11-29): Independent work-area views

- Choose Assembly, Drawers, Labels or Dividers independently of the hierarchical settings tree; preserve the selected view and camera while navigating settings.
- Group preview visibility controls together and display driven values as labeled read-only text.
- Report and check label base thickness without counting raised text or symbols.

## 0.18.0 (2026-11-29): Project settings and previews

- Group project designs in the Properties tree, show numeric limits on hover and make driven values read-only.
- Fit labels using base thickness without counting raised symbols or text, and warn when the complete insert exceeds the holder slot.
- Drive magnet-bearing rear walls from magnet dimensions, correct divider preview orientation and retain housing width and height when changing holder thickness.
- Use the supplied vertical toploader project settings, a bundled WUBRG card back and separate drawer and housing filament colors.
- Match preview backgrounds to the theme with configurable colors. Save projects to server storage or a chosen computer location.

## 0.17.1 (2026-11-29): Label holder depth fitting

- Exclude raised symbols from label holder depth scaling and warn if the complete label is too deep for the slot.

## 0.17.0 (2026-11-29): Drawer and project defaults

- Space divider grooves with equal end and intermediate gaps, and set how far a fitted divider projects above the drawer.
- Set above-card clearance independently, align handles to the front bottom, and retain front and holder dimensions when changing lip thickness.
- Use the supplied label, divider and drawer settings as coordinated new-project defaults without replacing shared preferences or selecting a set or uploaded image.
- Default new automatic wall heights to 65% of oriented object height; preserve saved older settings.

## 0.16.0 (2026-11-29): Drawer sizing and solid exports

- Size drawers from oriented toploader or sleeved-card dimensions, with a toploader-sized minimum, adjustable clearance and automatic or manual wall height.
- Drive drawer depth from the outside housing or the closed assembly including the handle and rear connectors.
- Replace the redundant front wall, fuse the tray, face and holder into one export solid, and keep the handle separately colorable.
- Adjust drawer and housing magnet walls independently, link or unlink holder thicknesses, and fit dividers to their slots when automatic sizing is enabled.
- Verify printed fit, magnet pauses and part strength in the slicer and with test prints.

## 0.15.0 (2026-11-29): Recessed fronts and workspace previews

- Add framed housing recesses for flush drawer faces, preserving earlier projects.
- Preview one half-open drawer, a divider near quarter depth, card backs and magnet cavities.
- Organize properties into collapsible groups and move preview visibility and per-part opacity into the panel.
- Choose optimized set-symbol variants for individual symbol items.

## 0.14.0 (2026-11-29): Project and drawer refinements

- Add shared project profiles, fresh three-design projects, settings exports, automatic sizing and adjustable label clearances.
- Align drawer fronts to the housing with adjustable gaps; keep the camera stable and show project dividers in slots.
- Add optional enclosed rear magnet pockets with preview-only magnets and pause-height guidance. Verify sliced pockets and physical fit before relying on them.
- Unify exports for entire drawer systems and individual assemblies, including current-view image and vector outputs.

## 0.13.0 (2026-11-29): Drawer geometry controls

- Size the front's top and side housing overlap from its thickness; adjust rounded or chamfered tray edges and top-opening divider grooves.
- Choose square and angled pulls, with low handles trimmed to the tray bottom. Size the project label and divider to the holder and drawer from the Drawers tab.

## 0.12.0 (2026-11-28): Custom drawer details and label views

- Adjust curved-pull shape and grip width, and customize the retaining lip's width and thickness. Previous designs retain their original settings.
- Choose a project or saved label for each drawer, then view that drawer's label in its slot from the front.

## 0.11.0 (2026-11-28): Attached drawer fronts and holders

- Use the supplied STEP model as a guide for the default 65 x 99 mm top-loading label opening. The front and holder export with the drawer, while the label remains a separate insert.
- Scale labels to the holder's depth as well as its width and height, and refuse unsafe splits through attached drawer features.

## 0.10.0 (2026-11-28): Perforated drawers and printable housings

- Add independently selectable divider-style patterns to drawer floors and long side walls, with shared adjustable sizes and spacing. Existing drawers remain solid.
- Default to one-piece housings and export each housing with its closed back on the build plate. Printability checks use that orientation.

## 0.9.0 (2026-11-28): Catalog-sized drawers

- New drawers start with the supplied example's approximate interior and front dimensions, and an open curved pull inspired by its handle.
- Front extensions and thickness are adjustable. Existing saved drawer designs retain their original sizes and handle styles.

## 0.8.0 (2026-11-28): View tabs and workspaces

- Removed the ribbon. Labels, Dividers and Drawers tabs switch the active project design, with commands in menus and contextual controls.
- Panels can float, be moved and resized, or share a dock as tabs. Built-in and saved workspaces retain panel arrangements and views separately from project contents.

## 0.7.0 (2026-11-28): Storage projects and sizing

- Labels, Dividers and Drawers have separate tabs with independent undo histories; Save project stores the three designs together.
- Project labels can be sized to the configured holder and follow edits to the Labels tab. Dividers can be sized to the drawer interior with per-side clearance.
- Drawer presets set the physical tray cavity dimensions. Choosing Custom retains the current dimensions.

## 0.6.0 (2026-11-28): Configurable card drawer systems

- New drawer system builds trays from usable interior width, depth and height, with editable sleeved-card and toploader starting presets.
- Configure rows, columns, modular or single housings, wall and floor thickness, per-side clearance, handles, front labels and optional module connectors.
- Preview and export individually named printable pieces as a multi-plate Bambu Studio or OrcaSlicer 3MF, retaining saved-label filament assignments.
- Build-volume warning mode measures parts on all three axes and reports oversized pieces. Automatic splitting creates closed flat-face tray and housing pieces, checks each piece against the build volume, and reports adhesive assembly guidance; it refuses cuts through tray cavities and refuses to cut labels, handles, holders and connectors.
- Drawer systems are versioned and use the existing save, open, autosave, undo and redo behavior without changing label or divider documents.

## 0.5.0 (2026-11-18): Export many with dividers, lands and watermarks

- Export many sets is now Export many (still Ctrl+Shift+E).
- Build: Export many makes its copies from the open label or divider, any saved label, or any divider shape, built in or saved.
- Export many has Sets, Basic lands and Watermarks tabs; items ticked on every tab are exported together, and each tab shows how many of its items are chosen.
- Lands and watermarks in Export many get their symbol and name, and a land its filament color, as when picked in the Sets panel.

## 0.4.0 (2026-11-18): Moving items, more symbols, uploads, edges, batch export and new formats

- Items can be moved, scaled and turned: with the Position fields of each item, or in the 2D layout by dragging an item and its square (scale) and round (turn) handles. Arrow keys move the picked item and Delete removes it.
- Set symbol items have a Source: the label's own symbol, another set, a land or watermark, or an uploaded SVG, each with its own style and colors. One label can carry several symbols.
- Symbol grid: a new item and layout preset that shows the symbols of many sets in rows and columns.
- Uploads: SVG symbols and fonts (TTF, OTF, WOFF) can be uploaded and are shared with everyone on the server (Library, Upload SVG symbol, Upload font, Uploads).
- Rounded or chamfered top edge for labels and dividers (Top edge and Edge size).
- Short set name: a new line source, automatic or typed once per set for everyone.
- The 2D layout shows the front or the back of a divider.
- Export many sets: one Bambu Studio project with the labels packed onto plates or one plate per set, or a zip with one file per set.
- New export formats: OBJ and AMF with colors, SVG top view, DXF outlines and a PNG picture of the 3D preview.
- Panels can be moved to the left, right or bottom dock and share a dock as tabs; View, Reset panel layout puts them back.
- New demo labels for two symbols, a symbol grid and a turned symbol.

## 0.3.0 (2026-11-18): Layout rows and mana symbols

- Layout rows replace the arrangement list: the content is a list of rows, top to bottom, each holding items side by side. Items are set symbol, text, set code and mana symbols; rows and items can be added, moved and removed, and a row can have a fixed height.
- Mana symbols: any number in a row, evenly spaced, each with its own color and its own style, pip (the round symbol with its icon cut out) or icon. Presets fill a row with a single color, a guild, a shard, a wedge or all five colors.
- The library now also downloads the mana symbols from Scryfall. Refresh the library once after updating to get them.
- Each text item has its own color; text items are fitted one by one.
- Layout presets: Symbol over text, Text over symbol, Symbol only, Text only, Symbol beside text and Divider band. Saved layouts keep the rows with their items and colors.
- Labels and saved layouts from earlier versions are converted to rows with the same content.
- The Show symbol and Show text settings are replaced by adding and removing rows.

## 0.2.1 (2026-11-18): Finer number steps

- The arrow keys and arrow buttons in number fields now change millimetre values by 0.1 instead of 1, percentages by 1 and line spacing by 0.05.

## 0.2.0 (2026-11-18): Dividers and new depth defaults

- Dividers: New divider makes a drawer divider for the open set, with the symbol and text in a solid top band. The default Card catalog divider shape is 71.92 x 72 x 2.16 mm with a narrower tab; every dimension can be changed and saved as a named shape.
- Divider patterns: Hexagon, Circles, Squares, Diamonds, Vertical slots or Solid, with adjustable hole size, spacing, staggering and border.
- Divider faces: content on the front only or on both faces, flush inlay by default, the back mirrored to read from behind.
- New depth defaults: Standard is now a 2 mm base with the symbol and text both sunk 0.5 mm and standing 1 mm above, 3 mm in all. Low, Bold, Flush inlay and Engraved also give the symbol and text the same depth; Flush inlay and Engraved are 0.5 mm deep.
- Same depth for symbol and text: a checkbox in the Depth group, on by default, keeps the symbol and text depths equal; turn it off for separate depths. Saved depth profiles keep this setting.
- The Box divider size preset is removed.
- Labels saved before this version keep their depths.

## 0.1.0 (2026-11-18): First release

- Symbol library from mtg-vectors and Scryfall, with Refresh library, automatic first download and Scryfall icons for sets without a symbol.
- Sets panel with search, sorting and filters, and a Lands and watermarks view.
- Labels built automatically from a set, land or watermark, with five arrangements, auto-fit and wrapping of long names.
- Saved arrangements, a default arrangement, size presets and depth profiles.
- Detailed, silhouette and two-tone symbols in any rarity.
- Text lines from set data or custom text, 33 built-in fonts.
- Filament palette with saved color sets.
- 2D layout and 3D preview, light and dark theme, dark work surface.
- Export to a Bambu Studio and OrcaSlicer 3MF project, standard 3MF, STL and STL per color.
- Accounts, saved labels and preferences on the server; undo and redo.
- Docker image for Dockhand with the About guide built in.
