# Dividers and drawers

## Drawer systems

Select **New drawer system** (New, Drawer system) to create printable card trays and a matching housing. These are separate from drawer dividers.

### Drawers for a shelf

Choose a **Drawer size** and then a **Shelf** in **Housing**, **Size and layout**. Forge fills the width of the shelf, sets the depth of the housing and shows how much room is left.

| Shelf | Inside width x height x depth (mm) |
|---|---|
| IKEA KALLAX | 333 x 333 x 390 |
| IKEA BILLY, 40 cm wide | 360 x movable shelves x 260 |
| IKEA BILLY, 80 cm wide | 760 x movable shelves x 260 |
| IKEA BILLY, 40 cm wide, 39 cm deep | 360 x movable shelves x 370 |
| IKEA BILLY, 80 cm wide, 39 cm deep | 760 x movable shelves x 370 |
| Custom shelf | The inside width, height and depth you enter, 100 to 2000 mm |

IKEA does not publish these inside sizes, so measure your shelf before printing. Forge keeps 3 mm free in width and height.

- **Handles on the shelf**: with **Stick out**, the housing uses the whole depth and the handles reach past the shelf. With **Recessed**, the housing is shorter, so the handles end behind the front edge.
- On a shelf with a fixed height, Forge also fills the height. BILLY shelves can be moved, so you choose the rows and Forge says how far apart the shelves must be.
- You can lower **Columns** and **Rows** afterwards. Numbers that do not fit are lowered, with a message.
- When slightly thinner drawer walls make room for one more column, Forge uses them and says so. The normal walls come back when you choose another shelf or **No shelf**.
- The depth stays within the size of your printer, set in **Printer and splitting**.

The Assembly preview draws the shelf around the drawers. **Show on shelf** in **Preview options** hides it. The shelf is never exported.

### Interior and outside dimensions

Use **Drawer size** in **Housing**, **Size and layout** to choose a toploader (100 x 76 mm) or sleeved card (93 x 67 mm) or enter a custom size. Choosing Toploader also enables the Toploader holder, locks the project label size, and selects the Toploader card preview. Use Apply if Toploader is already selected and any linked setting differs. The sleeved-card preset uses 67 x 93 mm. Toploader and Custom use a minimum object size of 76 x 100 mm. Vertical and horizontal placement swap the object dimensions. Width includes the adjustable object clearance on each side, 0.35 mm by default. The usable interior wall height defaults to 65% of the oriented object height and can be overridden. Set clearance from the top of the object to the housing interior independently, 5 mm by default. A wall too tall for the chosen clearance is rejected.

Choose either outside housing depth or closed overall assembly depth as the editable depth. Overall depth includes the handle. The other depth and the usable drawer depth are calculated. A new drawer system starts with a 76.7 x 77.05 x 65 mm interior and a 100 mm outside housing depth. Dimensions are starting points, not fit guarantees; test the actual cards and print.

The system derives the tray outside dimensions from the interior and its walls and floor, then derives each housing opening and the housing exterior from per-side clearance. **Front style** in **Drawers**, **Front** automatically sizes and centers standard fronts against the housing on the left, right and top. The front and holder bottom borders align with the tray bottom in every style. Front edge gap controls the sides and top independently of Space around the drawer. Choose how it sits:

| Front style | What it does |
|---|---|
| Surface | The front sits in front of the housing face and covers it. |
| Recessed | The closed front fits flush inside the housing opening. The side, top and shared walls retain their selected thickness. This is the default for new drawers and projects. |

The lower opening floor stays level. Front and holder bottoms meet the tray bottom, so the floor joins the front without an exposed strip below it. Their bottom clearance follows Space around the drawer. Front edge gap (0.4 mm by default) controls the sides and top and remains separately adjustable. Frameless fronts fit within each original opening, preserving the housing walls and the face between stacked openings.

Every front in a system is the same size and is centered on its own tray, so any drawer fits any slot. Surface and framed fronts retain their housing overlap: with one column they reach toward the outer edges, and with multiple columns toward shared-wall centers. Frameless fronts are narrower and fit inside each opening. With several rows, every front has the height of the lowest limit, so the top row matches the others. The face replaces the tray front wall; its height is calculated from the object size. Saved framed and custom fronts keep their geometry until you select Surface or Recessed.

Rows and columns, up to 12 of each and 72 drawers in all, can create separate stackable housings or one housing with repeated openings and shared walls. Tray wall and floor thickness, housing wall thickness and the space around the drawer are adjustable. The housing's wall thickness, color and **Space around the drawer (mm)** are in **Housing**, **Walls and fit**. **Housing wall thickness (mm)** defaults to 3 mm and controls the side, top, bottom and shared walls independently of the tray. Housing rear wall remains a separate setting. Wall, layout and front-style changes reduce a holder that exceeds the available front area, and automatic sizing fits its project labels. Space around the drawer applies on each side and underneath the tray, adding twice its value to the opening width. **Space above the card (mm)** is set separately.

