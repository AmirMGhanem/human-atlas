# Inner ear surface (bony labyrinth)

`labyrinth.bin` is a reduced copy of one surface model from this data set. It is the input for the ear room
(`scripts/rooms/ear.mjs`).

- **Title:** Human Bony Labyrinth: Co-Registered CT and micro-CT Images, Surface Models and Anatomical Landmarks (v1.0, 2019)
- **Authors:** Wilhelm Wimmer, Lukas Anschuetz, Stefan Weder, Franca Wagner, Hervé Delingette, Marco Caversaccio
- **Source:** https://zenodo.org/records/3355272 (doi:10.5281/zenodo.3355272), specimen F02, `uCT/F02_uCT_SURF.ply` and `F02_DESC.json`
- **Licence:** Creative Commons Attribution 4.0 International (CC BY 4.0), https://creativecommons.org/licenses/by/4.0/

## What was changed

In this file: the micro-CT surface was smoothed (Taubin; a little more on the semicircular canals), simplified from 204,342
to 27,586 triangles, and stored in a compact format. The position, size and side (a left ear) are those of the original.

In the app: mirrored to a right ear, turned upright, drawn 1.5 times life size, split into cochlea, vestibule and
semicircular canals, and coloured. The authors do not endorse the app.

## Format

Little endian: `uint32` header length; JSON header (`vertices`, `triangles`, `center`, `scale`, `landmarks` in mm, `side`);
`uint16` × 3 per triangle (indices); `int16` × 3 per vertex (position = value × scale + center, in mm); `int8` × 3 per vertex
(normal × 127).
