# Screen layout

ManaWorks Forge has a menu bar, the Sets panel on the left, the work area in the middle with the Saved labels panel under it, the Properties panel on the right and the status bar at the bottom. Panels can be moved or floated.

## Menu bar

| Menu | Items |
|---|---|
| File | New label, New divider, New drawer system, Open saved design, Open project or settings file, Save design, Save design as, Rename label, Delete saved label, Save project file, Save project profile, Manage project profiles, Export, Export many, Export current settings, Export all settings |
| Edit | Undo, Redo, Manage presets, Reset label to defaults |
| View | 2D layout, 3D preview, Both views, Fit to view, Front of the divider (2D), Back of the divider (2D), Layout guides, Preview background colors, Show sets, Show lands and watermarks, and each panel |
| Help | Keyboard shortcuts, Open demo labels, Fonts and notices, Library information, About |

In Kartotek these are the same menus as in Vault. The File menu also has New project, Open project and Save project, the View menu has Light theme, Dark theme and System theme, and Edit has Reset project to defaults. A check mark shows what is on. The Forge tab sits beside the Vault tabs, and leaving with unsaved edits asks first.

Your user name at the far right opens the account menu: the Vault account commands, the workspaces, Save workspace, Manage workspaces, Reset panels and Sign out. The offline Forge file has no account, so it keeps a Workspace menu in its menu bar.

Commands for the open design are also available where they are used, such as the Properties panel and the work-area view controls.

## Sets panel

The Sets panel has two views, chosen at its top: **Sets** and **Lands and watermarks**. See [Sets and the symbol library](/about/sets-and-library).

## Work area

The Drawers, Labels and Dividers headings in the Properties tree switch between the project's designs for editing. The header shows the previewed design and, for a label or divider, its set and layout. The **Assembly**, **Drawers**, **Labels** and **Dividers** buttons choose what to preview independently of the settings tree. Drawers shows the drawer bodies and housing without labels, dividers or preview cards. The view switch chooses **2D layout**, **3D preview** or **Both**, **Front** and **Back** (divider preview only) choose which face the 2D layout shows, and **Fit** brings the preview back into view. Editing items in the 2D layout and exporting a label or divider PNG require the preview and active design to match.

| View | Shows |
|---|---|
| 2D layout | The label from above in its filament colors, with its width and height. Layout guides show the margin (white), the symbol area (blue), the text area (orange) and, on dividers, the pattern area (green). Engraved parts are shown darker. Items can be picked, moved, scaled and turned here (see [Layout rows and auto-fit](/about/layout)). For a divider, Back shows the back face as seen from behind. |
| 3D preview | The label as it will print. Drag to turn it, right drag or Shift drag to move it, and use the wheel to zoom. Model visibility and opacity in Properties controls the preview. Right-click a part (a click without dragging) for its menu. Click a face of the orientation cube for a straight-on view, **Iso** for an isometric view, or **Fit** to reset the camera and fit the model. |

## Properties panel

The Properties panel groups each project's designs in a hierarchical tree under Assembly, Drawers, Labels and Dividers. The active design has collapsible groups for its settings; drawer construction, housing construction and label holder are separate groups. Hover over numeric settings to see their limits. Automatically driven values are labeled read-only while their driver is active. The shared Model visibility and opacity group changes the preview, not printable exports. Every design change applies at once and can be undone. In number fields, the Up and Down arrow keys and the small arrow buttons change millimetre values by 0.1, percentages by 1 and line spacing by 0.05. The fields are described in [Labels and elements](/about/labels-and-elements).

## Saved labels panel

Lists the labels saved under your account with their set, size, layout and when they were saved. Click a row to open that label; Delete removes it after asking.

## Panels

The three panels (Sets, Properties, Saved labels) sit in three docks: left, right and bottom, or float over the work area. Each panel has a tab with its name.

| Action | Does |
|---|---|
| Drag a panel's tab to another dock or the work area | Moves it to the dock or floats it; the dock under the pointer is highlighted |
| Drag a floating panel's tab | Moves it or docks it over a dock |
| Drag a floating panel's lower-right corner | Resizes the floating panel |
| The arrows button on a tab | Menu: Move to the left, right or bottom, Float panel, or Hide this panel |
| The x button on a tab | Hides the panel; View shows it again |
| Click a tab | Shows that panel when a dock holds more than one; they share the dock as tabs |
| Drag the inner edge of a dock | Resizes it |
| View, then a panel's name | Hides or shows the panel |
| Account menu, Reset panels | Restores the selected built-in panel layout, or Design when using a saved workspace |