**Gridfinity top sockets** and **Gridfinity bottom feet** in **Housing**, **Joining housings** are independent and start off, including in older saved designs. They add centered, complete 42 mm cells to each housing or module without changing its width or depth. Any remainder around the cells stays outside the grid, so it can obstruct neighboring Gridfinity objects. Both dimensions must be at least 42 mm. The top adds 5.45 mm and the bottom adds 4.75 mm to the outside height; modular rows are spaced to accommodate the features. The top has a solid floor below the sockets so the drawer opening stays closed. Set top and bottom screw and dowel joint sides to None before enabling Gridfinity; side joints remain available. Automatic splitting refuses a housing with Gridfinity features. Check the slicer and test a physical print for fit, support and strength.

**Anti-tip guides** are independently controlled in **Housing**, **Stops and anti-tip guides**. Projection, rim gap, front setback and rounded lead-in are adjustable even while the guides are off, under **Guide settings**. New designs default to 2, 0.4, 5 and 3 mm respectively. Existing stop-enabled designs without these settings retain their previous 3, 0.3, 1 and 2 mm guide dimensions; other old designs retain 2, 0.4, 5 and 3 mm. If the opening or divider lacks clearance, Properties warns that guides were omitted; it also warns about possible intrusion into card space. Adjust the guide dimensions or surrounding geometry. Test travel and tipping with a loaded print.

### Removable drawer stops

Enable **Removable stop pegs** in **Housing**, **Stops and anti-tip guides** to prevent
complete withdrawal. This is on for new drawer systems and stays as it was in saved designs. Each
drawer gains two locally unperforated rear-corner bores, two separately exported
pegs, and matching closed-ended recesses in its housing floor.

| Setting or dimension | Default and rule |
|---|---|
| Depth that stays inside when open (mm) | 16, measured from the housing front opening plane to the drawer's outside rear face at the stop; at least 15 and limited by available travel |
| Square pegs | On by default, with matching square holes; turn off for round pegs |
| Peg flange | Off by default, for a straight pin and straight bore without a head recess or removal notch; turn on for a flanged head |
| Peg hole size (mm) | 6.35; adjustable from 3.8 to 8. Diameter for round pegs or width across flats for square pegs |
| Peg fit adjustment (mm) | 0 by default; -0.3 to 0.3 is added to the hole size for the peg shaft. Positive values make a tighter nominal fit |
| Peg shaft and head | The shaft follows hole size plus fit adjustment. With the flange on, its head is 1 mm thick and sits flush in a matching recess |
| Peg position | At least 8 mm from each outside side face and rear face; increased for larger heads to clear the walls |
| Floor and projection | At least 2 mm floor thickness; the peg top is flush with the inside floor and the peg extends 2 mm below the underside |
| Housing track | 2 mm deep; width is the larger of 4.6 mm and shaft diameter plus twice the space around the drawer plus 0.2 mm, giving 7.25 mm at the default hole size and clearance |
| Housing skin | At least 1 mm remains below every track; housing walls must be at least 3 mm |

Depth that stays inside when open, shape, flange, hole size and fit stay visible and editable while
stops are off. If enabling stops is refused, correct those values first, then
enable Removable stop pegs again. Changing these values while stops are off
does not add stop geometry.

With the default 0.35 mm of space around the drawer, each peg enters its track by
1.65 mm and clears its bottom by 0.35 mm. Nearby floor perforations are omitted.
With flanges on, the floor has a shallow head recess and a small tool notch beside
each head. Straight pins have neither feature.

Stops and anti-tip guides do not change one another's switches or dimensions.
Without effective anti-tip capture, lifting the drawer can release the pegs
from their tracks. The app warns when guides are absent. Test with a
print that the drawer stays in. Automatic divider fitting
does not account for guides; check the rebuilt assembly and its warnings.

Stops require a drawer floor at least 2 mm thick, side and rear walls no thicker
than 4.1 mm, enough height, and clearance from magnets and rear divider grooves.
Larger pegs may require more depth that stays inside to leave material at the track ends.
Some fit clearances cannot support the tracks. The app refuses
incompatible settings. Automatic splitting refuses drawers or housings with stop
features. Preview opening, in both percent and millimetres, is limited to the
calculated stop travel; 100% reaches the stop.
Peg tips need at least 0.15 mm clearance above the track bottom. Test how
well the pegs hold, especially in a thin floor.

