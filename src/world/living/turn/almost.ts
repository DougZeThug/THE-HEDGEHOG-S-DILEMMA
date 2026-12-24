import type { Turn } from './head';

/**
 * Almost: the room is the set the film was photographed on. The wall behind its picture is a wider
 * photograph of that same set, by the same camera (scripts/rooms/plate.py): the rest of the window,
 * the fridge, the table, the lamp's flex, and on down over the floor the table's near edge, its legs
 * and the boards it stands on; its paper goes round the other walls to the raw edge it
 * was cut to, and above it is the dark of the workshop. It is put there by hand, a torn piece at a
 * time, on twos, each first as bare wool, in the room's own light; then that light goes down and
 * the lamp's comes on, the picture's own with it, and nothing in it moves. At the end the room's
 * comes back, and the paper slides down strip by strip, the farthest first.
 */
export const ALMOST_TURN: Turn = {
  images: { uLamp: 'room/lamp', uDay: 'room/day', uPaper: 'room/paper', uBoards: 'room/boards' },
  glsl: /* glsl */ `
uniform sampler2D uLamp, uDay, uPaper, uBoards;

const float PIECE = 0.24, STRIP = 0.35932;
/** Its pieces are all there by this much of the way in; and how many times, coming and going, the hand moves (twelve a second). */
const float PUT = 0.6, STEPS = 62.0, BACK = 108.0;
/** Up from the picture's middle: the paper's raw edge, and the foot of the set's back wall; and from there to where the set's upright lines would meet, under it (m). */
const float TOP = 1.614, FOOT = - 0.352, MEET = 5.775;
/** The set's floorboards: how far over the picture's middle they would meet (m), and how wide they are for each metre under that. */
const float BOARDS = 0.607, WIDE = 0.0704;
const vec3 LAMP = vec3( 0.0, 1.60, 0.75 ), WARM = vec3( 1.0, 0.85, 0.58 ), WORKSHOP = vec3( 0.050, 0.044, 0.041 );

/** On twos: the hand that puts the set together is photographed as they are. */
float twos( float k, float steps ) { return uStill > 0.5 ? k : floor( k * steps + 0.001 ) / steps; }

/** From the room's light to the lamp's, and back (0..1). */
float lampOn() { return smoothstep( PUT, 1.0, uIn ) * ( 1.0 - smoothstep( 0.0, 0.28, uOut ) ); }

/** The hanging lamp: under its rim, warm, and not far; round it, what comes back off the table. */
vec3 lampLight( vec3 p, vec3 n, float open ) {
  vec3 v = p - LAMP;
  float len = length( v ), cone = smoothstep( 0.12, - 0.28, v.y / len );
  float key = 0.98 * cone * ( 0.25 + 0.75 * max( dot( n, - v / len ), 0.0 ) ) / ( 1.0 + 0.28 * len * len );
  return WARM * ( key * open + 0.27 - 0.045 * p.y );
}

/** The room's light at another place in it, or, if that can't be seen from here, \`or_\`. */
float lightAt( vec3 p, float or_ ) {
  vec4 c = uTo * vec4( p - uEye, 1.0 );
  vec2 uv = c.xy / max( c.w, 1e-3 ) * 0.5 + 0.5;
  vec4 there = texture2D( tDiffuse, clamp( uv, 0.0, 1.0 ) );
  return c.w > 0.0 && uv == clamp( uv, 0.0, 1.0 ) && abs( there.a - 1.0 ) < 0.05 ? lightOn( there.rgb ) : or_;
}

/** A place on the picture's wall in the photographs of it: 5.1 m by 5.4, down to 2.75 m under its middle (past the wall's foot, seen over the floor). */
vec2 onWall( vec2 at ) { return clamp( vec2( at.x / 5.1 + 0.5, ( at.y - uPic.x + 2.75 ) / 5.4 ), 0.002, 0.998 ); }

/** The boards the set stands on: the room's go on from the photograph's, one from each, and lie flat
    and square by the time they are under the eye. Where a place is on them (along; which board, and
    how far over it), and \`down\`, where the photograph has it. */
vec2 boardAt( vec3 p, out vec2 down ) {
  vec3 way = p - uEye;
  down = ( uEye + way * ( uEye.z / max( - way.z, 1e-3 ) ) ).xy;
  vec3 floor_ = uEye + way * ( uEye.y / max( - way.y, 1e-3 ) );
  float meet = uPic.x + BOARDS;
  return vec2( floor_.z, mix( down.x / ( meet - down.y ), floor_.x / meet, smoothstep( 0.45, 1.0, floor_.z / uEye.z ) ) / WIDE );
}

/** The other walls, as in a white room: the paper, and under it the set's boards, which come down from
    the height of its own floor to the room's as the eye comes round the corner. From where, for each place. */
float footOf( Place s ) {
  return max( FOOT - 0.36 * abs( s.p.z ) * step( float( s.face ), 2.5 ) - 9.0 * step( 2.5, float( s.face ) ), - uPic.x );
}
vec3 paperOf( Place s, vec2 at, vec2 dx, vec2 dy ) {
  float y = at.y - uPic.x, up = y - footOf( s );
  // (Folded over under its own foot: it is only stripes.)
  vec2 size = vec2( 4.0 * STRIP, 1.95 ), uv = vec2( at.x, max( y, - 0.52 - y ) + 0.29 ) / size;
  vec3 c = textureGrad( uPaper, uv, dx / size, dy / size ).rgb;
  vec3 paint = vec3( 0.592, 0.557, 0.494 ) * ( 0.94 + 0.12 * noise( at * vec2( 0.4, 3.0 ) ) );
  return mix( c, paint * ( 1.0 - 0.35 * smoothstep( 0.052, 0.058, up ) ), smoothstep( 0.060, 0.056, up ) );
}

vec4 turned( Place s, vec3 room ) {
  if ( behind && lampOn() >= 1.0 ) { joined = shown = 1.0; return vec4( 0.0 ); }
  bool wall = s.face <= FAR, roof = s.face == CEILING;
  // The pieces, torn: whose place this is, and whose it nearly is.
  vec2 one = vec2( 0.0 ), two = one;
  float a = 9.0, b = 9.0;
  // (Once it is all there, there are no pieces.)
  bool pieces = uIn < PUT + 0.04 && uStill < 0.5;
  vec2 q = s.at, g = q;
  if ( pieces ) {
    q += 0.075 * ( vec2( noise( s.at * 0.37 ), noise( s.at.yx * 0.37 + 0.5 ) ) - 0.5 ) + 0.022 * ( vec2( noise( s.at * 2.1 ), noise( s.at.yx * 2.1 + 0.5 ) ) - 0.5 );
    g = floor( q / PIECE );
  }
  if ( pieces ) for ( int j = - 1; j <= 1; j ++ ) for ( int i = - 1; i <= 1; i ++ ) {
    vec2 id = g + vec2( i, j );
    vec2 c = ( id + 0.5 + 0.8 * ( vec2( hash2( id ), hash2( id + 71.3 ) ) - 0.5 ) ) * PIECE;
    float d = length( q - c );
    if ( d < a ) { b = a; two = one; a = d; one = c; } else if ( d < b ) { b = d; two = c; }
  }
  float r1 = hash2( floor( one * 97.0 ) ), r2 = hash2( floor( two * 97.0 ) );
  float d1 = fromPicture( s.face, vec3( one.x, 0.0, one.y ), one ) + 0.55 * r1, d2 = fromPicture( s.face, vec3( two.x, 0.0, two.y ), two ) + 0.55 * r2;
  // (All of it first; then the lamp.)
  float k = twos( sat( uIn / PUT ), STEPS ), got = reach( k );
  float here = step( d1, got ), next = step( d2, got );
  // (Bare wool a moment, then its own colour.)
  float wool = 1.0 - step( d1, reach( max( k - 6.0 / STEPS, 0.0 ) ) ), new_ = 1.0 - step( d1, reach( max( k - 2.0 / STEPS, 0.0 ) ) );
  if ( uIn >= PUT ) wool = new_ = 0.0;
  if ( uStill > 0.5 ) { here = next = 1.0; wool = new_ = 0.0; }
  // A piece just put down is nudged into its place.
  vec2 at = s.at + new_ * 0.014 * ( vec2( r1, hash( r1 * 7.0 ) ) - 0.5 );
  vec2 dx = dFdx( s.at ), dy = dFdy( s.at );
  if ( max( length( dx ), length( dy ) ) > 0.3 ) dx = dy = vec2( 0.0 );

  // It goes: each strip of the paper down behind its foot as it is let go, with what stood before
  // it, each board out from under them.
  float gone = 0.0, back = twos( uOut, BACK ), lamp = lampOn(), cut = smoothstep( TOP + 0.003, TOP - 0.003, s.at.y - uPic.x );
  // What is there, in the room's light, and (its picture's wall) by the lamp's.
  vec3 c = vec3( 0.0 ), lit = vec3( 0.0 );
  vec2 per = vec2( 1.0 / 5.1, 1.0 / 5.4 );
  // How far down past the wall's foot the photograph goes (m); and where in it this is. On the floor
  // that is where the eye would see it if the wall went on down: no line in it bends at the foot.
  float reach_ = 2.75 - uPic.x;
  vec2 down = vec2( 0.0 ), board = down;
  // (Its floor comes up the foot of the walls, as far as it does in it: 1 there, and on the floor.)
  float under = 0.0;
  if ( wall ) {
    // (Beside the picture the strips lean, as they do in it.)
    float y = s.at.y - uPic.x, lean = s.face == OWN ? ( 1.0 - smoothstep( 1.1, 2.55, abs( s.at.x ) ) ) / MEET : 0.0, up = 1.0 + lean * min( y, TOP );
    float strip = floor( s.at.x / up / STRIP - 0.148 ), far = sat( abs( ( strip + 0.648 ) * STRIP ) / 9.0 );
    float fall = sat( ( back - 0.30 - 0.44 * ( 1.0 - far ) * ( 0.62 + 0.55 * hash( strip + 3.0 ) ) ) / 0.18 );
    fall = fall * fall * 2.9;
    vec2 q = vec2( at.x * ( 1.0 + lean * min( y + fall, TOP ) ) / up, at.y + fall );
    // (From behind the picture comes only paper: they stay where they are.)
    float only = step( 0.001, fall ) * ( s.face == OWN ? step( max( abs( q.x ) - uPic.y, abs( q.y - uPic.x ) - uPic.z ), 0.0 ) : 0.0 );
    under = smoothstep( 0.002, - 0.002, q.y - uPic.x - footOf( s ) ) * ( 1.0 - only );
    board = boardAt( s.p + vec3( 0.0, fall, 0.0 ), down );
    c = paperOf( s, q, dx, dy );
    // (Past the photograph's ends its lamplight goes on, and round the corner.)
    lit = textureLod( uLamp, onWall( vec2( clamp( q.x, - 2.35, 2.35 ), q.y ) ), 5.0 ).rgb * ( s.face == OWN ? 1.0 : smoothstep( 1.6, 0.0, s.p.z ) );
    if ( s.face == OWN ) {
      vec2 uv = onWall( q );
      float on = smoothstep( 2.55, 2.40, abs( at.x ) ) * ( 1.0 - only );
      c = mix( c, textureGrad( uDay, uv, dx * per, dy * per ).rgb, on );
      lit = mix( lit, textureGrad( uLamp, uv, dx * per, dy * per ).rgb, on );
    }
    gone = step( uPic.x + TOP, s.at.y + fall ) * step( 0.001, fall );
  } else if ( ! roof ) {
    // (They go away under the feet, the outer ones first.)
    board = boardAt( s.p, down );
    float which = floor( board.y ), off = sat( ( back - 0.30 - 0.42 * ( 1.0 - sat( abs( which + 0.5 ) / 26.0 ) ) * ( 0.65 + 0.5 * hash( which + 40.0 ) ) ) / 0.21 );
    off = off * off * ( uBox.w + 0.1 );
    if ( off > 0.0 ) {
      board.x = boardAt( s.p - vec3( 0.0, 0.0, off ), down ).x;
      down.x = board.y * WIDE * ( uPic.x + BOARDS - down.y );
    }
    under = 1.0;
    gone = step( s.p.z, off - 0.001 );
    cut = 1.0;
  } else cut = 0.0;
  board /= vec2( 1.6, 8.0 );
  vec2 bx = dFdx( board ), by = dFdy( board );
  if ( max( length( bx ), length( by ) ) > 0.2 ) bx = by = vec2( 0.0 );

  float shade = s.face == OWN || roof ? 0.0 : chairBetween( s.p + s.n * 0.01, LAMP );
  // What it is lit by: the white room, while it is put together and taken down; then the lamp.
  // (The room's skirting is in its own shade: the light goes over it from the wall to the floor.
  // And by the picture's wall the others are as far out of the lamp's as the ends of that one.)
  float open = 1.0 - 0.85 * shade, daily_ = lightOn( room );
  if ( wall ) {
    if ( lamp < 1.0 && s.p.y < 0.4 && s.face != FAR ) {
      vec3 in_ = s.p + s.n * 0.1;
      float over = s.p.y < 0.115 ? lightAt( vec3( s.p.x, 0.125, s.p.z ), daily_ ) : daily_;
      daily_ = mix( over, lightAt( vec3( in_.x, 0.0, in_.z ), over ), smoothstep( 0.4, 0.0, s.p.y ) );
    }
    open *= smoothstep( - 0.2, 1.8, s.p.z );
  } else if ( ! roof && lamp < 1.0 ) {
    vec2 in_ = clamp( s.p.xz, vec2( uBox.x, 0.0 ) + 0.1, vec2( uBox.y, uBox.w ) - 0.1 );
    if ( in_ != s.p.xz ) daily_ = lightAt( vec3( in_.x, 0.0, in_.y ), daily_ );
  }
  vec3 daily = vec3( 1.18, 1.16, 1.12 ) * daily_, night = lampLight( s.p, s.n, open ) * 1.2;
  vec3 beyond = WARM * ( 0.27 - 0.045 * s.p.y ) * 1.2 * smoothstep( 0.1, 1.9, s.face == FLOOR ? fromPicture( OWN, vec3( down, 0.0 ), down ) : s.d );
  if ( s.face == OWN ) night = beyond;
  // (Where the film is about to be, only the first: it brings the lamp's with it.)
  float dark = s.face == OWN && s.d < 0.0 ? 0.0 : lamp;
  vec3 light = mix( daily, night, dark );
  vec3 bare = vec3( 0.86, 0.83, 0.76 );
  if ( pieces ) bare *= ( 0.80 + 0.45 * noise( at * vec2( 0.9, 5.3 ) + r1 ) * noise( at.yx * vec2( 1.3, 4.1 ) + r1 ) );
  vec3 col = mix( c, bare, wool ) * light + lit * dark;
  if ( under > 0.0 ) {
    // The table goes on over the floor as it is in the photograph, to its near edge, and its shadow
    // under it; past that the room's own boards, lit first as the nearest of those are, then as the floor is.
    float photo = smoothstep( 0.98, 0.55, - down.y / reach_ ) * smoothstep( 2.5, 1.9, abs( down.x ) ) * step( s.ray.z, - 1e-3 );
    vec2 last = onWall( clamp( s.ray.z < - 1e-3 ? down : vec2( 9.0 * sign( s.ray.x ), - 9.0 ), vec2( - 2.2, - 0.9 * reach_ ), vec2( 2.2, uPic.x + FOOT ) ) );
    vec3 usual = light;
    if ( wall ) usual = mix( daily, lampLight( vec3( s.p.x, 0.0, s.p.z ), vec3( 0.0, 1.0, 0.0 ), 1.0 - 0.85 * shade ) * 1.2, dark );
    vec3 ground = usual;
    float near = smoothstep( 3.2, 0.6 * reach_, s.p.z );
    if ( near > 0.0 ) {
      vec3 there = mix( textureLod( uDay, last, 5.0 ).rgb * daily, textureLod( uLamp, last, 5.0 ).rgb + 0.012, dark ) / textureLod( uBoards, vec2( 0.5 ), 9.0 ).rgb;
      ground = mix( ground, there * ( 1.0 - 0.6 * shade * dark ), near );
    }
    // (Bare wool has none of the boards' colour yet: by the edges of the photograph it was blue.)
    if ( photo < 1.0 ) ground = mix( textureGrad( uBoards, board, bx, by ).rgb * ground, bare * usual, wool );
    if ( photo > 0.0 ) {
      vec2 ox = dFdx( down ) * per, oy = dFdy( down ) * per;
      if ( max( length( ox ), length( oy ) ) > 0.05 ) ox = oy = vec2( 0.0 );
      vec3 day_ = textureGrad( uDay, onWall( down ), ox, oy ).rgb, lit_ = textureGrad( uLamp, onWall( down ), ox, oy ).rgb;
      ground = mix( ground, mix( mix( day_, bare, wool ) * daily, ( lit_ + day_ * beyond ) * ( 1.0 - 0.6 * shade ), dark ), photo );
    }
    col = mix( col, ground, under );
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
    float there = step( 0.45, uIn ) * step( back, 0.62 );
    float flex = smoothstep( 0.0095, 0.0070, abs( x ) ) * up * there;
    float hook = roof ? smoothstep( 0.030, 0.026, length( s.p.xz - vec2( 0.0, 0.035 ) ) ) * there : 0.0;
    // (As it is in the photograph: black, over the lamp.)
    vec3 cord = vec3( 0.169, 0.157, 0.145 ) * mix( daily, vec3( 0.06 ), lamp );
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
  // (They are of one thing, to within half a centimetre.)
  most = 0.25; grain = 0.1;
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
