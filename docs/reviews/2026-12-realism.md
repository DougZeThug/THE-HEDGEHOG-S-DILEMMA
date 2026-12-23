# Review: the room's physical realism, from twenty fixed viewpoints (December 2026)

**The brief** (the artist): refine indirect lighting, the shadows under the chair, wood grain and imperfections, wall texture, atmospheric depth, how handwriting sits on the wall, gradual changes in answer to the visitor, and spatial sound in step with the image. Render the room from 20 fixed viewpoints, judge each, improve, and compare again. **No decorative objects, no unnecessary effects.**

**What must not change:** the artist's look (`docs/reviews/2026-10-illustrated.md`): the wall you read is the brightest wall, the pool holds the chair, cream light and not cream plaster, crisp junction lines, few soft stains, "less beat up". The chair-alone image of the opening and the dims. Every line's legibility.

**The harness:** `tests/playtest/viewpoints.mjs` (the App's own frame with the clock stopped, so the same build gives the same pixels) and `viewpoints.py` (sheets, luma at named places, ink contrast).

## What the twenty frames show (before)

| View | What gives it away |
|---|---|
| 01 reference, 02 standing | The ceiling is blue-grey over a cream room: nothing in the room could light it that colour. The chair's shadow is one flat grey slab with the same blur everywhere. |
| 03, 04 corners | Walls fall off evenly into the corners, as painted; the bright pool on the floor lights nothing near it. |
| 05 east, 06 west, 07 south | The skirting is one flat brown strip with no light on it. The chair's post caps read as orange plastic. |
| 08 skylight | A second hot spot on the ceiling north of the opening: the stand-in lamp a metre under the glass shows itself. |
| 09, 13, 15 chair, seat, rail | **A defect:** hairline cracks round the seat where the bright floor shows through. The posts' grain breaks at a hard step half-way up; every leg has the same grain; the caps are separate blocks with a dark groove. |
| 10, 14, 20 low views | The feet touch nothing: the floor is as bright at the leg as a metre away. No stretcher or leg casts a shadow. The floor is a blurred photograph up close. |
| 12 from above | The seat's shadow edge is as sharp as a stretcher's would be; real light from a 0.9 m skylight spreads with height. |
| 16, 18 reading distance | The plaster is a smooth blur, and the pen is a flat vector shape laid over it: no tooth, no relief, no variation in the ink. |
| 17 along the wall | Raking light shows no relief at all; the writing stands 6 mm off the wall. |
| 19 corner | The corner line is ruled, the same all the way up. |

## Proposal

1. **Bounced light, solved.** A radiosity solution of the empty box (six surfaces, coarse patches, exact form factors, a few bounces), computed once at load for a unit of each source (panel, key, skylight glow), four numbers per texel in one small texture. The shader weights them by the lights' present levels and colours: one fetch, no new lights. It replaces the constant hemisphere light, the ceiling's painted self-light and most of the skylight's stand-in lamp. The chair takes it as six directions at its own place, so the lit floor lights its underside. It scales with the room's light, so the chair-alone image and the dims stay dark. Levels are set to keep the look's measured values at the reference view.
2. **The chair's shade on the floor, from the chair itself.** The chair's bars and seat, drawn flattened onto the floor from many points across the skylight into one small map (one instanced draw, only when the light or the chair moves): key, panel and bounce occlusion in three channels. Sharp at the feet, wide at the seat. It replaces the two painted contact planes and, on the floor, the uniform blur. The existing shadow map stays for the chair on itself and for Memory VII's shadow on the wall.
3. **The chair.** Seat without cracks; posts in one piece with worn, slightly domed end grain; each part cut from its own piece of the log, with no visible repeat; wear and joint dirt that sit where they belong (the bars have no vertices along them today, so the authored joint darkening never appears); occlusion in the joints; a drier, less orange wood.
4. **Plaster and concrete close to.** One small tiling relief (trowel drag, pores, sand) over the baked surfaces, fading out with distance so the room at a distance keeps its calm.
5. **Writing in the plaster.** The writing takes the wall's own relief at its place, in the same shading; graphite and wax catch on the high grains and skip the pores; pen and marker settle into them, uneven in density; the mean strength is kept, so nothing is harder to read. Set 1 mm off the wall rather than 6.
6. **Air.** The light scattered toward the eye by the room's air, in closed form from the skylight: about 1–2% of white across the room, strongest looking past the light. No beams, no dust, no fog colour.
7. **Slow answers to the visitor**, through those same physical quantities and nothing new: the light's source narrows as closeness becomes exposure (the chair's shadow hardens; the README has always said the light "hardens") and widens with warmth; the air thickens a little in solitude and clears with warmth, over about 20 s.
8. **Sound and image.** The hum comes from (0, −0.2), 0.75 m from the skylight that makes it: moved there, and it sinks and returns with the fixture's own light. The reverb grows in 0.7 s while the walls it belongs to recede over 6: tied to the walls. The pencil is heard at the middle of a line: it moves with the hand along it.

