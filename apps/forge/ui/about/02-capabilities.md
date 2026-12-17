# Capabilities

This page lists what ManaWorks Forge does in the current version, followed by what is planned.

## Available now

### Library

- Downloads the set symbols from mtg-vectors on GitHub and the set list from Scryfall with one Refresh library button.
- Downloads the library by itself the first time the server starts.
- Uses the Scryfall set icon for sets that mtg-vectors does not have yet.
- Matches Scryfall set codes to mtg-vectors symbols through the mtg-vectors code aliases and routes, so promo and token sets show the symbol of their main set.
- Keeps the current library if a refresh fails.
- Basic land symbols (Plains, Island, Swamp, Mountain, Forest, Wastes) and every mtg-vectors watermark.
- Choose either built-in ManaWorks Arcane Core symbol without downloading a library.
- Upload your own SVG symbols and fonts (TTF, OTF, WOFF), shared with everyone on the server.

### Sets panel

- Search by name or code, sort by code, name or date, filter by set type, release year and whether a symbol exists.
- Picking a set, land or watermark builds the label at once.

### Labels

- Label size from presets or any width, height, base thickness and corner radius; scale a whole label by percentage.
- Square, rounded or chamfered top edge of any size.
- Layout rows from top to bottom, each with items side by side: set symbol, text, set code, mana symbols and symbol grid; rows and items can be added, moved and removed, and rows can have a fixed height.
- Several symbols on one label, each from its own set, land, watermark or uploaded SVG, in its own style and colors.
- Choose available optimized set-symbol variants for each symbol item.
- Symbol grids of any number of sets in rows and columns, for symbol sheets.
- Every item can be moved, scaled and turned, by typing values or by dragging it and its handles in the 2D layout.
- Mana symbols from Scryfall, any number in a row, evenly spaced, each with its own color and its own style (pip or icon), with presets for single colors, the guilds, shards, wedges and all five colors.
- Seven layout presets (symbol over text, text over symbol, symbol only, text only, symbol beside text, divider band, symbol grid); layouts saved by name and shared on the server, with one as the default for new labels.
- Symbol by rarity, in three styles: detailed, silhouette and two-tone.
- Text items with lines from the set name, short set name, code, release year, release date, set type, rarity, card count or custom text, each item in its own color.
- Long names wrap at a colon or between words; text shrinks to fit, with a warning below the minimum size.
- 33 built-in fonts and uploaded fonts, with bold, italic and all capitals.
- Short set names, automatic or typed once per set for everyone.
- Depth profiles: standard (2 mm base, symbol and text 0.5 mm sunk and 1 mm above, 3 mm in all), low, bold, flush inlay and engraved, saved as named profiles.
- Reuse label and divider preview geometry for base, symbol and grid color changes, and text or mana color changes that preserve grouping.
- Reuse unchanged text, symbol and mana outlines across geometry edits with bounded caches.
- Reuse unchanged outline ring construction within each label or divider build.
- Reuse label and divider geometry when changing their title while a set is selected.
- Reuse matching label and divider part meshes across preview edits with bounded storage.
- Retain byte-identical label and divider preview buffers after geometry edits.
- The symbol and the text keep the same depth while Same depth for symbol and text is on, or take their own depths when it is off.
- Filament palette of 1 to 16 slots with names and colors, saved as named color sets.

### Dividers

- Drawer dividers with the symbol and text in a solid top band, made from the open label's set with New divider.
- Built-in Card catalog divider shape (71.92 x 72 x 2.16 mm with a narrower tab); every dimension adjustable; shapes and patterns saved by name.
- Size a divider to the current drawer's usable interior with the configured clearance on each side.
- Hexagon, circle, square, diamond and slot patterns with adjustable holes, spacing and border, or solid.
- Content on the front only or on both faces, flush inlay by default, the back mirrored; the 2D layout shows either face.

### Drawer systems

- Choose one front style with automatic housing alignment, or Custom (Advanced) for independent front width. Validate frame width only when a frame is active; report adjusted frame widths when switching styles.

- Keep opening floors level, join front and holder bottoms to the tray bottom, and preserve full housing walls with a narrower frameless front. Side/top front gaps remain independent of tray clearance. Handle blends follow the source profile through their depth.

