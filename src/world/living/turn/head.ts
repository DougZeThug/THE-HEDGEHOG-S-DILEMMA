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
  /** Its picture's colour is only in its place, not in the plaster too: it is gone from there by this much of the way in (0..1), and doesn't come back. (Under the dusk of Memory VII a patch of shade was left, with the picture's shape; under the woodland's first dabs, a grey wash.) */
  bare?: number;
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
/** The picture itself, as it is now, and which part of it that holds (x0, y0, w, h); 1 if there is one (a film, or a living scene). */
uniform sampler2D uScene;
uniform vec4 uView;
uniform float uFilm;
/** How far it has opened over everything (0..1), and the room with it. */
uniform float uOpen;
/** Round the picture's edge, once: how far the room beside it is from its colours (as densities). */
uniform sampler2D uSeam;
uniform float uStrip;
/** How much of it there is at all (the gentle setting; and with motion reduced it comes and goes by this alone). */
uniform float uAmount;
/** Seconds of the memory; 1 with motion reduced; later (the woodland's dusk, a revisit). */
uniform float uTime, uStill, uAfter;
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

/** How the way the eye looks changes from one pixel to the next, across and down. (An image that only some
    pixels read is told its size by these: a browser may measure it wrongly there, in lines.) */
vec3 rayX = vec3( 0.0 ), rayY = vec3( 0.0 );
/** And so how a place on a surface that faces \`n\` does, \`way\` along \`ray\` (never quite edge on). */
vec3 stepOn( vec3 n, vec3 ray, float way, vec3 rayStep ) {
  float facing = dot( n, ray );
  return way * ( rayStep - ray * dot( n, rayStep ) / ( facing < 0.0 ? min( facing, - 0.1 ) : max( facing, 0.1 ) ) );
}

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

/** Where a place on the picture's wall is on the picture (0..1 each way). */
vec2 onPicture( vec2 at ) { return ( at - vec2( - uPic.y, uPic.x - uPic.z ) ) / ( 2.0 * uPic.yz ); }

/** How far round the walls it is for an image laid along them: the wall opposite comes after the right one, so the image is only cut in a corner. */
float round_( Place s ) { return s.face == FAR ? uBox.y + uBox.w + uBox.y - s.p.x : s.at.x; }

/** How far over the room something that sets out from the picture has got (m): at a walk over all they can
    see at once (to 3.7 m by three quarters of the way), then on round behind them. (Quickening from the
    start, it was a flood: the last half of what is in view went in half a second.) */
