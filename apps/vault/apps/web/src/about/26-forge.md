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

## Where things are

| To | Use |
|---|---|
| Pick a set | Sets panel, Sets view |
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