1. Select **Export peg test print (STL)**. The bores use the selected shape and
   floor thickness and flange setting; the separate test peg uses the selected size and adjustment.
2. Print the test print in its supplied orientation and the peg with its top down. One notch
   marks a bore 0.1 mm smaller than the selected hole, two mark the selected
   hole and three mark a bore 0.1 mm larger.
3. Choose a removable press fit. Keep the chosen hole size and add 0.1 mm to
   the fit adjustment if the one-notch bore fits best, leave it unchanged for
   two notches, or subtract 0.1 mm for three. Reprint and test if needed; fit
   depends on the printer, orientation and material.
4. Insert the empty drawer into the housing without pegs, then press each peg
   down from inside until its top is flush with the floor. Confirm access.
5. Remove both pegs before withdrawing the drawer completely. Flanged pegs have
   a tool notch for lifting; straight pins have no notch, so verify that both
   pins can be reached and removed in your printed assembly. Do not glue them in place.

The pegs move with their drawer in the preview, use Drawer color and remain
separate print objects in Entire system, Separate parts, and individual-part
exports. They print top-down; the drawer retains its normal print orientation.
The peg test print is exported separately and is not included in the assembly. Existing
designs preserve their flange and previous 4 mm round peg size on opening. Previously printed
raised-head pegs are not interchangeable with these recessed pegs.

This short 15 mm retention is experimental and not load-rated. Secure the
cabinet, verify that lifting the handle cannot release the pegs over the stops,
and test repeatedly with the intended contents before use. Anti-tip guides
restrain the drawer, not the entire cabinet.

### Drawer perforations

The floor and both long sides can independently use the divider's hexagon, circle, square, diamond, slot or solid patterns. Hole width, height, spacing, stagger and border are shared by both surfaces; choosing a pattern loads its default measurements. New drawers start with a solid floor and solid sides. Older saved drawers remain solid unless changed. Only whole holes inside the solid border are cut; a warning appears if none fit. Perforations may weaken the drawer; test prints before use.

### Drawer corners and divider slots

Choose rounded or chamfered styles for the vertical tray corners. The outside top rim follows the outside style. **Inside top rim** offers Rounded (the default) and a 45-degree Chamfered option for sliding cards in and out. **Inside size** controls both the vertical corners and the top rim. Set either size to 0 for square edges. The inside rim follows each wall's own thickness, including a thicker rear wall.

**Front edges** shapes the drawer fronts: Square (the default), Rounded or Chamfered, with **Front edge size**. The top, left and right edges are shaped on both the face and the back of the front; the bottom edge stays square, and the left and right edges run straight down to it. The rear side blends are limited by how far the front overhangs the tray, so a nearly flush front meets the tray without a groove. The label window, lips and slot are unchanged, and the label holder pieces at the front's edges are shaped with it. **Front corner radius** rounds the front's top two corners as seen from the front (0 leaves them square); the bottom corners stay square. The housing outside edges and upper inside corners follow the same Square, Rounded, or Chamfered style. Lower inside corners stay square for flat-bottom drawers. The housing blend is limited by wall thickness and any saved frame. Saved framed fronts retain matching housing recess corners.

| Limit | Rule |
|---|---|
| Front edge size | 0, or from 0.2 mm up to the largest size that leaves 0.4 mm of flat side between the face and back edges, 0.4 mm of the front lip and holder back at the label slot opening in the top edge, and 0.2 mm beside the label window |
| Front corner radius | Up to the space beside the label window less 0.2 mm, half the front width and the front height |

**Automatic edge sizes** (on by default) sets every edge size from the drawer and shows it read-only: tray outside and inside edges 25% of the wall thickness, front edges 25% of the front thickness, the front corner radius equal to the front edge size, and the handle fillet half the handle's thickness at the front, at most 2 mm. Each value is reduced to stay within its limits, for example below the divider groove depth and height and the perforation border. With a 3.1 mm wall and 4.3 mm front, the tray edges are 0.77 mm and rounded front edges 0.6 mm (limited by the 1 mm label lip). Turn it off to edit the sizes; the last automatic values are kept. The choices must leave material at the rim and stay within the perforation border.

