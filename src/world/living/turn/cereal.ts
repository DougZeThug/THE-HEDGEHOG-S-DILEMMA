import type { Turn } from './head';

/**
 * Cereal for dinner: the room is coloured in (scripts/rooms/cereal.ts). The drawing's own three
 * pencils run out of it: the outlines of a kitchen first, then its colours in fast patches of
 * strokes with the paper showing, over the walls and the floor to the chair. At the laugh they go
 * over the lines. A pane of late sun, the drawing's, lies over the wall and slides down it.
 */
export const CEREAL_TURN: Turn = {
  images: { uWalls: 'room/walls', uWallsWhen: 'room/walls-when', uFloor: 'room/floor', uFloorWhen: 'room/floor-when' },
  later: { uWalls: 'room/later', uWallsWhen: 'room/later-when' },
  data: ['uWallsWhen', 'uFloorWhen'],
  glsl: /* glsl */ `
uniform sampler2D uWalls, uWallsWhen, uFloor, uFloorWhen;

/** What the pencils let through of the paper: the colouring laid by \`k\`, the lines by \`l\`. */
vec3 pencils( vec4 c, vec2 when, float k, float l ) {
  float lead = smoothstep( when.g, when.g + 0.03, l );
  vec3 colour = c.rgb / max( c.a, 0.2 );
  return mix( 1.0, c.a, lead ) * mix( vec3( 1.0 ), colour, smoothstep( when.r, when.r + 0.025, k ) );
}
/** How far the colouring has got (x) and the lines (y): the last laid are the first to go. */
vec2 laid() {
  float gone = smoothstep( 0.0, 0.85, uOut );
  return vec2( min( 0.88 * sat( uIn * 1.2 - 0.2 ), 0.9 * ( 1.0 - gone ) ), min( uIn * 1.7, 1.2 * ( 1.0 - smoothstep( 0.62, 1.0, uOut ) ) ) );
}

/** The strokes that go over the lines at the laugh: in the colour of what they go out of. */
vec3 over( float wax, vec2 at ) {
  vec3 c = at.x > 1.0 && at.x < 2.3 ? vec3( 0.36, 0.52, 0.70 ) : at.y > 3.1 && at.x > 2.0 ? vec3( 1.0, 0.86, 0.47 )
    : at.y > 1.98 ? vec3( 0.75, 0.33, 0.26 ) : vec3( 0.81, 0.56, 0.24 );
  float when = 0.8 * noise( at * 0.13 + 0.4 ) * ( 1.0 - uStill );
  return mix( vec3( 1.0 ), c, wax * smoothstep( when, when + mix( 0.12, 1.0, uStill ), uBeat ) * ( 1.0 - smoothstep( 0.0, 0.12, uOut ) ) );
}

/** The late sun through the kitchen's window, that is out of sight on the right: four panes of it, slanted, going down. */
float sun( vec3 p ) {
  // (With motion reduced it stays where it is.)
  float t = mix( sat( ( uTime - 3.0 ) / 19.0 ), 0.4, uStill ), far = 3.4 - p.x, soft = 0.03 + 0.012 * far;
  vec2 q = vec2( p.z + 0.35 * far - 0.80 - 0.07 * t, p.y + 0.36 * far - ( uPic.x + 1.12 - 0.85 * t ) );
  vec2 size = vec2( 0.82, 1.35 );
  vec2 in_ = smoothstep( vec2( 0.0 ), vec2( soft * 0.4, soft ), q ) * smoothstep( vec2( 0.0 ), vec2( soft * 0.4, soft ), size - q );
  float bars = smoothstep( 0.012, 0.012 + soft * 0.4, abs( q.x - 0.45 ) ) * smoothstep( 0.03, 0.03 + soft, abs( q.y - 0.93 ) );
  return in_.x * in_.y * bars * smoothstep( 0.05, 0.6, uIn ) * ( 1.0 - smoothstep( 0.0, 0.7, uOut ) );
}
vec3 light( vec3 c, vec3 p, float much ) {
  vec3 warm = mix( vec3( 1.62, 1.36, 0.98 ), vec3( 1.42, 1.14, 0.84 ), uAfter );
  vec3 rest = mix( vec3( 1.0 ), mix( vec3( 1.14, 1.09, 1.0 ), vec3( 0.96, 0.95, 0.96 ), uAfter ), sat( uIn * 1.5 ) * ( 1.0 - uOut ) );
  return c * mix( rest, warm, much * sun( p ) );
}

vec4 turned( Place s, vec3 room ) {
  vec2 k = laid();
  vec3 on;
  if ( s.face <= FAR ) {
    // One corner was never coloured in (behind them, on the right), nor much round it.
    float missed = smoothstep( 4.9, 6.2, s.at.x + 1.1 * noise( s.at * 0.23 ) ) + smoothstep( 5.6, 6.6, - s.at.x + noise( s.at * 0.19 ) );
    // On the picture's own table more lightly, over its strokes, so there is no place where they leave
    // off (it was a patch); and not on its bowls, that a child would have gone round.
    float off = 9.0, bowls = 0.0;
    if ( s.face == OWN ) {
      vec2 e = abs( s.at - vec2( 0.008, uPic.x - 0.243 ) ) - vec2( 0.565, 0.143 );
      off = max( e.x, e.y ) + 0.05 * ( noise( s.at * vec2( 0.7, 9.0 ) ) - 0.5 );
      bowls = 1.0 - smoothstep( 0.85, 1.15, length( ( s.at - vec2( 0.045, uPic.x - 0.265 ) ) / vec2( 0.32, 0.115 ) ) + 0.3 * ( noise( s.at * vec2( 0.9, 7.0 ) ) - 0.5 ) );
    }
    missed += bowls;
    float soft = mix( 0.34, 0.62, smoothstep( - 0.05, 0.05, off ) ) + 0.38 * smoothstep( 0.0, 0.75, off );
    s.at.x = round_( s );
    // The table's edge meets the picture's, wherever on its wall that is.
    float y = s.at.y + ( 1.84 - uPic.x ) * smoothstep( 0.0, 1.0, s.at.y ) * smoothstep( 3.6, 2.8, s.at.y );
    vec2 q = vec2( ( s.at.x + 3.4 ) / 8.0, y / 3.6 );
    vec2 dx = dFdx( s.at ) / vec2( 8.0, 3.6 ), dy = dFdy( s.at ) / vec2( 8.0, 3.6 );
    if ( max( length( dx ), length( dy ) ) > 0.05 ) dx = dy = vec2( 0.0 );
    q.y = clamp( q.y, 0.002, 0.998 );
    vec3 when = textureGrad( uWallsWhen, q, dx, dy ).rgb;
    on = pow( pencils( textureGrad( uWalls, q, dx, dy ), when.rg, k.x - missed, k.y - missed * 0.8 ), vec3( soft ) ) * over( when.b * sat( 1.0 - missed ), vec2( mod( s.at.x + 3.4, 8.0 ) - 3.4, y ) );
  } else {
    bool under = s.face == FLOOR;
    vec2 q = under ? s.p.xz / 3.2 : s.p.zx / 4.6 + 0.37;
    vec4 c = texture2D( uFloor, q );
    vec2 when = texture2D( uFloorWhen, q ).rg;
    float far = s.p.z / uBox.w, missed = under ? 0.0 : smoothstep( 1.0, 3.0, s.p.z + 0.35 * abs( s.p.x ) + 2.2 * noise( s.p.xz * 0.2 ) );
    if ( under ) on = pencils( c, vec2( when.r * 0.45 + 0.36 * far, when.g ), k.x, k.y );
    else {
      // (Overhead, the wall's cream carried on as far as an arm would go.)
      float thick = sat( 1.6 * ( 1.0 - lum( c.rgb / max( c.a, 0.2 ) ) ) );
      on = pencils( vec4( mix( vec3( 1.0 ), vec3( 0.97, 0.87, 0.66 ), thick ), 1.0 ), vec2( 0.4 + when.r * 0.45, 2.0 ), k.x - missed, 0.0 );
    }
  }
  vec3 c = light( room * on, s.p, s.face == CEILING ? 0.0 : 1.0 );
  return vec4( c, 1.0 );
}

vec4 turnedChair( vec3 p, vec3 ray, float far, vec3 room ) {
  vec2 k = laid(), q = vec2( p.y, p.x * 0.8 + p.z ) / 2.1;
  vec3 on = pencils( texture2D( uFloor, q ), vec2( 0.45 + 0.35 * texture2D( uFloorWhen, q ).r, 2.0 ), k.x, 0.0 );
  return vec4( light( room * on * 1.05, p, 1.0 ), 1.0 );
}
`,
};
