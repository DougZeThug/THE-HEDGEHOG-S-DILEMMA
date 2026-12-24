import type { Turn } from './head';

/**
 * Almost: the room is the set the film was photographed on. The wall behind its picture is a wider
 * photograph of that same set, by the same camera (scripts/rooms/plate.py): the rest of the window,
 * the fridge, the table, the lamp's flex; its paper goes round the other walls to the raw edge it
 * was cut to, and above it is the dark of the workshop. It is put there by hand, a torn piece at a
 * time, on twos, each first as bare wool, in the room's own light; then that light goes down and
 * the lamp's comes on, the picture's own with it, and nothing in it moves. At the end the room's
 * comes back, and the paper slides down strip by strip, the farthest first.
 */
export const ALMOST_TURN: Turn = {
  images: { uLamp: 'room/lamp', uDay: 'room/day', uPaper: 'room/paper', uBoards: 'room/boards' },
  glsl: /* glsl */ `
uniform sampler2D uLamp, uDay, uPaper, uBoards;

const float PIECE = 0.24, STRIP = 0.35932, STEPS = 55.0;
/** Up from the picture's middle: the paper's raw edge, and the foot of the set's back wall; and from there to where the set's upright lines would meet, under it (m). */
const float TOP = 1.614, FOOT = - 0.352, MEET = 5.775;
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

/** A place on the picture's wall in the photographs of it. */
vec2 onWall( vec2 at ) { return clamp( vec2( at.x / 5.1 + 0.5, ( at.y - uPic.x + 1.15 ) / 3.8 ), 0.002, 0.998 ); }

/** The other walls, as in a white room: the paper, and under it the set's boards, which come down from
    the height of its own floor to the room's as the eye comes round the corner. */
vec3 paperOf( Place s, vec2 at, vec2 dx, vec2 dy ) {
  float y = at.y - uPic.x, foot = max( FOOT - 0.36 * abs( s.p.z ) * step( float( s.face ), 2.5 ) - 9.0 * step( 2.5, float( s.face ) ), 0.0 - uPic.x );
  // (Folded over under its own foot: it is only stripes.)
  vec2 size = vec2( 4.0 * STRIP, 1.95 ), uv = vec2( at.x, max( y, - 0.52 - y ) + 0.29 ) / size;
  vec3 c = textureGrad( uPaper, uv, dx / size, dy / size ).rgb;
  float up = y - foot;
  vec3 paint = vec3( 0.592, 0.557, 0.494 ) * ( 0.94 + 0.12 * noise( at * vec2( 0.4, 3.0 ) ) );
  c = mix( c, paint * ( 1.0 - 0.35 * smoothstep( 0.052, 0.058, up ) ), smoothstep( 0.060, 0.056, up ) );
  return mix( c, vec3( 0.272, 0.209, 0.163 ) * ( 0.85 + 0.3 * noise( at.yx * vec2( 2.1, 0.2 ) ) ), smoothstep( 0.002, - 0.002, up ) );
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

  // It goes: each strip of the paper down behind its foot as it is let go, with what stood before
  // it, each board out from under them.
  float gone = 0.0, back = twos( uOut ), lamp = lampOn(), cut = smoothstep( TOP + 0.003, TOP - 0.003, s.at.y - uPic.x );
  // What is there, in the room's light, and (its picture's wall) by the lamp's.
  vec3 c = vec3( 0.0 ), lit = vec3( 0.0 );
  vec2 per = vec2( 1.0 / 5.1, 1.0 / 3.8 );
  if ( wall ) {
    // (Beside the picture the strips lean, as they do in it.)
    float y = s.at.y - uPic.x, lean = s.face == OWN ? ( 1.0 - smoothstep( 1.1, 2.55, abs( s.at.x ) ) ) / MEET : 0.0, up = 1.0 + lean * min( y, TOP );
    float strip = floor( s.at.x / up / STRIP - 0.148 ), far = sat( abs( ( strip + 0.648 ) * STRIP ) / 9.0 );
    float fall = sat( ( back - 0.18 - 0.52 * ( 1.0 - far ) * ( 0.62 + 0.55 * hash( strip + 3.0 ) ) ) / 0.26 );
    fall = fall * fall * 2.9;
    vec2 q = vec2( at.x * ( 1.0 + lean * min( y + fall, TOP ) ) / up, at.y + fall );
    c = paperOf( s, q, dx, dy );
    if ( s.face == OWN ) {
      vec2 uv = onWall( q );
      float on = smoothstep( 2.55, 2.40, abs( at.x ) );
      // (From behind the picture comes only paper: they stay where they are.)
      on *= 1.0 - step( 0.0, s.d ) * step( max( abs( q.x ) - uPic.y, abs( q.y - uPic.x ) - uPic.z ), 0.0 );
      c = mix( c, textureGrad( uDay, uv, dx * per, dy * per ).rgb, on );
      lit = textureGrad( uLamp, uv, dx * per, dy * per ).rgb * on;
    }
    gone = step( uPic.x + TOP, s.at.y + fall ) * step( 0.001, fall );
  } else if ( ! roof ) {
    float row = floor( ( s.p.z + 0.2 ) / 0.4 ), off = sat( ( back - 0.18 - 0.5 * ( 1.0 - row * 0.4 / uBox.w ) * ( 0.65 + 0.5 * hash( row + 40.0 ) ) ) / 0.3 );
    off = off * off * ( uBox.y - uBox.x + 0.1 );
    c = textureGrad( uBoards, vec2( at.x - off, at.y ) / 3.2, dx / 3.2, dy / 3.2 ).rgb;
    gone = step( s.p.x - uBox.x, off - 0.001 );
    cut = 1.0;
  } else cut = 0.0;

  float shade = s.face == OWN || roof ? 0.0 : chairBetween( s.p + s.n * 0.01, LAMP );
  // What it is lit by: the white room, while it is put together and taken down; then the lamp.
  vec3 daily = vec3( 1.18, 1.16, 1.12 ) * lightOn( room ), night = lampLight( s.p, s.n, 1.0 - 0.85 * shade ) * 1.2;
  if ( s.face == OWN ) night = WARM * ( 0.27 - 0.045 * s.p.y ) * 1.2 * smoothstep( 0.1, 1.9, s.d );
  // (Where the film is about to be, only the first, as it brings the lamp's with it; where it is on
  // part of a pixel, what that part leaves over.)
  float dark = lamp * ( 1.0 - part( s.d, dx, dy ) ) / max( 1.0 - lamp * part( s.d, dx, dy ), 1e-4 );
  if ( s.face != OWN ) dark = lamp;
  vec3 light = mix( daily, night, dark );
  vec3 bare = vec3( 0.86, 0.83, 0.76 ) * ( 0.80 + 0.45 * noise( at * vec2( 0.9, 5.3 ) + r1 ) * noise( at.yx * vec2( 1.3, 4.1 ) + r1 ) );
  vec3 col = mix( c, bare, wool ) * light + lit * dark;
  if ( s.face == FLOOR ) {
    // The table comes down the wall and on over the floor: lit there as it is at the wall's foot, all
    // along it, and further out as the floor is.
    vec2 foot = onWall( vec2( s.p.x, 0.02 ) );
    float soft = 3.0 + 3.0 * sat( s.p.z );
    vec3 boards = textureLod( uBoards, vec2( 0.5 ), 9.0 ).rgb;
    vec3 there = mix( textureLod( uDay, foot, soft ).rgb * daily, textureLod( uLamp, foot, soft ).rgb + 0.03, lamp ) / ( boards * light );
    col *= mix( there, vec3( 1.0 ), smoothstep( 0.0, 1.9, s.p.z ) );
  }
  // The edge of each piece, while there is nothing beside it yet; and the shade it throws.
  float seam = b - a;
  col = mix( col, bare * light * 1.12, 0.7 * smoothstep( 0.016, 0.004, seam ) * here * ( 1.0 - next ) );
  vec3 plaster = room * ( 1.0 - 0.40 * smoothstep( 0.035, 0.0, seam ) * next * ( 1.0 - here ) );
  // Over the paper there is no set: only the plaster, and as the room goes dark, the workshop.
  vec3 above = mix( room, WORKSHOP * ( 0.8 + 0.5 * noise( s.at * 0.13 ) ), lamp );
  if ( s.face == OWN || roof ) {
    // The flex, up to its hook.
    float x = s.p.x, up = s.face == OWN ? step( uPic.x + TOP, s.at.y ) : 0.0;
    float there = step( 0.45, twos( uIn ) ) * step( back, 0.6 );
    float flex = smoothstep( 0.0095, 0.0070, abs( x ) ) * up * there;
    float hook = roof ? smoothstep( 0.030, 0.026, length( s.p.xz - vec2( 0.0, 0.035 ) ) ) * there : 0.0;
    vec3 cord = vec3( 0.17, 0.16, 0.11 ) * ( 0.55 + 0.9 * smoothstep( 0.006, - 0.004, x ) );
    col *= 1.0 - 0.35 * smoothstep( 0.03, 0.0, abs( x - 0.022 ) ) * up * there;
    col = mix( col, cord, flex );
    above = mix( above, cord, max( flex, hook ) );
  }
  col = mix( above, mix( plaster, col, here * ( 1.0 - gone ) ), max( cut, 1.0 - here ) );
  col = mix( col, above, ( 1.0 - cut ) * lamp );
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
  joined = shown = lamp;
  // (The writing by it is gone before the wall is dark: half of it had turned to chalk.)
  hidden = smoothstep( 0.0, 0.3, lamp ) * smoothstep( 1.6, 0.4, s.d );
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
