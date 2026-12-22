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
| The light hardening | Cinematic director: the best idea here. 0.25 m in the chair-alone image, 0.4 at rest, back to 0.25 with exposure, 0.55 with warmth, over about 20 s. | **Taken.** Edge only, never depth; frozen during dims, recoils and memories. |
| Air | Technical artist and cinematic director: 1–2% is an effect; it lifts the dims' blacks and thins the ink; a peak at the glass is the halo already rejected twice. | **No behaviour, no peak at the glass.** Depth comes from the bounce's falloff; at most half a percent of air, only in the lit room, kept only if the comparison shows it helps. |
| Relief and writing | Technical artist: energy at 4–20 mm, no pores under 3 mm (they shimmer on phones), anchored to the wall as it stretches; density variation at most 12% (pen) or 25% (pencil, wax), none on faint lines. | **Taken**, and the ink measure becomes the mean over the strokes. |
| The hum follows the light | Sound designer: no. The dims already duck it, and it would mute the hum while the chair is alone. | **Only its place moves.** |
| The pencil | Sound designer: it scratches 0.74 s into the opening's authored stop, and through the hesitation after "wanted". | **Gated by the hand, and moving with it.** |
| Voices that write | Sound designer: 36 of 64 lines written as they are heard were spoken through a different wall. | **The voice comes from where its words are being written.** |
