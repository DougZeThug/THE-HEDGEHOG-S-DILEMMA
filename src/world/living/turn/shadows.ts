import type { Turn } from './head';

/**
 * Memory VII: the two people stand in the room. The film has them at its edges, near and out of
 * focus, cut off by its frame; here the rest of them is there, down the wall and out over the
 * floor, as large as anyone, in the film's own dusk. They thicken where they are, and never move.
 */
export const SHADOWS_TURN: Turn = {
  images: { uTwo: 'room/two' },
  data: ['uTwo'],
  bare: 0.6,
  glsl: /* glsl */ `
uniform sampler2D uTwo;

const vec3 DUSK = vec3( 0.40, 0.405, 0.425 );
/** The floor by that wall with no lamp behind the chair. */
const vec3 BOARDS = vec3( 0.262, 0.241, 0.215 );

/** How much of what is behind them they hide, on the wall and on the floor in front of it. */
float two( Place s ) {
  if ( s.face == CEILING || s.face == FAR ) return 0.0;
  // (Along the side walls, in a narrower view, they are only what is left of them at the corner.)
  vec2 q = s.face == FLOOR ? vec2( s.p.x, - s.p.z * 0.75 ) : s.at;
  // (On a screen held upright, a little nearer each other: one of them alone was someone watching.)
  q.x += sign( q.x ) * 0.45 * ( 1.0 - smoothstep( 0.8, 1.1, uRes.x / uRes.y ) );
  float away = s.face == FLOOR ? s.p.z : 0.0;
  vec2 uv = vec2( ( q.x + 3.6 ) / 7.2, ( q.y - uPic.x + 1.7 ) / 3.6 );
  float a = textureLod( uTwo, clamp( uv, 0.004, 0.996 ), 0.0 ).r;
  // Over the floor, softer and softer toward whoever is looking.
  if ( s.face == FLOOR ) {
    float w = 0.02 + 0.045 * away, y = clamp( uv.y, 0.004, 0.996 );
    a = 0.0;
    for ( int i = - 3; i <= 3; i ++ ) a += textureLod( uTwo, vec2( clamp( uv.x + float( i ) * w * 0.33, 0.004, 0.996 ), y ), 2.0 ).r / 7.0;
    a *= 1.0 - smoothstep( 1.0, 4.4, away );
  }
  return a;
}

vec4 turned( Place s, vec3 room ) {
  float dusk = smoothstep( 0.0, 0.7, uIn ) * ( 1.0 - smoothstep( 0.35, 1.0, uOut ) );
  float there = smoothstep( 0.25, 1.0, uIn ) * ( 1.0 - smoothstep( 0.0, 0.35, uOut ) );
  // The film's pool of light stays about the picture; away from it the dusk is deeper.
  float pool = smoothstep( 1.9, - 0.7, max( s.d, uFilm > 0.5 ? 0.0 : - 1.0 ) );
  shown = smoothstep( 0.45, 1.0, uIn ) * ( 1.0 - smoothstep( 0.0, 0.6, uOut ) );
  if ( behind && shown >= 1.0 ) return vec4( 0.0 );
  // (Beside the picture its wall is lit as the picture's is, with nothing between it and the light:
  // the chair's shadow stopped short at the film's edge. They come and go together.)
  if ( s.face == OWN && uFilm > 0.5 ) room = mix( room, vec3( 0.60, 0.59, 0.575 ), shown * smoothstep( 1.5, 0.2, s.d ) * step( 0.0, s.d ) );
  // (And on the floor before it, as far as a shadow holds together: it lay there still, up to a wall it was gone from.)
  if ( s.face == FLOOR ) room = mix( room, clamp( room, 0.96 * BOARDS, 1.04 * BOARDS ), shown * smoothstep( 3.6, 1.4, s.p.z ) );
  // (Its light goes a little way out over the floor and round the corner: stopping dead there, the wall was a screen.)
  if ( s.face != OWN && s.face != FAR ) room *= 1.0 + 0.7 * shown * exp( - s.p.z / 0.55 );
  // (The skirting goes on under the film: its foot is the skirting's edge. Not in the strip of its colours: it is not of them.)
  if ( s.face == OWN && uStrip < 0.5 ) room *= 1.0 - shown * smoothstep( 1.5, 0.2, s.d ) * ( 0.06 * step( s.at.y, 0.1 ) + 0.20 * smoothstep( 0.008, 0.003, abs( s.at.y - 0.098 ) ) );
  vec3 c = room * mix( vec3( 1.0 ), DUSK / 0.62 * ( 0.62 + 0.75 * pool ), dusk );
  // (And the room by the picture is as light as its film is just now, and of its colour: warm while the
  // lamp there is up, and on the way back as blue and as dim as it has become.)
  if ( uFilm > 0.5 ) c *= mix( vec3( 1.0 ), clamp( textureLod( uScene, vec2( 0.5 ), 8.0 ).rgb / vec3( 0.46, 0.435, 0.405 ), 0.5, 1.1 ), shown * exp( - s.p.z / 2.5 ) );
  // They thicken all over at once. (The film has them where these are: the same two.)
  float a = two( s ) * there;
  // (Darker than what they lie on, whatever that is: on the floor they were a fog.)
  c = mix( c, vec3( 0.150, 0.153, 0.166 ) * min( 1.0, 0.6 * lum( c ) / 0.153 ), a * 0.9 );
  joined = dusk;
  return vec4( c, 1.0 );
}

vec4 turnedChair( vec3 p, vec3 ray, float far, vec3 room ) {
  float dusk = smoothstep( 0.0, 0.7, uIn ) * ( 1.0 - smoothstep( 0.35, 1.0, uOut ) );
  return vec4( room * mix( vec3( 1.0 ), DUSK / 0.62, dusk ), 1.0 );
}
`,
};
