import type { Turn } from './head';

/**
 * Things I Should Have Said: the room is the page. White paper, and on it the film's own ruled line
 * going round all four walls, then the corners, the skirting, the ceiling, one long line at a time;
 * hatching where the room had its shade; the chair in charcoal, with a fainter one beside it, not
 * quite turned the same way. Everything they wrote stays. At the end six strokes of an eraser take
 * the page off, the farthest first.
 */
export const THINGS_TURN: Turn = {
  images: { uHatch: 'room/hatch', uRule: 'room/rule' },
  data: ['uHatch', 'uRule'],
  glsl: /* glsl */ `
uniform sampler2D uHatch, uRule;

const vec3 PAPER = vec3( 0.905, 0.910, 0.880 ), GRAPHITE = vec3( 0.150, 0.150, 0.165 );

vec2 gx, gy;

/** One pass of hatching here, and another across it. */
vec2 hatched( vec2 at ) {
  return vec2( textureGrad( uHatch, at / 3.2, gx / 3.2, gy / 3.2 ).r, textureGrad( uHatch, at.yx / 3.2 + 0.37, gx.yx / 3.2, gy.yx / 3.2 ).r );
}
/** A length folded back and forth within \`keep\`. */
vec2 folded( vec2 t, vec2 keep ) { return keep - abs( mod( t, 2.0 * keep ) - keep ); }
/** The film's own paper at a place in it, with nothing that is drawn on it. */
vec3 bare( vec2 uv ) {
  vec2 q = ( clamp( uv, 0.002, 0.998 ) - uView.xy ) / uView.zw, per = 0.5 / uPic.yz / uView.zw;
  vec3 c = textureGrad( uScene, q, gx * per, gy * per ).rgb, wide = textureLod( uScene, q, 5.0 ).rgb;
  return max( clamp( c, wide - 0.03, wide + 0.03 ), vec3( 0.865, 0.862, 0.835 ) );
}
/** The paper: hardly a tone in it, and its tooth. It is the film's own: folded over at the picture's
    edge, so it goes on from there, and further off the clear top of it, back and forth, twice, aslant
    of itself (once, it was a pattern). */
vec3 paperAt( Place s ) {
  if ( uFilm < 0.5 ) return PAPER + 0.016 * ( noise( s.at * 0.055 ) - 0.5 ) + 0.026 * ( noise( s.at * 0.71 + 0.3 ) - 0.5 );
  vec2 at = s.face == FLOOR ? vec2( s.p.x, - s.p.z ) : s.face == CEILING ? vec2( s.p.x, uBox.z + s.p.z ) : s.at;
  vec2 e = at - vec2( 0.0, uPic.x ), h = uPic.yz, past = max( abs( e ) - h, 0.0 );
  float away = smoothstep( 0.05, 0.5, s.d );
  vec3 c = vec3( 0.0 );
  if ( away < 1.0 ) c = bare( 0.5 + 0.5 * mix( e, sign( e ) * ( h - folded( past, vec2( 0.24, 0.42 ) ) ), step( 0.0001, past ) ) / h );
  if ( away > 0.0 ) {
    vec2 a = at + 0.35 * noise( at * 0.09 ), b = mat2( 0.80, 0.60, - 0.60, 0.80 ) * a * 1.31 + vec2( 0.71, 0.23 ), keep = vec2( 1.6, 0.42 );
    vec3 clear_ = 0.5 * ( bare( vec2( 0.0, 0.76 ) + folded( a, keep ) / ( 2.0 * h ) ) + bare( vec2( 0.0, 0.76 ) + folded( b, keep ) / ( 2.0 * h ) ) );
    c = mix( c, clear_ + 0.012 * ( noise( at * 0.055 ) - 0.5 ), away );
  }
  return c;
}
/** One ruled line: along it, and off it (m); drawn as far as \`to\` from where it was begun. */
float rule( int row, vec2 q, vec2 dx, vec2 dy, float gone, float to ) {
  if ( abs( q.y ) > 0.024 + abs( dx.y ) + abs( dy.y ) || gone > to ) return 0.0;
  vec2 size = vec2( 4.0, 0.2 );
  vec2 uv = vec2( q.x / size.x, ( float( row ) + 0.5 + clamp( q.y / 0.05, - 0.47, 0.47 ) ) / 4.0 );
  // (Never so small that it is lost: a pencil's line is dark however far off.)
  return sat( textureGrad( uRule, uv, dx / size * 0.6, dy / size * 0.6 ).r * 1.25 ) * smoothstep( 0.0, 0.05, to - gone );
}
float drawnTo( float a, float b ) { return uStill > 0.5 ? 99.0 : 13.2 * sat( ( uIn - a ) / ( b - a ) ); }

/** The chair as it is on the screen, and its edges there. */
float chairAt( vec2 uv ) { return sat( texture2D( tDiffuse, uv ).a - 1.0 ); }
float edgeAt( vec2 uv, vec2 e ) {
  return max( abs( chairAt( uv + vec2( e.x, 0.0 ) ) - chairAt( uv - vec2( e.x, 0.0 ) ) ), abs( chairAt( uv + vec2( 0.0, e.y ) ) - chairAt( uv - vec2( 0.0, e.y ) ) ) );
}
/** The chair's outline, and the one beside it: how dark, here. */
float outline() {
  float t = smoothstep( 0.45, 0.8, uIn );
  if ( t <= 0.0 || uStrip > 0.5 ) return 0.0;
  vec2 px = 1.0 / uRes, e = px * max( 1.0, uRes.y / 900.0 );
  vec2 off = vec2( 0.034 * uRes.y / uRes.x, - 0.007 );
  float tooth = 0.72 + 0.35 * noise( gl_FragCoord.xy / 190.0 );
  return t * tooth * max( 0.85 * edgeAt( vUv, e ), 0.42 * edgeAt( vUv + off * vec2( 1.0 + 1.4 * ( vUv.y - 0.35 ), 1.0 ), e ) );
}

/** The eraser: how much of the page is still there, in six broad strokes, the farthest first. */
float left_( vec2 at, float d ) {
  if ( uOut <= 0.0 ) return 1.0;
  float ragged = 0.30 * ( noise( at * 0.10 ) - 0.5 ) + 0.05 * ( noise( at * 1.9 ) - 0.5 );
  float band = clamp( 5.0 - floor( ( d + ragged * 0.5 ) / 1.15 ), 0.0, 5.0 );
  // (A hand: it sets out slowly and slows to its end.)
  float k = smoothstep( 0.0, 1.0, uOut * 6.4 - band );
  float along = mod( band, 2.0 ) < 0.5 ? at.y : 3.6 - at.y;
  return smoothstep( - 0.03, 0.03, along + ragged - ( k * 4.4 - 0.4 ) );
}

vec4 turned( Place s, vec3 room ) {
  if ( behind && uIn >= 1.0 && uOut <= 0.0 ) { joined = shown = 1.0; return vec4( 0.0 ); }
  gx = dFdx( s.at ); gy = dFdy( s.at );
  if ( max( length( gx ), length( gy ) ) > 0.3 ) gx = gy = vec2( 0.0 );
  bool wall = s.face <= FAR;
  float light = lightOn( room );
  vec2 g = hatched( s.at );
  vec3 paper = paperAt( s );
  // It is lit as paper on a table is: hardly less anywhere.
  paper *= 0.965 + 0.04 * smoothstep( 0.3, 1.3, light );

  float dark = 0.0, ruled = 0.0;
  // Hatched where the room had its shade, once there is something to shade.
  float shaded = uStill > 0.5 ? 1.0 : smoothstep( 0.0, 0.8, reach( sat( ( uIn - 0.24 ) * 1.32 ) ) - s.d - 1.2 * noise( s.at * 0.17 ) );
  dark = shaded * ( 0.66 * g.x * smoothstep( 0.76, 0.40, light ) + 0.66 * g.y * smoothstep( 0.48, 0.20, light ) );
  if ( wall ) {
    float round = abs( s.at.x ), way = max( round - 0.4, 0.0 );
    float top = uPic.x + uPic.z, first = drawnTo( 0.02, 0.66 );
    vec2 hx = gx, hy = gy, vx = gx.yx, vy = gy.yx;
    // The film's own line goes on, and its second under it.
    float y1 = top - 2.0 * uPic.z * 0.672, y2 = top - 2.0 * uPic.z * 0.6889;
    float out_ = smoothstep( 0.42, 0.50, round );
    // (Beside the film they are as light and as even as they are in it, and the pencil bears down as it goes.)
    float beside = uFilm * smoothstep( 1.8, 0.0, s.d );
    vec2 even = hx * ( 1.0 + 5.0 * beside );
    float l = rule( 0, vec2( s.at.x, s.at.y - y1 ), even, hy, way, first ) * out_ * mix( 1.0, 0.62, beside );
    ruled = l = max( l, mix( 0.7, 0.36, beside ) * rule( 1, vec2( s.at.x + 1.3, s.at.y - y2 ), even, hy, way, drawnTo( 0.07, 0.72 ) ) * out_ );
    // The corners, up and down from it as it goes round them.
    vec4 corner = vec4( uBox.y, uBox.x, uBox.y + uBox.w, uBox.x - uBox.w );
    for ( int i = 0; i < 4; i ++ ) {
      float went = ( first - abs( corner[ i ] ) + uPic.y ) * 0.9;
      l = max( l, rule( 2, vec2( s.at.y + float( i ), s.at.x - corner[ i ] ), vx, vy, abs( s.at.y - y1 ), uStill > 0.5 ? 9.0 : went ) );
    }
    // The skirting, the floor's edge, the ceiling's.
    l = max( l, 0.8 * rule( 1, vec2( s.at.x + 0.4, s.at.y - 0.100 ), hx, hy, round, drawnTo( 0.26, 0.84 ) ) );
    l = max( l, rule( 0, vec2( s.at.x + 2.1, s.at.y - 0.006 ), hx, hy, round, drawnTo( 0.30, 0.88 ) ) );
    l = max( l, 0.9 * rule( 2, vec2( s.at.x + 3.0, s.at.y - uBox.z + 0.006 ), hx, hy, round, drawnTo( 0.36, 0.94 ) ) );
    dark = max( dark, l );
  } else if ( s.face == CEILING ) {
    // The skylight: the paper, bare.
    dark *= 1.0 - smoothstep( 0.9, 1.0, lum( room ) );
  }
  dark = max( dark, outline() );
  vec3 c = mix( paper, GRAPHITE, sat( dark ) );
  // (All of the plaster goes to paper nearly at once: a front of white read as smoke. Slowly: over most
  // of the time the pencil takes.)
  float on = uStill > 0.5 ? 1.0 : smoothstep( 0.0, 0.85, uIn * 1.45 - s.d * 0.045 );
  // The drawing was made on plaster: now it is on paper.
  if ( s.face == OWN && s.d < 0.0 ) {
    // (Less light is on the wall once it has been entered.)
    vec3 lifted = paper * smoothstep( 0.0, 0.88, lum( room ) / mix( 0.60, 0.46, step( 20.0, uTime ) ) );
    c = mix( c, mix( lifted, GRAPHITE, sat( ruled ) ), smoothstep( 0.0, - 0.22, s.d ) );
  }
  // (Once every line of the picture is drawn, it is the film's own page, and the room is the same.)
  // (And where the page is gone, so is that.)
  float left = left_( s.at, s.d );
  joined = smoothstep( 0.0, 0.5, uIn ) * left;
  grain = 0.2;
  shown = smoothstep( 0.82, 1.0, uIn ) * left;
  return vec4( mix( room, c, on * left ), 1.0 );
}

vec4 turnedChair( vec3 p, vec3 ray, float far, vec3 room ) {
  // Charcoal, rubbed in, over the paper's tooth; its joints and edges drawn.
  gx = dFdx( p.xy ); gy = dFdy( p.xy );
  float l = lum( room ), tooth = noise( gl_FragCoord.xy / 150.0 ) * 0.6 + 0.4 * noise( gl_FragCoord.yx / 61.0 );
  float g = hatched( p.xy * 2.2 + p.z ).x;
  float tone = smoothstep( 0.46, 0.05, l );
  float dark = 0.16 + tone * ( 0.52 + 0.30 * g ) + 0.26 * ( 0.5 - tooth ) * ( 0.4 + tone );
  vec2 px = max( 1.0, uRes.y / 900.0 ) / uRes;
  #define TONE( x, y ) lum( texture2D( tDiffuse, vUv + vec2( x, y ) * px ).rgb )
  float edge = length( vec2( TONE( 1.0, 0.0 ) - TONE( - 1.0, 0.0 ), TONE( 0.0, 1.0 ) - TONE( 0.0, - 1.0 ) ) );
  dark = max( sat( dark ), max( outline(), 0.8 * smoothstep( 0.08, 0.24, edge ) ) );
  float k = smoothstep( 0.35, 0.75, uIn ) * left_( vec2( p.x, p.y + 0.6 ), 2.4 );
  return vec4( mix( room, mix( PAPER * 0.97, GRAPHITE, sat( dark ) ), k ), 1.0 );
}
`,
};
