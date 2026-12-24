import type { Turn } from './head';

/**
 * The Drive Home: the room is the inside of the car. Flat night blues and an inked line, as the film
 * is drawn (scripts/rooms/car.py): its windows go on from the picture, round the corners, and the
 * town goes by in them, slowly, in toward the picture. Each of the three streetlights that cross
 * the room leaves more of it: its dusk, its dark, the town outside. The floor, the chair and they themselves keep quite still.
 */
export const DRIVE_TURN: Turn = {
  images: { uCar: 'room/car', uTown: 'room/lights' },
  data: ['uCar', 'uTown'],
  glsl: /* glsl */ `
uniform sampler2D uCar, uTown;

const vec3 BLACK_ = vec3( 0.016, 0.024, 0.043 ), DEEP = vec3( 0.031, 0.055, 0.098 ), LAND = vec3( 0.043, 0.071, 0.125 );
const vec3 AMBER = vec3( 0.80, 0.54, 0.28 );

/** Where the streetlight is as the k-th crosses, going over the wall as a passing light does: slowly, fast, slowly. */
float crossing( int k ) { return tan( ( 0.5 - sat( uIn * 3.0 - float( k ) ) ) * 2.75 ) * 2.9; }
/** Whether the k-th has left what it leaves at \`x\` along the way it goes. */
float left_( int k, float x ) {
  float p = sat( uIn * 3.0 - float( k ) );
  return p >= 1.0 ? 1.0 : p <= 0.0 ? 0.0 : smoothstep( - 0.01, 0.01, x - crossing( k ) );
}
/** The light it lays on what it crosses: cut flat, a bright piece and a dimmer one round it. */
vec2 lampOn( vec2 q, float lean ) {
  vec2 on = vec2( 0.0 );
  for ( int k = 0; k < 3; k ++ ) {
    float p = uIn * 3.0 - float( k );
    if ( p <= 0.0 || p >= 1.0 || uStill > 0.5 ) continue;
    float x = q.x - crossing( k ) + lean * q.y + 0.05 * ( noise( q * 0.11 ) - 0.5 );
    on = max( on, vec2( smoothstep( 0.52, 0.50, abs( x ) ), smoothstep( 0.98, 0.95, abs( x + 0.12 ) ) ) );
  }
  return on;
}
/** The film's colours under a sodium lamp. */
vec3 sodium( vec3 c, vec2 on ) {
  float l = lum( c );
  vec3 warm = mix( vec3( 0.12, 0.085, 0.07 ), AMBER, smoothstep( 0.0, 0.26, l ) );
  return mix( mix( c, warm * 0.55, on.y ), warm, on.x );
}

/** The night outside, a long way off, so it keeps its place as they turn: land, and the town on it. */
vec3 outside( vec3 ray, vec3 glass ) {
  float way = atan( ray.x, - ray.z ), high = ray.y / length( ray.xz );
  // (In toward the picture on both sides, and slower and slower as they get there.)
  float t = uStill > 0.5 ? 9.0 : min( uTime, 44.0 ) + 4.5 * ( 1.0 - exp( - max( uTime - 44.0, 0.0 ) / 4.5 ) );
  vec2 q = vec2( abs( way ) / 2.0944 + 0.021 * t, 0.35 + ( high + 0.03 ) / 0.60 );
  vec2 dx = dFdx( q ), dy = dFdy( q );
  if ( max( length( dx ), length( dy ) ) > 0.2 ) dx = dy = vec2( 0.001 );
  vec3 town = textureGrad( uTown, vec2( q.x, clamp( q.y, 0.01, 0.99 ) ), dx, dy ).rgb;
  float on = left_( 2, 0.0 ) * step( 0.0, q.y );
  // (They thin out, one and then another. The noise is mostly middling: spread, or most go at once.)
  on *= smoothstep( 0.0, 0.08, sat( 0.5 + 2.4 * ( noise( vec2( q.x * 4.0, 0.9 ) ) - 0.5 ) ) + 0.08 - 1.16 * sat( ( uOut - 0.05 ) / 0.33 ) );
  vec3 c = mix( glass, LAND, town.b );
  c = mix( c, vec3( 0.36, 0.25, 0.18 ), town.g * on );
  return mix( c, AMBER * 1.04, town.r * on );
}

vec4 turned( Place s, vec3 room ) {
  bool wall = s.face <= FAR;
  // Traced again and again, on twos.
  float beat = floor( uTime * 8.0 ) * ( 1.0 - uStill );
  vec2 shake = 0.012 * ( vec2( noise( s.at * 0.12 + beat * vec2( 0.37, 0.11 ) ), noise( s.at * 0.12 + beat * vec2( 0.23, 0.41 ) + 0.5 ) ) - 0.5 );
  // (Along the way it goes, and leaning with it.)
  float x = wall ? s.at.x + 0.22 * s.at.y : s.face == CEILING ? s.p.x + 0.22 * uBox.z + 0.34 * s.p.z : s.p.x - 0.26 * s.p.z;
  // The picture is behind the windscreen's edge, which comes a little over its own all round and
  // draws back as they go in: whatever the film's frame cut off goes behind something.
  // (Only once both are past the screen's edge: sooner, the film's own cut edge stood inside it, in black.)
  float over = 0.07 - 0.20 * smoothstep( 0.9, 1.0, uOpen );
  vec2 rim = abs( s.p.xy + 1.6 * shake - vec2( 0.0, uPic.x ) ) - uPic.yz + over + 0.16;
  float sill = length( max( rim, 0.0 ) ) + min( max( rim.x, rim.y ), 0.0 ) - 0.16;
  float through = s.face == OWN && uFilm > 0.5 ? smoothstep( 0.004, - 0.004, sill ) : 0.0;
  // (The third streetlight leaves the picture in its own colours.)
  shown = left_( 2, x ) * ( 1.0 - smoothstep( 0.42, 1.0, uOut ) ) * through;
  if ( behind && shown >= 1.0 ) return vec4( 0.0 );
  float one = left_( 0, x ), two = left_( 1, x );
  vec3 c, first;
  vec2 on;
  if ( wall ) {
    // The dash comes just under the picture, however high on its wall that is.
    float foot = uPic.x - uPic.z, lift = foot - 1.57;
    vec2 at = s.at + shake - vec2( 0.0, lift * ( 1.0 - smoothstep( foot, uBox.z + 0.4, s.at.y ) ) );
    float u = s.face == FAR ? 9.2 - abs( s.p.x - ( uBox.x + uBox.y ) * 0.5 ) : min( abs( at.x ), 6.58 );
    vec2 q = vec2( clamp( u, 0.01, 9.19 ) / 9.2, clamp( at.y, 0.01, 3.59 ) / 3.6 );
    vec2 dx = dFdx( s.at ) / vec2( 9.2, 3.6 ), dy = dFdy( s.at ) / vec2( 9.2, 3.6 );
    if ( max( length( dx ), length( dy ) ) > 0.05 ) dx = dy = vec2( 0.0 );
    vec4 car = textureGrad( uCar, q, dx, dy );
    float glass = smoothstep( 0.3, 0.6, car.a );
    vec3 night = outside( s.ray, car.rgb );
    on = lampOn( vec2( s.at.x, s.at.y ), 0.22 ) * ( 1.0 - 0.8 * glass );
    c = mix( car.rgb * 1.25, night, glass );
    first = mix( BLACK_, DEEP * 1.5, glass );
  } else {
    bool roof = s.face == CEILING;
    float mottle = 0.86 + 0.28 * noise( s.p.xz * 0.9 );
    vec2 q = s.p.xz + shake;
    c = ( roof ? DEEP * 0.8 : BLACK_ * 1.5 ) * mottle;
    if ( roof ) {
      // The lining, held up by its ribs.
      float rib = abs( fract( ( q.y + 0.05 * sin( q.x * 0.9 ) ) / 1.35 + 0.35 ) - 0.5 ) * 1.35;
      c = mix( vec3( 0.004 ), c, smoothstep( 0.008, 0.014, rib ) );
      c += DEEP * 0.7 * smoothstep( 0.07, 0.066, rib ) * smoothstep( 0.012, 0.018, rib );
    } else {
      // The night through the windows, on the floor, cut flat.
      vec2 mid = vec2( ( uBox.x + uBox.y ) * 0.5, uBox.w * 0.5 ), r = q - mid;
      float pane = smoothstep( 0.02, 0.0, abs( abs( r.x ) - 1.75 + 0.3 * r.y * sign( r.x ) ) - 0.55 ) * smoothstep( 0.02, 0.0, abs( abs( r.y + 0.15 ) - 0.95 ) - 0.78 );
      c = mix( c, DEEP * 1.55 * mottle, pane );
    }
    on = lampOn( q + vec2( roof ? 0.22 * uBox.z : 0.0, 0.0 ), roof ? 0.34 : - 0.26 ) * smoothstep( 5.5, 5.4, s.p.z );
    first = BLACK_;
  }
  if ( s.face == OWN && uFilm > 0.5 ) {
    c = mix( c, BLACK_ * 0.3, smoothstep( 0.020, 0.014, abs( sill - 0.008 ) ) );
    c = mix( c, vec3( 0.106, 0.165, 0.259 ), 0.8 * smoothstep( 0.010, 0.005, abs( sill - 0.045 ) ) * smoothstep( 0.35, 0.6, noise( s.at * 0.13 ) + 0.1 ) );
    c = mix( c, BLACK_, through );
  }
  c = sodium( mix( first, c, two ), on );
  // The film is dark and soft at its edge: there it is the dark of the car, and all of it is once
  // the car has gone, with nothing in it but the tail lamps.
  float gone = step( 43.0, uTime ), film = smoothstep( - 0.02, - 0.12, s.d ) * ( 1.0 - gone );
  // (Until the third light it is only the two of them that the first ones find. What is round them in
  // the film was a box in the dark, of another dark.)
  // (Four places round it, or its edge went in steps, as large as what it is read from.)
  if ( film > 0.0 && uFilm > 0.5 ) {
    vec2 q = ( onPicture( s.at ) - uView.xy ) / uView.zw, e = 5.0 / vec2( textureSize( uScene, 0 ) );
    vec3 there = textureLod( uScene, q + e, 3.0 ).rgb + textureLod( uScene, q - e, 3.0 ).rgb + textureLod( uScene, q + vec2( e.x, - e.y ), 3.0 ).rgb + textureLod( uScene, q + vec2( - e.x, e.y ), 3.0 ).rgb;
    film *= smoothstep( 0.03, 0.18, 0.25 * lum( there ) );
  }
  c = mix( c, sodium( BLACK_, on ), smoothstep( 0.0, - 0.05, s.d ) * ( 1.0 - gone ) );
  c += sat( ( room.r - max( room.g, room.b ) - 0.016 ) * 22.0 ) * vec3( 0.95, 0.12, 0.07 ) * step( s.d, - 0.1 ) * gone;
  // (The first leaves it dusk, the plain room still there in it; only the second, the dark. All of it at the
  // first, the white room was gone in half a second.)
  // (The windscreen's dark goes a little before the rest: last, it was a grey sheet on the wall.)
  float going = ( 1.0 - film ) * ( 1.0 - smoothstep( 0.42, mix( 0.86, 1.0, smoothstep( - 0.1, 0.1, s.d ) ), uOut ) );
  float laid = max( mix( 0.62, 1.0, two ) * one, on.y ) * going;
  pale = max( one, on.y ) * going;
  // (Its lamp has gone by: the room's own softer one behind it would be a second. The faces keep theirs.)
  room = mix( room, min( room, room.b * vec3( 1.0, 1.02, 1.0 ) ), one * going );
  return vec4( mix( room, c, laid ), 1.0 );
}

vec4 turnedChair( vec3 p, vec3 ray, float far, vec3 room ) {
  // Traced as they are: four flat browns, and the lamp's as it goes over.
  float l = lum( room ) * ( 1.0 + 0.10 * ( noise( p.xy * 0.7 + p.z ) - 0.5 ) );
  vec3 c = l < 0.11 ? vec3( 0.027, 0.024, 0.024 ) : l < 0.21 ? vec3( 0.071, 0.063, 0.059 ) : l < 0.33 ? vec3( 0.125, 0.110, 0.094 ) : vec3( 0.235, 0.200, 0.161 );
  vec2 on = lampOn( vec2( p.x, p.z ), - 0.26 );
  c = sodium( c, on );
  return vec4( mix( room, c, max( left_( 1, p.x ), on.y ) * ( 1.0 - smoothstep( 0.42, 1.0, uOut ) ) ), 1.0 );
}
`,
};
