# Review: a different room for each memory (December 2026)

**The brief** (the artist, 2026-12-23): "is each memories entry unique for example woods seeping out
of the wall for the woodlands scene, as if the whole room has become woods, i want them to be highly
distinct and a visual treat".

**The answer to the question:** no, not as it was. All eight came the same way (a picture lighting its
wall, then opening over it: `docs/bleed.md`), tuned for each. What was built instead, and how:
`docs/entrances.md`.

**Read as:** the whole room, not the wall; eight different places, not one effect in eight colours;
and something to look at. The rule against decoration (2026-12-22) is about the room when nothing
plays in it, and it holds there: before and after a memory not a thing in the room is different.

**What must not change:** every film, painting, sound and line; the chair's shadow in Memory VII; the
Drive's streetlights; Almost's torn edge.

## What the reviewers said of the proposal, and the decisions

`creative-director`, `cinematic-director` and `technical-artist` reviewed the first proposal and a
prototype of the woodland; then the `skeptic` their conclusions.

| Question | Positions | Decision |
|---|---|---|
| Attention | The skeptic (P0): the memory left when they looked away from its picture, so nobody could look round a room made to be looked at. | **Once the room has turned, looking anywhere in it is watching.** Only walking off, their back to it, lets it go. |
| When | Cinematic director (P0): the room was half turned when the picture covered it. | **All of it is there before the picture opens, and still there when they come back out**, for all eight (tested). The woodland's picture opens 0.7 to 0.8 s later than it did; its film and sound start when they did. |
| What is drawn, and where | The skeptic: patterns worked out in a shader look worked out in a shader, whatever they are of. | **The shader decides when, never what.** Each room is images made with the tools that made that memory's picture. |
| Cereal | First: rings of milk over the floor. Creative director: nobody remembers milk; they remember the kitchen. | **The kitchen, coloured in**, as its drawing is. |
| The Drive | First: a road under the feet. Cinematic director: they sat still, in a car. | **The inside of the car.** The floor doesn't move. |
| Memory VII | First: shadows of the two that glide in. Then: their shadows' own shadows. The skeptic: the film already has the two of them, cut off by its frame. | **The rest of those two, and nothing else.** No new shadows; they never move. |
| The Door | First: feet under the door. Creative director: "someone stops outside" is all anyone ever knew. | **No figure.** The light dims. |
| Almost | First: a room of felt, stitched. The skeptic: the film isn't set in felt; it was photographed on a built set, and that is what is under it. | **The set, five times its size**, and it holds dead still. |
| Things | First: the second chair turns to face them. Creative director: that is an answer, and nobody gave one. | **A fainter outline beside the chair**, not quite turned the same way. It doesn't move. |
| The writing | All: it is theirs, or the room's; a memory doesn't take it. | **It stays over everything**, pale where its wall is dark. |

## What changed while it was built

- **A front of white, or of paint, read as smoke** (as it had in October). The page comes to all of the
  plaster nearly at once, and what travels is the line.
- **Hatching came out as white scratches.** A small image keeps its colours at half its size, so one
  channel's strokes showed up in the next. It is one grey image now, turned over for its second pass.
- **The picture's edge.** Over a changed room each picture showed as a rectangle. Each now ends as its
  room does: the wool's edge is torn, the drawing is on the same paper, the woods grow over the
  painting's edge, the film in the car is dark where the car is.
- **Repeats.** The woodland's trees and flowers came round again too soon to pass for woods: quilted
  from smaller pieces at two sizes, with a cost for using a piece twice.

## What the reviewers said of the finished rooms, and what was done

`creative-director` and `cinematic-director`, on frames of all eight coming, full and going, on a
desktop and a phone. Both: eight different places, none to be taken for another; at their best held
still, weaker as they came and went.

| Room | What they saw | What was done |
|---|---|---|
| Almost | Black shards round a hole, like something blown apart; it went in a staircase. | Torn pieces, laid in the white room's own light; the lamp comes on when the set is up. Each strip is let go at its own moment; the window and the fridge are taken whole. |
| Woodland | The paint came in chips. The pencil was trunks only. | Softer dabs, thin before they are full; leafy sprigs over the walls and ceiling, as in the artist's drawing. |
| The Drive | On a phone, not enough of a car: a dark wall. | The dash and the roof's ribs come up to the picture, so an upright screen has both. The streetlights' bands join across the wall, the ceiling and the floor. |
| Bedroom | The sheet left in scraps. | One cloth, one hem. |
| Things | A glow round the picture; the chair's second outline read as a blur. | No glow on paper; the outline stands clear of the chair. The eraser's edge is cleaner. |
| Memory VII | On a phone the two were off both sides of the screen. | Half a metre nearer each other on an upright screen. |
| Cereal | The wall's colouring ran under the box and the curtain. | It stops short of each, as a child's does, and goes round the words. |

