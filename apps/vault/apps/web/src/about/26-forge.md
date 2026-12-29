# Forge

Forge is the part of Kartotek that designs things to print for your cards: labels, dividers and drawer systems, with engineering drawings. Open it with the **Forge** tab in a web browser. It is not offered in the Android app. Saving or exporting a design never changes your collections.

Choose a set and Forge builds the label: a flat base with the set symbol and the set name and code raised or inlaid in their own filament colors, ready to export to Bambu Studio, OrcaSlicer or another slicer. A new drawer system creates adjustable trays and matching housings from clear interior measurements.

## Projects

The Forge tab first shows your projects. A project holds label designs, divider designs and one drawer system, together with its saved designs and presets. Projects belong to your account and are kept on the server with the rest of your data.

| To | Do this |
|---|---|
| Start a project | **New project** |
| Open a project | Click its name |
| Rename a project | Click its name at the top, **Rename project...**, then **Save** |
| Save a project | **Save** beside the name |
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
6. Choose **Save** and give the project a name.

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
| Label many sets at once | Export, Batch export, choose what to build, then tick the sets |
| Make a drawer divider | Pick a set, then New, Divider |
| Make drawers | New, Drawer system |
| Start a label for cards you own | New, **Labels from a collection...**, then **Suggest text**; see [Collections](/about/collections) |
| Use your own symbol | **Your symbols** under the project list; see [Sets and symbols](/about/forge-sets) |

## Saving designs and project files

**Save design** (Ctrl+S) keeps the open label, divider or drawer design inside the project, in the Saved labels panel. The project itself is stored when you save the project.

- Save design asks for a name the first time; afterwards it updates the saved design.
- Save design as keeps a copy under a new name and continues with the copy.
- Rename label renames the saved design. Delete saved label, or Delete in the Saved labels panel, removes it after asking.
- New label and opening another design ask before discarding changes that are not saved.

**Save project file** in Export downloads the project as a file. **Project or settings file** in Open opens such a file, also one saved by the earlier separate Forge program. Everything in the file goes into the open project; save the project to keep it.

Layouts, size presets, depth profiles, color sets, divider shapes, short set names and project templates are kept in the project they were made in.

A backup of the server includes your Forge projects and your own symbols. See [Storage and backups](/about/storage-and-backups).

## Principles

1. **Choose a set, get a label.** Every label is built automatically from the set and its layout rows.
2. **Everything scales to fit.** Symbols and text are sized to the space their row gives them, on any label size.
3. **One part per color.** Each part of a label (base, symbol, text) has a filament slot. Check the assignments and placement in the slicer before printing.
4. **Printable meshes.** Export checks the model for faults. Look at the result in the slicer too, because the check cannot find every fault.
