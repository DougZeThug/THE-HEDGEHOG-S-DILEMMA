/**
 * What every turned room is drawn with (docs/entrances.md): where in the room each pixel is, how far
 * that is from the memory's picture, and what is there that isn't the wall's (the chair, the writing).
 * A memory adds one function to it, `turned`, that says what its own place looks like there.
 */

/** A memory's own place, as the room becomes it. */
export interface Turn {
  /** Its images, made with what made its picture (scripts/rooms/): sampler name → file in its folder (none: the noise the room has). */
  images: Record<string, string>;
  /** Those that are others when it is played again (its second variant). */
  later?: Record<string, string>;
  /** Images that hold numbers, not colours. */
  data?: readonly string[];
  /** Its `turned` (a place on the walls, the floor or the ceiling) and `turnedChair`: a colour, and how much of it is there. */
  glsl: string;
}

/** The images a memory's place needs, this time. */
export function turnImages(turn: Turn | undefined, again: boolean): Record<string, string> {
  return { ...turn?.images, ...(again ? turn?.later : undefined) };
}

export const TURN_VERT = /* glsl */ `
varying vec2 vUv;
void main() { vUv = uv; gl_Position = vec4( position.xy, 1.0, 1.0 ); }
`;

export const TURN_HEAD = /* glsl */ `
uniform sampler2D tDiffuse, tDepth, uNoise;
uniform mat4 uBack;
/** From a direction seen from the picture to the screen. */
uniform mat4 uTo;
/** The eye, seen from the picture: along its wall to the right, up from the floor, out into the room (m). */
uniform vec3 uEye;
/** That way round, for a direction. */
uniform mat3 uTurnTo;
/** The room from there: its left and its right wall (m from the picture's middle), its height, how deep it is. */
uniform vec4 uBox;
/** The picture: its middle's height, its half width, its half height (m). */
uniform vec3 uPic;
/** How far the room has turned (0..1), how far it has turned back (0..1), and what answers the sound (0..1). */
uniform float uIn, uOut, uBeat;
/** How much of it there is at all (the gentle setting; and with motion reduced it comes and goes by this alone). */
uniform float uAmount;
/** Seconds of the memory; 1 with motion reduced; which visit's grain; later (the woodland's dusk, a revisit). */
uniform float uTime, uStill, uSeed, uAfter;
uniform vec2 uRes;
varying vec2 vUv;

const int OWN = 0, RIGHT = 1, LEFT = 2, FAR = 3, FLOOR = 4, CEILING = 5;

/** A place on the room's own surfaces. */
struct Place {
  /** Where (as uEye), and the way the eye looks at it. */
  vec3 p, ray;
  /** Which surface, and the way it faces. */
  int face;
  vec3 n;
  /** On the walls: how far round the room it is from the picture's middle (m, right is more), and how high.
      On the floor and the ceiling: along the picture's wall, and out from it. */
  vec2 at;
  /** How far it is from the picture's edge, going over the surfaces (m, less inside it). */
  float d;
};

float sat( float x ) { return clamp( x, 0.0, 1.0 ); }
float lum( vec3 c ) { return dot( c, vec3( 0.2126, 0.7152, 0.0722 ) ); }
float noise( vec2 q ) { return texture2D( uNoise, q ).r; }
float hash( float n ) { return fract( sin( n * 91.345 ) * 47453.545 ); }
float hash2( vec2 p ) { return fract( sin( dot( p, vec2( 127.1, 311.7 ) ) ) * 43758.5453 ); }

/** Where a place is over the surfaces from the picture's edge. */
float fromPicture( int face, vec3 p, vec2 at ) {
  vec2 e = face == FLOOR ? vec2( abs( p.x ) - uPic.y, uPic.x - uPic.z + p.z )
    : face == CEILING ? vec2( abs( p.x ) - uPic.y, uBox.z - uPic.x - uPic.z + p.z )
    : vec2( abs( at.x ) - uPic.y, abs( at.y - uPic.x ) - uPic.z );
  return length( max( e, 0.0 ) ) + min( max( e.x, e.y ), 0.0 );
}

/** The room's surface along a ray. */
Place placeOf( vec3 ray ) {
  Place s;
  vec3 lo = vec3( uBox.x, 0.0, 0.0 ), hi = vec3( uBox.y, uBox.z, uBox.w );
  vec3 r = ray + vec3( 1e-6 ) * ( step( 0.0, ray ) * 2.0 - 1.0 );
  vec3 t = ( mix( lo, hi, step( 0.0, ray ) ) - uEye ) / r;
  float near = min( t.x, min( t.y, t.z ) );
  s.ray = ray;
  s.p = uEye + ray * near;
  if ( near == t.x ) { s.face = ray.x > 0.0 ? RIGHT : LEFT; s.n = vec3( - sign( ray.x ), 0.0, 0.0 ); }
  else if ( near == t.y ) { s.face = ray.y > 0.0 ? CEILING : FLOOR; s.n = vec3( 0.0, - sign( ray.y ), 0.0 ); }
  else { s.face = ray.z > 0.0 ? FAR : OWN; s.n = vec3( 0.0, 0.0, - sign( ray.z ) ); }
  s.at = s.face == OWN ? s.p.xy
    : s.face == RIGHT ? vec2( uBox.y + s.p.z, s.p.y )
    : s.face == LEFT ? vec2( uBox.x - s.p.z, s.p.y )
    // (Opposite the picture the two ways round meet, where they are as long as each other.)
    : s.face == FAR ? vec2( s.p.x > uBox.x + uBox.y ? uBox.y + uBox.w + ( uBox.y - s.p.x ) : uBox.x - uBox.w - ( s.p.x - uBox.x ), s.p.y )
    : s.p.xz;
  s.d = fromPicture( s.face, s.p, s.at );
  return s;
}

/** How far round the walls it is for an image laid along them: the wall opposite comes after the right one, so the image is only cut in a corner. */
float round_( Place s ) { return s.face == FAR ? uBox.y + uBox.w + uBox.y - s.p.x : s.at.x; }

/** How far over the room something that sets out from the picture has got (m): a walk at first, then all there is. */
float reach( float k ) { return - 0.3 + 3.3 * k + 11.0 * k * k * k * k; }

/** How much of what lies from a place toward another the chair stands in (0..1), as it is seen from here. */
float chairBetween( vec3 from, vec3 to ) {
  vec3 mid = vec3( ( uBox.x + uBox.y ) * 0.5, 0.45, uBox.w * 0.5 ), way = to - from;
  float t0 = dot( mid.xz - from.xz, way.xz ) / dot( way.xz, way.xz ), span = 0.55 / length( way.xz );
  float hit = 0.0;
  // (Most of the room is nowhere near it.)
  if ( distance( from.xz + way.xz * t0, mid.xz ) > 0.75 ) return 0.0;
  for ( int i = 0; i < 14; i ++ ) {
    float t = t0 + span * ( float( i ) / 6.5 - 1.0 );
    if ( t <= 0.0 || t >= 1.0 ) continue;
    vec3 p = from + way * t - uEye;
    vec4 c = uTo * vec4( p, 1.0 );
    vec2 uv = c.xy / c.w * 0.5 + 0.5;
    if ( c.w <= 0.0 || uv.x < 0.0 || uv.x > 1.0 || uv.y < 0.0 || uv.y > 1.0 ) continue;
    vec4 z = uBack * vec4( uv * 2.0 - 1.0, texture2D( tDepth, uv ).r * 2.0 - 1.0, 1.0 );
    float there = length( z.xyz / z.w ), here = length( p );
    hit = max( hit, step( 1.5, texture2D( tDiffuse, uv ).a ) * step( there, here + 0.01 ) * step( here - 0.09, there ) );
  }
  return hit;
}

/** The light that is on the plaster here (1: as it usually is), taken from what is drawn there. */
float lightOn( vec3 room ) { return lum( room ) / 0.62; }
`;

