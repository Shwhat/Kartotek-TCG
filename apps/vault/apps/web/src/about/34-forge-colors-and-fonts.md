# Colors and fonts

Every part of a label is assigned a filament slot. The colors show the parts in the views and are written into the 3MF exports. Slicers differ in how they import colors and slots; check each part's filament assignment before printing.

## Default palette

| Slot | Name | Color |
|---|---|---|
| 1 | Black | `#161616` |
| 2 | White | `#FFFFFF` |
| 3 | Red | `#C12E1F` |
| 4 | Blue | `#0078BF` |
| 5 | Yellow | `#F4EE2A` |
| 6 | Purple | `#443089` |
| 7 | Green | `#057748` |
| 8 | Grey | `#A6A9AA` |
| 9 | Slot 9 | `#B00EDD` |
| 10 | Slot 10 | `#888888` |
| 11 | Slot 11 | `#888888` |
| 12 | Slot 12 | `#888888` |

Projects saved with the earlier palette of 8 slots keep it.

New labels and dividers use slot 1 for the base, slot 7 for the symbol, slot 2 for the text, and slot 3 for the fill of a two-tone symbol.

## Filament colors dialog

Filament colors in the Colors group of the Properties panel opens the palette:

- Change a slot's color with its color box and its name in the text field.
- Add slot adds a slot (up to 16); the cross removes a slot (at least one stays).
- Default colors restores the palette above.
- Type a name and select Save set to keep the palette as a color set in the project. Load a saved set replaces the palette with a saved one.
- OK applies the palette. The palette is kept with the project.

Labels store slot numbers, not colors, so changing the palette recolors every label in the project. If a label uses a slot the palette no longer has, the first slot's color is shown.

## Automatic colors

A two-tone symbol whose outline and fill would share a slot takes, for the fill another slot.

## Fonts

Forge has 33 font families built in. They are free to use under the SIL Open Font License and are part of Kartotek, so they work without the internet. Options, Fonts and notices lists them with their styles.

| Group | Fonts |
|---|---|
| Casual | Comic Neue, Comic Relief, Patrick Hand, Short Stack, Gochi Hand, Kalam |
| Sans | Roboto, Open Sans, Lato, Montserrat, Poppins, Nunito, Inter, Source Sans 3, Work Sans, Rubik |
| Condensed and display | Oswald, Bebas Neue, Anton, Barlow Condensed, Archivo Black |
| Fantasy and serif | Cinzel, Cinzel Decorative, MedievalSharp, Uncial Antiqua, IM Fell English, Cormorant Garamond, Merriweather, Spectral |
| Rounded and technical | Fredoka, Varela Round, Quicksand, Roboto Mono |

The default is Comic Neue Bold.

### Styles

Each family has a regular style and, where the family offers them, bold, italic and bold italic. Forge uses the style that matches Bold and Italic in the Properties panel. When a family has no bold, the regular letters are thickened slightly; when it has no italic, the letters are slanted.

### Characters

The fonts cover the Latin alphabet with accents, digits and common punctuation. Other characters print as an empty box.
