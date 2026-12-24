import type { Turn } from './head';

/**
 * The bedroom: under the sheet. Linen is drawn up out of the bed, over their head and down the
 * walls, so that the room has no corners and a lower ceiling; the morning comes through it from
 * where the window is, and the drawing is seen out from under its hem. Once, when the curtain is
 * heard to lift, one billow goes over; then it is still. A cloth in the room, not on its walls: it
 * hangs in front of them (scripts/rooms/linen.py has its folds).
 */
export const BEDROOM_TURN: Turn = {
  images: { uLinen: 'room/linen' },
  data: ['uLinen'],
  glsl: /* glsl */ `
uniform sampler2D uLinen;

vec2 middle() { return vec2( ( uBox.x + uBox.y ) * 0.5, uBox.w * 0.5 ); }
/** How far in from the foot of the sheet a place on the floor is (m): it comes down at the walls, round at the corners. */
float inFrom( vec2 q ) {
  float m = min( min( q.x - uBox.x, uBox.y - q.x ), min( q.y, uBox.w - q.y ) );
  vec2 e = max( abs( q - middle() ) - vec2( ( uBox.y - uBox.x ) * 0.5, uBox.w * 0.5 ) + 0.9, 0.0 );
  return e.x + e.y > 0.0 ? min( m, 0.9 - length( e ) ) : m;
}
/** How high the sheet is over a place on the floor: down at the walls, and hanging a little between where it is held. */
float over( vec2 q ) {
  float m = inFrom( q );
  float hang = 0.17 * sin( q.x * 1.35 + 0.8 ) * sin( q.y * 1.15 + 0.4 ) + 0.09 * sin( q.x * 2.3 - q.y * 1.7 );
  float b = uBeat * ( 1.0 - uStill ), at = q.x - mix( 3.4, - 3.6, b ) + 0.5 * sin( q.y * 0.9 );
  return ( 2.62 + hang + 0.42 * sin( 3.1416 * b ) * exp( - at * at / 1.1 ) ) * ( 1.0 - exp( - max( m, 0.0 ) / 0.17 ) );
}
/** Out from under its hem, round the picture (under 0: open). */
float hem( vec2 q ) {
  vec2 r = vec2( uPic.y + 0.42, uPic.x + uPic.z + 0.42 );
  vec2 a = vec2( abs( q.x - 0.04 * sin( q.y * 3.0 ) ) / r.x, max( q.y, 0.0 ) / ( r.y + 0.05 * sin( q.x * 4.0 + 1.0 ) ) );
  return ( pow( pow( a.x, 3.2 ) + pow( a.y, 3.2 ), 1.0 / 3.2 ) - 1.0 ) * min( r.x, r.y );
}
/** How far from the picture it has been drawn (m); going, how far it has been drawn off, over them and behind; and how much of its folds are left. */
float drawn() { return uOut > 0.0 ? 9.0 : reach( uIn ) - 0.1; }
// (At a walk for as far as they see it go, and quicker once it is over their head.)
float off_() { float x = sat( uOut * 1.1 - 0.1 ); return - 0.6 + 4.2 * x * x / ( x + 0.08 ) + 6.1 * x * x * x * x * x; }
float folded() { return 1.0 - 0.85 * smoothstep( 0.0, 0.4, uOut ); }

/** Its edge, as it is drawn up: slack here, taut there. */
float wavy( vec3 p ) {
  vec2 a = normalize( p + 1e-4 ).xy;
  return ( 1.0 - 0.6 * smoothstep( 0.0, 0.5, uOut ) ) * ( 0.8 * ( noise( a * 0.055 + 0.2 ) - 0.5 ) + 0.22 * ( noise( a * 0.13 + 0.7 ) - 0.5 ) );
}

vec3 windowAt() { return vec3( uPic.y + 1.25, 2.15, 0.1 ); }
/** Linen with the morning (or a sunset) behind it. */
vec3 linen( vec3 p, vec3 n, float high, float weave ) {
  vec3 to = windowAt() - p;
  float d = length( to ), glow = 1.15 * exp( - d * d / 7.0 ) + 0.34 / ( 1.0 + 0.10 * d * d );
  float side = 0.5 + 0.5 * dot( n, to / d );
  vec3 cool = mix( vec3( 0.655, 0.675, 0.70 ), vec3( 0.37, 0.37, 0.475 ), uAfter ), warm = mix( vec3( 1.06, 0.985, 0.845 ), vec3( 1.02, 0.66, 0.42 ), uAfter );
  float k = sat( glow * 0.78 + 0.62 * ( side - 0.42 ) );
  vec3 c = mix( cool, warm, k );
  // Where it lies double, less comes through; and a thread of light down each crease.
  c *= mix( 1.07, 0.80, high * folded() ) * ( 1.0 + 0.10 * ( weave - 0.5 ) );
  return c * ( 0.90 + 0.22 * glow );
}

/** The sheet as it hangs, its folds going out from the middle of the room and down (\`down_\`: how far, in its image); \`lies\`: the way it faces where it is, on the floor or as it hangs. */
vec3 hanging( vec3 p, vec3 n, float down_, vec3 lies ) {
  vec2 r = p.xz - middle();
  float turn_ = atan( r.x, - r.y ), rad = length( r );
  vec2 q = vec2( turn_ / 6.28318 * 3.0, down_ );
  vec3 across = normalize( vec3( - r.y, 0.0, r.x ) ), down = normalize( cross( n, across ) );
  // (Its size on the screen is the cloth's, which goes on where the way round begins again and where it
  // comes down on the bed: a hairline ran along both.)
  float far = length( p - uEye );
  vec3 ray = ( p - uEye ) / far, px = stepOn( lies, ray, far, rayX ), py = stepOn( lies, ray, far, rayY );
  // (On the bed it runs in over it, not down.)
  vec3 runs = lies.y > 0.5 ? n : down;
  vec2 per = vec2( 0.4775 / max( rad, 0.1 ), 0.2041 );
  vec3 f = textureGrad( uLinen, q, vec2( dot( px, across ), dot( px, runs ) ) * per, vec2( dot( py, across ), dot( py, runs ) ) * per ).rgb;
  vec2 lean = ( f.rg - 0.5 ) * 2.6 * folded() * smoothstep( 0.15, 1.6, rad );
  n = normalize( n + across * lean.x + down * lean.y );
  float weave = 0.5 * ( noise( vec2( ( p.x + p.z ) * 11.0, p.y * 0.8 + rad * 0.5 ) ) + noise( vec2( ( p.x - p.z ) * 0.7, ( p.y + rad ) * 11.0 ) ) );
  return linen( p, n, f.b, weave );
}

vec4 turned( Place s, vec3 room ) {
  float far = length( s.p - uEye ), step_ = far / 22.0, t = 0.0;
  bool in_ = false;
  for ( int i = 0; i < 22; i ++ ) {
    t += step_;
    vec3 p = uEye + s.ray * t;
    if ( p.y > over( p.xz ) ) { in_ = true; break; }
  }
  float front = drawn(), over_ = 0.0;
  vec3 c = room, hung = vec3( 0.0 );
  if ( in_ ) {
    float a = t - step_, b = t;
    for ( int i = 0; i < 7; i ++ ) {
      float m = ( a + b ) * 0.5;
      vec3 p = uEye + s.ray * m;
      if ( p.y > over( p.xz ) ) b = m; else a = m;
    }
    vec3 p = uEye + s.ray * b;
    // Seen out from under it, the room is as it is, in the shade of the hem.
    float out_ = max( hem( p.xy ), p.z - 0.9 );
    float along = length( p - vec3( 0.0, uPic.x, 0.0 ) ) - uPic.y + wavy( p - vec3( 0.0, uPic.x, 0.0 ) );
    float edge = min( out_, uOut > 0.0 ? along - off_() : front - along );
    vec2 e = vec2( 0.03, 0.0 );
    vec3 n = normalize( vec3( over( p.xz + e.xy ) - over( p.xz - e.xy ), - 2.0 * e.x, over( p.xz + e.yx ) - over( p.xz - e.yx ) ) );
    // (As wide as a pixel is there: its seams were dashes where it hangs edge on.)
    float px = b * length( fwidth( s.ray ) ) / max( abs( dot( n, s.ray ) ), 0.2 );
    over_ = sat( 0.5 + edge / max( px, 0.006 ) );
    if ( over_ > 0.0 ) {
      hung = hanging( p, n, 1.0 - 0.5 * min( length( p.xz - middle() ) / 2.9, 1.0 ) - 0.5 * sat( ( 2.45 - p.y ) / 2.45 ), n );
      // Its hem: turned over twice, and stitched.
      float turned_ = smoothstep( 0.075 + 0.5 * px, 0.070 - 0.5 * px, edge ), seam = 0.004 + 0.7 * px;
      hung *= mix( 1.0, 0.90, turned_ ) * ( 1.0 - 0.28 * min( 0.006 / seam, 1.0 ) * smoothstep( seam, seam * 0.3, abs( edge - 0.073 ) ) ) * ( 1.0 + 0.10 * smoothstep( 0.012, 0.0, edge ) );
    }
    if ( over_ < 1.0 ) {
      // Its shade on what is behind it.
      c = room * ( 1.0 - 0.34 * smoothstep( - 0.55, 0.0, edge ) * sat( front * 2.0 ) );
      // (And the morning on the wall there.)
      c *= mix( vec3( 1.0 ), mix( vec3( 1.62, 1.56, 1.42 ), vec3( 1.36, 1.02, 0.78 ), uAfter ), sat( uIn * 1.4 ) * ( 1.0 - uOut ) );
    }
  }
  if ( s.face == FLOOR && over_ < 1.0 ) {
    // What one is sitting on: the bed's own sheet, rumpled. (Out to the walls, where the other is open too.)
    float along = length( s.p - vec3( 0.0, 0.0, 0.0 ) ) - uPic.y + wavy( s.p - vec3( 0.0, uPic.x, 0.0 ) ), edge = uOut > 0.0 ? along - off_() - 0.6 * sat( uOut * 6.0 ) : front - along - 0.4;
    vec3 f = mix( vec3( 0.5, 0.5, 0.4 ), texture2D( uLinen, vec2( s.p.x * 0.13 + 0.03 * s.p.z, s.p.z * 0.13 ) ).rgb, folded() );
    vec3 n = normalize( vec3( ( f.r - 0.5 ) * 1.0, 1.0, ( f.g - 0.5 ) * 1.0 ) );
    float weave = 0.5 * ( noise( vec2( s.p.x * 9.0, s.p.z * 0.7 ) ) + noise( vec2( s.p.x * 0.7, s.p.z * 9.0 ) ) );
    vec3 cloth = linen( s.p, n, f.b, weave ) * 0.94 * clamp( lum( room ) / 0.47, 0.76, 1.08 );
    // Where it comes down it is the same cloth, its folds running out over the bed.
    float m = max( inFrom( s.p.xz ), 0.0 );
    vec2 e = vec2( 0.02, 0.0 ), in_ = vec2( inFrom( s.p.xz + e.xy ) - inFrom( s.p.xz - e.xy ), inFrom( s.p.xz + e.yx ) - inFrom( s.p.xz - e.yx ) );
    vec3 wall = normalize( vec3( in_.x, 1e-3, in_.y ) );
    cloth = mix( cloth, hanging( s.p, wall, 0.5 * m / 2.45, s.n ), ( 1.0 - smoothstep( 0.0, 1.6, m ) ) * smoothstep( 0.0, 0.3, max( hem( vec2( s.p.x, 0.0 ) ), s.p.z - 0.9 ) ) );
    c = mix( room * ( 1.0 - 0.3 * smoothstep( - 0.4, 0.0, edge ) * sat( front * 2.0 ) ), cloth, smoothstep( 0.0, 0.006, edge ) );
  }
  return vec4( mix( c, hung, over_ ), 1.0 );
}

vec4 turnedChair( vec3 p, vec3 ray, float far, vec3 room ) {
  float k = smoothstep( 0.3, 0.8, uIn ) * ( 1.0 - smoothstep( 0.4, 1.0, uOut ) );
  return vec4( room * mix( vec3( 1.0 ), mix( vec3( 1.42, 1.38, 1.30 ), vec3( 1.30, 0.98, 0.82 ), uAfter ), k ), 1.0 );
}
`,
};