## What testing found, and what was done

`qa-accessibility`, on the finished build: interruptions, ways out, reduced motion, the gentle setting,
contrast, flashing, loading.

| Severity | Found | Done |
|---|---|---|
| P1 | Under the gentle setting the writing vanished in the dark rooms (0 to 22% of strokes kept 1.4:1); in Memory VII it did at full strength too (28%). | The ink is chosen for the wall as it ends up, dark or pale and never between. Now 80 to 100% in every room, at both settings; most over 95%. |
| P1 | Behind the visitor the wall never finished: a strip of bare plaster in Almost and the woodland, the ruled line short in Things. | The two ways round meet where they are as long as each other. Images run on over that wall and are cut in a corner. |
| P1 | Someone who walked off as a memory began, from across the room, was held in it to its end (Drive: 44 s). | Judged from where they last had the picture in view: let go in 6.4 to 6.6 s, as it was before. |
| P1 | With motion reduced, the kitchen's pane of sun still slid down its wall, and the strokes at the laugh spread. | It stays where it is; they fade. |
| P1 | An image that never came held a memory up for good. | 8 s, as the film has; then it plays in the plain room (measured: 8.7 s). |
| P2 | The gentle setting, chosen while a memory played, did nothing until the next. | It does at once. |
| P2 | A spoken caption over a dark room was at 1.1 to 1.6:1. | It has the pale backing a vignette's has. |
| P2 | After the graphics were lost the woodland's film was black until its next frame (older than this). | The frame is sent again. |

Sound already: the room always came back as it was; no memory flashes more than three times a second
over more than 3% of the view.

## Measured

On this machine's software renderer (no GPU here), so only the comparison means anything:

| | Before | After |
|---|---|---|
| Ready to go in (middle of five loads) | 7.5 s | 8.8 s: eight more programs, compiled behind the black |
| A frame at 780 × 480, room turned: the door | 134 ms | 160 ms |
| Almost | 110 ms | 237 ms |
| Woodland | 164 ms | 325 ms |
| The Drive | 126 ms | 213 ms |
| Things | 183 ms | 374 ms |
| Programs compiled while someone is in the room | 0 | 0 |

It is one pass over the screen, and only while a memory turns the room; once the picture covers the
view it is off. Its images take, on the GPU (full quality / low, which phones use): almost 15 / 6 MB,
bedroom 3 / 1, cereal 25 / 10, door none, drive 12 / 4, Memory VII 1 / 0.4, Things 7 / 2.5, woodland
59 / 23. The woodland on a phone is over the 12 MB the technical artist asked for, and is let go when
the memory ends.

## Nothing at the picture's edge (24 December)

**The brief** (the artist, having seen all eight): "almost perfect, just make sure everything lines up
exactly including colors so transitions are seamless". Every film's edge was photographed as it comes,
opens and comes back, enlarged, and measured (`tests/playtest/seams.mjs`). How it works now:
`docs/entrances.md`, "Where the picture meets the room".

