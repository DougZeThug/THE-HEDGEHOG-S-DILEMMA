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
view it is off. Its images take, on the GPU (full quality / low, which phones use): almost 30 / 11.5 MB,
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

## Slower, and room in it (24 December, evening)

**The brief** (the artist, having seen the joins mended): "They look much better but some of the
transitions for sort of abrupt, they could use more build up, room to breath, and ease out, the player
can really feel immersed into them". How it works now: `docs/entrances.md`, "The pace" and "Looking
round".

Every way in and back was recorded at 12 frames a second and the change from frame to frame measured
(mean of the three channels, in levels of 255 a second, the highest half second):

| | In, before | In, now | Back, before | Back, now |
|---|---|---|---|---|
| Woodland: the paint | 139 | 65 | 145 | 46 |
| Almost: the pieces; the lamp going, the strips | 128 | 53 | 154 | 51 |
| Things: the paper; the eraser | 72 | 35 | 77 | 43 |
| Bedroom: the sheet | 91 | 56 | 102 | 65 |
| Drive: the first streetlight | 135 | 75 | | 34 |
| Door: the dark | 60 | 38 | | 39 |

The picture's own opening (its size on the screen, by how much of itself a second): at most 0.37 for the woodland, Almost and Things, 0.45 for the other two,
starting and ending at nothing; back, 0.43, but Memory VII's, 0.5.

The cinematic director, the sound designer and the interaction designer reviewed the plan, then the
skeptic took it apart. What was abrupt, by their reading and the measurements:

| What they found | What was done |
|---|---|
| Nothing was ever still. The room finished turning as the picture began to open. | They stand in the finished room for 1.5 to 2.9 s first. |
| The fronts quickened: half of what is in view turned in half a second. | A metre a second over what is in view, quicker only behind them. |
| The opening took 1.2 to 1.6 s, and its corners went evenly in pixels, so the picture rushed at first. | 3 to 4.5 s, evenly in proportion, the body and the lens in one move. |
| The body was walked most of the way in while the room was still coming. | Less than a third of it. |
| On the way back the lens shut in 2.5 s and the room went at once. | 5.3 s, a breath, then the room, in 5 to 12 s. |
| The Drive: at the first streetlight the white room was gone in half a second. | The first leaves dusk, the second the dark and the car, the third the town. |
| Memory VII: the chair's shadow was up the wall in a second (seen in the recordings of the new times). | Two and a half, evenly. |
| A touch anywhere in the turned room ended the memory; many weren't looking at the picture when it would have taken them; let go, the view jumped up to 80 degrees in one frame. | A touch turns them. They may be taken in late. The view comes round in 0.9 s. |
| The room's hum dropped in 1.4 s and came back only when all was over. | 3 s, and back as the place begins to go. |

The cinematic director then looked at the finished motion: every way in builds; what was left was mostly on
the ways back. All of it was taken:

| Found in the finished motion | Now |
|---|---|
| Memory VII: 0.7 s of stillness before the shade went back over them. | 1.7 s. |
| The door: the room was already coming back while the light was still going. | The light goes, a second of dark, then the room. |
| Things: nothing to see for 4.8 s (the first two strokes are behind them), then a third of the page gone in 0.6 s. | About 3 s; the strokes in view a third slower. |
| The bedsheet left at its fastest just as its edge crossed the view. | Slowest there: over 4 s for what was 2.8. |
| The Drive: its first streetlight was the quickest arrival left. | 2.1 s for what was 1.5; still in silence. |
| The Drive opened 0.4 s before a cut in its film: two starts. | On the cut. |
| The town's lights went out all together. | One and then another, over 2 s. |
| The woods: white broke in on all sides at once as they left. | It comes into view at half as fast again as a walk, not at twice. |

QA then tried to break it (walking off at every long moment, a hidden tab, reduced motion, the captions and
announcements against the new times). It held, but for three small things, all mended:

| Found | Now |
|---|---|
| The Drive: "The passenger looks out of his window." was said only to those inside, a second before anyone could be. (Older than this round.) | Said to everyone. A test holds every such line to after its picture is open. |
| Reduced motion: most of the fade back went in the last 0.3 s. | It takes the whole of the way back, and the way in the whole of the opening. |
| Walking off from the Drive, the room stayed dim for seconds after it had gone. | The light comes back with the last of it. |

Decided against, and why:

- **Longer still** (the cinematic director's first times: the woodland's film at 17.5 s, held 4 s). The
  skeptic: past about three seconds with nothing happening people think it has stopped, and Things and
  Almost are quiet by nature. The times are between the two.
- **The same stretch for all eight.** Memory VII, the Drive and Cereal weren't abrupt by measure, and the
  first two begin on their films' own light. Their films and sounds didn't move.
