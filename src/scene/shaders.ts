/* Shared GLSL for the bar field. All three materials draw the same unit box (y ∈ [0,1]) per instance. */

const attrs = /* glsl */ `
  attribute vec3 aColor;
  attribute vec4 aState; // x: status (0 matrix, 1 vector), y: hover, z: dim, w: emphasis
  attribute float aLock; // unlocked view: retail-rate height as a fraction of the bar, 0 = none
`

const common = /* glsl */ `
  varying vec3 vColor;
  varying vec4 vState;
  varying vec3 vLocal;
  varying vec3 vWorld;
  varying vec3 vNormalW;
  varying float vHeight;
  varying float vLock;
`

export const barVertex = /* glsl */ `
  ${attrs}
  ${common}
  void main() {
    vColor = aColor;
    vState = aState;
    vLock = aLock;
    vLocal = position;
    vHeight = length(instanceMatrix[1].xyz);
    vec4 world = modelMatrix * instanceMatrix * vec4(position, 1.0);
    vWorld = world.xyz;
    vNormalW = normalize(mat3(modelMatrix) * normal);
    gl_Position = projectionMatrix * viewMatrix * world;
  }
`

export const barFragment = /* glsl */ `
  ${common}
  uniform float uTime;
  uniform vec3 uCam;

  float lum(vec3 c) { return dot(c, vec3(0.2126, 0.7152, 0.0722)); }

  void main() {
    vec3 n = normalize(vNormalW);
    vec3 base = vColor;
    float isVector = vState.x;
    float hover = vState.y;
    float dim = vState.z;
    float emph = vState.w;

    // vertical body gradient: deep at the floor, saturated near the top
    float t = clamp(vLocal.y, 0.0, 1.0);
    vec3 body = mix(base * 0.10, base * 0.78, pow(t, 0.9));

    // simple key + fill light
    vec3 L = normalize(vec3(-0.45, 0.85, 0.55));
    float diff = max(dot(n, L), 0.0);
    vec3 col = body * (0.42 + 0.75 * diff);

    // fresnel rim toward the camera
    vec3 V = normalize(uCam - vWorld);
    float fres = pow(1.0 - max(dot(n, V), 0.0), 3.0);
    col += base * fres * 0.35;

    // crisp vertical edges on side faces
    float across = abs(n.x) > 0.5 ? abs(vLocal.z) : abs(vLocal.x);
    float edge = smoothstep(0.43, 0.5, across) * (1.0 - step(0.5, abs(n.y)));
    col += base * edge * 0.55;

    // glowing top rim (world-space thickness so tall and short bars match)
    float distTop = (1.0 - t) * vHeight;
    float rim = (1.0 - smoothstep(0.0, 0.05, distTop)) * (1.0 - step(0.5, abs(n.y)));
    float cap = step(0.5, n.y);

    // unlocked view: the part above the retail rate is a dim, scan-lined shell with a bright seam at the retail rate
    float side = 1.0 - step(0.5, abs(n.y));
    float locked = step(0.001, vLock) * (1.0 - step(0.999, vLock));
    float above = locked * step(vLock, t) * side;
    float scanU = smoothstep(0.72, 1.0, fract(vWorld.y * 5.0));
    col = mix(col, base * (0.16 + 0.34 * scanU) + base * edge * 0.5, above * 0.85);
    float seam = locked * side * (1.0 - smoothstep(0.0, 0.035, abs(t - vLock) * vHeight));
    col += base * seam * 1.8;

    // vector-ALU bars: diagonal hatch, no glow — they are not matrix-accelerated
    float stripe = step(0.5, fract((vWorld.y * 3.2 + (vWorld.x + vWorld.z) * 2.2)));
    col *= mix(1.0, mix(0.38, 0.9, stripe), isVector);

    float glow = mix(1.0, 0.25, isVector);
    col += base * rim * 2.2 * glow;
    col = mix(col, base * (1.25 + 0.9 * glow) + vec3(0.06), cap);

    // hover / emphasis lift
    col += base * hover * 0.55 + vec3(0.05) * hover;
    col += base * emph * 0.18;

    // dim everything else while inspecting
    float g = lum(col);
    col = mix(col, vec3(g) * 0.22, dim * 0.78);

    gl_FragColor = vec4(col, 1.0);
    #include <colorspace_fragment>
  }
`

export const ghostVertex = barVertex

export const ghostFragment = /* glsl */ `
  ${common}
  uniform vec3 uCam;
  void main() {
    vec3 n = normalize(vNormalW);
    vec3 base = vColor;
    float t = clamp(vLocal.y, 0.0, 1.0);
    float across = abs(n.x) > 0.5 ? abs(vLocal.z) : abs(vLocal.x);
    float edge = smoothstep(0.42, 0.5, across) * (1.0 - step(0.5, abs(n.y)));
    float scan = smoothstep(0.82, 1.0, fract(vWorld.y * 4.0));
    float top = (1.0 - smoothstep(0.0, 0.05, (1.0 - t) * vHeight)) * (1.0 - step(0.5, abs(n.y)));
    float cap = step(0.5, n.y);
    float a = 0.05 + edge * 0.45 + scan * 0.10 + top * 0.8 + cap * 0.10;
    a *= (1.0 - vState.z * 0.8) * (0.85 + vState.y * 0.6);
    vec3 col = base * (0.9 + top * 1.4);
    gl_FragColor = vec4(col * a, a);
    #include <colorspace_fragment>
  }
`

/* Floor marker for "not supported" (✕) and "undisclosed" (dotted outline). x of aState = 0 unsupported, 1 unknown. */
export const markerFragment = /* glsl */ `
  ${common}
  void main() {
    vec3 n = normalize(vNormalW);
    if (n.y < 0.5) discard;
    vec2 p = vLocal.xz;            // [-0.5, 0.5]
    float unknown = vState.x;
    float d = max(abs(p.x), abs(p.y));
    float border = smoothstep(0.43, 0.46, d) * (1.0 - smoothstep(0.48, 0.5, d));
    // dotted border for "undisclosed"
    float along = abs(p.x) > abs(p.y) ? p.y : p.x;
    float dots = step(0.5, fract(along * 7.0));
    border *= mix(1.0, dots, unknown);
    // ✕ for "not supported"
    float x1 = abs(p.x - p.y);
    float x2 = abs(p.x + p.y);
    float cross = (1.0 - smoothstep(0.015, 0.04, min(x1, x2))) * step(d, 0.3) * (1.0 - unknown);
    // "?"-like centre dot for undisclosed
    float dotc = (1.0 - smoothstep(0.05, 0.08, length(p))) * unknown;
    float a = (border * 0.9 + cross * 0.75 + dotc * 0.8);
    a *= (1.0 - vState.z * 0.75) * (0.75 + vState.y * 0.8);
    if (a < 0.01) discard;
    vec3 col = mix(vec3(0.55, 0.58, 0.64), vColor, 0.35) * (1.0 + vState.y * 0.8);
    gl_FragColor = vec4(col * a, a);
    #include <colorspace_fragment>
  }
`