## What the reviewers said, and the decisions

`technical-artist`, `cinematic-director` and `sound-designer` reviewed the proposal with measurements; the `skeptic` challenged them.

| Question | Positions | Decision |
|---|---|---|
| Why the chair is orange | Technical artist: not the wood. The tone mapper's toe takes the same amount off every channel, so any dark colour turns orange (front leg R/B 5.6; 1.9 without it). | **Take the toe off the luminance**, keeping the shoulder. Then judge the wood. |
| Bounce from the key | Cinematic director: in the chair-alone image and the dims the key is what is lit; its bounce would light the room it is meant to stand apart from. The second recoil dips the key and must leave the room alone. | **Weighted by how much of the room is lit, and by the key before a recoil dips it**; it fades while a memory holds the key or the light leans to the visitor. |
| How strong the bounce is | Technical artist: true albedo flattens the corners the artist wants falling away (corner/centre 0.35, now 0.26). | **Transport albedo reduced**, set by measuring; painted corner gradients halved; scalar, so warmth stays in the light. The skylight's stand-in lamp is baked in with the ceiling left out, and removed. |
| The chair's shadow | Cinematic director: a true 0.9 m source (12.5 cm at the seat) would hide the shadow's drift, about 6 cm. | **An effective source of 0.4 m**: about 5.5 cm at the seat, under 2 at the stretchers, crisp at the feet; sampled round the drifted key. The floor goes back to the shadow map as soon as Memory VII or the lean takes the key. |
| The light hardening | Cinematic director: the best idea here. The skeptic: only if a visitor could see it between the two ends. | **Taken, in part:** 0.4 m at rest, 0.2 as the room hardens, 0.56 as it warms. Side by side in view 09 the ends are plainly different, and the README has always said the light "hardens". It follows the light's warmth, so it is as slow. Edge only; the chair-alone image keeps 0.4. |
| Warming | The skeptic: the quicker of the two should be the loss. | **12 s to warm, 4 to cool** (it was 4 both ways). |
| Air | Technical artist and cinematic director: 1–2% is an effect; it lifts the dims' blacks and thins the ink; a peak at the glass is the halo already rejected twice. The skeptic: then none. | **None.** The room's depth is its light falling off, now that the light falls off as light does. |
| Relief and writing | Technical artist: energy at 4–20 mm, no pores under 3 mm (they shimmer on phones), anchored to the wall as it stretches; density variation at most 12% (pen) or 25% (pencil, wax), none on faint lines. | **Taken**, and the ink measure becomes the mean over the strokes. |
| How strong the relief is | The skeptic: gone by a metre and a half, or the walls are "beat up" again. | **It fades between 1.5 and 4 mm a pixel**; the slopes were cut twice after looking (0.14 to 0.11; 0.075 on the wall you read) and the pores from 150 to 64 a tile. |
| The bounce solver at all | The skeptic: a tuned gradient would do, unless it is clearly better. | **Kept:** in 03, 04 and 14 the wall over the pool and the seat's underside are lit by the floor, which no gradient over a wall does. 7 KB, made offline, one texture read. |
| The hum follows the light | Sound designer: no. The dims already duck it, and it would mute the hum while the chair is alone. | **Only its place moves.** |
| The pencil | Sound designer: it scratches 0.74 s into the opening's authored stop, and through the hesitation after "wanted". | **Gated by the hand, and moving with it.** |
| Voices that write | Sound designer: 36 of 64 lines written as they are heard were spoken through a different wall. | **The voice comes from behind its own words**, still through the wall and as quiet. Not a line come back in another reading, which is from somewhere else on purpose. |
| The recoil | Sound designer: heard first, then seen; keep that on slow headphones. | **The light waits for the sound's latency too**, at most 0.4 s of it. |
| The reverb | Sound designer: it changed size in 0.7 s. | **18 s**, as slow as the walls. |

Points 2 and 3 of the proposal went in as written, with one change: the posts are one piece with worn, slightly domed ends, so the separate caps are gone with the groove under them.

## The same twenty frames (after)

Four rounds; the numbers here are the last one's. The first was too dark away from the pool (the floor by the door 88 → 64, the far ceiling 105 → 91). The second gave the walls the reflectance of white plaster (0.78, from 0.65) and turned the bounce down, which brought every wall and corner back to within five of where the artist had them. The third put dark behind the room's joints. The fourth is the finished room's own review, below: calmer plaster and floor, a lighter shade under the chair.

