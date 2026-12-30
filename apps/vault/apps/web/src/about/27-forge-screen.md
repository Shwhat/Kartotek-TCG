# Forge screen

An open Forge project has the Sets panel on the left, the work area in the middle with the Saved labels panel under it, the Properties panel on the right and the status bar at the bottom. The panels are ordinary Kartotek panels, so they move, dock and float like all the others.

## Forge commands

The row at the top of the Forge tab holds the project name, the work area to preview (**Assembly**, **Drawers**, **Labels**, **Dividers** or **Wood cabinet**), these lists, and **Save**. The arrow beside Save chooses between the server and your computer:

| Button | Items |
|---|---|
| The project name | The projects changed last, New project, Rename project, All projects |
| New | Label, Labels from a collection, Divider, Drawer system |
| Open | Saved design, File on this computer |
| Export | Export, Batch export, Save to this computer, Export current settings, Export all settings |
| More | Save design, Save design as, Rename label, Delete saved label, Manage presets, Save as project template, Manage project templates, Reset label to defaults, Reset project to defaults, Open demo labels, Fonts and notices |

A new name is kept when you save the project. File, View and Help in the title bar are the same as on every other tab, and Undo and Redo are the arrows beside them.

Commands for the open design are also available where they are used, such as the Properties panel and the work-area view controls.

## Sets panel

The Sets panel has two views, chosen at its top: **Sets** and **Lands and watermarks**. See [Sets and symbols](/about/forge-sets).

## Work area

The tabs in the Properties panel choose the design to edit. The row above the preview shows the previewed design and, for a label or divider, its set and layout. The **Assembly**, **Drawers**, **Labels**, **Dividers** and **Wood cabinet** buttons beside the project name choose what to preview without changing the design being edited. Drawers shows the drawer bodies, housing and preview cards without labels or dividers. The view switch chooses **2D layout**, **3D preview** or **Both**, **Front** and **Back** (divider preview only) choose which face the 2D layout shows, and **Fit** brings the preview back into view. Editing items in the 2D layout and exporting a label or divider PNG require the preview and active design to match.