- Choose each drawer's preview opening in percent or millimeters. Adjust its divider and example card front-to-back and upward, with project-saved positions and live updates.

- Set housing side, top, bottom and shared walls independently of tray walls. Housing wall thickness defaults to 3 mm and stays the same with front overlap on or off.
- Add optional removable round or square rear-corner stop pegs with an optional flange, adjustable 3.8 to 8 mm holes and peg fit, tops flush to the inside floor, blind housing tracks, retained depth starting at 15 mm, a matching fit-coupon STL and separate printable pegs. Anti-tip guides and their dimensions are independently adjustable. Stops are not load-rated and require physical fit and strength tests.

- Independently add Gridfinity top sockets and bottom feet to housings or modules, centered on complete 42 mm cells.

- Choose surface fronts, recessed fronts inside adjustable housing frames, or frameless recessed fronts that fit inside full-thickness housing walls; preview cards, magnet cavities and one half-open drawer.
- Every drawer front is the same size and centered on its tray, so drawers are interchangeable between slots.
- Collapse Properties groups and adjust preview visibility and opacity per part; show or hide every part at once.
- Right-click a part in the visibility list or the 3D preview to show only it, hide it or change its color.
- Size new drawers from the selected object and orientation, with a toploader-sized minimum, independent side and above-card clearances and automatic or manual interior wall height. Drive drawer depth from the outside housing or overall closed assembly including the handle.
- Set row and column counts and choose individual stackable modules or one housing with repeated openings. The panel reports drawer usable space and calculated outside dimensions.
- Adjust wall and floor thickness, divider-style floor and side perforations, per-side drawer clearance, handle type and position, curved-pull shape and grip width, holder lip width and thickness, optional housing screw joints with centered pocket bores and conservative pointed blends, and rear-wall-centered press/slip dowel holes.
- Configure the front's three-sided housing overlap, rounded or chamfered tray corners and top rim, and positioned divider grooves. Raise the divider's bottom edge off the drawer floor, up to the bottom of the grooves.
- Round or chamfer the top and side edges of drawer fronts on the face and back, round their top corners, and blend handles into the front with a fillet. Automatic edge sizes follow the wall, front and handle thickness. Choose square or angled pulls, and trim low handles flush with the front bottom.
- Drawer fronts and top-loading label holders fuse with their trays into one body for export; handles remain separately colorable and label inserts remain separate. Link or independently adjust holder front and back thickness and change the slot gap.
- Align fronts to housing edges with an adjustable side/top gap and handles to the bottom. Set divider groove positions individually or with equal gaps, adjust divider height above the drawer, preview a project divider per drawer, and automatically resize the project designs with adjustable label clearances.
- Optional rear magnet pockets drive rear wall thicknesses from magnet dimensions and enclosed filament skin; housing screw joints and dowels can require a thicker rear wall. Without magnets, the housing rear wall automatically fits the joints above an adjustable minimum. Preview-only magnets and reported pause heights help setup. Slicer and physical print verification are necessary.
- Keep several labels and dividers in a project: add, duplicate, rename and delete them, copy in saved designs, and create one label per set, land or watermark that fills the drawers top row first. Choose a project label for each drawer and view it straight on in its slot. Resize every project label and divider for the holder and grooves. Raised symbols and text are excluded from label dimensions and holder-depth checks; unsupported base fits and handle collisions are rejected.
- Select separate drawer and housing filament colors, including in color-capable exports. Preview cards show the bundled WUBRG card back (the default) or a plain Generic card.
- Reuse unchanged drawer geometry when changing drawer filament colors or card preview appearance, and reuse matching trays, shaped fronts and handles after project or embedded label edits. Tray templates also survive row and column count changes.
- Retain unaffected front and handle shaping when magnet cavity changes do not alter its inputs.
- Reuse unchanged drawer front and handle shaping groups when changing drawer quantities.
- Reuse assembly and tray geometry when editing magnet dimensions while magnets are disabled.
- Prepare perforated trays, trim tray fronts and shape fronts and handles in cancellable background workers.
- Reuse assembly geometry when changing drawer filament colors, assigned label or divider base, symbol and grid colors, text or mana colors that preserve grouping, and unused default text colors.
- Keep assembly geometry when assigned row-based layout names or preset identities change without changing their rows.
- Opt-in browser-console geometry diagnostics report mesh, cache and renderer measurements, including changed preview-cache dependencies and lazy Manifold evaluation and mesh extraction time.
- Reuse matching label and project-divider templates across drawer rebuilds while keeping each printable placement independent.
- Share matching tray preview buffers across independently positioned and visible drawers without changing printable meshes.
- Share matching repeated-label preview buffers while keeping each label's position, color and printable mesh independent.
- Preview the assembly without resetting the camera on edits. Export a one-piece housing, closed back down, with named drawers and divider parts through the common Export dialog.
- Set printer width, depth, height and plate margin. Warning mode identifies oversized parts on all three axes. Automatic split mode divides supported oversized tray and housing solids into closed pieces, verifies each piece fits, and gives flat-face adhesive assembly guidance. It refuses cuts through a tray's usable cavity and refuses to split housings with screw joints, dowels or magnets, labels, handles and holders.

