import type { Turn } from './head';

/**
 * Almost: the room is the set the film was photographed on, at five times its size
 * (scripts/rooms/set.py): the striped paper with the raw edge it was cut to, and above it the dark
 * of the workshop; the other half of the window, the rest of the fridge, the lamp's flex up to its
 * hook. It is put there by hand, a torn piece at a time, on twos, each first as bare wool, in the
 * room's own light; then that light goes down and the lamp's comes on, and nothing in it moves. At
 * the end the room's comes back, and the paper slides down strip by strip, the farthest first.
 */
export const ALMOST_TURN: Turn = {
  images: { uPaper: 'room/paper', uBoards: 'room/boards', uWindow: 'room/window' },
  glsl: /* glsl */ `
uniform sampler2D uPaper, uBoards, uWindow;

const float PIECE = 0.24, STRIP = 0.44, STEPS = 55.0;
const vec3 LAMP = vec3( 0.0, 1.60, 0.75 ), WARM = vec3( 1.0, 0.85, 0.58 ), WORKSHOP = vec3( 0.050, 0.044, 0.041 );

/** On twos: the hand that puts the set together is photographed as they are. */
float twos( float k ) { return uStill > 0.5 ? k : floor( k * STEPS + 0.001 ) / STEPS; }

/** From the room's light to the lamp's, and back (0..1). */
float lampOn() { return smoothstep( 0.60, 0.88, uIn ) * ( 1.0 - smoothstep( 0.0, 0.22, uOut ) ); }

/** The hanging lamp: under its rim, warm, and not far; round it, what comes back off the table. */
vec3 lampLight( vec3 p, vec3 n, float open ) {
  vec3 v = p - LAMP;
  float len = length( v ), cone = smoothstep( 0.12, - 0.28, v.y / len );
  float key = 0.98 * cone * ( 0.25 + 0.75 * max( dot( n, - v / len ), 0.0 ) ) / ( 1.0 + 0.28 * len * len );
  return WARM * ( key * open + 0.27 - 0.045 * p.y );
}

/** The set's walls, unlit: a colour, and 0 over the paper's raw edge. */
vec4 paperOf( vec2 at, vec2 dx, vec2 dy ) {
  vec2 size = vec2( 3.52, 2.8 );
  vec4 c = textureGrad( uPaper, vec2( at.x, min( at.y, 2.79 ) ) / size, dx / size, dy / size );
  // The skirting board, painted, with its shadow line.
  vec3 paint = vec3( 0.80, 0.75, 0.62 ) * ( 0.94 + 0.12 * noise( at * vec2( 0.4, 3.0 ) ) );
  c.rgb = mix( c.rgb, paint, smoothstep( 0.118, 0.114, at.y ) );
  c.rgb *= 1.0 - 0.5 * smoothstep( 0.010, 0.0, abs( at.y - 0.119 ) );
  return c;
}
/** What stands by the picture, that it has the other part of: a colour, and how much of it is there. */
vec4 windowOf( vec2 at, vec2 dx, vec2 dy ) {
  float m = abs( at.x + uPic.y ) / 0.41, y = ( at.y - ( uPic.x - 0.665 * uPic.z ) - 0.735 ) / 0.6625;
  if ( at.x > 0.0 || m > 1.0 || y < 0.0 || y > 1.0 ) return vec4( 0.0 );
  vec4 w = textureGrad( uWindow, vec2( 1.0 - m, y ), dx / 0.41, dy / 0.6625 );
  // (Lit already, in the film.)
  return vec4( w.rgb * 2.1, w.a );
}
vec4 fridgeOf( vec2 at, out float shade ) {
  vec2 f = vec2( at.x - 1.14, at.y - 0.80 ), e = abs( f ) - vec2( 0.36, 0.86 ) + 0.10;
  float box = length( max( e, 0.0 ) ) + min( max( e.x, e.y ), 0.0 ) - 0.10;
  shade = 0.55 * smoothstep( 0.14, 0.0, box ) * smoothstep( - 0.30, 0.34, f.x );
  vec3 enamel = vec3( 0.85, 0.80, 0.68 ) * ( 0.97 + 0.06 * noise( at * 0.8 ) );
  // (Its front is turned from the lamp; its rounded edge isn't.)
  enamel *= mix( 1.0, 0.62, smoothstep( 0.835, 0.885, at.x ) ) * ( 1.0 + 0.10 * smoothstep( 0.03, 0.0, abs( at.x - 0.845 ) ) );
  enamel *= 1.0 - 0.55 * smoothstep( 0.006, 0.002, abs( at.y - 1.20 ) ) * step( 0.86, at.x );
  float handle = smoothstep( 0.012, 0.008, abs( at.x - 0.955 ) ) * smoothstep( 0.10, 0.095, abs( at.y - 1.04 ) );
  enamel = mix( enamel, vec3( 0.95, 0.93, 0.88 ) * ( 0.5 + 0.7 * smoothstep( 0.963, 0.945, at.x ) ), handle );
  return vec4( enamel, smoothstep( 0.004, - 0.004, box ) );
}

vec4 turned( Place s, vec3 room ) {
  bool wall = s.face <= FAR, roof = s.face == CEILING;
  // The pieces, torn: whose place this is, and whose it nearly is.
  vec2 q = s.at + 0.075 * ( vec2( noise( s.at * 0.37 ), noise( s.at.yx * 0.37 + 0.5 ) ) - 0.5 ) + 0.022 * ( vec2( noise( s.at * 2.1 ), noise( s.at.yx * 2.1 + 0.5 ) ) - 0.5 );
  vec2 g = floor( q / PIECE ), one = vec2( 0.0 ), two = one;
  float a = 9.0, b = 9.0;
  // (Once it is all there, there are no pieces.)
  if ( uIn < 1.0 && uStill < 0.5 ) for ( int j = - 1; j <= 1; j ++ ) for ( int i = - 1; i <= 1; i ++ ) {
    vec2 id = g + vec2( i, j );
    vec2 c = ( id + 0.5 + 0.8 * ( vec2( hash2( id ), hash2( id + 71.3 ) ) - 0.5 ) ) * PIECE;
    float d = length( q - c );
    if ( d < a ) { b = a; two = one; a = d; one = c; } else if ( d < b ) { b = d; two = c; }
  }
  float r1 = hash2( floor( one * 97.0 ) ), r2 = hash2( floor( two * 97.0 ) );
  float d1 = fromPicture( s.face, vec3( one.x, 0.0, one.y ), one ) + 0.55 * r1, d2 = fromPicture( s.face, vec3( two.x, 0.0, two.y ), two ) + 0.55 * r2;
  // (All of it in the first two thirds; then the lamp.)
  float k = twos( uIn ) * 1.42, got = reach( min( k, 1.0 ) );
  float here = step( d1, got ), next = step( d2, got );
  float wool = 1.0 - step( d1, reach( k - 5.0 / STEPS ) ), new_ = 1.0 - step( d1, reach( k - 2.0 / STEPS ) );
  if ( uStill > 0.5 ) { here = next = 1.0; wool = new_ = 0.0; }
  // A piece just put down is nudged into its place.
  vec2 at = s.at + new_ * 0.014 * ( vec2( r1, hash( r1 * 7.0 ) ) - 0.5 );
  vec2 dx = dFdx( s.at ), dy = dFdy( s.at );
  if ( max( length( dx ), length( dy ) ) > 0.3 ) dx = dy = vec2( 0.0 );

  // It goes: each strip of the paper down behind its skirting as it is let go, each board out from
  // under them; the window and the fridge are lifted away whole.
  float gone = 0.0, back = twos( uOut ), lamp = lampOn();
  vec4 c;
  if ( wall ) {
    float strip = floor( ( s.at.x + 0.155 ) / STRIP ), far = sat( abs( ( strip + 0.5 ) * STRIP - 0.155 ) / 9.0 );
    float fall = sat( ( back - 0.18 - 0.52 * ( 1.0 - far ) * ( 0.62 + 0.55 * hash( strip + 3.0 ) ) ) / 0.26 );
    fall = fall * fall * 2.7;
    c = paperOf( at + vec2( 0.0, fall ), dx, dy );
    gone = step( 2.5, s.at.y + fall ) * step( 0.001, fall );
    if ( s.face == OWN ) {
      float shade;
      vec4 stands = windowOf( at, dx, dy ) * step( back, 0.52 ), cold = fridgeOf( at, shade );
      cold.a *= step( back, 0.42 );
      c.rgb *= 1.0 - shade * step( back, 0.42 );
      stands = vec4( mix( stands.rgb, cold.rgb, cold.a ), max( stands.a, cold.a ) );
      c.rgb = mix( c.rgb, stands.rgb, stands.a );
      c.a = max( c.a, stands.a );
      gone *= 1.0 - stands.a;
    }
  } else if ( ! roof ) {
    float row = floor( ( s.p.z + 0.2 ) / 0.4 ), off = sat( ( back - 0.18 - 0.5 * ( 1.0 - row * 0.4 / uBox.w ) * ( 0.65 + 0.5 * hash( row + 40.0 ) ) ) / 0.3 );
    off = off * off * ( uBox.y - uBox.x + 0.1 );
    c = vec4( textureGrad( uBoards, vec2( at.x - off, at.y ) / 3.2, dx / 3.2, dy / 3.2 ).rgb, 1.0 );
    gone = step( s.p.x - uBox.x, off - 0.001 );
  } else c = vec4( 0.0 );

  float shade = s.face == OWN || roof ? 0.0 : chairBetween( s.p + s.n * 0.01, LAMP );
  // What it is lit by: the white room, while it is put together and taken down; then the lamp.
  vec3 light = mix( vec3( 1.10, 1.08, 1.04 ) * lightOn( room ), lampLight( s.p, s.n, 1.0 - 0.85 * shade ), lamp );
  vec3 bare = vec3( 0.86, 0.83, 0.76 ) * ( 0.80 + 0.45 * noise( at * vec2( 0.9, 5.3 ) + r1 ) * noise( at.yx * vec2( 1.3, 4.1 ) + r1 ) );
  vec3 col = mix( c.rgb, bare, wool ) * light;
  // The edge of each piece, while there is nothing beside it yet; and the shade it throws.
  float seam = b - a;
  col = mix( col, bare * light * 1.12, 0.7 * smoothstep( 0.016, 0.004, seam ) * here * ( 1.0 - next ) );
  vec3 plaster = room * ( 1.0 - 0.40 * smoothstep( 0.035, 0.0, seam ) * next * ( 1.0 - here ) );
  // Over the paper there is no set: only the plaster, and as the room goes dark, the workshop.
  vec3 above = mix( room, WORKSHOP * ( 0.8 + 0.5 * noise( s.at * 0.13 ) ), lamp );
  if ( s.face == OWN || roof ) {
    // The flex, up to its hook.
    float x = s.p.x + 0.004 * sin( s.p.y * 4.0 ), up = s.face == OWN ? step( uPic.x + uPic.z - 0.06, s.at.y ) : 0.0;
    float there = step( 0.45, twos( uIn ) ) * step( back, 0.6 );
    float flex = smoothstep( 0.0075, 0.0055, abs( x ) ) * up * there;
    float hook = roof ? smoothstep( 0.030, 0.026, length( s.p.xz - vec2( 0.0, 0.035 ) ) ) * there : 0.0;
    vec3 cord = vec3( 0.17, 0.16, 0.11 ) * ( 0.55 + 0.9 * smoothstep( 0.006, - 0.004, x ) );
    col *= 1.0 - 0.35 * smoothstep( 0.03, 0.0, abs( x - 0.022 ) ) * up * there;
    col = mix( col, cord, flex );
    above = mix( above, cord, max( flex, hook ) );
  }
  col = mix( above, mix( plaster, col, here * ( 1.0 - gone ) ), max( c.a, 1.0 - here ) );
  col = mix( col, above, ( 1.0 - c.a ) * lamp );
  pale = lamp;

  // The picture has a torn edge, and behind it is what is behind it.
  if ( s.face == OWN && s.d < 0.0 ) {
    float warm = ( room.r - room.b ) / max( room.r, 0.02 );
    float felt = s.d + 0.20 * ( noise( s.at * 0.55 ) - 0.5 ) + 0.07 * ( noise( s.at * 2.3 ) - 0.5 );
    float film = max( smoothstep( 0.24, 0.42, warm ), smoothstep( 0.30, 0.18, lum( room ) ) ) * smoothstep( 0.0, - 0.05, s.d );
    film = mix( film, 1.0, smoothstep( - 0.13, - 0.17, felt ) );
    col = mix( col, room, film );
    pale *= 1.0 - film;
  }
  return vec4( col, 1.0 );
}

vec4 turnedChair( vec3 p, vec3 ray, float far, vec3 room ) {
  // Theirs is left as it is; it stands in the lamp's light, that's all.
  vec3 n = normalize( cross( dFdx( p ), dFdy( p ) ) );
  if ( dot( n, ray ) > 0.0 ) n = - n;
  if ( any( isnan( n ) ) ) n = - ray;
  float k = lampOn();
  return vec4( room * mix( vec3( 1.0 ), lampLight( p, n, 1.6 ) * 1.35, k ), 1.0 );
}
`,
};
