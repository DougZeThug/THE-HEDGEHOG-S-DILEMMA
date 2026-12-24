import type { Turn } from './head';

/**
 * The door, slightly open: the room is dark, and there is a door in it. The drawn gap's light goes
 * down to the floor and up to a lintel, at a door's real size: one blade of a landing's light, a
 * thread of it over and under the door, and what comes through: over the floor, to the chair, and
 * up the wall behind. When they stop outside, all of it dims together, and stays dim.
 */
export const DOOR_TURN: Turn = {
  images: {},
  glsl: /* glsl */ `
const float LINTEL = 2.03, AJAR = 0.09, LEAF = 0.80;
const vec3 BULB = vec3( 1.0, 0.80, 0.52 );

float gapAt() { return uPic.y * 0.291; }
/** How much light there is through the door now, and how dark it is without. */
float bulb() { return smoothstep( 0.0, 0.5, uIn ) * ( 1.0 - 0.64 * uBeat ) * ( 1.0 - smoothstep( 0.0, 0.5, uOut ) ); }
float dark() { return smoothstep( 0.0, 0.95, uIn ) * ( 1.0 - smoothstep( 0.5, 1.0, uOut ) ); }

/** Where the bulb is on the landing: so that what comes through the gap lies toward the chair. */
vec3 landing() {
  float x = gapAt(), deep = 0.8;
  vec2 chair = vec2( ( uBox.x + uBox.y ) * 0.5, uBox.w * 0.5 );
  return vec3( x + clamp( ( x - chair.x ) / chair.y, - 1.2, 1.2 ) * deep, 2.35, - deep );
}
/** What of the landing's light comes through the gap to a place in the room, facing \`n\`. */
float through( vec3 p, vec3 n ) {
  vec3 l = landing();
  float s = p.z / ( p.z - l.z );
  vec2 q = mix( p.xy, l.xy, s );
  float soft = 0.004 + 0.012 * s, x = q.x - gapAt();
  // (It gets as far as it has got: over the floor, then up the wall behind.)
  float got = 9.0 * smoothstep( 0.3, 1.0, uIn );
  float in_ = smoothstep( - AJAR * 0.5 - soft, - AJAR * 0.5 + soft, x ) * smoothstep( AJAR * 0.5 + soft, AJAR * 0.5 - soft, x )
    * smoothstep( LINTEL + soft * 2.0, LINTEL - soft * 2.0, q.y ) * smoothstep( got, got - 0.8, p.z + p.y * step( 0.95, p.z / uBox.w ) );
  vec3 to = l - p;
  float d = length( to );
  return in_ * max( dot( n, to / d ), 0.0 ) * 9.0 / ( 1.0 + d * d * 0.35 );
}
/** What there is where the light doesn't fall: the dark, and what comes off the blade and off the lit floor. */
vec3 around( vec3 p, vec3 n ) {
  vec3 a = vec3( gapAt(), clamp( p.y, 0.05, LINTEL ), 0.02 ), to = a - p;
  float d = length( to );
  float glow = 0.30 * ( 0.35 + 0.65 * max( dot( n, to / d ), 0.0 ) ) / ( 0.5 + d * d * 1.3 );
  vec3 l = landing();
  vec2 way = normalize( vec2( gapAt(), 0.0 ) - l.xz );
  vec2 off = p.xz - vec2( gapAt(), 0.0 );
  float along = clamp( dot( off, way ), 0.0, 4.0 );
  float e = length( vec3( off - way * along, p.y ) );
  glow += 0.10 * smoothstep( 0.5, 1.0, uIn ) * ( n.y > 0.5 ? 0.25 : 1.0 ) / ( 0.6 + e * e * 1.6 );
  return BULB * glow * bulb();
}

vec4 turned( Place s, vec3 room ) {
  float b = bulb(), x = s.at.x - gapAt();
  vec3 paper = room / 0.55;
  pale = dark();
  vec3 night = room * mix( vec3( 1.0 ), vec3( 0.13, 0.15, 0.215 ), dark() );
  float lit = through( s.p, s.n ) * b;
  if ( lit > 0.002 && s.face != OWN ) lit *= 1.0 - 0.92 * chairBetween( s.p + s.n * 0.01, vec3( gapAt(), 1.3, 0.0 ) );
  vec3 c = night + paper * ( around( s.p, s.n ) + BULB * lit * 0.42 );
  if ( s.face == OWN ) {
    // The gap: from where it is drawn, to the floor and to the lintel.
    float k = smoothstep( 0.05, 0.62, uIn );
    vec2 y = vec2( mix( uPic.x - uPic.z * 0.4, 0.0, k ), mix( uPic.x + uPic.z * 0.8, LINTEL, k ) );
    float wide = AJAR * 0.5 * mix( 0.43, 1.0, k ), up = smoothstep( y.x - 0.006, y.x + 0.004, s.at.y ) * smoothstep( y.y + 0.004, y.y - 0.006, s.at.y );
    float blade = smoothstep( wide + 0.004, wide - 0.004, abs( x ) ) * up;
    // The door, only by its light: under it, over it, and its edge that is turned to it.
    float leaf = step( - LEAF, x ) * step( x, 0.0 ) * smoothstep( 0.45, 0.9, uIn );
    // (Never thinner than a pixel, and paler for it: from across the room they were dots.)
    float px = 0.35 * length( abs( rayX ) + abs( rayY ) ) * length( s.p - uEye );
    vec2 off = abs( s.at.yy - vec2( 0.006, LINTEL ) ), wide_ = max( vec2( 0.0065, 0.0035 ), px ), soft = max( vec2( 0.0035, 0.0015 ), px );
    vec2 lines = vec2( 0.0065, 0.0035 ) / wide_ * smoothstep( wide_ + soft, wide_ - soft, off );
    float thread = leaf * ( lines.x + 0.55 * lines.y ) * mix( 1.0, 0.45, sat( - x / LEAF ) );
    float edge = smoothstep( 0.012, 0.0, - x - wide ) * step( x, - wide ) * up * 0.5;
    c *= 1.0 - 0.35 * leaf * step( s.at.y, LINTEL ) * dark() * b;
    // Brightest by the latch, and brighter toward the side the bulb is on.
    vec3 through_ = vec3( 1.0, 0.86, 0.62 ) * ( 0.88 + 0.2 * smoothstep( 1.4, 0.2, abs( s.at.y - 1.15 ) ) + 0.12 * x / wide );
    float halo = exp( - max( abs( x ) - wide, 0.0 ) * 16.0 ) * smoothstep( y.x - 0.2, y.x + 0.1, s.at.y ) * smoothstep( y.y + 0.2, y.y - 0.1, s.at.y );
    c += BULB * 0.30 * halo * b;
    c = mix( c, through_, blade * ( b * 0.94 + 0.02 ) );
    c = mix( c, BULB, sat( ( thread * 0.8 + edge ) * b ) );
    hidden = blade * b;
    // The picture is as dark as its wall, only not quite; its own light goes on with this.
    float in_ = 1.0 - smoothstep( - 0.16, 0.0, s.d );
    c = mix( c, max( c, room * mix( 1.0, 0.18, dark() ) ), in_ * ( 1.0 - blade ) );
  }
  return vec4( c, 1.0 );
}

vec4 turnedChair( vec3 p, vec3 ray, float far, vec3 room ) {
  vec3 n = normalize( cross( dFdx( p ), dFdy( p ) ) );
  if ( dot( n, ray ) > 0.0 ) n = - n;
  if ( any( isnan( n ) ) ) n = - ray;
  float lit = through( p, n ) * bulb();
  vec3 c = room * mix( vec3( 1.0 ), vec3( 0.13, 0.15, 0.215 ), dark() ) + room / 0.45 * ( around( p, n ) + BULB * lit * 0.62 );
  return vec4( c, 1.0 );
}
`,
};