## Preview positions

Under **Model visibility and opacity**, **Preview positions** selects a drawer by its row-column name. **Drawer opening** ranges from closed at 0% to the full tray length at 100%, with a millimeter option. Switching units keeps the physical position. Drawer 1-1 starts 50% open and the others closed. Saved preview positions are restored when a project opens.

Expand **Drawer**, **Divider**, or **Example card** in Preview positions to see its controls. The drawer selector stays visible above those groups. Each drawer has its own **Divider slot**, **Divider lift**, **Card depth from front**, and **Card lift** controls. Divider slots are numbered from the front. Previously saved divider depths snap to the nearest slot when a project opens. Card depth and lift support percent or millimeters. Lift is measured upward from the seated position. The example card starts in front of the divider. Enable **Snap to divider front** to follow the divider when you change slots. Turning it off makes manual card depth available again. The divider and example card follow the drawer as it opens. Enable divider slots to show its controls.

The controls update the preview directly and keep the camera. **Reset this drawer** restores its initial opening and the original divider and card positions. Settings save with the project. Printable meshes retain their original placement; existing current-view image exports reflect the visible view.

## Model visibility and the part menu

**Model visibility and opacity** in Properties lists every part of the preview with a checkbox and an opacity slider, followed by preview-only items such as preview cards, magnets and magnet cavities. **Show all** and **Hide all** at the top of the list act on every entry; hiding does not change opacity.

Each divider has a group with its own visibility and opacity. Expand its parts to change the base, symbols, or text individually. Turning the parent back on restores the child visibility choices. Parent opacity multiplies each part's opacity. Right-click a part row or a part in the 3D preview to open its menu:

| Item | What it does |
|---|---|
| Show only | Hides every other entry and shows this one |
| Show all | Shows every entry |
| Hide | Hides this part |
| Color | Swatches of the filament slots; picking one sets the part's slot |

The 3D preview picks the nearest part under the pointer that is shown and not fully transparent. Right-clicking empty space offers only Show all. Esc or a click elsewhere closes the menu. Preview-only items have no Color choice because they are not printed.

Color changes the setting behind the part, so it shows in Properties, the preview and every color export, and can be undone. The menu names that setting when it covers more than the clicked part:

| Part | Setting |
|---|---|
| Housing | Housing color |
| Tray, front or label holder | Drawer color (all drawers) |
| Handle | Handle color (all handles) |
| Label or divider base | Base color of that label or divider |
| Symbol, symbol fill or symbol grid | That symbol's color in that label or divider |
| Text | The color of every text item on that slot in that label or divider |
| Mana | The color of every mana symbol on that slot |

A change to the project label or divider made from the assembly is recorded in that design's own undo history.

Where each panel is, which tab is in front, sizes and visibility are remembered per user.

## Workspaces

The account menu (the Workspace menu in the offline file) lists Design, Focused, Library and saved workspaces for quick switching. **Manage workspaces** can use or delete saved workspaces; built-in names are reserved. **Save workspace** stores the current panel arrangement, sizes, visibility, active design tab and 2D/3D view under a name. These preferences belong to the user and do not save or replace the project designs. Use File, **Save project** for the designs.

## Status bar

| Item | Shows |
|---|---|
| Size | Width, height and base thickness of the label |
| Parts | Number of parts and triangles, or "Building..." while the label is being rebuilt |
| Warnings | Number of warnings; click to show them in the Properties panel |
| Library | When the library was downloaded and how many sets it has |
| Message | Short confirmation of the last action, at the right |

## About screen

Help, About ManaWorks Forge opens this guide in the work area. Close it with Escape or Close.

## Expanding the settings tree

Use **Expand all** or **Collapse all** at the top of Properties for the complete tree. Each main section also has + (Expand all) and - (Collapse all) buttons beside its heading, available even when collapsed. Their tooltips name the action and section. They affect that section and its nested groups. These actions keep the current design and workspace view and preserve model visibility. Open and closed groups stay that way through normal panel updates, including drawing and preview controls.

## Drawing workspace

Open Drawings in Properties for paper pages, page selection, Fit page and zoom. Page setup, contents, sections, dimensions and drawing exports are described in [Engineering drawings](/about/engineering-drawings).
