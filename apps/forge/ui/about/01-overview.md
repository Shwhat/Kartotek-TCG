# Overview

ManaWorks Forge is the self-hosted design and manufacturing workspace of [ManaWorks](https://github.com/Shwhat/ManaWorks). Design parametric card storage, create printable labels, dividers and drawer systems, and generate engineering drawings. Choose a set and ManaWorks Forge builds the label: a flat base with the set symbol and the set name and code raised or inlaid in their own filament colors, ready to export to Bambu Studio, OrcaSlicer or any other slicer.

| Area | What it holds |
|---|---|
| **Sets panel** | Every Magic set from Scryfall with its symbol, plus basic lands and watermarks |
| **Work area** | The label as a 2D layout and as a 3D preview |
| **Properties panel** | Size or divider shape, drawer dimensions, layout rows, symbol, text, depth and colors |
| **Saved labels panel** | The labels and dividers saved under your account |
| **Library** | The set symbols from mtg-vectors, the set list and mana symbols from Scryfall, the built-in fonts, and SVG symbols and fonts uploaded to the server |

The library feeds the Sets panel. Picking a set fills the open label with that set's symbol and text, the Properties panel adjusts it, the views show it, and Export turns it into a file for the printer. New drawer system creates adjustable trays and matching housings from clear interior measurements.

## Principles

1. **Choose a set, get a label.** Every label is built automatically from the set and its layout rows; nothing has to be drawn by hand.
2. **Everything scales to fit.** Symbols, text and mana symbols are sized to the space their row gives them, on any label size.
3. **One part per color.** Each part of a label (base, symbol, text) has a filament slot. Check the assignments and placement in the slicer before printing.
4. **Printable meshes.** Export checks indexed edges and winding. Inspect the result in the slicer; these checks do not detect every geometric defect.
5. **Up-to-date symbols.** The library refreshes from its sources with one button and keeps working if a refresh fails.
6. **Self-contained.** Fonts, scripts and styles are bundled with the program. The library is downloaded once and kept on the server.

## In this guide

| Page | Covers |
|---|---|
| [Engineering drawings](/about/engineering-drawings) | Paper pages, views, sections, dimensions and PDF/SVG/DXF/PNG drawing exports |
| [Capabilities](/about/capabilities) | What ManaWorks Forge can do today, and what is planned |
| [Getting started](/about/getting-started) | First sign-in and the first label |
| [Screen layout](/about/screen-layout) | Menus, the design tree, workspaces, panels, views and the status bar |
| [Sets and the symbol library](/about/sets-and-library) | Where symbols and sets come from, refreshing, the Sets panel |
| [Labels and elements](/about/labels-and-elements) | What a label is made of and every label field |
| [Layout rows and auto-fit](/about/layout) | Rows of set symbols, text, set codes and mana symbols, and how they are sized |
| [Sizes and depth](/about/sizes-and-depth) | Size presets, depth profiles and how parts are stacked |
| [Dividers](/about/dividers) | Divider shapes, patterns, top band content and both faces |
| [Colors and filament slots](/about/colors) | Filament slots, the color palette and saved color sets |
| [Fonts](/about/fonts) | The built-in fonts and how styles are chosen |
| [Export](/about/export) | Every export format and its options, and exporting many sets at once |
| [Keyboard shortcuts](/about/keyboard-shortcuts) | Every shortcut |
| [Accounts and storage](/about/accounts-and-storage) | Sign-in, what is saved where, backups |
| [Messages](/about/messages) | Every warning and error and what to do about it |
| [Glossary](/about/glossary) | Terms used in ManaWorks Forge |
| [Technical](/about/technical) | Architecture, installation, updates, settings and components |
| [Release notes](/about/release-notes) | What changed in each update |