- **A new lead-in sound for Things** (the flat's air through the wall). The skeptic: its silence before the
  film is seven seconds and was six and a half; silence is what that memory is about.
- **Letting their look go half-way home** on the way back. It makes a move of two halves.
- **Tuning every opening under one number.** A picture full of leaves changes more than a white page at
  the same speed; what the numbers are for is to find where something rushes.

Sound: the films' own mixes and every approved take are as they were. Almost's kitchen and the
woodland's evening were laid again, longer, from the takes the artist kept (`scripts/almost/sound.py`,
`scripts/woodland-stems.ts`); nothing was generated or bought. The woodland's insects are as loud under
the film as before, within 2 dB.

The memories are longer for it: the woodland 62 s (it was 47.5), Almost 60.5 (47.5), Things 72.5 (63),
the bedroom 37 (35), the door 26.5 (24). In October the artist had cut the woodland's return short
(decisions of the 48 s edit): the time after its film is longer again now, for the wood round them to go.

## Last audit (24 December, night)

**The brief** (the artist): "These look great, give them a final comprehensive audit for any remaining
issues". Nothing of the look or the pace was open, so nothing of either was changed.

Four reviewers read it apart from each other (the code; the graphics and their cost; the sound; accessibility and
interruptions), and everything below was then tried in a browser, before and after. Most of it
took an interruption, another shape of screen or a bad connection to see; what was in the pictures
themselves was small, and mostly at their edges.

| Found | Now |
|---|---|
| Walk away while the memory waits to take you in late, look back, and the view jumped to where you had stood (up to 1.6 m). | It sets out from where you are. |
| Reduced motion switched on inside a film: they were still carried back. | They are put back at once, behind the settings, and it fades. |
| Pause on the way back, and the rest of the memory was silent. | Its sound comes back as low as it had got, and goes on going. |
| The Drive: the road was faded out in two seconds as its film let go, the tail lamps still there. | It plays to its own end, under them. |
| The woodland on a later visit stood four seconds in silence before it went. | It goes when its evening does. |
| One of a room's images missing: the others were kept and never used. No film: the room turned round a still. | All of the place, or the room stays the room. |
| A room's images waited for its film. | They come side by side. |
| Turn the phone, and the film stayed a tall column, a third as fine as the screen. | Drawn again for the new shape. |
| The woodland's close-up had a dark strip at its left on many laptops' screens (4:3 to 16:9), and Memory VII one at its foot on an upright phone: the brushed edge of the picture, just inside the view. | The picture ends clear of the screen. |
| The Drive's two faces, when the first lights find them, had edges in steps. | Smooth. |
| Fine lines could show where grass stands before grass, and where the sheet meets the bed, on some graphics chips. | Their size is told, not guessed. |
| The door's threads of light were dots from across the room. | At least a pixel, and paler for it. |
| The pen's button stayed over a film; touching it there ended the memory. | Gone in a film; the menu's is faint. |
| Let go early, a memory was simply gone for someone who hears the room described. | "It goes back into the wall." |
| Things: for the last second, the page gone, a faint brown patch stood by the picture's left edge: the edge's colours were still being given to the wall, and where the drawn chair crosses it they were wrong. | They go with the page, and what is written is not taken for the wall's colour (all eight). |
| The woodland on a later visit: for a second and a half its picture was a grey smudge alone under the pencil. | It comes with the first dabs of paint. |
| Come back after an update, a visitor could have the old version's timing over the new one's recordings. | At the door they are given the new one. Someone already inside is left alone. |

**Slow devices.** The turned room is two to three plain frames' work, and nobody here has a phone to try it on. So
the room now notices: under 27 frames a second for a whole second, and it is drawn at three quarters of its
size, that memory and later ones (`docs/entrances.md`, "How"). The plain room never is.

**Measured again** (`tests/playtest/seams.mjs`, all thirty moments, desktop and phone): the picture's edge is as
hard to find as before the audit, to half a level of 255 at every one.

**Tried, and right as it was:** every memory three times over in one visit (nothing left behind); the
graphics lost and given back in three of them; the phone turned round five times in six of them; screens of 32:9 and 3:2; the
gentle setting; films, images and one image blocked, or late.

**Left alone:** in Things, the eraser's six strokes over the room make no sound (the film's own do). It may be
meant: silence is what that memory is about. The artist's to say.

## Not known yet

- **How it runs on a real phone.** Nothing here has a GPU. A slow one now draws the turned room coarser by
  itself; if the woodland or Things still stutter as they come, give back more of the pass's resolution.
- How it feels at full speed, with its sound: the artist's to judge. Above all how long they stand in each
  room before its picture opens, and the two sounds laid again.