| View | Shows |
|---|---|
| 2D layout | The label from above in its filament colors, with its width and height. Layout guides show the margin (white), the symbol area (blue), the text area (orange) and, on dividers, the pattern area (green). Engraved parts are shown darker. Items can be picked, moved, scaled and turned here (see [Layout rows and auto-fit](/about/forge-layout)). For a divider, Back shows the back face as seen from behind. |
| 3D preview | The label as it will print. Drag to turn it, right drag or Shift drag to move it, and use the wheel to zoom. Click a part to open its settings, or right-click it for its menu (a click without dragging). **Preview options** controls which parts are shown. Turn it with the [orientation cube](#orientation-cube) or a [3D mouse](#3d-mouse) too. |

## Orientation cube

The cube in the corner of the 3D preview shows which side of the model you see, with the X, Y and Z directions beside it.

| Use | Result |
|---|---|
| Click a face, an edge or a corner | Turns to that view. The part under the pointer lights up first. |
| Drag the cube | Turns the model. Let go near one of the cube's views to finish exactly on it. |
| The triangles around the cube | Turn to the next face. They show when you look straight at a face. |
| The curved arrows | Rotate the view a quarter turn |
| Arrow keys, after clicking a face | Turn in steps of 15 degrees |
| Home | Goes to the Home view and shows the whole model |
| Iso | Isometric view |
| Fit | Shows the whole model from the side you are looking at |

The arrow button beside Fit, or a right-click on the cube, opens its menu:

- **Perspective** shows depth. **Orthographic** keeps equal sizes equal, which is easier for comparing dimensions. **Perspective with orthographic faces** changes to orthographic whenever you look straight at a face. Exported pictures and view drawings use the same setting.
- **Set current view as Home** and **Reset Home** change where Home goes.
- **Small cube**, **Medium cube** and **Large cube** set its size.

To look straight at any flat side of the model, right-click it and choose **Look at this face**.

## 3D mouse

A 3Dconnexion mouse, such as a SpaceMouse, moves the 3D preview while you use Forge. Install the 3Dconnexion software (3DxWare 10) on your computer, open **Preview options** and choose **Connect 3D mouse**. If the browser asks for access to apps or devices on this computer, allow it. Forge then connects by itself the next time on that computer.

- With the 3Dconnexion software, set the speed, directions and buttons in 3Dconnexion Settings.
- Without it, Chrome and Edge can use the mouse directly: choose **Connect 3D mouse**, then **Connect 3D mouse** again and pick the mouse from the list. The speed, **Keep the model upright** and **Move the camera instead of the model** are then in Preview options. The first button goes to the Home view and the second fits the model.
- Open Kartotek at an address that starts with https. Chrome and Edge block both ways at an address that starts with http, unless it is localhost.
- Firefox may also need the certificate of the 3Dconnexion software. In Firefox, open Settings, Privacy & Security, View Certificates, Authorities, Import, and choose `root.crt` from the `3DxNLServer` folder where the software is installed. Allow it to identify websites.

## Properties panel

The tabs at the top choose what to change: **Housing**, **Drawers**, **Labels**, **Dividers**, **Wood cabinet** or **Drawings**. The preview follows, so it shows what you are changing.

Each tab lists its sections, with the current values under each name. Click a section to open it, and use the link above its name to go back to the list. In the drawer system preview, the parts that the open section changes are tinted blue. The tint is not part of exported pictures.

| Tab | Sections |
|---|---|
| Housing | Size and layout, Walls and fit, Stops and anti-tip guides, Joining housings, Printer and splitting |
| Drawers | Card fit, Front, Handle, Label holder, Walls and corners, Cut-out pattern, Divider slots, Rear magnets |
| Labels | The project's labels, then Name and size, Contents and layout, Symbol, Text, Depth, Colors |
| Dividers | The project's dividers, then Shape and size, Cut-out pattern, Contents and layout, Symbol, Text, Depth (front), Back face, Colors |
| Wood cabinet | Size and layout, Wood and machine, Drawer fit, Rod and clip-on holders, Drawer fronts, Plans and cut files, described in [Wood cabinet](/about/forge-dividers-and-drawers#wood-cabinet) |
| Drawings | Page setup, contents, dimensions and drawing exports, described in [Engineering drawings](/about/forge-drawings) |

There are two quicker ways to a setting:

- **Find a setting** searches the names of all settings in every tab. Click a result to open its section at that setting.
- Click a part in the 3D preview to open the section that changes it. Click the handle, for example, to open Handle.

Within a section, settings that are rarely changed are under **Fine tuning**, and explanations are under **Notes**. The settings of a feature that is off, such as magnets or dowels, are folded away until you turn it on or open them. Values that Forge works out from other settings are listed under **Set automatically**.

Hover over a number to see its limits. Every design change applies at once and can be undone. In number fields, the Up and Down arrow keys and the small arrow buttons change millimetre values by 0.1, percentages by 1 and line spacing by 0.05. The fields are described in [Labels and elements](/about/forge-labels).

## Preview options

**Preview options** above the preview opens and closes a panel with the settings that only change how the design looks on screen. They do not change what is printed.

| Group | Holds |
|---|---|
| View | **Layout guides in the 2D layout** (G) and **Background colors**, one for light and one for dark mode |
| 3D mouse | Connects a 3Dconnexion mouse, see [3D mouse](#3d-mouse) |
| Shelf | **Show on shelf** draws the chosen shelf around the drawers, with its opacity (Assembly only) |
| Preview positions | How far each drawer is open, and where its divider and card are |
| Card preview | The example card |
| Model visibility | Which parts are shown and how transparent they are |

## Saved labels panel

Lists the designs saved in this project with their set, size, layout and when they were saved. Click a row to open that label; Delete removes it after asking.

## Panels

**View** in the title bar opens and closes Sets, Properties, Saved labels and Preview options, and every other Kartotek panel can be opened beside them. They are moved, stacked, floated and resized as described in [Moving and arranging panels](/about/screen-layout). The four Forge panels are only available on the Forge tab, and are gray in the menu elsewhere.

The Forge tab keeps its own panel arrangement, apart from the other tabs. It is saved for your account and is the same for every project. Asking for something in a closed panel, such as the warnings in the status bar, opens that panel.

On a phone, the panels are stacked under the work area.

## Preview positions

In **Preview options**, **Preview positions** selects a drawer by its row-column name. **Drawer opening** ranges from closed at 0% to the full tray length at 100%, with a millimeter option. Switching units keeps the physical position. Drawer 1-1 starts 50% open and the others closed. Saved preview positions are restored when a project opens.

Expand **Drawer**, **Divider**, or **Example card** in Preview positions to see its controls. The drawer selector stays visible above those groups. Each drawer has its own **Divider slot**, **Divider lift**, **Card depth from front**, and **Card lift** controls. Divider slots are numbered from the front. Previously saved divider depths snap to the nearest slot when a project opens. Card depth and lift support percent or millimeters. Lift is measured upward from the seated position. The example card starts in front of the divider. Enable **Snap to divider front** to follow the divider when you change slots. Turning it off makes manual card depth available again. The divider and example card follow the drawer as it opens. Enable divider slots to show its controls.

The controls update the preview directly and keep the camera. **Reset this drawer** restores its initial opening and the original divider and card positions. Settings save with the project. Printable meshes retain their original placement; existing current-view image exports reflect the visible view.

## Model visibility and the part menu

**Model visibility** in **Preview options** lists every part of the preview with a checkbox and an opacity slider, followed by preview-only items such as preview cards, magnets and magnet cavities. **Show all** and **Hide all** at the top of the list act on every entry; hiding does not change opacity.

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

## Workspaces

Forge arrangements are workspaces like the others, in the account menu. The built-in **Forge** workspace has Sets on the left, Properties on the right and Saved labels at the bottom. **Save workspace** on the Forge tab keeps the current arrangement under a name, and choosing it later opens the Forge tab with it. **Reset panels** goes back to the built-in one. See [Workspaces](/about/screen-layout).

## Status bar

| Item | Shows |
|---|---|
| Size | Width, height and base thickness of the label |
| Parts | Number of parts and triangles, or "Building..." while the label is being rebuilt |
| Warnings | Number of warnings; click to show them in the Properties panel |
| Sets | How many sets the Sets panel lists |
| Message | Short confirmation of the last action |

## Drawing workspace

Open the Drawings tab in Properties for paper pages, page selection, Fit page and zoom. Page setup, contents, sections, dimensions and drawing exports are described in [Engineering drawings](/about/forge-drawings).