**Divider slots** in **Drawers** cuts matching top-opening grooves into both side walls. Quantity 0 disables them. Even spacing calculates equal clear gaps between grooves and at both ends; the gap and center spacing are shown read-only. Alternatively set each position individually, measured from the inside front wall to the groove centre. Older evenly spaced designs retain their positions as individual slots. Width, depth into the wall and height are adjustable. The adjustable divider height above the drawer edge defaults to 44 mm and applies when sizing the project divider. **Divider bottom offset** sets how far the divider's bottom edge sits above the drawer floor. It starts at 20 mm and ranges from the drawer clearance to the bottom of the grooves, and the limits show when you point at the field. Raising it moves only the bottom edge up: the narrow tab below the grooves gets shorter, and the divider's top stays where it is. At the maximum the tab is gone and the divider hangs in the grooves. Values outside the limits are refused; when a change to wall height, groove height or clearance moves a limit past the current offset, the offset follows the limit and a message says so. The field shows only when the drawer has divider slots. Slots must leave material at the outside wall and above the floor, remain clear of the corners, and be deeper than the inside rim blend. Side perforations in the slot or upper-rim region are omitted with a warning. When slots exist, one project divider appears in the slot nearest one-quarter depth in each drawer and exports as a separate printable part. A warning identifies a divider that may not fit.

### Handles and labels

Each tray can use a curved, square or angled pull, bar, knob, recessed grip frame or no handle. The default is the angled pull. Handle width, height, projection and horizontal placement are editable. **Align to bottom** keeps its bottom flush with the front as dimensions change; turn it off to edit vertical placement. For the curved pull, **Curve shape** ranges from 0 (the original curve) to 0.5 (a fuller curve). **Grip width** changes the pull's cross-section; 0 chooses an automatic width. Handle height sets the vertical cross-section. An overly wide grip is rejected if it would fold around the curve; reduce its width or adjust the handle dimensions. If a handle extends below the front, its lower surface is trimmed flat to the front bottom for printing. **Fillet to front** blends the handle into the front face with a curved fillet all around where it meets the face. Fillet size is limited by handle projection. Automatic edges reduce it to fit short projections. Curved pulls must also leave room for the grip around their curve; unsupported settings are rejected before replacing the design. The fillet follows the handle profile through its depth to meet the original handle without a step. It is part of the handle and takes its color, stays on the flat part of the face, and stops at the front's bottom edge. A handle must fit within the flat part of the face across its width and at its top.

Choose a label for each drawer position (row-column) from the project's labels, or None. Several drawers can use the same label, and a drawer always shows the current version of its label, so editing a label updates every drawer that uses it. A drawer design saved on its own carries copies of its labels, shown as saved copies.

### Project labels and dividers

A project holds a list of labels and a list of dividers. The Labels and Dividers tabs of the Properties panel show the list at the top; select a name to open that label or divider for editing. The number beside a label is how many drawers use it.

| Action | What it does |
|---|---|
| Add | A new label or divider with the project's starting settings, fitted to the drawer when automatic sizing is on |
| Duplicate | A copy of the selected one, named with "copy" |
| Rename... | Renames the selected one |
| Delete | Deletes the selected one after asking; drawers that used a deleted label have no label. A project keeps at least one of each |
| Add saved labels... / Add saved dividers... | Copies chosen labels or dividers from your saved designs into the project; the copies and the saved designs are independent afterwards |
| Create from sets... | Labels only: see below |

**Create from sets** opens the same checklist as Batch export. Each checked item becomes a new project label built from the selected label (its layout, text, depth and colors) with that set's symbol and text, and is named after it. The new labels go into drawers along the top row first, left to right, then each row below. **Fill empty drawers only** (the default) skips drawers that already have a label; **Replace all drawer labels** fills every drawer. Labels left over once the drawers are filled are kept in the project, and a message says how many. Undo reverts the drawer assignments; the new labels stay in the list.

Dividers are not assigned to drawers. The assembly shows the selected divider in the groove nearest one-quarter depth of every drawer. Each divider is exported from its own design. Use **View** beside a drawer's label selection to look straight at that drawer's front and its label in the slot; this restores any hidden parts needed for that view. Select a label and enable its attachment first.

The holder width and height set the insert space; new drawers start with the Toploader holder, a 76.4 x 101 mm opening. The maximum width follows the front face and leaves room for its edge blends. Existing oversized holders are reduced to fit the front; automatically fitted project labels follow the available space. Custom holder dimensions swap when the drawer orientation changes and are limited to the available front space. Choose **Toploader** under **Holder size** for a standard 100 x 76 x 1.6 mm toploader with the configured clearances. The preset follows the drawer orientation and increases the front height or slot gap as needed. It also locks project labels to the exact toploader width, height, and 1.6 mm thickness. Raised artwork becomes flush inlay to fit within that thickness. The holder alone gets the configured fit clearances. **Lip width** sets how far the retaining lips overlap the insert opening; 0 chooses the original automatic width. The front lip and back thicknesses are linked by default, or can be adjusted independently. **Label slot gap** controls the space between them; changing it grows or reduces the front plate thickness. Changing those thicknesses adjusts front depth and, with a frame, the housing recess depth. Frameless housing walls remain intact. Front and opening width and height stay unchanged. Choose the holder or no label. The holder is part of the drawer's print object and opens at the top; the label is a separate insert. **Scale to fit** fits the width, height and base thickness without counting raised symbols or text. **Keep original size** rejects labels whose width, height or base do not fit. Raised details do not cause a slot-depth warning; check their physical clearance before printing. A label or holder that overlaps the handle is rejected.