### Views

- 2D layout with dimensions and layout guides, 3D preview with orbit, pan and zoom, or both side by side.
- Choose Assembly, Drawers, Labels or Dividers independently of the settings tree; Drawers shows the bodies and housing without labels, dividers or preview cards.
- Parts can be hidden in the views one by one.
- Light and dark theme with individually configurable preview background colors.
- A hierarchical component settings tree, a shared visibility section, visibly read-only driven values and hover hints for numeric limits.
- Panels can be moved to the left, right or bottom dock or floated, by dragging or from a menu, and share a dock as tabs. Named workspaces save panel arrangements and the selected view.

### Export

- Bambu Studio and OrcaSlicer 3MF project with part slot metadata, printer-bed placement and a preview image. With colors enabled it includes PLA filament types; check the imported profiles, parts and placement before printing.
- Standard 3MF with grouped assemblies or one colored object per part, without slicer profiles. Slicers may split or move parts; check names, filament assignments and alignment including height.
- Remove exact zero-area faces from drawer 3MF, OBJ and AMF meshes when topology checks permit; report an error when the repair cannot be validated.
- Retry label and divider faces with exact zero-area triangles without moving their outlines; warn and block printing exports when the retry cannot be validated.
- STL as one combined mesh, or one STL per filament slot in a zip file. Drawer exports warn that STL meshes can contain zero-area triangles.
- OBJ and AMF with colors, SVG top view, DXF outlines and a PNG picture of the 3D preview.
- Export many at once: sets, basic lands and watermarks together, built from the open label, a saved label or a divider shape, as one Bambu project with the labels packed onto plates or one plate per item, or a zip with one file per item.
- File names from a pattern with the set code, name and rarity.

### Engineering drawings

- Open a dedicated zoomable workspace with selectable paper pages: Letter, Legal, 11 x 17, A4 and A3, orientation, margins and automatic or fixed scale.
- Select project components, orthographic and isometric views, and axis-positioned sections. Show overall dimensions and a paginated parameter schedule.
- Export one page or all pages to PDF, SVG, DXF and PNG. Reuse unchanged geometry while preserving current-design checks after errors.
- See [Engineering drawings](/about/engineering-drawings) for instructions and the current limits of feature dimensioning.

### Saving

- Labels saved under each account; preferences, panel sizes and the open label remembered between visits.
- Labels, Dividers and Drawers in the Properties tree retain separate designs and undo histories. Save project stores all three together; individual design saves remain available.
- New project creates all three designs with coordinated holder and divider defaults. Named project profiles are shared, and current settings can be exported individually or together.
- Autosave restores the project tabs between visits. Failed storage reads block replacement writes until data can be loaded. Label saves keep failed and newer edits unsaved; rejected project imports preserve the current project.

- Expand or collapse the complete Properties settings tree or one main section without changing the active design, workspace view or model visibility. Expansion choices survive normal panel updates.

## Planned

These are ideas for later versions and are not available yet.

| Version | Planned features |
|---|---|
| Later | Several styles of one uploaded font; WOFF2 fonts |
