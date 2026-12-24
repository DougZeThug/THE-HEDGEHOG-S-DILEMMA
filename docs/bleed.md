# A memory in the room: how it bleeds out of its wall

**The brief** (the artist, December 2026): "can we polish/fix/expand the transitions as memories
(animations) come to life on the walls for full immersion as if the memory is literally bleeding into
the world".

Until then a memory stayed inside its picture. Its wall lit nothing, and the way in was a frame
opening over the screen: the ceiling and the corner were covered, not reached. Now what plays on a
wall is a light in the room, and it opens over the room's own surfaces. Nothing was added to look at.
The decisions, what reviewers found and the numbers: `docs/reviews/2026-12-bleed.md`.

Since then the room also turns into each memory's own place before its picture opens:
`docs/entrances.md`. What is below still lights the room and opens the picture.

## What a visitor sees

| When | What happens | Where |
|---|---|---|
| It plays on the wall | Its colours light the ceiling over it, the wall beside it, the floor and the chair, as they are in the picture just then, and soak a little way into the plaster next to it. | `src/world/living/Bleed.ts`, `memoryLight` in `src/world/surfaceLight.ts` |
| | The room's own light gives way to it. | `Lighting.giveWay` |
| The way in (films) | The picture comes out of its own edge and across the wall, round the corner, over the ceiling. Past its own edge there is no picture: the plaster there takes its colour, and keeps its corners, its grain and its writing. | `Immersion.ts`; `frontOf` in `Inside.ts` |
| The way out | The same, back. The room's own light returns as the memory's goes. | as above |

Under reduced motion the picture fades in and out as it did and nothing travels; the light still
comes and goes with it (and the Drive's dark fades where it is). Under the gentle intensity the
light is 0.6 of itself.

## How the light works

1. **The picture's colours.** Each frame the film's picture is averaged, on the GPU, into 4 × 2
   patches (`Bleed`; nothing is read back). They ease over 0.2 s, so a cut in a film is not a flash
   on the ceiling. A painted memory has one colour, its own light's.
2. **How much of it is there** (`presenceOf`). A film: as much of its picture as is on the wall, and
   all of it once it is its own light there (`Inside.light`). A painted memory: its light as far as
   it has found anything, less what a shadow in it stands in front of.
3. **The room's surfaces** add what each patch would send them, by its distance and the angle at both
   ends, in the shader that lights them already. No lights and no passes over the room were added.
4. **The room gives way.** Its lights go down by `give`. The look (exposure, contrast) does not, and
   a memory that dims the room itself (`roomDim`) isn't dimmed twice: the lower of the two holds.

## What each memory does (`spill` in `src/memory/defs.ts`)

`light`: how much reaches the room. `glow`: how much soaks into the plaster next to it. `give`: how
far the room's light gives way. `night`: how far it takes light instead.

| Memory | light | glow | give | night | |
|---|---|---|---|---|---|
| films, unless said otherwise (`FILMED`: the woodland's afternoon, Almost) | 1.8 | 0.4 | 0.5 | | The clearing's green and its sky on the ceiling; the lamp over the table turns the room amber. |
| painted, unless said otherwise (`PAINTED`: cereal, bedroom, the woodland's empty clearing) | 0.7 | 0.24 | 0.15 | | A little of the morning off the wall. |
| the Door | 1.1 | 0.08 | 0.15 | | The gap lights the wall beside it and the floor, not the plaster round the drawn door. When someone stops outside, the room goes darker with the gap. |
| Things I Should Have Said | 0.7 | 0.4 | 0.15 | | White paper on a white wall. |
| Memory VII, the shadows | 0 | 0.4 | 0 | | Its lamp is the room's own key light, which lights the room already. |
| The Drive Home | 0.5 | 0 | 0.5 | 0.38 | A night: it takes light from the wall round it. Its streetlights go over the ceiling and the floor as they go over the wall. |

## The opening (`Immersion.ts`, `frontOf`)

The pass finds, for every pixel, the place in the room it shows (the room is a box: one ray against
it), and how far that place is through the room from the picture's edge. The front is a distance in
metres, and over a metre deep: a light's edge, with no outline. (The plaster's unevenness is in it on
the picture's own wall only. As rough as it was wide, it was smoke on the ceiling.) It is up to the
picture's edge as the picture becomes its own light, on the ceiling and the side wall before it fills
the view, and over all of the room at the end.

- **Inside the picture's own edge**: the film. Its edge is what it was: Almost's torn wool, the
  woodland's, the shadows' soft one (`edge` in the manifest), whose corners are round until it is all
  there is.
- **The room grows with it** (since 2026-12-24): the lens carries the wall and all round it with the
  picture as it opens, so nothing slides past its edge (`lensTo`; `docs/entrances.md`, "Where the
  picture meets the room").
- **Past it**: the room, stained. The rendered plaster is multiplied by the picture's nearest colour,
  heavily blurred, the colours running together further out. The stain comes up as its front goes out,
  and has thinned away before it is back at the picture. Continuing the picture past its edge was tried first and dropped: mirrored it read
  as smoke or a reflection, smeared it left streaks.

## Authoring

- A new memory needs nothing: it gets `FILMED` or `PAINTED`. Say `spill` only where that is wrong.
- It costs nothing when no memory is in the room, and no shader compiles after entry: `Bleed.warm`
  draws once behind the black.
- `tests/bleed.test.ts` holds what must stay true: no light before or after any memory, the shadow at
  the door dims it, only a night takes light, the front never goes back on the way in.
- To look: `MEMORY=<id> node tests/playtest/memories.mjs` (docs/memories.md, "Checks").