Previously saved drawer designs retain their front layout and square tray edges unless changed.

**Resize labels and dividers to fit** resizes every project divider and, when a holder is selected, every project label when drawer settings change. Set horizontal, vertical and depth clearances for the label holder separately; the drawer clearance controls divider fit. The manual sizing buttons remain available. Automatic fitting rejects dimensions that cannot accommodate the designs.

For **Angled pull**, **Grip edge rounding** rounds the grip perimeter, including its top and bottom edges, in the preview and printable mesh. A value of 0 leaves the grip square. **Fillet to front** controls the joint where the pull attaches.

The Style picker offers Curved pull, Square pull, Angled pull, Purchased knob, and No handle. Saved Bar, Knob, and Recessed grip designs retain their geometry until a new style is chosen.

To mount a purchased knob, select **Purchased knob** under **Handle > Style**. The through-hole runs below the label. The bottom of the screw-head seat lines up with the inside drawer floor. Choose **Countersunk** for a tapered seat or **Counterbore** for a flat-bottom recess, and set the hole diameter, seat diameter, and seat depth. A depth of 0 makes a straight through-hole. The holder height is reduced if it needs room for the screw mount.

### Rear magnets

Set the number of magnet pairs per drawer, diameter, thickness, clearance and **Wall over the magnet (mm)**. When magnets are enabled, both rear walls are read-only and sized for the magnets; the housing rear may be thicker for screw joints or dowels. With no magnets or housing joints, the wall thicknesses can be edited independently. With joints but no magnets, **Minimum housing rear wall (mm)** sets a floor and the actual housing rear wall is calculated from that floor and the joint requirements. Older saved designs keep their previous rear wall as the minimum; lower this minimum to allow an oversized wall to shrink. The default magnet is 8 mm diameter by 2 mm thick with 0.6 mm of wall over the magnet. Housing magnets stay next to the inner rear face when the wall thickens. The drawer and housing contain enclosed square-faced pockets for the discs; preview magnets are only visual and are not exported. The assembly note gives the height of each pocket roof in the corresponding print orientation. Pause before that layer, insert magnets fully with matching polarity, then resume. Inspect the sliced cavity and pause layers and verify fit with a test print; physical behavior has not been verified. Magnet pockets cannot be automatically split.

### Housing screw joints

Enable **Housing screw joints** to add two fastener locations near each selected side's corners, for side-by-side or stacked identical housings. Choose None, Heat-set inserts or Screw pockets independently for each side. The initial layout places inserts on the right and top and screw pockets on the left and bottom. Individual modules in a grid use the same settings. Matching housings must have identical dimensions, settings and magnet layout; place mating insert and pocket sides together.

The default hardware is an M3 screw and a 5.6 mm outside-diameter, 3.75 mm-long heat-set insert. The 5.2 mm pilot diameter and 4.05 mm pilot depth are starting points, not guaranteed fits. Adjust the insert, pilot, screw clearance, head recess, material and pocket dimensions for the actual hardware and driver.

| Pocket style | What it does |
|---|---|
| Large corner pockets | One large pocket, open at the back, at each corner that has screws. It covers both screws there. The default |
| Narrow pockets | A separate narrow pocket for each screw, with its own length, width, edge shape and corner offsets |

**Largest pocket size (mm)** is 36 by default. Forge makes the pockets smaller, and moves the rear magnets up, when they need the room, and shows the size it used. Turn the screws with a short hex key or a right-angle driver. The back of the housing prints face down, so the ceilings of large pockets may need supports. The displayed screw-length range is measured under the head, assumes touching housings and at least 3 mm engagement, and limits the tip to the pilot depth. Select an available screw within the range and verify that it cannot bottom out.

The rear wall thickens automatically while the depth chosen under **Set depth by** stays fixed; usable drawer depth may decrease. Offsets can increase automatically to avoid magnets and other joints; the preview reports adjusted positions or an error if no arrangement fits. Test-print a small section first: hole size depends on the insert, material and printer, so check that your driver reaches the screws and that the joint is strong enough.