| View | Before | After |
|---|---|---|
| 01, 02 | Blue-grey ceiling; one flat slab of shadow | The ceiling is the room's own white, lit from below. The shadow starts at the feet and softens away from them. Reading wall 173 → 178, its corner 118 → 117, pool 220 → 217. |
| 03, 04 | The pool lights nothing | The wall behind the chair is lit from low down; corners as they were (135 → 133). The floor beyond the pool is darker than it was (88 → 75): that was the fill. |
| 05, 06, 07 | Flat brown skirting; orange plastic post caps | A grey skirting that falls off with its wall; walnut posts, rings showing at their ends. |
| 08 | A second hot spot beside the opening | One, round the opening. |
| 09, 13, 15 | Cracks round the seat; a step in the posts' grain; every leg the same | None. Rings run the length of each bar and no two are the same piece. |
| 10, 14, 20 | The feet touch nothing; the seat is black underneath (14) | Legs and stretchers each have their shade; the floor lights the seat from below (35). |
| 12 | One blur for the seat and the stretchers | Two. |
| 16, 18 | A smooth blur with a vector shape on it | The trowel's drag and a little sand (local contrast 1.9 → 2.4 in 18); ink a little uneven, its edges following the plaster. |
| 17 | No relief in raking light | The near wall shows it, gone by the far end. |
| 19 | | The corner line is still ruled: it is one of the artist's crisp junctions, and stays. |

**What must not change, measured:** first light and the chair-alone image within one step of luma everywhere but the shade under the chair (29 → 26). In the dims the walls are within three. The first recoil dips the wall by 30 (29 before); the second dips the pool by 16 (17), after its `key` was cut from 0.4 to 0.3, because less of the light under the chair is now fill. Memory VII's shadow on the wall 228 → 225; the floor under it is darker (95 → 81). Ink contrast, 241 readings of 37 lines: median 0.264 → 0.261 (0.237 → 0.234 on the phone), and none that could be read before cannot be now.

**Found on the way:** white pixels along the chair's edges and the line of the ceiling in nearly every frame, most visible as a row of dots in the opening's dark. The chair's were colours read from outside its faces; the ceiling's were the near-white background between two surfaces that don't quite meet. 373 in the 36 frames before, 27 after.

## The finished room, reviewed

`qa-accessibility` tested the build; the cinematic director, technical artist and sound designer judged the frames and the code. Nothing was broken: no page errors, no shader compiled after entering, no jump in the light, a lost GL context comes back pixel for pixel. The verdict on the image was that it tells the same story, only truer, but that two of its surfaces overshot.

| Finding | Done |
|---|---|
| Plaster close to is sponged, not trowelled: blotches with no lit side (cinematic, P1) | Most of it was not relief at all but the light held back in its hollows (5% a step of height). **That is now 1.5%, the coarsest sand is halved, the slopes are 0.06 on the wall you read and 0.085 on the others.** What is left has a lit side. |
| The relief reaches 4 to 5.5 m on sharper screens, because it faded by the size of a pixel (technical artist, P1) | **It also fades by distance, 1.3 to 2.2 m**, whatever the screen. |
| It repeats every 56 cm, and is seen to (QA, P1: 0.82 like itself at that offset) | **Each part of a surface reads the tile from somewhere else.** 0.28 at any offset now, and that is the walls' older scan, which was 0.55. |
| The floor is wet and combed near the chair, and gravel under Memory VII's low light (all three, P1) | **Slope 0.09 → 0.035, less again while a memory holds the key; and the skylight's sheen lies on the floor without the relief.** Memory VII's floor is as smooth as with no relief at all. |
| The chair's shadow is one heavy slab (cinematic, P1) | **`contact` 0.9 → 0.83**: the shade by its front edge 115 → about 132, its core at rest 97 → 115 (106 before any of this). |
| Dark teeth round the feet; post ends like tubes; a black line along the seat's front edge (P2) | Each sample of the shade a little aside; end grain 0.62 → 0.8 with half the rings; no dust on the front edge, which every pair of legs has gone over. |
| The floor beyond the pool (P2) | The painted darkening, which now doubled the real one, cut by 40%: 72 → 75. |
| The chair's shade is redrawn when nothing in it changed (technical artist P1, QA P2) | It keeps its own account of the light over the chair, and of the chair. |
| The pencil's take rests inside a word the hand doesn't (sound, P1) | **Always the first take, from 0.54 s**, whose rests fall where the hand's do. No loop. |
| Two ideas of how late a sound is heard; the pencil scratches on when a hidden tab comes back (P2) | One (`soundLag`); and it stops with the page. |
| The writing is still 6 mm off the wall (QA, P2) | **1 to 1.6 mm.** |