| What was off | Why | What was done |
|---|---|---|
| All five films: as the picture opened, the room's lines slid past its own. | It grew over a room that stood still. | The lens carries both. |
| All five: the picture on the wall was paler than the same picture once open, and changed as it did. | It was lit as plaster until then. | The film in its own colours, in its place, as soon as the room has turned. |
| Almost: a different kitchen began at the edge; the lamp came on outside it and then inside. | The wall was made of parts. | The film's set photographed again by its own camera with a wider gate (offline, in Blender); one lamp over both. |
| Woodland: a rectangle of finer paint in the trees; grey smudges before the colour. | The painting can't be carried on exactly; the wall's own wash was under the dabs. | It takes the picture's colours at the edge; the room's grass and leaves stand over it; the wash goes first. |
| Things: the ruled lines were darker, rougher and 2 mm higher outside than in. | Two pencils. | As light and as even beside the film as in it, and heavier as they go on. |
| Memory VII: a faint rectangle in the dusk; her shadow stopped 10 cm above the floor; the chair's shadow lay on the floor up to a wall it had gone from. | The wall's own patch of the film; the film ends there; only the wall was the film's. | No patch. What crosses the edge goes on to the floor, softer as it goes. The chair's shadow leaves both at once, and comes back to both. |
| The Drive: the film lay over the windscreen's drawn edge. | | It is behind it. |
| Cereal: the drawn table ended in the air. | | The room's table comes out of its lines and its strokes. |
| Bedroom: folds on the wall, none on the bed; a dashed hairline where they met. | | They come down over it. |
| All five: a hairline round the film, one pixel wide. | A pixel the edge went through showed some of what is behind the film. | Such a pixel is all of what is beside it. |
| The gentle setting: the film's own edge showed as it opened. | It opened at full strength out of a room at 0.6. | They come up together. |

Then the result was recorded, in and back, and the cinematic director went through it frame by frame,
stills and neighbours. When that was mended it was recorded and gone through once more. What the two
found, all acted on:

| What they saw | Why | What was done |
|---|---|---|
| **One frame's jump in all five films, four fifths of the way into the opening and again on the way back.** | The lens took hold of the room only once the picture was drawn over it. | It carries the room for the whole of the opening. A test walks the curve, frame by frame. |
| Almost: the table was cut off along the wall's foot, and the floor's boards ran across the film's. | The photograph ended there. | The set photographed further down, to the table's near edge and its legs. The boards run on from the film's, one from each; the lamplight goes on over them and round the corner. |
| Almost: a bright speck where the table's side crosses the edge. | The two are half a centimetre apart there, and the edge took it for a colour. | What the edge may correct is limited where both sides are one photograph (`most`). |
| Memory VII: a faint line down the film's side, in the big soft shadow. | The colours were read 12 mm each side of the edge, and the shadow changes over that. | They are carried on to the edge itself. |
| Memory VII: the film's light stopped dead at the floor; on the way back the film was blue and dim, and the room beside it still warm. | The room had one dusk for all of it. | The light goes a little way out, and round the corner, and the room by the picture is as light as the film is at that moment, and of its colour. |
| Things: far along the wall the paper had a pattern in it, on the way back. | The clear part of the film's paper, folded back and forth. | Folded twice, one aslant of the other. |
| The Drive: a soft box round the faces before the third light. | | Only the faces. |
| Woodland: specks on the wall seen aslant, a trunk cut in two in the corner. | The painting's depth, too strong there. | Weaker on the side walls, none in the corners. |
| Cereal: a pale patch on the drawn table. Bedroom: the hem's jagged line. | | The strokes go lightly over the table. The hem is antialiased, the sheet runs out to the walls. |

The step at the picture's edge, in levels of 255: the colour just inside against the colour just
outside, less what the picture was changing by there anyway (in brackets: what it does change by over
the same distance beside it, which is what hides a step or doesn't). Measured on the screen, all round
the edge, as each comes, opens and goes back:

| | Desktop | Phone |
|---|---|---|
| Things | 0.4 to 1.6 (0.7 to 3.9) | 0.3 to 0.4 (0.8 to 1.3) |
| Almost | 1.7 to 2.7 (2.5 to 3.2) | 1.4 to 6.0 (1.7 to 7.9) |
| Memory VII | 0.3 to 2.1 (0.8 to 2.3) | 0.7 to 2.0 (1.0 to 5.3) |
| The Drive | 1.0 to 1.4; 5.0 at the end, the windscreen's drawn edge | 2.1 to 4.7, the same edge |
| Woodland | 5.4 to 9.4 (6.8 to 11.6): leaves and grass, no more than beside it | 6.9 to 11.1 (7.1 to 9.9) |

A line one pixel wide along the edge is about 1, which is the films' own grain, but for lines that are
meant to be there (the skirting's under Memory VII, the table's and the windscreen's edges) and the
woodland's grass.

## Not known yet

- **How it runs on a real phone.** Nothing here has a GPU. If the woodland or Things stutter as they
  come, the first thing to give back is the pass's resolution.
- How it feels at full speed, with its sound: the artist's to judge.