Screw bores are centered on the pocket seat, and the matching insert pilots follow the same axis. Centering can require a thicker rear wall.

**Pocket edge shape** is for narrow pockets and is off by default. Rounded and chamfered options flare the two long edges of the rear opening and taper the far end to a point, while retaining the straight screw bore and flat head seat. One size is chosen that fits all pockets, clear of the housing edges, other joints and magnets. If no size fits, all pockets remain square and a warning is shown. Check driver access in a test print.

### Housing dowels

Enable **Housing dowels** to add two separate pin holes per selected side, either alone or alongside the screw joints. The default pin is 2 mm in diameter and 15.875 mm long; its default press and slip holes are 1.8 and 2.2 mm, respectively. Pin length, press undersize, slip oversize, extra slip depth and corner offsets are adjustable. Both resulting hole diameters must be positive and no greater than 8 mm. Half the pin length is seated in the press hole; the default slip hole is 0.3 mm deeper than the other half so the housings can touch.

The right and top sides default to press fit and the left and bottom to slip fit. Choose complementary opposing sides and use identical housing dimensions and settings for side-by-side or stacked assemblies. The holes are centered in the actual rear wall. Offsets may increase to avoid screws, other dowels, magnets and edges; an error is shown if they cannot fit. The rear wall grows or shrinks with the hardware requirements while preserving the depth chosen under **Set depth by**. A larger screw, magnet or selected minimum can prevent it from shrinking further. Dowels provide alignment, not positive retention; use suitable fasteners if retention is needed. Fit depends on the printer, filament and pins, so test-print and adjust the clearances.

### Preview and printing

The 3D view initially fits the complete system, with drawer 1-1 half open and the others closed. **Preview positions** lets you select a drawer, change its opening, select a divider slot, and adjust divider lift and card depth and lift. The controls save with the project and apply to its displayed meshes. Later edits preserve the camera. **Card preview** offers Toploader (100 x 76 x 1.6 mm), Sleeve (91 x 66 mm with a 0.3 mm sleeve), and Card only (88 x 63 x 0.6 mm). Sleeve shows a card inside a sleeve with a clear front and a solid colored back. Toploader adds the loader around the sleeved card. The sleeve adds 0.3 mm to the card's thickness when nested. **Sleeve color** changes the sleeve tint. Set **Card opacity**, **Sleeve opacity**, and **Toploader opacity** independently. **Card back** offers Generic, a plain back. Automatic follows the drawer size, with Sleeve for the sleeved-card preset and Toploader otherwise. An explicit preview type takes precedence. Choose separate filament slots for the housing in **Housing**, **Walls and fit**, for the drawers in **Drawers**, **Walls and corners**, and for handles in **Drawers**, **Handle**; color-capable exports use those selections. The card and position settings are in the **Preview options** panel. Under **Model visibility** there, expand a drawer to see its parts, including its divider group. Cards, red magnet cavities and magnets have shared controls. Preview positions, cards and cavity indicators are not included in printable exports. **Export** offers the entire system, separate files, or a chosen printable assembly. The tray, front and holder are fused into one closed body; the handle remains separately colorable in a Bambu project. The default single housing is one mesh with its closed back on the build plate and openings facing up; modular housings export one such mesh per module. Enter printer build width, depth and height plus a plate margin. **Warn only** lists oversized parts and their measured dimensions in print orientation.

**Parts too big for the printer** set to **Split them** divides supported oversized solid trays and housings with capped, flat butt faces and verifies the resulting pieces against all build-volume axes. It refuses to split housings with screw joints, dowels or magnet pockets, trays with perforations, divider slots or attached features, or cuts it cannot safely close. Tray cuts run across width or depth only; a tray that exceeds build height is rejected rather than cutting through its usable cavity. Glue matching faces with suitable adhesive; no clearance is designed into a glued face, so test the strength of a glued part before you rely on it. Labels, handles and holders are not cut; if one of those parts does not fit, the export stops with an error. The part list names split pieces and the Properties panel shows the assembly note.

Labels, Dividers and Drawers each have a tab in Properties. Saving the project keeps the three designs together, and **Save design** keeps the active one in the Saved labels panel. Each design has its own undo history. In **Drawers**, **Label holder**, **Size project label to holder** and **Size project divider to drawer** open and resize the corresponding project design. Equivalent buttons are available for Labels and Dividers. Label sizing allows insertion clearance and reduces base depth if necessary without reducing raised symbols or text. Divider sizing accounts for slot depth and limits its thickness to the slot width when slots are enabled. Choose a project label for each drawer there too.