float reach( float k ) { return - 0.3 + 4.0 * k + 10.3 * pow( k, 11.0 ); }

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
/** And, for one with a picture of its own (a film): how much of it is there in its own light, in its place; and how much of the room beside it takes its colours at its edge. */
float shown = 0.0, joined = 0.0;
/** How finely it takes them, at the edge itself (m along it): coarser where lines cross it, that the room has too. */
float grain = 0.02;
/** And how much of them at most, for a room that is nearly the picture there: a line of the two not quite in one place is no colour of it. */
float most = 9.0;
/** The film is here, if it is there at all, and nothing beside it: once it is (\`shown\`), what is behind it needn't be worked out. */
bool behind = false;
vec4 turned( Place s, vec3 room );
vec4 turnedChair( vec3 p, vec3 ray, float far, vec3 room );
#include <the-memory>
/** The plaster under the writing at a place on the screen, from what is bare round about. */
vec3 plaster( vec2 uv, vec4 drawn ) {
  vec4 sum = vec4( drawn.rgb / mix( 1.0, 0.4, sat( 1.0 - drawn.a ) ), 1.0 ) * 1e-3;
  float turn = 0.7, far = max( 1.0, uRes.y / 900.0 );
  for ( int i = 0; i < 15; i ++ ) {
    far *= 1.2; turn += 2.4;
    vec4 c = texture2D( tDiffuse, uv + far * vec2( cos( turn ), sin( turn ) ) / uRes );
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

const float DENSE = 0.03;
/** Round the picture's edge: along the foot, up the right, back over the top, down the left (0..1). */
float roundEdge( vec2 at ) {
  vec2 e = at - vec2( 0.0, uPic.x ), h = uPic.yz, c = clamp( e, - h, h ), past = abs( e ) - h;
  float l = 4.0 * ( h.x + h.y );
  if ( past.y > past.x ) return ( e.y < 0.0 ? c.x + h.x : 3.0 * h.x + 2.0 * h.y - c.x ) / l;
  return ( e.x > 0.0 ? 2.0 * h.x + c.y + h.y : 4.0 * h.x + 3.0 * h.y - c.y ) / l;
}
/** And back: the place on its wall, \`out_\` metres outside its edge. */
vec2 edgeAt( float t, float out_ ) {
  vec2 h = uPic.yz;
  float l = t * 4.0 * ( h.x + h.y );
  vec2 e = l < 2.0 * h.x ? vec2( l - h.x, - h.y - out_ )
    : ( l -= 2.0 * h.x ) < 2.0 * h.y ? vec2( h.x + out_, l - h.y )
    : ( l -= 2.0 * h.y ) < 2.0 * h.x ? vec2( h.x - l, h.y + out_ )
    : vec2( - h.x - out_, h.y - ( l - 2.0 * h.x ) );
  return e + vec2( 0.0, uPic.x );
}
/** What is drawn of the wall \`out_\` from the picture's edge, with nothing written on it; and 1 where the chair is before it. */
vec4 wallAt( float out_ ) {
  vec4 c = uTo * vec4( vec3( edgeAt( vUv.x, out_ ), 0.0 ) - uEye, 1.0 );
  vec2 uv = clamp( c.xy / max( c.w, 1e-3 ) * 0.5 + 0.5, 0.0, 1.0 );
  vec4 drawn = texture2D( tDiffuse, uv );
  return vec4( drawn.a < 0.996 ? plaster( uv, drawn ) : drawn.rgb, step( 1.05, drawn.a ) );
}
/** What the room has become there. */
vec3 beside( float out_, vec3 room ) {
  Place s;
  s.face = OWN; s.n = vec3( 0.0, 0.0, 1.0 );
  s.at = edgeAt( vUv.x, out_ );
  s.p = vec3( s.at, 0.0 ); s.ray = normalize( s.p - uEye ); s.d = out_;
  rayX = dFdx( s.ray ); rayY = dFdy( s.ray );
  return max( turned( s, room ).rgb, 0.0 );
}
vec3 filmAt( float out_ ) { return textureLod( uScene, clamp( ( onPicture( edgeAt( vUv.x, out_ ) ) - uView.xy ) / uView.zw, 0.0, 1.0 ), 2.0 ).rgb; }
/** What the room lacks of the picture's colours all round its edge (drawn once a frame into a strip, \`uSeam\`). */
void strip() {
  // (Not so near under its foot: there is the line over the skirting.)
  float out_ = vUv.x * 2.0 * ( uPic.y + uPic.z ) < uPic.y ? 0.012 : 0.006;
  vec4 a = wallAt( out_ ), b = wallAt( - 0.012 );
  // (Behind the chair the two are the same. Writing that crossed the edge was a stain beside it.)
  if ( a.w + b.w > 0.0 ) a.rgb = b.rgb = vec3( 0.62 );
  vec3 there = beside( out_, a.rgb ), here = beside( - 0.012, b.rgb );
  // (As it is on its way to being at the edge: read a little inside it, a soft shadow going over it was a step.)
  vec3 film = filmAt( - 0.012 );
  film *= clamp( ( film + DENSE ) / ( filmAt( - 0.030 ) + DENSE ), 0.85, 1.18 );
  gl_FragColor = vec4( clamp( log( ( mix( here, film, shown ) + DENSE ) / ( there + DENSE ) ), - most, most ), 1.0 );
}
void main() {
  if ( uStrip > 0.5 ) { strip(); return; }
  vec4 drawn = texture2D( tDiffuse, vUv );
  // (Toward the near plane: the lens may be turned so far, as a picture opens, that the far one is behind.)
  vec4 to = uBack * vec4( vUv * 2.0 - 1.0, - 1.0, 1.0 );
  Place s = placeOf( normalize( uTurnTo * ( to.xyz / to.w ) ) );
  vec2 dx = dFdx( s.at ), dy = dFdy( s.at );
  rayX = dFdx( s.ray ); rayY = dFdy( s.ray );
  // (The target's alpha is drawn with the room, and antialiased as it is: 1 the plaster, less by as
  // much ink as is over it, 2 the chair.)
  float chair = sat( drawn.a - 1.0 ), ink = sat( 1.0 - drawn.a );
  vec3 was = ink > 0.004 ? plaster( vUv, drawn ) : drawn.rgb;
  if ( uFilm > 0.5 && s.face == OWN ) {
    // (A pixel its edge goes through is all of what is beside it, which has its colours there. Shared
    // out between the two, what is behind the film came through as a hairline all round it.)
    float pixel = length( vec2( length( dx ), length( dy ) ) );
    if ( s.d > - 0.7 * pixel ) s.d = max( s.d, 0.0 );
    behind = uAmount >= 1.0 && s.d < - 3.0 * pixel;
  }
  vec4 w = turned( s, was );
  if ( uFilm > 0.5 ) {
    // The room beside the picture has the picture's own colours at its edge, all round it, and
    // less and less of them further off, each spread as wide as it is far (a shadow that leaves the
    // picture goes on, softer and softer); and the picture is there as it is.
    float near = joined * ( 1.0 - smoothstep( 0.0, 1.5, s.d ) ) * step( 0.0, s.d );
    vec2 at = s.face == FLOOR ? vec2( s.p.x, - 9.0 ) : s.face == CEILING ? vec2( s.p.x, 9.0 ) : s.at;
    if ( near > 0.0 ) w.rgb = ( max( w.rgb, 0.0 ) + DENSE ) * exp( near * textureLod( uSeam, vec2( roundEdge( at ), 0.5 ), log2( 100.0 * ( grain + 0.8 * max( s.d, 0.0 ) ) ) ).rgb ) - DENSE;
    vec2 q = ( onPicture( s.at ) - uView.xy ) / uView.zw, per = 0.5 / uPic.yz / uView.zw;
    vec3 film = textureGrad( uScene, clamp( q, 0.0, 1.0 ), dx * per, dy * per ).rgb;
    float k = s.face == OWN && s.d < 0.0 ? shown : 0.0;
    w = mix( w, vec4( film, 1.0 ), k );
    // (What is written across its edge sinks away toward it: it was cut off there.)
    hidden = max( hidden, max( k, shown * smoothstep( 1.4, 0.1, s.d ) ) );
  }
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
