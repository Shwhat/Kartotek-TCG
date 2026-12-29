# Forge messages

## Warnings on the label

Warnings appear in amber boxes at the top of the Properties panel, and their number in the status bar. The label is still built and can be exported.

| Message | Cause | What to do |
|---|---|---|
| The symbol file could not be loaded. Pick another set or symbol. | The symbol could not be read, or Kartotek does not supply it | Pick another set, or use a symbol of your own |
| Kartotek has no mana symbols for Forge yet. | A mana symbols item is used | Remove the item, or use text or a symbol of your own |
| This set has no symbol in the library. | Scryfall has no icon for the set | Use another set, or remove the symbol item |
| The set X has no symbol in the library. / The set X is not in the library. | A symbol item or symbol grid names a set without a symbol, or a code that is not a set | Check the set code |
| An uploaded symbol is no longer available. Pick another symbol. | The symbol was deleted, or belongs to another account | Upload it again, or choose another source |
| An uploaded symbol could not be loaded. | The uploaded file could not be read | Upload it again |
| The font could not be loaded. | The font could not be read | Reload the page, or choose another font |
| This symbol has no separate border, so two-tone prints it in one color. | Two-tone is on for a symbol drawn as a single shape | Use Detailed or Silhouette |
| The text is X mm, smaller than the Y mm minimum. Shorten the text, make the label larger or lower the minimum. | The text had to shrink below the minimum to fit its area | Shorten or remove lines, enlarge the text area or the label, or lower the minimum |
| An element is sunk deeper than the base allows; it keeps 0.2 mm of base under it. | Sunk is more than the base thickness minus 0.2 mm | Lower Sunk or thicken the base |
| The front and back are sunk deeper than the divider allows; 0.2 mm of plate is kept between them. | On a divider, the front and back depths add up to more than the thickness minus 0.2 mm | Lower one of the depths or make the divider thicker |
| Symbol (or Text) has no height, so it is not printed. Raise it or sink it into the base. | Raised and Sunk are both 0 and Engrave is off | Give the element a height or a depth |
| The label could not be built: ... | An unexpected problem with a symbol or font file | Try another symbol, symbol style or font |

## Drawer-stop validation

Invalid stop settings leave the previous design unchanged. Build errors block
printable export until the configuration is corrected.
Depth that stays inside when open and Peg hole diameter remain editable under
Housing, Stops and anti-tip guides, Peg settings, even when an attempted enable is refused.

| Message | Action |
|---|---|
| Drawer stops need at least 15 mm of depth that stays inside when open, and a peg hole size from 3.8 to 8 mm. | Choose values within those limits. |
| Choose a peg fit adjustment from -0.3 to 0.3 mm and valid peg shape and flange settings. | Use a supported adjustment and choose valid peg shape and flange settings. |
| Drawer stops need housing walls at least 3 mm thick to leave 1 mm below the tracks. | Increase Housing wall thickness or disable stops. |
| Flush drawer stops need a floor at least 2 mm thick, space for the heads, and side and rear walls no thicker than 4.1 mm. | Increase floor thickness, reduce wall thickness, or increase drawer width, depth or height. |
| Drawer stops do not leave enough travel or material at the track ends. Adjust the depth that stays inside when open, front edges, or housing depth. | Leave space for full closure and a solid front stop. |
| Drawer stop peg engagement is ... mm; must exceed 0.4 mm. | Reduce Space around the drawer. |
| Drawer stop peg tips have ... mm bottom clearance; need at least 0.15 mm. | Increase Space around the drawer to at least 0.15 mm. |
| Drawer stop pads and peg heads need more height below the rear magnets. | Increase drawer height or reduce magnet size. |
| Rear divider slots overlap the drawer stop pads. Move the slots forward or reduce their height. | Keep rear grooves above or forward of the corner pads. |
| Drawer pull-out exceeds the stop travel of ... mm. | Reduce the saved pull-out value. |
| This shelf has room for ... across and ... high. | The number of columns or rows was lowered to what fits the chosen shelf. |
| These drawers are too wide for this shelf. / These drawers are too tall for this shelf. | Not even one drawer fits. Choose another shelf, turn the drawers with Orientation, or choose a smaller drawer size. |
| Large corner pockets do not fit this housing. | Choose Narrow pockets under Pocket style, or make the housing larger. |
| Anti-tip guides need space above the ... tray gap, room behind the front, and clearance beside the divider. | Guides were omitted. Adjust guide dimensions, the drawer or divider, or turn the guides off. Stops remain independent. |
| Anti-tip guides may intrude into the drawer card space. | Reduce guide projection or adjust the drawer; inspect the physical fit. |
| Forge could not prepare the drawer. / Forge could not build the drawer. Reload the page and try again. | Part of Forge did not load or stopped. Save the project if you can, then reload the page. |
| This drawer design was made by a newer version of Kartotek. | Update Kartotek, then open the design again. |
| The saved drawer design is damaged and cannot be opened. | Open another copy of the design or an earlier project file. |
| Drawer stops have no anti-tip guides. | Lifting may release the pegs. Check guide fit and test capture physically before use. |
| ... contains drawer stop features and cannot be safely split. Use a larger build volume or disable drawer stops. | Select a larger printer, set Parts too big for the printer to Warn me, or disable stops. |
| Could not build recessed drawer stop bores. / Drawer stop pads are not a closed mesh. / Could not cut drawer stop tracks in ... / Drawer stop tracks are not a closed mesh. | The geometry engine rejected the model; adjust the design and rebuild before export. |

## Confirmations

| Question | Asked when |
|---|---|
| This label has changes that are not saved. Continue without saving? | Starting a new label, opening another one or opening a demo with unsaved changes |
| Reset this label to the default size, arrangement, depth and text? The chosen set stays. | More, Reset label to defaults (the arrangement is the default layout) |
| Delete the saved label "name"? This cannot be undone. | Deleting a saved label |
| Replace the saved layout "name"? / Replace the saved preset "name"? | Saving under a name that exists |
| Delete the saved layout "name"? / Delete the saved preset "name"? | Deleting a saved layout or preset |

## Projects

| Message | What it means |
|---|---|
| Save the changes to "project" before closing it? | You are leaving a project with unsaved edits. Save them, discard them, or cancel to stay |
| Forge is still saving. Try again in a moment. | A save is running; the project stays open |
| Save failed. Check your connection and access. If another editor saved changes, reopen before editing again. | The project was not saved. Your edits are still open |
| Forge is unavailable or you no longer have access to this project. | The project could not be opened. Choose Retry, or check that you are signed in |
| Forge needs a connection to the server. Reconnect and try again. | The browser is offline |

## Other messages

| Message | Cause |
|---|---|
| The set list is not available yet | The card database has not been downloaded; an admin can update it |
| Choose at least one set, land or watermark. | Batch export with nothing ticked |
| Enter a name. | Saving without a name |
| Enter a number of 0 or more | A number field in the Properties panel got text or a negative number; the old value stays |
| Width and height must be at least 5 mm, the base at least 0.2 mm, and the scale above 1%. | The Size dialog got values outside these limits |
| Nothing to undo / Nothing to redo | The undo or redo history is empty |
| Nothing to export | The label has no parts |
| Save the label first | Renaming a label that is not saved |
| This label is not saved | Deleting a label that is not saved |
| No saved labels yet | Opening when nothing is saved |
| Save the layout first | Make default for a Custom layout |
| Open a divider first | Save divider shape while a label is open |
| The back is shown for dividers | Back of the divider (2D) while a label is open |