**New project** and **Reset project to defaults** create fresh designs for all three components. Reset project to defaults uses the default project template when the project has one. The built-in project defaults include one stackable module for toploaders, a solid floor, 10 evenly spaced slots, two pairs of 8 mm magnets, drawer stops, screw joints, dowels, an angled pull and automatically fitted label and divider designs. Use **Save project template** and **Manage project templates** in the More list; profiles are kept in the project. Export offers the active design settings as JSON or all three settings files in a ZIP. Settings include the filament palette and part opacity. The drawer settings JSON also includes the full project label and divider designs, names, and drawer assignments. To restore these, use **Open**, **Project or settings file** and select the drawer settings JSON. Extract it first if you exported all settings as a ZIP.

## Wood cabinet

**Wood cabinet** in Properties turns a drawer system into a card file cabinet made of flat wooden boards, for a laser cutter or a CNC router. The boards join in tabs and slots that show on the outside of the cabinet and not on the drawer fronts. It takes the card size and orientation from **Drawers**, **Card fit**. The printed drawers do not change.

### Choose the size

In **Size and layout**, enter the drawers across and high and the cabinet depth, up to 120 drawers. With **In an IKEA KALLAX cube**, Forge fills the cube and you enter the number of cubes. Measure your cube first, because IKEA does not publish the inside size.

A cabinet that is larger than your machine is divided into units that stack on wooden pins and are bolted together side by side. **Units to build** shows how many. Set the largest piece your machine can cut in **Wood and machine**.

### Cut the test piece first

Measure your wood, because 6 mm plywood is often thinner, and enter **Measured wood thickness**. Choose **Export test piece** and cut it. It has five slots and a tab. Find the slot that the tab slides into without force and enter its number of millimetres as **Joint gap**:

| Slot | Joint gap |
|---|---|
| 1 | 0 mm |
| 2 | 0.1 mm |
| 3 | 0.2 mm |
| 4 | 0.3 mm |
| 5 | 0.4 mm |

The files hold the true sizes of the pieces. On a laser cutter, turn on the kerf offset in its software. For a **CNC router**, enter the bit diameter: Forge adds small round cuts in the inside corners so that square tabs close, and leaves room for the bit between the pieces.

### Drawers and fronts

| Setting | What it does |
|---|---|
| Space above the card | Room for label cards that stand taller than the cards, 18 mm at first |
| Strips that stop tipping | Strips above the drawer sides that hold an open drawer level |
| Stop pegs | A loose peg that keeps a drawer from coming out. Lift it out through the slot in the empty drawer to remove the drawer |
| Printed label holder and pull | A part to print and glue to the front. It holds the label size set in **Drawers**, **Label holder** |
| Bought pull with two screws | Holes for a pull of your choice. Enter the distance between its screws |

### Metal rod and clip-on holders

A drawer of a library card catalog has a metal rod from front to back. Turn on **Metal rod in each drawer** in **Rod and clip-on holders** to add one. It runs below the drawer floor. Cards and toploaders stand on the flat floor above it, so they need no holes, and the holders reach the rod through a gap in the middle. Each drawer becomes a little taller, 13 mm for a 6 mm rod.

- **Holders** are printed and clip onto the rod from above. Each holds one guide card, label card or toploader upright. Slide it along the rod to mark a section or to keep the cards together.
- **Slot in the holder** is a little wider than what you put in it: 2.4 mm for a toploader, about 1 mm for a sleeved card.
- The rod goes in through the front and has a printed knob. **Rod length** shows how long to cut it. Pull it out before you add or remove the stop peg.

Print one holder first and try it on your rod. Print the holders lying on their back, with supports under the lip.

### Plans and cut files

Choose **Export plans and cut files**, or **Export** while the wood cabinet is shown. The zip file holds:

- **Plan.pdf**: the list of pieces, how to build a unit and a drawer, where each unit goes, every piece with its measurements, and the sheets to cut.
- **DXF** and **SVG**: the same sheets in both formats, in millimetres. Each file name says how many times to cut it.
- The test piece, and 3MF files of the parts to print: the label holder, and the knob and holders for the rod.

Cut the layer ENGRAVE lightly, then CUT_INSIDE, then CUT_OUTSIDE. The engraved numbers match the plan and face the inside. If the software of your machine asks for the units of a file, choose millimetres, and check the size of one piece before cutting. Build one unit and try your cards in it before you cut the rest.

## Divider plates

A divider is a plate that stands in a card drawer between groups of cards. Its solid top band carries the set symbol and text, so it can be read while sorting; the rest is patterned with holes or solid. Dividers use the same sets, symbols, text, fonts, colors and exports as labels.

## Making a divider