**What it costs** (`tests/playtest/perf.mjs`, software GL, so only the comparison means anything; before → after): shader programs 23 → 22, none compiled after entering; a still frame's draw calls 47 → 45; texture memory the same. On the phone profile the opening draws 80 → 82 frames and the room 116 → 103 in the same eight seconds; it is ready in 3.6 → 4.5 s, most of that the chair's and the plaster's textures being made.

**Left alone:** Memory VII's chair, close under its low light, is nearly white with no grain (cinematic, P2). It was before this change too, and that memory has been approved as it is.

**Only the artist can say:** whether the pencil sounds like that hand (and whether graphite suits "stay", which is written in pen); whether voices behind their words feel right; how the plaster looks at reading distance on a real phone, and whether that phone keeps up.

## A second pass

**The artist, having seen it:** "it looks better, but i think it still needs more refining."

The same twenty views, looked at again at full size for what still looks made by a computer. What gave it away was no longer the light but the surfaces and the edges:

| What | Where | Done |
|---|---|---|
| **The pool has a lamp's edge**: an arc drawn across the floor | 01, 05, 07 | It falls off a little at every step, to nothing at 50° from the light's axis (`spread`). The arc is gone; the floor by the door goes from 74 to 95, well under half the pool. The chair alone, and a light that a memory holds, keep the lamp's edge. |
| **The seat is charred**: dark blotches, blurred up close | 09, 12, 13 | Its figure is drawn out along the grain. Inside a metre and a half the fibres and pores come up as fine dashes. The rails' shadow on it is a third lighter: a rail is narrower than the skylight. |
| **Stair-stepped edges** on the chair, the seams and the skylight | everywhere, worst on phones | The room is antialiased in one target of its own: four samples on a computer, two on a phone, which had none. |
| **Sponged walls and ceiling** | 05, 07, 08 | The scans a third quieter, half on the ceiling; the trowel's drag less combed. |
| **The floor is a blurred photograph** | 12, 20 | Sparse dark grains, 3 to 6 mm, gone by about two and a half metres. |
| **One flat shade under the chair** | 01, 09, 20 | Lighter at its open edge, deepest in under the seat. Its core is what it was (115). |
| **The skirting is a dark strip** | 13, 19 | A lighter grey, with the wall's own relief. |
| **The cream is a touch yellow** | 01 | A quarter less colour in the skylight while the room is at rest: red to blue on the reading wall 1.25 → 1.22 (the approved range is 1.20 to 1.23). It gives that back as the light warms, so warming to cooling is as far as it was (0.26, 0.25). |

### What was argued, and decided

`technical-artist` and `cinematic-director` reviewed the first version, the `skeptic` the second; `qa-accessibility` tested the finished build and `cinematic-director` judged its frames.

| Question | Decision |
|---|---|
| A faint reflection of the room in the floor | **Cut.** Two of three reviewers couldn't find it, it lifted the darks and it cost phones. |
| How soft the pool is | The skeptic: at 54° the dark behind you had gone. **50°**, and the paint by the door lightened to match. |
| The side walls' water runs | They had been cut to two. The artist chose four in October ("Yes, like the reference"). **Four, where they were**, starting faint rather than with a round head. |
| How quiet the scans can go | At half, the walls "read as CG", the mistake October had already made. **Two thirds.** |
| The shade under the chair, again (cinematic) | It had crept darker than the first round left it (104 against 115), and in the first recoil (70 against 88). **Turned down: 115 and 86.** |
| The skylight's sides read as a grey bezel; its glass had gone creamy (cinematic) | **Lighter sides, brighter glass.** |
| The chair looks like two timbers; the posts' ends are framed (cinematic) | **The bars a little less red, the ends' rims darker.** |

**An old fault, found by QA:** changing the quality setting to or from low, and then playing Memory VII, laid a comb of streaks over the chair's shadow. The shadow's blur kept its old size. Fixed (`Lighting.setQuality`), with a test.

**What must not change, measured** against the first round: reading wall 178 → 180, its corner 117, pool 217 → 211, first light and the chair alone within one, the dims within four, the recoils' dip in the wall the same, Memory VII's shadow 225 → 224. Ink contrast, median of 241 readings: 0.259 → 0.258 (0.238 → 0.235 on the phone). No jump as the pool changes from one edge to the other: the largest change in one frame is what it was.

**What it costs**, in software GL, against the first round: on the phone profile the room draws 109 → 88 frames in eight seconds and the opening 84 → 66 in six. Most of that is the antialiasing, which a phone's own GPU does far more cheaply than this; that needs a real phone to confirm. On a computer there is no difference. Texture memory 126 → 142 MB (40 → 43 on the phone). Shader programs 22 → 23, none compiled after entering.

**Only the artist can say:** whether the floor behind them is still dark enough; whether the four runs are right at this strength; and, on a real phone, whether it keeps up. If it doesn't, the phone's two samples are the first thing to give back (`SAMPLES` in `src/App.ts`).
