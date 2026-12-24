import type { Turn } from './head';

/**
 * The woodland: the room grows into its clearing. Its trees go on past the picture round all four
 * walls, some way behind them; its boughs are over the ceiling; its own grass and yellow flowers
 * stand in rows from the foot of the wall, as cut-outs in a diorama do (scripts/rooms/woods.py: all
 * of it is the memory's own painting, carried on). In leafy pencil first, then dab by dab.
 */
export const WOODLAND_TURN: Turn = {
  images: { uDay: 'room/day', uDusk: 'room/dusk', uMarks: 'room/marks', uLeaves: 'room/leaves', uGrass: 'room/grass', uSprigs: 'room/sprigs' },
  data: ['uMarks', 'uSprigs'],
  bare: 0.25,
  glsl: /* glsl */ `
uniform sampler2D uDay, uDusk, uMarks, uLeaves, uGrass, uSprigs;

const vec3 EVENING = vec3( 0.55, 0.58, 0.72 );
vec3 hour( vec3 c ) { return mix( c, c * EVENING, uAfter ); }

/** The one light through the leaves, on everything: it comes slantwise over the picture. */
float leafLight( vec3 p ) {
  vec2 q = ( p.xz + vec2( 0.55, 0.8 ) * ( uBox.z - p.y ) ) / 4.2;
  float t = uTime * ( 1.0 - uStill );
  float a = textureLod( uLeaves, q + 0.006 * vec2( sin( t * 0.5 ), cos( t * 0.37 ) ), 2.6 ).a;
  float b = textureLod( uLeaves, q * 1.27 + vec2( 0.37, 0.11 ) + 0.008 * vec2( cos( t * 0.43 ), sin( t * 0.61 ) ), 3.0 ).a;
  return smoothstep( 0.12, 0.75, 1.0 - min( a, b ) );
}
vec3 inLeafLight( vec3 c, vec3 p, float much ) {
  vec3 sun = mix( vec3( 1.55, 1.38, 0.95 ), vec3( 0.80, 0.72, 0.74 ), uAfter ), shade = mix( vec3( 0.50, 0.56, 0.52 ), vec3( 0.36, 0.40, 0.52 ), uAfter );
  return c * mix( vec3( 1.0 ), mix( shade, sun, leafLight( p ) ), much );
}

/** When the pencil (x) and the paint (y) are somewhere, by how far it is and by the dab that is there. */
vec2 grown( float d, float dab ) {
  float at = d + ( dab - 0.5 ) * 0.9;
  float k = sat( uIn * 2.0 - 1.0 ), line = reach( sat( uIn / 0.5 ) ) - at, paint = reach( k ) - 1.25 * ( 1.0 - k ) - at;
  // Going: the colour drains from the far corners in, the pencil is alone a moment, then plaster.
  float still = 1.0 - sat( uOut / 0.62 ), left = 6.2 * still + 8.0 * pow( still, 16.0 ) - 1.5;
  return vec2( smoothstep( 0.0, 0.5, line ) * ( 1.0 - smoothstep( 0.76, 1.0, uOut ) ), smoothstep( - 0.05, 0.45, paint ) * ( uOut > 0.0 ? smoothstep( 0.0, 0.32, left - at ) : 1.0 ) );
}

/** Grass standing in a row across the way the eye goes: its colour, and how much of it is in the way (\`dx\`, \`dy\`: how far a pixel goes along it and up). */
void row( inout vec4 over, float way, vec3 p, float along, float shift, float tall, float far, vec2 dx, vec2 dy ) {
  if ( way < 0.35 || way > far || p.y > tall || p.y < 0.0 ) return;
  vec2 g = grown( fromPicture( FLOOR, p, p.xz ) * 0.8, noise( vec2( along * 0.9, shift ) ) );
  float up = tall * g.y;
  if ( up < 0.02 ) return;
  float t = uTime * ( 1.0 - uStill ), y = p.y / up;
  float lean = 0.012 * y * y * sin( t * 0.9 + along * 1.7 + shift * 9.0 );
  // (Two of it in the image: with its flowers, and without. One or the other, a stretch at a time.)
  float plain = step( 0.5, noise( vec2( along * 0.11 + shift * 3.0, shift * 7.0 ) ) );
  vec2 per = vec2( ( 1.0 + 0.3 * shift ) / 2.4, 0.5 / up );
  vec4 c = textureGrad( uGrass, vec2( ( along + lean ) * per.x + shift * 4.7, ( clamp( y, 0.006, 0.994 ) + 1.0 - plain ) * 0.5 ), dx * per, dy * per );
  c.rgb = inLeafLight( hour( c.rgb ), p, 0.55 ) * mix( 0.72, 1.12, sat( shift * 1.3 ) );
  // (The nearest thins as one comes up to it. Its colour comes multiplied by its alpha.)
  // (And its foot is lost in what it stands in: a ruled line, else, at dusk.)
  over += ( 1.0 - over.a ) * c * smoothstep( 0.35, 0.8, way ) * step( y, 1.0 ) * smoothstep( 0.0, 0.35, y );
}
/** All the grass in front of what is \`far\` off, the nearest first. */
vec4 meadow( vec3 ray, float far ) {
  vec4 over = vec4( 0.0 );
  if ( uIn <= 0.5 ) return over;
  if ( ray.z < - 1e-3 ) {
    float rows[5] = float[5]( 2.9, 1.9, 1.15, 0.55, 0.12 );
    vec3 back = vec3( 0.0, 0.0, 1.0 ), dx = stepOn( back, ray, 1.0, rayX ), dy = stepOn( back, ray, 1.0, rayY );
    for ( int i = 0; i < 5; i ++ ) {
      float z = rows[ i ], way = ( z - uEye.z ) / ray.z;
      vec3 p = uEye + ray * way;
      if ( p.x > uBox.x && p.x < uBox.y ) row( over, way, p, p.x, 0.13 + 0.21 * float( i ), 0.34 + 0.075 * float( i ), far, way * dx.xy, way * dy.xy );
    }
  }
  if ( abs( ray.x ) > 1e-3 ) {
    float side = ray.x > 0.0 ? uBox.y - 0.14 : uBox.x + 0.14, way = ( side - uEye.x ) / ray.x;
    vec3 p = uEye + ray * way;
    vec3 across = vec3( 1.0, 0.0, 0.0 );
    row( over, way, p, p.z + side, 0.47, 0.62, far, stepOn( across, ray, way, rayX ).zy, stepOn( across, ray, way, rayY ).zy );
  }
  return over;
}

/** The leaves in the corner over the picture, in one piece: along the wall, and out from the corner over the ceiling (down the wall: less than 0). */
vec4 fringe( vec2 q, float dab ) {
  // (As the picture opens they are left behind over it.)
  float down = max( - q.y, 0.0 ), uneven = 0.34 * noise( vec2( q.x * 0.33, 0.3 ) );
  down += 0.6 * smoothstep( 0.8, 1.0, uOpen ) * smoothstep( 0.02, 0.10, down );
  // (They leave off leaf by leaf.)
  float there = smoothstep( 0.45, 0.55, smoothstep( 0.18, 0.0, down - uneven ) * 1.6 - 0.3 + ( dab - 0.5 ) * 0.8 );
  vec4 near = texture2D( uLeaves, q / 2.7 ), behind = texture2D( uLeaves, q.yx / 1.9 + 0.43 ) * smoothstep( 1.5, 0.3, q.y + uneven );
  return ( near + ( 1.0 - near.a ) * vec4( behind.rgb * 0.75, behind.a ) ) * there;
}
/** The room's own grass, up over the foot of the picture: \`up\` from its edge (m); \`dx\`, \`dy\`, how far a pixel goes. */
vec4 tufts( float along, float up, vec2 dx, vec2 dy ) {
  vec4 over = vec4( 0.0 );
  for ( int i = 0; i < 2; i ++ ) {
    float n = float( i ), tall = 0.52 + 0.10 * n, y = ( up + 0.20 + 0.16 * n + 0.34 * smoothstep( 0.6, 1.0, uOpen ) ) / tall;
    if ( y < 0.0 || y > 1.0 ) continue;
    // (The nearer ones with its flowers.)
    vec2 per = vec2( 1.0 / ( 2.1 + 0.5 * n ), 0.5 / tall );
    vec4 c = textureGrad( uGrass, vec2( along * per.x + 0.37 * n + 0.12, ( clamp( y, 0.006, 0.994 ) + n ) * 0.5 ), dx * per, dy * per );
    over = c * smoothstep( 0.0, 0.3, y ) + ( 1.0 - c.a * smoothstep( 0.0, 0.3, y ) ) * over;
  }
  return over;
}

/** What is over the ceiling's own leaves: lit boughs, a good way up, and the sky. */
vec3 boughs( vec2 q, vec2 up ) {
  vec4 high = texture2D( uLeaves, ( q + up * 1.6 ).yx / 3.9 + 0.31 );
  vec3 sky = mix( vec3( 0.98, 0.93, 0.80 ), vec3( 0.80, 0.55, 0.58 ), uAfter );
  return sky * ( 1.0 - high.a ) + hour( high.rgb * 1.25 + 0.06 * high.a );
}

vec4 turned( Place s, vec3 room ) {
  // (The film has the room's own grass over its foot, and leaves over its top.)
  if ( behind && uIn >= 1.0 && uOut <= 0.0 && s.at.y - uPic.x + uPic.z > 0.35 && uBox.z - s.p.y > 0.55 ) { joined = shown = 1.0; return vec4( 0.0 ); }
  // (The picture's own colour sets out from the two of them, left of its middle: the room's follows it.)
  float late = s.face <= FAR ? 0.9 * sat( s.at.x / 1.6 ) * smoothstep( 9.0, 6.0, s.at.x ) : 0.0;
  s.at.x = s.face <= FAR ? round_( s ) : s.at.x;
  vec2 q = vec2( s.at.x / 12.0 + 0.5, ( s.at.y - uPic.x + 2.65 ) / 3.9 );
  bool wall = s.face <= FAR;
  vec3 c, line = vec3( 0.0 );
  vec3 marks;
  // What of the room's own is in front of its wall: over the picture's edges too.
  vec4 front = vec4( 0.0 );
  if ( wall ) {
    // Some way behind the plaster, by how near each thing in the painting is, and not at the
    // picture's own edge: it carries straight on from there.
    vec2 go = s.face == OWN ? vec2( s.ray.x, s.ray.y ) / max( - s.ray.z, 0.12 )
      : s.face == RIGHT ? vec2( s.ray.z, s.ray.y ) / max( s.ray.x, 0.12 )
      : s.face == LEFT ? vec2( - s.ray.z, s.ray.y ) / max( - s.ray.x, 0.12 )
      : vec2( - s.ray.x, s.ray.y ) / max( s.ray.z, 0.12 );
    // (Nor in the room's corners, where one wall's way in is not the other's: a trunk was cut in two there.)
    float corner = s.face == OWN || s.face == FAR ? min( s.p.x - uBox.x, uBox.y - s.p.x ) : min( s.p.z, uBox.w - s.p.z );
    // (Less on the side walls, seen aslant: it was drawn out in streaks.)
    go = clamp( go, - 1.2, 1.2 ) * smoothstep( 0.0, 1.2, s.d ) * smoothstep( 0.0, 1.8, corner ) * mix( 1.7, 0.5, uAfter ) * ( s.face == OWN || s.face == FAR ? 1.0 : 0.35 );
    vec2 dx = dFdx( s.at ) / vec2( 12.0, 3.9 ), dy = dFdy( s.at ) / vec2( 12.0, 3.9 );
    if ( max( length( dx ), length( dy ) ) > 0.05 ) dx = dy = vec2( 0.0 );
    vec2 on = q;
    for ( int i = 0; i < 3; i ++ ) on = q + go * ( 1.0 - textureLod( uMarks, on, 2.5 ).b ) / vec2( 12.0, 3.9 );
    // (Past its foot or its top it goes back the way it came: grass, and leaves.)
    on.y = 0.003 + 0.994 * abs( fract( on.y * 0.5 + 0.5 ) * 2.0 - 1.0 );
    // (As large on the screen as it has become: where one thing leaves off behind another it was specks.)
    vec2 ox = dFdx( on ), oy = dFdy( on );
    dx = ox * min( 1.0, 5.0 * length( dx ) / max( length( ox ), 1e-6 ) );
    dy = oy * min( 1.0, 5.0 * length( dy ) / max( length( oy ), 1e-6 ) );
    marks = textureGrad( uMarks, on, dx, dy ).rgb;
    marks.r = texture2D( uSprigs, s.at / vec2( 6.4, 3.6 ) ).r;
    c = mix( textureGrad( uDay, on, dx, dy ).rgb, textureGrad( uDusk, on, dx, dy ).rgb, uAfter );
    c = inLeafLight( c, s.p, 0.28 );
    // The boughs hang down over the top of the wall.
    front = fringe( vec2( s.at.x, s.p.y - uBox.z ), marks.g );
    if ( s.face == OWN && uFilm > 0.5 ) {
      vec4 grass = tufts( s.at.x, s.at.y - uPic.x + uPic.z, stepOn( s.n, s.ray, length( s.p - uEye ), rayX ).xy, stepOn( s.n, s.ray, length( s.p - uEye ), rayY ).xy ) * smoothstep( uPic.y + 0.9, uPic.y + 0.2, abs( s.at.x ) );
      front = grass + ( 1.0 - grass.a ) * front;
    }
    front.rgb = hour( front.rgb );
  } else if ( s.face == CEILING ) {
    c = boughs( s.p.xz, s.ray.xz / max( s.ray.y, 0.15 ) );
    front = fringe( s.p.xz, 0.5 );
    front.rgb = hour( front.rgb );
    // (The boughs in pencil come over the top of the wall and on.)
    marks = vec3( texture2D( uSprigs, vec2( s.p.x / 6.4, 0.60 + 0.40 * abs( fract( s.p.z / 2.9 ) * 2.0 - 1.0 ) ) ).r, noise( s.p.xz * 1.9 ), 1.0 );
  } else {
    // The meadow's floor: the painting's own nearest grass, laid flat.
    vec2 f = vec2( s.p.x / 12.0 + 0.5 + 0.02 * noise( s.p.xz * 0.3 ), 0.02 + 0.14 * abs( fract( s.p.z / 1.1 + 0.3 * noise( s.p.xz * 0.17 ) ) * 2.0 - 1.0 ) );
    c = mix( texture2D( uDay, f ).rgb, texture2D( uDusk, f ).rgb, uAfter ) * 1.15;
    marks = vec3( 0.8 * texture2D( uSprigs, vec2( s.p.x / 6.4 + 0.31, 0.012 + 0.20 * abs( fract( s.p.z / 1.5 + 0.5 ) * 2.0 - 1.0 ) ) ).r, texture2D( uMarks, s.p.xz / vec2( 6.0, 1.5 ) ).g, 1.0 );
    c = inLeafLight( c, s.p, 0.9 );
  }
  vec2 g = grown( s.d + late, marks.g );
  // Pencil on the plaster, until the paint is there.
  vec3 plaster = room * ( 1.0 - 0.78 * marks.r * g.x );
  // (Well inside its edge it is the picture. Its edge itself, soft on the wall, is painted over
  // with the same painting carried on, so there isn't one.)
  // At dusk it is empty, as the painting is, and goes back into the wall with the rest of it.
  float clear_ = max( smoothstep( - 0.42, - 0.12, s.d ), smoothstep( 0.5, 1.0, uAfter ) );
  vec4 over = meadow( s.ray, length( s.p - uEye ) );
  float laid = g.y * clear_;
  // (Thin paint is paler: its first coat lets the plaster through.)
  c = mix( c * 1.25 + 0.10, c, laid );
  pale = laid;
  vec3 col = mix( mix( room, plaster, clear_ ), c, laid );
  // (Not for the strip of its colours: that is of what is behind these.)
  front *= g.y * ( 1.0 - uStrip );
  shown = g.y * ( 1.0 - front.a );
  // (Where the film will be laid by \`shown\`, only what that leaves.)
  col = s.face == OWN && s.d < 0.0 && uFilm > 0.5
    ? ( front.rgb + ( 1.0 - front.a ) * ( 1.0 - g.y ) * col ) / max( 1.0 - shown, 1e-3 )
    : front.rgb + ( 1.0 - front.a ) * col;
  col = over.rgb + ( 1.0 - over.a ) * col;
  hidden = over.a;
  // (The empty clearing is written over by nothing: src/memory/defs.ts \`window.wash\`.)
  if ( s.face == OWN ) hidden = max( hidden, uAfter * ( 1.0 - smoothstep( 0.1, 1.3, s.d ) ) );
  // (The picture's own colour comes the same way, dab by dab from the two of them out, and on into the room.)
  joined = laid * ( 1.0 - front.a );
  return vec4( col, 1.0 );
}

vec4 turnedChair( vec3 p, vec3 ray, float far, vec3 room ) {
  vec2 g = grown( fromPicture( FLOOR, p, p.xz ), 0.5 );
  vec3 c = mix( room, inLeafLight( room, p, 0.85 ) * mix( vec3( 1.0 ), vec3( 0.7, 0.75, 0.9 ), uAfter ), g.y );
  vec4 over = meadow( ray, far );
  return vec4( over.rgb + ( 1.0 - over.a ) * c, 1.0 );
}
`,
};