1. Pick a set in the Sets panel.
2. Select **New divider** (New, Divider, Ctrl+Shift+N). The divider starts with the set of the open label.
3. Adjust it in the Properties panel and export it like a label.

Picking another set in the Sets panel changes the open divider. Dividers are saved, opened and deleted with the saved labels; the Saved labels panel marks them "divider".

## Shape

New dividers start with an 80 x 87 x 2 mm plate that fits the starting drawer. The built-in shape, **Card catalog divider**, is a 71.92 x 72 x 2.16 mm plate. The upper part of a divider is full width; its lower part, the tab, is narrower so it slots into the drawer.

| Field | Default | Notes |
|---|---|---|
| Shape | Custom | The built-in shape, saved shapes, or Custom |
| Width (mm) | 80 | Width of the upper part |
| Height (mm) | 87 | Total height, tab included |
| Thickness (mm) | 2 | |
| Corners (mm) | 0.55 | Corner radius of the outline |
| Top edge | Square | Square, Rounded or Chamfered, with Edge size (mm), as on a label; only the front edge, the face on the bed stays square |
| Top band (mm) | 14.51 | Solid band along the top edge that holds the symbol and text |
| Tab height (mm) | 15 | Height of the narrower lower part; 0 for no tab |
| Tab inset (mm) | 2 | How much narrower the tab is on each side; 0 for no tab |

Changing any value makes the shape Custom. **Save shape** in the Properties panel keeps the outline and the pattern under a name in the project. Choosing a shape fills in all its values. More, Manage presets lists and deletes saved divider shapes. Scale in the Size dialog changes the width, height, corners, top band, tab, margins and text size together; the thickness and the pattern stay.

**Size to drawer interior** keeps the divider bottom above the floor by the configured clearance and sets the top according to **Divider height**. **Automatic**, the default for new projects, places the highest point 3 mm below the inside ceiling of the housing. **Manual** uses the chosen height above the drawer edge. When slots are enabled, its upper width reaches into the grooves, its lower tab is narrowed to fit between the walls, and its thickness is reduced if needed to fit between the grooves. Fit is a starting point and needs physical testing.

## Pattern

The area below the top band is patterned or solid.

| Pattern | Hole width | Hole height | Column spacing | Row spacing | Staggered |
|---|---|---|---|---|---|
| Hexagon (default) | 8.28 mm | 6.35 mm | 9.1 mm | 8.06 mm | Yes |
| Circles | 6 mm | 6 mm | 8 mm | 8 mm | Yes |
| Squares | 6 mm | 6 mm | 8 mm | 8 mm | No |
| Diamonds | 7 mm | 7 mm | 5.2 mm | 7.6 mm | Yes |
| Vertical slots | 3 mm | 16 mm | 5.5 mm | 18 mm | No |
| Solid | | | | | |

- **Column spacing** and **Row spacing** are the distances between hole centres. With **Stagger rows**, every other column is shifted by half a row.
- **Border** (default 2 mm) is the solid edge kept around the pattern. The pattern area runs from the border at the bottom up to the top band, and is as wide as the tab minus the border on each side.
- The pattern is centred in its area. Holes cut off by the edge of the area are kept when at least a quarter of the hole remains; smaller pieces are left solid.
- Choosing another pattern fills in its default sizes and keeps the border.
- The number of holes is shown under the pattern settings.

The 2D layout shows the pattern area in green when Layout guides is on.

## Content

The layout rows are placed in the top band. New dividers use the **Divider band** layout: one row with the set symbol and the set name side by side, 1.5 mm margin and 2 mm gap. Rows and items can be changed like on a label (see [Layout rows and auto-fit](/about/forge-layout)).

## Faces

| Face | Default | Options |
|---|---|---|
| Front (the top face when printed) | Flush inlay, 0.5 mm | Any depth: raised, flush or engraved (Depth group) |
| Back (the face on the print bed) | Flush inlay, 0.5 mm | Off (front only), Flush inlay or Engraved, with its own depth |

The back carries the same symbol and text as the front, mirrored so they read correctly from behind, in the same colors. It lies on the print bed, so it cannot stand out. Front and back pockets always keep at least 0.2 mm of plate between them; if their depths add up to more, the back is made shallower and a warning says so.

## How a divider is built

The divider is one closed solid with the pattern holes through it and pockets cut into the front and the back. The symbol and text on each face are separate parts on their filament slots. In the 2D layout, **Front** and **Back** at the top of the work area (or View in the Forge row, Front of the divider (2D) and Back of the divider (2D)) choose the face; the back is shown as seen from behind, so its content reads the right way round. The 3D preview shows both faces, and the boxes at the bottom left show or hide each part, including the back ones.
