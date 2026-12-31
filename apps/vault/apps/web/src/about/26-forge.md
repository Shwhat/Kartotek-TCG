# Forge

Forge is the part of Kartotek that designs things to print for your cards: labels, dividers and drawer systems, with engineering drawings. Open it with the **Forge** tab in a web browser. It is not offered in the Android app. Saving or exporting a design never changes your collections.

Choose a set and Forge builds the label: a flat base with the set symbol and the set name and code raised or inlaid in their own filament colors, ready to export to Bambu Studio, OrcaSlicer or another slicer. A new drawer system creates adjustable trays and matching housings from clear interior measurements.

## Projects

The Forge tab first shows your projects. A project holds label designs, divider designs and one drawer system, together with its saved designs and presets. Save each project where you like: on the Kartotek server, where it belongs to your account and is there on every computer you sign in from, or as a file on the computer you are using. See [Projects on your computer](#projects-on-your-computer).

| To | Do this |
|---|---|
| Start a project | **New project** |
| Open a project from the server | Click its name |
| Open a project from your computer | **Open from this computer...**, or **Open**, **File on this computer...** in an open project |
| Rename a project | Click its name at the top, **Rename project...**, then **Save** |
| Save a project | **Save**. The first time it asks for a name and where to keep it |
| Save it somewhere else | The arrow beside **Save** |
| Switch to another project | Click the project name at the top and choose one |
| Go back to the list | Click the project name, then **All projects...** |
| Delete a project | **Delete** in the list. It asks first and cannot be undone |

You can switch to another tab and come back: the open project stays as it was. When you open another project, go back to the list or sign out with unsaved edits, Kartotek asks whether to save them, discard them or stay. Reloading or closing the browser tab loses edits you have not saved.

If somebody saved the same project from another window, saving stops and says so. Reopen the project before you edit it again.

## The first label

1. Open the **Forge** tab and choose **New project**.
2. In the Sets panel, type part of a set name or code in the search box, for example `neo`.
3. Click the set. The label is built in the work area: the symbol in the upper part and the set name and code below it.
4. Adjust the label in the Properties panel, for example its size or colors.
5. Use **Export**, **Export...** to download it. Check part alignment, including height, and filament assignments in the slicer.
6. Choose **Save**, give the project a name and choose **The Kartotek server** or **This computer**.

## Paper labels

**Labels** in the Forge tab makes label cards for your drawers and boxes. **Print labels** in the Library and **File**, **Labels** open it too. It has three tabs.

### Automatic labels

One label for each group of your cards. Each label stands taller than the cards behind it, with a band at the top that you can read from above.

| Setting | What it does |
|---|---|
| Cards from | All collections, one collection, or the cards the Library shows with its filters |
| One label for each | Class, main class, every card (full call number), set, color, color identity, card type, subtype, mana value, rarity, first letter, location or collection |
| Then for each | A second order inside the first, such as colors inside each set. **Also a label for each main group** keeps the labels of the first order |
| Your own labels | Labels you type, one a line |
| Made for | Sleeved cards, toploaders or a custom size |
| Cards stand | **Upright**, or **Sideways** for cards that lie on their long side |
| Above the cards | How far the label rises above the sleeve or toploader. New Forge drawers have 10 mm there |
| Top band | A colored band, or plain to save ink. Labels for a card color use that color |
| Picture | None, the rarest card behind each label, or one picture on every label |
| Picture goes | **Under or beside the text**, **Behind the text**, or **Whole card or picture**. On an upright label for sleeved cards, a whole card prints at its real size |
| On every label | Turns each part on or off on all labels: the band, its text, the main group, the code, the name, the number of cards, the first and last card, and the list of the cards |

In your own labels, put a code before a vertical bar to print it large: `530 | Burn` prints 530 with Burn under it. Untick a label in the list to leave it out.

**Edit...** beside a label turns parts on or off and changes the text of that label only. **Undo all changes** brings back the automatic text. To move parts or change their font, size or color, choose **Open in the label editor...**, which puts a copy in a label set.

**Add picture** beside a label chooses a picture for that label only: one of the cards behind it, any other card, or a picture of your own. **Upload a picture...** puts it in the art library, which every account can see.

### Label sets

A label set holds labels you make yourself. Choose **New label set...**, give it a name, and choose **Paper** or **3D printing**. Labels are not cards, so they never show in card search. Every account can see and print your label sets; only you can change them.

On a paper label, add text, pictures, set symbols and shapes with the buttons above it. On the label:

- Drag a part to move it, and drag its handles to change its size. Parts snap to the edges and the middle of the label; hold Alt to stop that.
- The arrow keys move the chosen part, faster with Shift. Delete removes it. Enter goes to its text.
- Ctrl+Z and Ctrl+Y undo and redo.

On the right, set the label's name, size and background. **Parts** lists everything on the label, front to back: untick a part to turn it off, and use the arrows to put it in front of or behind another. Click a part to change its text, font, letter height, color, lines, picture, crop, zoom, border, exact place or turn. Changes are saved as you make them.

### 3D label sets

A 3D label set holds labels and dividers for a 3D printer, up to 200. **New label**, **New divider** and **Edit in 3D** open the set in the 3D editor, with all its labels in **Saved labels** and in **Properties**. The editor works as in a project, without the drawers. **More** duplicates, renames and deletes the open label. **Save** keeps the whole set, and **Label sets** goes back to the list.

There are two more ways to fill a set:

- **3D print in Forge...** beside automatic or paper labels makes one label or divider with the text of each, up to 60 at a time. Under **Put them in**, choose a 3D label set. Press **Save** in the editor to keep them.
- In a 3D project, **More**, **Add to a 3D label set...** copies the open label, or all labels and dividers.

Labels that come from a project with other filament colors keep their colors. A set has up to 16 colors; after that the closest one is used. If a label uses a symbol you uploaded, other accounts see its picture but cannot export it.

### Print sheet

Put together what you want to print. **Paper** and **3D** each have their own list. **Add from a set** adds one label or all labels of a set, and **Add to print sheet** on the other tabs adds labels from there. Choose how many of each to print. Labels of different sizes go on pages of their own. A label from a set follows later changes to it; an automatic label stays as it was when you added it.

Set the paper, margins, gap, bleed and cutting guides, and check the pages in the preview. **Print on both sides** adds a mirrored page after each page, so a label reads from the front and the back. **Export PDF** saves labels.pdf. Use thick paper, and print at 100%, not fit to page, so the labels keep their size.

For **3D**, choose the file: a 3MF for any slicer, a Bambu Studio project, or a ZIP with one STL for each label, where the file names start with how many to print. Choose your printer, and whether a plate holds as many labels as fit or one each. **Export** then builds every copy into one file.

### Labels in 3D

**3D print in Forge...** makes one design for each label, up to 60 at a time, in a new project or in a 3D label set. Choose **Dividers** to stand between the cards or **Front labels** for the holder on a drawer front. In a project, use **Export**, **Batch export...** to export them all. From a set, use the print sheet. A 3D print has the text of the label, without its pictures, fonts or layout.

## Where things are

| To | Use |
|---|---|
| Pick a set | Sets panel, Sets view |
| Make paper labels | **Labels** beside **3D projects**, or the project list, **Paper labels...** |
| Make a set of 3D labels | **Labels**, **Label sets**, **New label set...**, then **3D printing** |
| Show another card in the 3D preview | Preview options, Card shown, **Choose a card...** |
| Change size, layout, symbol, text, depth or colors | Properties panel |
| Change the filament colors | Properties, Colors, Filament colors |
| Export | Export, Export... |
| Keep a design inside the project | More, Save design, then the Saved labels panel or Open, Saved design |
| Add a second symbol | Layout group, Add a row, Set symbol, then Source: Another set and its set code |
| Move or turn an item | 2D layout: click it and drag it, or use its square and round handles |
| Export every label or divider in the project | Export, Batch export, then **Every label in this project** or **Every divider in this project** |
| Label many sets at once | Export, Batch export, choose what to build, then tick the sets |
| Make a drawer divider | Pick a set, then New, Divider |
| Make drawers | New, Drawer system |
| Start a label for cards you own | New, **Labels from a collection...**, then **Suggest text**; see [Collections](/about/collections) |
| Use your own symbol | **Your symbols** under the project list; see [Sets and symbols](/about/forge-sets) |

## Saving designs

**Save design** (Ctrl+S) keeps the open label, divider or drawer design inside the project, in the Saved labels panel. The project itself is stored when you save the project.

- Save design asks for a name the first time; afterwards it updates the saved design.
- Save design as keeps a copy under a new name and continues with the copy.
- Rename label renames the saved design. Delete saved label, or Delete in the Saved labels panel, removes it after asking.
- New label and opening another design ask before discarding changes that are not saved.

Layouts, size presets, depth profiles, color sets, divider shapes, short set names and project templates are kept in the project they were made in.

A backup of the server includes your Forge projects and your own symbols. See [Storage and backups](/about/storage-and-backups).

## Projects on your computer

A project file holds everything in the project: its labels, dividers and drawers, saved designs, presets and settings. Its name ends in `.forge.json`.

| Choose | What happens |
|---|---|
| **Save** in a new project, then **This computer** | Saves the project as a file. From then on, **Save** saves to that file |
| **Save** in a project opened from a file | Saves to the same file |
| The arrow beside **Save**, **Save as another file...** | For a project opened from a file: saves it as a new file, and **Save** uses that one from then on |
| The arrow beside **Save**, **Save to the server** | Puts the project on the server. From then on, **Save** saves there, and the file stays as it was |
| The arrow beside **Save**, **Save a copy to this computer...** | For a project on the server: saves a copy as a file. **Save** still saves to the server |

How a file is saved depends on the browser and the address you open Kartotek with:

- In Chrome and Edge, over an https address, you choose the folder and the file name. **Save** then changes that same file. The browser may ask whether Kartotek may change it.
- Over a plain http address, and in Firefox and Safari, browsers do not let a page change a file. Each **Save** downloads the whole project again, usually to the Downloads folder. If a file with that name exists, the browser adds a number, such as `Drawers.forge (1).json`. The highest number is the newest.

Reloading the page closes a project that was opened from a file. Open the file again to continue. Project files are not part of the server's backup.

Project files from the earlier separate Forge program open too. A file with exported settings (**Export current settings**) changes the design in the open project, so open a project before you choose it.

Your own symbols stay on the server. When you open a project file with another account or on another Kartotek server, upload the symbols there and choose them again.

## Principles

1. **Choose a set, get a label.** Every label is built automatically from the set and its layout rows.
2. **Everything scales to fit.** Symbols and text are sized to the space their row gives them, on any label size.
3. **One part per color.** Each part of a label (base, symbol, text) has a filament slot. Check the assignments and placement in the slicer before printing.
4. **Printable meshes.** Export checks the model for faults. Look at the result in the slicer too, because the check cannot find every fault.
