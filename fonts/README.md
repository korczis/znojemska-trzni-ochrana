# Fonts

`DejaVuSans.ttf` and `DejaVuSans-Bold.ttf` are DejaVu Sans 2.37 (from the `dejavu-fonts-ttf`
package), under the Bitstream Vera / DejaVu licence in `LICENSE-DejaVu`. `scripts/illustrate.mjs`
hands them to resvg with system fonts switched off, so the social cards (`static/og/*.png`)
render the same text on every machine, CI included.
