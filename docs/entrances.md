# Eight ways in: what the room becomes for each memory

**The brief** (the artist, 2026-12-23): "is each memories entry unique for example woods seeping out
of the wall for the woodlands scene, as if the whole room has become woods, i want them to be highly
distinct and a visual treat".

For as long as a memory is in the room, the room turns into it, each in its own way and its own
material: the four walls, the ceiling, the floor, the chair. The artist's own picture of it is
`references/woodland/03-wall-concept.webp`. When no memory plays the room is as it was, with nothing
added (the artist's rule of 2026-12-22).

What reviewers said of it, what was decided and why, and the measurements:
`docs/reviews/2026-12-entrances.md`.

## The eight

One verb each, so no two can be taken for each other even with the picture covered.

| Memory | The room | How it comes | What moves | How it goes |
|---|---|---|---|---|
| **Woodland** | **grows into woods.** Its trees go on past the picture round all four walls, its boughs over the ceiling, its grass and yellow flowers stand in rows from the foot of the wall. | Leafy sprigs in pencil, as in the artist's own drawing of it, then paint out from the picture, dab by dab. | One light through the leaves; the nearest grass. | At dusk, with nobody in it: the colour drains, the pencil is alone a moment, then plaster. |
| **Almost** | **is the film's set**, five times the size it was built. Its wall is a wider photograph of that set by the film's own camera: the rest of the window, the fridge, the table down to its near edge and its legs, the lamp's flex; the room's boards run on from the film's, one from each; its striped paper goes on round the other walls to the raw edge it was cut to, with the dark of the workshop over it. | Put there by hand in the room's own light, a torn piece at a time, on twos, each first as bare wool. Then that light goes down and the lamp's comes on. | Nothing. A set holds still. | The room's light comes back; the paper slides down strip by strip, the farthest first; the boards are drawn out. |
| **Things I Should Have Said** | **is the page.** White paper; the film's ruled line goes on round all four walls, then the corners, the skirting, the ceiling; hatching where the room had its shade; the chair in charcoal, with a fainter one beside it not quite turned the same way. | One long line at a time. | Only the lines, as they are drawn. | Six strokes of an eraser, the farthest first. Every written word stays. |
| **Memory VII** | **has two people in it.** The film has them at its edges, near and out of focus, cut off by its frame; here is the rest of them, down the wall and out over the floor, as large as anyone. | They thicken where they are, as dusk does. | Not them. | They thin away; the chair's shadow goes home last. |
| **The Drive Home** | **is the inside of the car**: its windows round the corners, the roof on its ribs, the dash under the picture, the town's orange lights going by. | A third with each of the three streetlights, behind its light. | Only what is outside. | The lights thin out one by one; the tail lamps are last. |
| **Cereal** | **is coloured in**, out of the drawing, in its own pencils: the red box as tall as a cupboard, the curtain, the table, the floor, a pane of late sun. | Lines first, then colours as a child takes them up. | The sun slides down. At the laugh the colouring goes over its lines. | The colours lift off, the lines last. One corner was never coloured in. |
| **Bedroom** | **is under the sheet**, the morning coming through the linen. | Drawn up over the walls and overhead in long folds. | One billow, when the curtain is heard to lift. | Pulled smooth, and drawn off in one piece, from the picture back over their head. |
| **The Door** | **is dark, and a door is open a little**: the drawn gap at a door's real size, its light over the floor, round the chair and up the far wall. | The light comes out of the drawn gap as the room darkens. | When they stop outside, all of the light dims, and stays dim. | The light goes first. |

**Again** (a revisit) has its own: the woods at dusk and nobody in them; the kitchen paler and less of
it coloured; the sheet at sunset; the door with someone passing.

**The writing stays** in all of them, over whatever its wall has become: as dark as it was, or pale
where the wall is dark, never between the two. **Reduced motion:** it is all there at once and only fades; nothing in it travels. **Gentle:**
0.6 of it; when a film opens, picture and room come up to their full strength together.

## When

On its own clock (`turn.in`, `turn.out`, `turn.beat` in each memory's timeline, `src/memory/defs.ts`),
not the picture's: the visitor is carried toward the wall while the room turns, so it is all there
before the picture opens over it, and still there when they come back out (`tests/turn.test.ts`).

| (memory s) | begins | full | picture covers the view | going |
|---|---|---|---|---|
| Woodland | 2.0 pencil, 5.8 paint | 7.9 | 10.6 to 38.5 | 43.0 to 45.8 |
| Almost | 2.0 | 6.6 | 9.8 to 37.5 | 42.5 to 45.5 |
| Things | 1.5 | 7.5 | 11 to 53 | 58 to 61 |
| Memory VII | 3.0 | 7.0 | 11.7 to 30.5 | 32.5 to 38 |
| Drive | 2.4 | 9.0 | 13.6 to 44 | 48.5 to 53 |
| Cereal | 3.0 | 7.0 | never | 22 to 28 |
| Bedroom | 3.0 | 7.0 | never | 27 to 31.5 |
| Door | 1.5 | 4.5 | never | 18 to 22 |

**Looking round.** Once the room has turned the memory is all round them, so looking anywhere in it is
watching it: only walking off, their back to the picture and a metre farther from it than when they
last had it in view, lets it go (`src/world/living/watching.ts`).
Someone looking elsewhere when the picture would take them in isn't taken: it plays on its wall, in
the room it has made.

## Where the picture meets the room

**The brief** (the artist, 2026-12-24): "make sure everything lines up exactly including colors so
transitions are seamless". Once a room has turned, nobody should be able to find the picture's edge.

- **The room moves with the picture.** The picture used to grow over a room that stood still. Now, as
  it opens, the lens carries both (`lensTo` in `Immersion.ts`): each corner of the picture's place on
  the wall lands where the picture's own corner does, so a line that crosses the edge stays one line
  all the way in and all the way back. It carries the room from the first frame of the opening, before
  the picture itself is drawn over it (that comes late, and mixed): `tests/inside.test.ts` walks the
  curve frame by frame, in and out, and fails at a jump.
- **One picture, in its own colours.** On a wall a picture is lit as the plaster is. Once the room has
  turned, `RoomTurn` draws the film itself in its place, as it is on the screen inside it (`shown` in a
  turn's program), and the opening only changes its size. Where that left a second, paler copy on the
  plaster under it, the copy's colour goes first (`bare`; its pencil stays).
- **The room takes the picture's colour at its edge.** Each frame, a strip one pixel high goes round
  the edge: the picture's colour just inside over the room's just outside. The room beside it is
  multiplied by that, less and less over 1.5 m, and spread as wide as it is far (`joined`; `grain` is how
  fine it is at the edge itself). With this the lamp in the kitchen, the dusk and the film's own
  changes of light go over the edge by themselves.
- **What crosses the edge is the same thing on both sides**, in the images: the kitchen is one
  photograph, and goes on over the floor as the eye would see it if the wall went on down (`down` in
  `turn/almost.ts`), so that no line bends where they meet; the ruled lines leave the film at its height and weight, the table's lines and strokes
  come out of the drawing, the sheet's folds go on over the bed, the two of Memory VII go on down the
  wall.
- **Where a painting can't be carried on exactly, the room's own things stand in front of it**: grass
  and leaves in the woodland, the windscreen's edge in the car.
- Writing that the picture's edge would cut sinks into the wall as it nears it.

**To measure it:** `tests/playtest/seams.mjs` walks each film's edge on the screen, as it comes and as
it goes, and says how far the colours on its two sides are apart (`edge`), and how much of that
is a step and not the picture's own slope (`step`). A plain edge is under 3 levels of 255. Two are more on purpose: the woodland (leaves and grass over it; look at what is `beside` it) and
the windscreen's drawn line on an upright phone.

## How

- `src/world/living/RoomTurn.ts` is one full-screen pass, after the room is tone-mapped and before
  `Immersion`, so the picture opens over the room as it has become. It runs only while a memory is
  turning the room.
- `src/world/living/turn/head.ts` works out, for each pixel, where in the room it is, how far that is
  over the surfaces from the picture's edge, and whether it is plaster, ink or the chair (the target's
  alpha says which: the surfaces' materials write it). Everything is measured from the picture: along
  its wall, up from the floor, out into the room.
- The far wall is reached from both sides, and they meet where the two ways round are as long as each
  other. An image laid along the walls runs on past the right corner instead (`round_`), so that it is
  cut only in a corner and nobody turning round sees a join.
- A pixel is all film (`s.d` under 0) or all of what is beside it. One the edge goes through is given to
  the room, at `s.d` 0: shared between the two, what is behind the film showed as a hairline all round.
- If a memory's images can't be had in 8 s, the room stays the room and the memory plays without it.
- Each memory adds its own two functions, `turned` and `turnedChair` (`turn/<memory>.ts`), and its own
  images. All eight programs are compiled behind the black at the start.
- **The images are made with what made the memory's picture**, offline, with nothing bought or
  generated by a service: the shader decides when a thing is there, never what it is.

| Images (`public/memories/<memory>/room/`) | Made by | From |
|---|---|---|
| Woodland: day, dusk, trunks, boughs, grass | `python3 scripts/rooms/woods.py` | the film's own painting, quilted |
| Woodland: the pencil's sprigs | `python3 scripts/rooms/sprigs.py` | after `references/woodland/03-wall-concept.webp` |
| Cereal: walls and floor, first and later | `CHROMIUM_PATH=… node scripts/rooms/bake.mjs cereal` | its picture's pencil (`scripts/paint/brush.ts`) |
| Bedroom: linen | `python3 scripts/rooms/linen.py` | worked out |
| Drive: the car, the town's lights | `python3 scripts/rooms/car.py` | the film's colours, line and lights |
| Almost: the wall by the lamp and by day, paper, boards | `scripts/rooms/plate.py` in Blender (`--below` renders only the lowest band), then `python3 scripts/rooms/set.py --plate …` | the film's own set and camera (`scripts/almost/`), with a wider gate |
| Things: hatching, ruled lines | `python3 scripts/rooms/page.py` | worked out |
| Memory VII: the two | `python3 scripts/rooms/two.py` | the film's own two (`scripts/memory-vii/render.py`) |

**To change one:** its times are keys in `defs.ts`; how it looks is its own file in `turn/`; what is
painted is its script. Each script takes `--sheet` to look at what it makes. To see it in the room, hold
a memory at a moment (`docs/memories.md`), from the front, from the side, looking up, and on a phone
held upright, which shows the ceiling.