/** What each one is asked, and how its answer is put in the room. */
export const TURN_MAIN = /* glsl */ `
/** Set by \`turned\`: how much of the writing is behind something there; and 1 where the wall is dark, whatever is on it. */
float hidden = 0.0, pale = 0.0;
vec4 turned( Place s, vec3 room );
vec4 turnedChair( vec3 p, vec3 ray, float far, vec3 room );
#include <the-memory>
/** The plaster under the writing, from what is bare round about. */
vec3 plaster( vec4 drawn ) {
  vec4 sum = vec4( drawn.rgb / mix( 1.0, 0.4, sat( 1.0 - drawn.a ) ), 1.0 ) * 1e-3;
  float turn = 0.7, far = max( 1.0, uRes.y / 900.0 );
  for ( int i = 0; i < 15; i ++ ) {
    far *= 1.2; turn += 2.4;
    vec4 c = texture2D( tDiffuse, vUv + far * vec2( cos( turn ), sin( turn ) ) / uRes );
    sum += vec4( c.rgb, 1.0 ) * smoothstep( 0.9, 1.0, c.a ) * step( c.a, 1.01 ) / far;
  }
  return sum.rgb / sum.a;
}
/** What is written stays, over whatever its wall has become: as dark on it as it was, or pale where it is dark (never between: it would be gone). */
vec3 written( vec3 wall, vec3 was, vec3 drawn, float ink ) {
  float l = lum( wall ), light = smoothstep( 0.44, 0.41, l - pale * smoothstep( 0.2, 0.5, uAmount ) );
  vec3 dark = wall * min( clamp( drawn / max( was, 0.004 ), 0.0, 1.0 ), 1.0 - 0.7 * ink * smoothstep( 0.62, 0.5, l ) );
  vec3 chalk = wall * 0.5 + min( max( 0.34, 0.5 * l + 0.3 ), 0.95 - 0.5 * l );
  return mix( dark, mix( wall, chalk, ink ), light );
}
void main() {
  vec4 drawn = texture2D( tDiffuse, vUv );
  vec4 to = uBack * vec4( vUv * 2.0 - 1.0, 1.0, 1.0 );
  Place s = placeOf( normalize( uTurnTo * ( to.xyz / to.w ) ) );
  // (The target's alpha is drawn with the room, and antialiased as it is: 1 the plaster, less by as
  // much ink as is over it, 2 the chair.)
  float chair = sat( drawn.a - 1.0 ), ink = sat( 1.0 - drawn.a );
  vec3 was = ink > 0.004 ? plaster( drawn ) : drawn.rgb;
  vec4 w = turned( s, was );
  vec3 col = mix( was, max( w.rgb, 0.0 ), sat( w.a ) * uAmount );
  if ( ink > 0.004 ) col = mix( written( col, was, drawn.rgb, ink ), col, hidden * uAmount );
  if ( chair > 0.0 ) {
    vec4 z = uBack * vec4( vUv * 2.0 - 1.0, texture2D( tDepth, vUv ).r * 2.0 - 1.0, 1.0 );
    vec3 p = uTurnTo * ( z.xyz / z.w );
    vec4 c = turnedChair( uEye + p, s.ray, length( p ), drawn.rgb );
    col = mix( col, mix( drawn.rgb, max( c.rgb, 0.0 ), sat( c.a ) * uAmount ), chair );
  }
  gl_FragColor = vec4( col, 1.0 );
}
`;
