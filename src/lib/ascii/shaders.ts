// Split WebGL2 GLSL ES 3.00 Shader Suite (Parallel Non-Blocking Compile Architecture)
//
// Each of the 9 Pass 1 programs (`intro`, `shield`, `wave`, `nexus`, `saarthirx`,
// `kdg`, `packet-flow`, `lab-grid`, `wordmark`) compiles as a tiny standalone shader
// via `KHR_parallel_shader_compile`. FXC/ANGLE never clones heavy SDF bodies across
// unrolled inline normal taps thanks to the `for (int i = min(uZero, 0); i < 4; i++)` loop.
//
// Pass 2 (`ASCII_COMPOSITE_FRAGMENT_SHADER`) samples `uFieldTexFrom` (and `uFieldTexTo`
// strictly during active transitions) via integer `texelFetch`, blends with mid-morph
// density dispersion, applies a branchless 4x4 Bayer LUT, and stamps padded atlas glyphs.

import type { AsciiShaderKey } from '@/types/ascii';

export interface FieldShaderStepConfig {
  readonly crystal: number;
  readonly terrain: number;
  readonly nexus: number;
}

export const DEFAULT_FIELD_STEPS: FieldShaderStepConfig = {
  crystal: 36,
  terrain: 28,
  nexus: 20,
};

export const ASCII_VERTEX_SHADER = /* glsl */ `#version 300 es
precision highp float;

layout(location = 0) in vec2 aPosition;

void main() {
  gl_Position = vec4(aPosition, 0.0, 1.0);
}
`;

const SHARED_FIELD_HEADER = /* glsl */ `#version 300 es
precision highp float;

out vec4 outCell;

uniform vec2 uGridSize;
uniform vec2 uResolution;
uniform float uTime;
uniform float uReducedMotion;
uniform int uZero;             // Always 0 — prevents FXC from unrolling SDF normal loops

uniform vec2 uPointer;
uniform vec2 uPointerVel;
uniform float uPointerActive;

uniform sampler2D uNoiseTex;   // Pre-baked 256x256 tileable R8 grayscale noise
uniform float uEnableDust;

const float PI = 3.14159265359;

float hash11(float n) {
  return fract(sin(n * 127.1 + 311.7) * 43758.5453123);
}

float hash21(vec2 p) {
  p = fract(p * vec2(127.1, 311.7));
  p += dot(p, p + 34.23);
  return fract(p.x * p.y);
}

float sampleNoise2(vec2 uv) {
  return texture(uNoiseTex, uv).r;
}

float vnoise3(vec3 p) {
  vec2 zOff = vec2(p.z * 0.173, p.z * 0.291);
  return texture(uNoiseTex, p.xy * 0.125 + zOff).r;
}

mat2 rot2(float a) {
  float s = sin(a);
  float c = cos(a);
  return mat2(c, -s, s, c);
}

float sdSegment2(vec2 p, vec2 a, vec2 b) {
  vec2 pa = p - a;
  vec2 ba = b - a;
  float h = clamp(dot(pa, ba) / max(dot(ba, ba), 1e-5), 0.0, 1.0);
  return length(pa - ba * h);
}

float sdOctahedron(vec3 p, float s) {
  p = abs(p);
  return (p.x + p.y + p.z - s) * 0.57735027;
}

float sdBox3(vec3 p, vec3 b) {
  vec3 q = abs(p) - b;
  return length(max(q, 0.0)) + min(max(q.x, max(q.y, q.z)), 0.0);
}

vec2 computeSampleP(vec2 p, float aspect, float t, out float wakeEnergy, out float wakeCrimson) {
  vec2 sampleP = p;
  wakeEnergy = 0.0;
  wakeCrimson = 0.0;
  if (uPointerActive > 0.01 && uReducedMotion < 0.5) {
    vec2 ptrP = (uPointer - 0.5) * vec2(aspect * 2.0, 2.0);
    vec2 toCell = p - ptrP;
    float velMag = length(uPointerVel);
    vec2 velDir = velMag > 0.001 ? uPointerVel / velMag : vec2(1.0, 0.0);
    float along = dot(toCell, velDir);
    float across = dot(toCell, vec2(-velDir.y, velDir.x));
    float stretch = 1.0 + clamp(velMag * 2.4, 0.0, 1.6);
    float wakeDist = length(vec2(along / stretch, across));
    float wakeRadius = 0.24 + clamp(velMag * 0.14, 0.0, 0.16);
    wakeEnergy = exp(-wakeDist * wakeDist / max(0.015, wakeRadius * wakeRadius * 0.26)) * uPointerActive;
    float rippleWave = sin(wakeDist * 26.0 - t * 6.0) * wakeEnergy * 0.025;
    sampleP += normalize(toCell + vec2(1e-4)) * (wakeEnergy * 0.035 + rippleWave);
    wakeCrimson = wakeEnergy;
  }
  return sampleP;
}

vec4 finalizeSceneCell(vec4 scene, vec2 p, float t, float wakeEnergy, float wakeCrimson) {
  float fgLuma = scene.x;
  float fgCrimson = scene.y;
  float fgEdge = scene.w;

  float atmoLuma = 0.0;
  if (uEnableDust > 0.5) {
    float flowA = sampleNoise2(p * 0.14 + vec2(t * 0.007, -t * 0.005));
    float flowB = sampleNoise2(p * 0.27 - vec2(t * 0.005, t * 0.008) + vec2(0.37, 0.61));
    float curlField = flowA * 0.62 + flowB * 0.38;
    float vig = smoothstep(1.95, 0.35, length(p * vec2(0.75, 1.0)));
    atmoLuma = smoothstep(0.32, 0.82, curlField) * (0.04 + 0.045 * vig);
  }

  float wakeBump = wakeEnergy * 0.24;
  float totalLuma = max(fgLuma, atmoLuma) + wakeBump * (0.35 + 0.65 * fgLuma);
  float rimWakeCrimson = wakeCrimson * (fgEdge * 0.95 + smoothstep(0.58, 0.92, fgLuma) * 0.55);
  float finalCrimson = clamp(max(fgCrimson, rimWakeCrimson), 0.0, 1.0);
  float isFg = smoothstep(0.09, 0.20, fgLuma + wakeEnergy * 0.22);
  return vec4(clamp(totalLuma, 0.0, 1.0), finalCrimson, isFg, 0.0);
}
`;

const CRYSTAL_BODY = /* glsl */ `
// Sharp faceted icosahedron / crystal monolith using golden-ratio facet planes
float sdCrystalMonolith(vec3 p, out float edgeMetric) {
  // Slight vertical stretch for architectural monolith feel
  vec3 q = p;
  q.y *= 0.86;

  // Golden ratio normals for crisp icosahedral faceting
  vec3 n1 = normalize(vec3(0.0, 0.525731, 0.850651));
  vec3 n2 = normalize(vec3(0.850651, 0.0, 0.525731));
  vec3 n3 = normalize(vec3(0.525731, 0.850651, 0.0));
  vec3 n4 = normalize(vec3(0.57735, 0.57735, 0.57735));

  vec3 a = abs(q);
  float d1 = dot(a, n1);
  float d2 = dot(a, n2);
  float d3 = dot(a, n3);
  float d4 = dot(a, n4);

  // Outer crystal hull (intersection of symmetric half-spaces -> razor flat facets!)
  float maxD = max(max(d1, d2), max(d3, d4));
  float dHull = maxD - 0.84;

  // Secondary top/bottom spire taper
  float dSpire = dot(a, normalize(vec3(0.76, 0.65, 0.0))) - 0.90;
  float d = max(dHull, dSpire);

  // Edge ridge metric: distance between largest and second-largest plane projections
  float s1 = max(d1, d2);
  float m1 = min(d1, d2);
  float s2 = max(d3, d4);
  float m2 = min(d3, d4);
  float secondMax = max(min(s1, s2), max(m1, m2));
  edgeMetric = 1.0 - smoothstep(0.0, 0.055, abs(maxD - secondMax));

  return d;
}

vec3 calcCrystalNormal(vec3 p) {
  vec3 n = vec3(0.0);
  float unused;
  for (int i = min(uZero, 0); i < 4; i++) {
    vec3 e = 0.57735027 * (2.0 * vec3((((i + 3) >> 1) & 1), ((i >> 1) & 1), (i & 1)) - 1.0);
    n += e * sdCrystalMonolith(p + e * 0.0028, unused);
  }
  return normalize(n);
}

// 01 // Hero: 3D Raymarched Faceted Crystal Monolith (positioned right-of-center)
// Returns vec4(luma, crimsonEnergy, isForeground, edgeHint)
// ---------------------------------------------------------------------------
vec4 fieldCrystal3D(vec2 p, float aspect, float t, vec2 ptrOff) {
  // Desktop: right-of-center (~x = 0.62) framing left hero copy.
  // Mobile portrait (aspect < 0.82): centered and zoomed slightly out so crystal + ring stay fully in viewport.
  bool isPortrait = aspect < 0.82;
  vec2 offsetP = p - vec2(isPortrait ? 0.0 : aspect * 0.25, isPortrait ? -0.02 : 0.0);

  // Perspective camera with subtle mouse-driven orbit parallax
  vec3 ro = vec3(0.0, 0.05, isPortrait ? 4.2 : 3.05);
  vec3 rd = normalize(vec3(offsetP, -1.62));

  float yaw = t * 0.34 + ptrOff.x * 0.55;
  float pitch = 0.26 + sin(t * 0.23) * 0.14 - ptrOff.y * 0.42;

  mat2 rY = rot2(yaw);
  mat2 rX = rot2(pitch);

  // Subtle floating bob
  float bob = sin(t * 0.9) * 0.05;

  float tRay = 0.0;
  float hit = 0.0;
  float edgeMetric = 0.0;
  vec3 hitPos = vec3(0.0);

  // 48-step fast SDF raymarch (runs at ~150x reduced cell resolution!)
  for (int i = 0; i < CRYSTAL_STEPS; i++) {
    vec3 pos = ro + rd * tRay;
    pos.y -= bob;
    pos.yz = rX * pos.yz;
    pos.xz = rY * pos.xz;

    float eM = 0.0;
    float d = sdCrystalMonolith(pos, eM);
    if (d < 0.004) {
      hit = 1.0;
      hitPos = pos;
      edgeMetric = eM;
      break;
    }
    if (tRay > 6.0) break;
    tRay += d * 0.86;
  }

  // Subtle tilted orbital telemetry ring behind/around monolith
  vec2 ringP = offsetP;
  ringP = rot2(-0.22) * ringP;
  ringP.y *= 3.4;
  float ringR = length(ringP);
  float ring = (1.0 - smoothstep(0.0, 0.032, abs(ringR - 0.86))) *
               step(0.28, fract((atan(ringP.y, ringP.x) + t * 0.14) * 4.5));

  if (hit < 0.5) {
    // Crisp soft outer aura ring + faint tilted orbit reticle
    float glow = exp(-max(0.0, length(offsetP) - 0.65) * 4.8) * 0.09;
    float luma = max(ring * 0.34, glow);
    return vec4(luma, 0.0, ring > 0.2 ? 0.6 : 0.0, ring * 0.7);
  }

  vec3 nLocal = calcCrystalNormal(hitPos);
  // Rotate normal back into world/camera space for coherent lighting
  vec3 n = nLocal;
  n.xz = rot2(-yaw) * n.xz;
  n.yz = rot2(-pitch) * n.yz;
  n = normalize(n);

  vec3 viewDir = -rd;
  vec3 keyDir = normalize(vec3(0.68, 0.72, 0.52));
  vec3 fillDir = normalize(vec3(-0.75, -0.25, 0.38));

  float diffKey = max(dot(n, keyDir), 0.0);
  float diffFill = max(dot(n, fillDir), 0.0) * 0.24;
  float fresnel = pow(1.0 - max(dot(n, viewDir), 0.0), 2.8);
  vec3 halfVec = normalize(keyDir + viewDir);
  float spec = pow(max(dot(n, halfVec), 0.0), 26.0);

  // Subtle 2-sample analytic AO
  float eUnused;
  float ao1 = clamp(sdCrystalMonolith(hitPos + nLocal * 0.14, eUnused) / 0.14, 0.0, 1.0);
  float ao = 0.45 + 0.55 * ao1;

  // Internal geometric facet lattice lines
  float innerWire = edgeMetric * 0.72;
  float luma = (0.14 + diffKey * 0.58 + diffFill) * ao + fresnel * 0.55 + spec * 0.62 + innerWire * 0.36;
  // Blend subtle ring crossing in front
  luma = max(luma, ring * 0.35);

  // Surgical crimson only on the sharpest specular rim apex
  float crimson = smoothstep(0.68, 0.96, edgeMetric) * smoothstep(0.55, 0.95, fresnel) * 0.45;
  return vec4(clamp(luma, 0.0, 1.0), crimson, 1.0, max(edgeMetric, fresnel));
}

// ---------------------------------------------------------------------------
`;

const TERRAIN_BODY = /* glsl */ `
// 02 // 3D Topographic Terrain Mesh (perspective-projected heightfield + contours)
// ---------------------------------------------------------------------------
vec4 fieldTerrain3D(vec2 p, float t, vec2 ptrOff) {
  vec3 ro = vec3(ptrOff.x * 0.6, 1.65 + ptrOff.y * 0.25, 2.8);
  vec3 rd = normalize(vec3(p.x, p.y - 0.18, -1.35));

  float hit = 0.0;
  float tRay = 0.8;
  vec3 pos = vec3(0.0);
  float hVal = 0.0;

  for (int i = 0; i < TERRAIN_STEPS; i++) {
    pos = ro + rd * tRay;
    float zShift = pos.z - t * 0.48;
    float h =
      sin(pos.x * 1.15 + zShift * 0.65) * 0.34 +
      cos(pos.x * 0.62 - zShift * 1.05) * 0.28 +
      (vnoise3(vec3(pos.x * 0.9, zShift * 0.85, 0.3)) - 0.5) * 0.58;
    float dist = pos.y - h;
    if (dist < 0.015) {
      hit = 1.0;
      hVal = h;
      break;
    }
    tRay += max(0.05, dist * 0.58);
    if (tRay > 12.5) break;
  }

  if (hit < 0.5) {
    return vec4(0.0, 0.0, 0.0, 0.0);
  }

  float zShift = pos.z - t * 0.48;
  float fog = exp(-tRay * 0.19);
  float contour = 1.0 - smoothstep(0.0, 0.14, abs(fract((hVal + 1.0) * 3.8) - 0.5));
  float gridX = 1.0 - smoothstep(0.0, 0.09, abs(fract(pos.x * 1.6) - 0.5));
  float gridZ = 1.0 - smoothstep(0.0, 0.09, abs(fract(zShift * 1.6) - 0.5));
  float wire = max(gridX, gridZ) * 0.48;

  float elevShade = smoothstep(-0.55, 0.68, hVal);
  float luma = (0.18 + elevShade * 0.46 + contour * 0.52 + wire * 0.35) * fog;
  float ridgeCrimson = step(0.68, elevShade) * contour * fog * 0.5;

  return vec4(clamp(luma, 0.0, 1.0), ridgeCrimson, fog, contour);
}

// ---------------------------------------------------------------------------
`;

const NEXUS_BODY = /* glsl */ `
// 03 // NeXus 3D Citation Funnel (3D vortex streams -> raymarched citation core)
// ---------------------------------------------------------------------------
vec4 fieldNexus3D(vec2 p, float t, vec2 ptrOff) {
  vec2 nodePos = vec2(0.56, 0.0) + ptrOff * 0.08;
  float luma = 0.0;
  float crimson = 0.0;
  float edge = 0.0;

  // Perspective funnel cone converging from left toward focal node
  float relX = nodePos.x - p.x;
  if (relX > 0.02 && relX < 2.2) {
    float coneR = 0.055 + pow(relX * 0.62, 1.18) * 0.62;
    float radial = abs(p.y - nodePos.y) / max(coneR, 0.04);
    if (radial < 1.05) {
      float zDepth = sqrt(max(0.0, 1.0 - radial * radial));
      // Converging data rings pulled rightward
      float ringPos = fract(relX * 3.8 + t * 0.72);
      float ring = 1.0 - smoothstep(0.0, 0.14, abs(ringPos - 0.5));
      // Structured document text-row ribs
      float ribAngle = asin(clamp((p.y - nodePos.y) / max(coneR, 0.04), -1.0, 1.0));
      float rib = 1.0 - smoothstep(0.0, 0.18, abs(fract(ribAngle * 2.8) - 0.5));
      float packetMask = step(0.24, hash21(vec2(floor(relX * 14.0 + t * 2.4), floor(ribAngle * 5.6))));

      float rail = 1.0 - smoothstep(0.0, 0.06, abs(radial - 0.98));
      luma = (ring * 0.42 + rib * packetMask * 0.58) * (0.28 + 0.72 * zDepth);
      luma = max(luma, rail * 0.78);
      luma *= smoothstep(2.2, 0.25, relX);
      edge = max(rail, ring * 0.6);
    }
  }

  // Raymarched spinning citation octahedron core on the right
  vec3 ro = vec3(0.0, 0.0, 2.4);
  vec3 rd = normalize(vec3((p - nodePos) * 2.35, -1.6));
  float tRay = 0.0;
  for (int i = 0; i < NEXUS_STEPS; i++) {
    vec3 q = ro + rd * tRay;
    q.xz = rot2(t * 0.9 + ptrOff.x) * q.xz;
    q.yz = rot2(t * 0.55 - ptrOff.y) * q.yz;
    float d = sdOctahedron(q, 0.44);
    if (d < 0.008) {
      float coreShade = clamp(1.0 - tRay * 0.28, 0.25, 1.0);
      luma = max(luma, 0.55 + coreShade * 0.45);
      crimson = max(crimson, 0.72 * smoothstep(0.18, 0.45, length(q)));
      edge = 1.0;
      break;
    }
    tRay += d;
    if (tRay > 5.0) break;
  }

  // Precision crosshair ring around citation node
  float dNode = length(p - nodePos);
  float ringOuter = (1.0 - smoothstep(0.0, 0.016, abs(dNode - 0.26))) * step(0.35, fract(atan(p.y - nodePos.y, p.x - nodePos.x) * 2.55 + t * 0.08));
  float beam = (1.0 - smoothstep(0.0, 0.016, abs(p.y - nodePos.y))) * step(nodePos.x + 0.14, p.x);

  luma = max(luma, max(ringOuter * 0.65, beam * 0.52));
  return vec4(clamp(luma, 0.0, 1.0), crimson, luma > 0.15 ? 1.0 : 0.0, edge);
}

// ---------------------------------------------------------------------------
`;

const SAARTHI_BODY = /* glsl */ `
// 04 // SaarthiRX Multi-Layer 3D Acoustic Waveform
// ---------------------------------------------------------------------------
vec4 fieldSaarthi3D(vec2 p, float t, vec2 ptrOff) {
  float xWarp = p.x * (0.94 + ptrOff.x * 0.06);
  float inRange = step(abs(xWarp), 1.32);

  // Layer 1: High-res continuous harmonic ribbons
  float env = exp(-xWarp * xWarp * 1.45);
  float y1 = sin(xWarp * 5.2 + t * 1.8) * 0.34 * env;
  float y2 = sin(xWarp * 8.4 - t * 2.3 + 1.1) * 0.22 * env;
  float y3 = cos(xWarp * 3.6 + t * 1.1) * 0.44 * env;

  float ribbon1 = 1.0 - smoothstep(0.0, 0.028, abs(p.y - y1));
  float ribbon2 = 1.0 - smoothstep(0.0, 0.024, abs(p.y - y2));
  float ribbon3 = 1.0 - smoothstep(0.0, 0.032, abs(p.y - y3));

  // Layer 2: Crisp high-density symmetric frequency bars behind ribbons
  float barCount = 34.0;
  float barSpace = xWarp * barCount;
  float barId = floor(barSpace);
  float barLocalX = abs(fract(barSpace) - 0.5);
  float inBar = step(barLocalX, 0.30) * step(abs(xWarp), 1.15);
  float bEnv = pow(max(0.0, 1.0 - abs(barId + 0.5) / barCount), 1.55);
  float amp = 0.06 + bEnv * 0.56 * (0.55 + 0.45 * sin(barId * 0.58 + t * 2.2) * cos(barId * 0.29 - t * 1.3));
  float ay = abs(p.y);
  float barBody = inBar * step(ay, amp) * (0.28 + 0.62 * (1.0 - ay / max(amp, 0.01)));
  float peakCap = inBar * step(abs(ay - (amp + 0.055)), 0.016);

  float horizon = (1.0 - smoothstep(0.0, 0.014, ay)) * inRange * 0.28;
  float luma = max(max(barBody * 0.68, peakCap * 0.94), max(ribbon1 * 0.72, max(ribbon2 * 0.48, max(ribbon3 * 0.54, horizon))));
  float crimson = peakCap * step(0.38, amp) * 0.85;
  float edge = max(peakCap, max(ribbon1, ribbon3));

  return vec4(clamp(luma, 0.0, 1.0), crimson, luma > 0.12 ? 1.0 : 0.0, edge);
}

// ---------------------------------------------------------------------------
`;

const KDG_BODY = /* glsl */ `
// 05 // KDG 3D Rotating Directed Node Graph
// ---------------------------------------------------------------------------
vec2 project3D(vec3 v, mat2 rY, mat2 rX) {
  v.xz = rY * v.xz;
  v.yz = rX * v.yz;
  float z = max(0.6, 3.0 - v.z);
  return v.xy * (1.9 / z);
}

vec4 fieldKdg3D(vec2 p, float t, vec2 ptrOff) {
  mat2 rY = rot2(t * 0.28 + ptrOff.x * 0.65);
  mat2 rX = rot2(0.18 + sin(t * 0.21) * 0.14 - ptrOff.y * 0.45);

  vec3 raw[10];
  raw[0] = vec3(-1.05,  0.42,  0.22);
  raw[1] = vec3(-1.02, -0.38, -0.25);
  raw[2] = vec3(-0.42,  0.58, -0.18);
  raw[3] = vec3(-0.32,  0.02,  0.28); // Bottleneck node
  raw[4] = vec3(-0.45, -0.52,  0.14);
  raw[5] = vec3( 0.28,  0.48,  0.22);
  raw[6] = vec3( 0.30, -0.16, -0.32);
  raw[7] = vec3( 0.34, -0.58,  0.12);
  raw[8] = vec3( 0.92,  0.24, -0.12);
  raw[9] = vec3( 0.96, -0.22,  0.26);

  vec2 pts[10];
  for (int i = 0; i < 10; i++) {
    pts[i] = project3D(raw[i], rY, rX);
  }

  float edgeLuma = 0.0;
  float pulse = fract(t * 0.34);

  #define G_EDGE(a, b, ph) { \
    float d = sdSegment2(p, pts[a], pts[b]); \
    float line = 1.0 - smoothstep(0.0, 0.016, d); \
    vec2 ab = pts[b] - pts[a]; \
    float proj = clamp(dot(p - pts[a], ab) / max(dot(ab, ab), 1e-5), 0.0, 1.0); \
    float wave = 1.0 - smoothstep(0.0, 0.14, abs(proj - fract(pulse + ph))); \
    edgeLuma = max(edgeLuma, line * (0.30 + wave * 0.70)); \
  }

  G_EDGE(0, 2, 0.00);
  G_EDGE(0, 3, 0.08);
  G_EDGE(1, 3, 0.12);
  G_EDGE(1, 4, 0.18);
  G_EDGE(2, 5, 0.34);
  G_EDGE(3, 5, 0.40);
  G_EDGE(3, 6, 0.44);
  G_EDGE(4, 6, 0.50);
  G_EDGE(4, 7, 0.56);
  G_EDGE(5, 8, 0.72);
  G_EDGE(6, 8, 0.78);
  G_EDGE(6, 9, 0.82);
  G_EDGE(7, 9, 0.86);
  #undef G_EDGE

  float nodeLuma = 0.0;
  float crimson = 0.0;
  float edge = edgeLuma;

  for (int i = 0; i < 10; i++) {
    float r = (i == 3) ? 0.088 : 0.062;
    vec2 delta = p - pts[i];
    float d = length(delta);
    if (d < r) {
      // Pseudo-sphere 3D normal shading per node
      float z = sqrt(max(0.0, 1.0 - (d / r) * (d / r)));
      vec3 nn = normalize(vec3(delta / r, z));
      float ndl = max(dot(nn, normalize(vec3(0.55, 0.65, 0.6))), 0.0);
      float rim = pow(1.0 - z, 2.2);
      nodeLuma = max(nodeLuma, 0.30 + ndl * 0.58 + rim * 0.45);
      edge = max(edge, rim);
      if (i == 3) {
        crimson = max(crimson, 0.85 * (0.45 + 0.55 * rim));
      }
    }
    float halo = 1.0 - smoothstep(0.0, 0.014, abs(d - (r + 0.042)));
    nodeLuma = max(nodeLuma, halo * 0.44);
  }

  float luma = max(edgeLuma, nodeLuma);
  return vec4(clamp(luma, 0.0, 1.0), crimson, luma > 0.12 ? 1.0 : 0.0, edge);
}

// ---------------------------------------------------------------------------
`;

const PACKET_BODY = /* glsl */ `
// 06 // Packet-Flow Routing Matrix (perspective lanes + switch buses)
// ---------------------------------------------------------------------------
vec4 fieldPacketMatrix(vec2 p, float t, vec2 ptrOff) {
  vec2 q = p + ptrOff * 0.05;
  float lanes = 7.0;
  float ySpan = 0.72;
  float inY = step(abs(q.y), ySpan + 0.06);
  float laneCoord = (q.y + ySpan) / (2.0 * ySpan) * (lanes - 1.0);
  float laneId = floor(laneCoord + 0.5);
  float laneDist = abs(laneCoord - laneId);

  float rail = (1.0 - smoothstep(0.0, 0.065, laneDist)) * inY * step(abs(q.x), 1.38);

  // Switch column buses
  float sx = min(abs(q.x + 0.72), min(abs(q.x + 0.22), min(abs(q.x - 0.28), abs(q.x - 0.78))));
  float bus = (1.0 - smoothstep(0.0, 0.016, sx)) * step(abs(q.y), ySpan) * 0.36;

  float dir = mod(laneId, 2.0) < 0.5 ? 1.0 : -1.0;
  float speed = 0.28 + fract(laneId * 0.37) * 0.34;
  float pPos = fract((q.x * 0.45 + 0.5) * 2.5 - t * speed * dir + laneId * 0.29);
  float body = step(0.72, pPos) * step(pPos, 0.94) * rail;
  float head = step(0.90, pPos) * step(pPos, 0.94) * rail;
  float junction = step(sx, 0.036) * step(laneDist, 0.16);

  float luma = max(rail * 0.22, max(bus, max(body * 0.88, junction * 0.80)));
  float crimson = head * step(0.55, hash21(vec2(laneId, floor(t * 0.9))));
  return vec4(clamp(luma, 0.0, 1.0), crimson, luma > 0.12 ? 1.0 : 0.0, max(head, junction));
}

// ---------------------------------------------------------------------------
`;

const LAB_BODY = /* glsl */ `
// 07 // Lab Ambient Grid (subtle 12-18% structured calibration matrix)
// ---------------------------------------------------------------------------
vec4 fieldLabGrid(vec2 cellIdx, vec2 p, float t) {
  float gx = 1.0 - step(0.5, mod(cellIdx.x, 12.0));
  float gy = 1.0 - step(0.5, mod(cellIdx.y, 8.0));
  float crossMark = gx * gy;
  float subtleRule = (gx + gy) * 0.16;
  float wave = 0.65 + 0.35 * sin(p.y * 5.0 + t * 0.55);
  float luma = (crossMark * 0.48 + subtleRule * 0.25) * wave;
  return vec4(clamp(luma * 0.42, 0.0, 1.0), 0.0, crossMark, crossMark * 0.4);
}

// ---------------------------------------------------------------------------
`;

const WORDMARK_BODY = /* glsl */ `
uniform sampler2D uWordmark;

// 08 // High-Res Sculpted SIDDHESH Wordmark (offscreen mask + finite-diff bevel)
// ---------------------------------------------------------------------------
vec4 fieldWordmark3D(vec2 uvCell, vec2 cellIdx, float aspect, float t, vec2 ptrOff) {
  // Maximise legibility on narrow portrait screens with open counters and clean margins
  bool isPortrait = aspect < 0.82;
  float drawW = isPortrait ? 0.94 : 0.92;
  float maskAspect = isPortrait ? 2.5 : 4.0;
  float drawH = drawW * (aspect / maskAspect);

  vec2 centered = uvCell - 0.5 + ptrOff * 0.015;
  vec2 mUv = vec2(
    centered.x / drawW + 0.5,
    0.5 - centered.y / max(drawH, 0.001)
  );

  if (mUv.x < 0.0 || mUv.x > 1.0 || mUv.y < 0.0 || mUv.y > 1.0) {
    return vec4(0.0);
  }

  vec2 eps = isPortrait ? vec2(0.0025, 0.010) : vec2(0.004, 0.016);
  float c = texture(uWordmark, mUv).r;
  float dx = texture(uWordmark, clamp(mUv + vec2(eps.x, 0.0), 0.0, 1.0)).r -
             texture(uWordmark, clamp(mUv - vec2(eps.x, 0.0), 0.0, 1.0)).r;
  float dy = texture(uWordmark, clamp(mUv + vec2(0.0, eps.y), 0.0, 1.0)).r -
             texture(uWordmark, clamp(mUv - vec2(0.0, eps.y), 0.0, 1.0)).r;

  float edge = clamp(length(vec2(dx, dy)) * 1.8, 0.0, 1.0);
  vec3 n = normalize(vec3(-dx * 2.5, dy * 2.5, 1.0));
  vec3 lDir = normalize(vec3(0.4 + ptrOff.x * 0.5, 0.5 - ptrOff.y * 0.5, 0.8));
  float shade = clamp(dot(n, lDir), 0.2, 1.0);
  float shimmer = isPortrait
    ? 0.90 + 0.10 * sin(mUv.x * 10.0 - t * 1.0)
    : 0.82 + 0.18 * sin(mUv.x * 12.0 - t * 1.15);

  float baseLuma = isPortrait
    ? c * (0.68 + shade * 0.32) * shimmer + edge * 0.08
    : c * (0.42 + shade * 0.46) * shimmer + edge * 0.28;
  return vec4(clamp(baseLuma, 0.0, 1.0), 0.0, c, edge);
}

// ---------------------------------------------------------------------------
`;

const INTRO_BODY = /* glsl */ `
uniform sampler2D uWordmark;
uniform float uLetterEdges[9];
uniform float uWormCrawl;
uniform float uLetterReveal;
uniform float uLetterBurp;
uniform float uCrimsonSweep;
uniform float uBlackHole;
uniform float uBhRise;
uniform float uWhiteHoleBurst;
uniform float uMagnetPull;

// Preloader Stage: Sequential SIDDHESH ASCII Fill -> Crimson Sweep ->
// Gargantua Rotating Black Hole Infall -> Ejection into Hero 3D Crystal Monolith
// Returns vec4(luma, crimsonOrHeat, isFg, heatMode)
// ---------------------------------------------------------------------------
vec4 sampleWordmarkAt(vec2 uvWorld, float aspect, out vec2 outMaskUv, out float outEdge) {
  bool isPortrait = aspect < 0.82;
  float drawW = isPortrait ? 0.94 : 0.92;
  float maskAspect = isPortrait ? 2.5 : 4.0;
  float drawH = drawW * (aspect / maskAspect);

  vec2 centered = uvWorld - 0.5;
  outMaskUv = vec2(
    centered.x / drawW + 0.5,
    0.5 - centered.y / max(drawH, 0.001)
  );

  if (outMaskUv.x < 0.0 || outMaskUv.x > 1.0 || outMaskUv.y < 0.0 || outMaskUv.y > 1.0) {
    outEdge = 0.0;
    return vec4(0.0);
  }

  vec2 eps = isPortrait ? vec2(0.0025, 0.010) : vec2(0.004, 0.016);
  float c = texture(uWordmark, outMaskUv).r;
  float dx = texture(uWordmark, clamp(outMaskUv + vec2(eps.x, 0.0), 0.0, 1.0)).r -
             texture(uWordmark, clamp(outMaskUv - vec2(eps.x, 0.0), 0.0, 1.0)).r;
  float dy = texture(uWordmark, clamp(outMaskUv + vec2(0.0, eps.y), 0.0, 1.0)).r -
             texture(uWordmark, clamp(outMaskUv - vec2(0.0, eps.y), 0.0, 1.0)).r;
  outEdge = clamp(length(vec2(dx, dy)) * 1.8, 0.0, 1.0);
  float baseLuma = isPortrait ? (c + outEdge * 0.10) : (c * 0.96 + outEdge * 0.34);
  return vec4(clamp(baseLuma, 0.0, 1.0), c, 0.0, outEdge);
}

vec2 evalWormSpine(
  float cl,
  vec2 startPos,
  vec2 target,
  vec2 perp,
  float arcAmp,
  float liftAmp,
  float wriggleFreq,
  float wriggleSpeed,
  float wriggleAmpBase,
  float phase,
  float t
) {
  vec2 base = mix(startPos, target, smoothstep(0.0, 1.0, cl));
  float arch = sin(cl * PI);
  float wriggle = sin(cl * wriggleFreq - t * wriggleSpeed + phase) *
                  wriggleAmpBase * (1.0 - smoothstep(0.76, 1.0, cl));
  return base + vec2(arch * arcAmp, arch * liftAmp) + perp * wriggle;
}

vec4 evaluateIntro(vec2 p, vec2 uvCell, vec2 cellIdx, float aspect, float t) {
  float worm = clamp(uWormCrawl, 0.0, 1.0);
  float reveal = clamp(uLetterReveal, 0.0, 1.0);
  float burp = clamp(uLetterBurp, 0.0, 1.0);
  float sweep = clamp(uCrimsonSweep, 0.0, 1.0);
  float bh = clamp(uBlackHole, 0.0, 1.0);
  float rise = clamp(uBhRise, 0.0, 1.0);
  float burst = clamp(uWhiteHoleBurst, 0.0, 1.0);
  float magnet = clamp(uMagnetPull, 0.0, 1.0);

  // Responsive spatial anchors & scale (keeps loader fully inside narrow mobile viewports)
  bool isPortrait = aspect < 0.82;
  float bhScale = isPortrait ? clamp(aspect * 0.82, 0.36, 0.62) : 1.0;

  vec2 bhStart = isPortrait
    ? vec2(aspect * 0.34, -0.46)                 // Inside bottom-right corner on mobile
    : vec2(aspect * 0.66, -0.58);                // Clearly visible bottom-right corner on desktop
  vec2 bhApex = isPortrait
    ? vec2(0.0, 0.40)                            // Centered upper axis on mobile
    : vec2(aspect * 0.25, 0.46);                 // Near navbar axis on desktop
  vec2 crystalPos = isPortrait
    ? vec2(0.0, -0.02)                           // Centered Hero crystal on mobile
    : vec2(aspect * 0.25, 0.0);                  // Right-of-center Hero crystal on desktop

  // Wordmark layout width matches sampleWordmarkAt exactly
  float drawW = isPortrait ? 0.94 : 0.92;
  float mobScale = isPortrait ? clamp(aspect * 0.95, 0.42, 0.68) : 1.0;

  // Smooth curved trajectory: bottom-right -> up toward navbar -> settle at crystal center
  float arcX = sin(rise * PI) * aspect * 0.08;
  vec2 bhPos = mix(bhStart, bhApex, smoothstep(0.0, 0.85, rise));
  bhPos.x += arcX;
  vec2 holeCenter = mix(bhPos, crystalPos, smoothstep(0.0, 0.55, burst));

  vec2 relHole = p - holeCenter;
  float distHole = length(relHole);
  vec2 relCrystal = p - crystalPos;
  float distCrystal = length(relCrystal);

  float spinRate = 1.0 + pow(rise, 1.8) * 5.8;
  float whiten = smoothstep(0.45, 1.0, rise) * (1.0 - smoothstep(0.35, 0.9, burst));

  float outLuma = 0.0;
  float outHeat = 0.0;
  float outMask = 0.0;
  float outMode = 0.0;

  // ---- ACT 1: 16-Worm Elliptical Swarm Converging From Top Half Into All 8 Letters ----
  if (worm > 0.001 && reveal < 0.94 && bh < 0.05) {
    float bestWorm = 0.0;
    float bestHead = 0.0;
    float bodyLen = 0.34;
    float swarmT = worm + reveal * 0.62;
    float rHead = 0.056 * mobScale;
    float rTail = 0.022 * mobScale;
    float wriggleScale = 0.052 * mobScale;

    for (int w = 0; w < 16; w++) {
      float wf = float(w);
      float delay = hash11(wf) * 0.30;
      float headProg = (swarmT - delay) / 0.88;
      float tailProg = headProg - bodyLen;

      // Skip worms that have not launched yet or whose entire tail has vanished inside the letter
      if (headProg <= 0.0 || tailProg >= 1.0) continue;

      int pairIdx = w / 8;
      int letterIdx = w - pairIdx * 8;

      // Exact target inside this letter block
      float midU = mix(
        uLetterEdges[letterIdx],
        uLetterEdges[letterIdx + 1],
        pairIdx == 0 ? 0.35 : 0.65
      );
      vec2 target = vec2(
        ((midU - 0.5) * drawW) * aspect * 2.0,
        pairIdx == 0 ? 0.04 : -0.04
      );

      // Spread launch origins across the visible top half of the viewport (clamped safely on mobile)
      float wSeed = hash11(wf * 1.73 + 0.41);
      float laneFrac = (float(letterIdx) + (pairIdx == 0 ? 0.25 : 0.75)) / 8.0;
      float crossFrac = pairIdx == 0 ? laneFrac : (1.0 - laneFrac);
      float orbitTheta = mix(0.08 * PI, 0.92 * PI, clamp(crossFrac + (wSeed - 0.5) * 0.14, 0.04, 0.96));
      vec2 startPos = vec2(
        cos(orbitTheta) * aspect * (isPortrait ? 0.84 : 0.96),
        mix(isPortrait ? 0.36 : 0.48, isPortrait ? 0.80 : 1.05, mix(sin(orbitTheta), wSeed, 0.45))
      );

      float bowSign = pairIdx == 0 ? 1.0 : -1.0;
      float arcAmp = aspect * (0.12 + 0.16 * wSeed) * bowSign * (isPortrait ? 0.72 : 1.0);
      float liftAmp = (0.12 + 0.16 * hash11(wf * 2.31)) * (pairIdx == 0 ? 1.0 : 0.65) * (isPortrait ? 0.48 : 1.0);

      vec2 chord = normalize(target - startPos + vec2(1e-4, 0.0));
      vec2 perp = vec2(-chord.y, chord.x);
      float wriggleFreq = 12.5 + 4.5 * wSeed;
      float wriggleSpeed = 10.5 + 2.8 * hash11(wf * 4.7);
      float wriggleAmpBase = wriggleScale * (0.75 + 0.45 * wSeed);
      float phase = wf * 1.37;

      // Fast 3-point bounding-box reject per worm keeps Pass 1 locked at 90-120fps
      float clH = clamp(headProg, 0.0, 1.0);
      float clT = clamp(tailProg, 0.0, 1.0);
      float clM = clamp(headProg - bodyLen * 0.5, 0.0, 1.0);
      vec2 pH = evalWormSpine(clH, startPos, target, perp, arcAmp, liftAmp, wriggleFreq, wriggleSpeed, wriggleAmpBase, phase, t);
      vec2 pM = evalWormSpine(clM, startPos, target, perp, arcAmp, liftAmp, wriggleFreq, wriggleSpeed, wriggleAmpBase, phase, t);
      vec2 pT = evalWormSpine(clT, startPos, target, perp, arcAmp, liftAmp, wriggleFreq, wriggleSpeed, wriggleAmpBase, phase, t);
      float pad = rHead + wriggleAmpBase + 0.08 * mobScale;
      float minX = min(pH.x, min(pM.x, pT.x)) - pad;
      float maxX = max(pH.x, max(pM.x, pT.x)) + pad;
      float minY = min(pH.y, min(pM.y, pT.y)) - pad;
      float maxY = max(pH.y, max(pM.y, pT.y)) + pad;
      if (p.x < minX || p.x > maxX || p.y < minY || p.y > maxY) continue;

      // Continuous tapered ribbon across 8 spine points (7 connected capsules)
      vec2 prevPos = pH;
      float prevSegF = 0.0;
      float prevProg = headProg;
      for (int i = 1; i < 8; i++) {
        float segF = float(i) / 7.0;
        float sProg = headProg - segF * bodyLen;
        vec2 curPos = evalWormSpine(
          clamp(sProg, 0.0, 1.0),
          startPos,
          target,
          perp,
          arcAmp,
          liftAmp,
          wriggleFreq,
          wriggleSpeed,
          wriggleAmpBase,
          phase,
          t
        );

        // Smoothly clip segments entering the letter target (sProg > 1.0) or not launched yet
        float midProg = 0.5 * (prevProg + sProg);
        if (midProg >= -0.02 && midProg <= 1.02) {
          float rad = mix(rHead, rTail, 0.5 * (prevSegF + segF));
          float dSeg = sdSegment2(p, prevPos, curPos);
          float visIn = smoothstep(0.0, 0.05, midProg);
          float visOut = 1.0 - smoothstep(0.92, 1.0, midProg);
          float segVal = (1.0 - smoothstep(rad * 0.42, rad, dSeg)) *
                         (1.0 - segF * 0.38) * visIn * visOut;
          if (segVal > bestWorm) {
            bestWorm = segVal;
            if (i == 1 && headProg < 0.99) {
              bestHead = max(bestHead, segVal);
            }
          }
        }
        prevPos = curPos;
        prevSegF = segF;
        prevProg = sProg;
      }
    }

    float wLuma = clamp(bestWorm * 1.14, 0.0, 1.0);
    if (wLuma > 0.03) {
      outLuma = wLuma;
      outHeat = bestHead > 0.28 ? 0.68 : 0.0;
      outMask = step(0.04, wLuma);
      outMode = bestHead > 0.28 ? 1.0 : 0.0;
    }
  }

  // ---- ACT 2-4: Worms Fill All 8 Letters -> Central Burp -> Crimson Sweep -> True BH Spiral Suction ----
  if (reveal > 0.001 && rise < 0.25 && burst < 0.01) {
    float burpEnv = sin(burp * PI) * (1.0 - burp * 0.18);
    // Single physical gravitational infall curve (zero conflicting downward drift!)
    float matrixOut = smoothstep(0.0, 0.42, bh);
    float bhPull = smoothstep(0.02, 1.0, bh);
    vec2 warpedUv = uvCell;
    float infallHeat = 0.0;
    float burpGlow = 0.0;
    float matrixStreak = 0.0;

    if (burpEnv > 0.001) {
      vec2 ellP = p * vec2(0.85, 1.4);
      float dCenter = length(ellP);
      float radialFalloff = exp(-dCenter * dCenter * 3.6);
      float elastic = 1.0 + 0.16 * sin(burp * PI * 2.0);
      float waveMod = 0.78 + 0.22 * cos(dCenter * 8.5 - burp * 11.0);
      float burpAmp = isPortrait ? 0.14 : 0.34;
      float bulgeScale = max(0.88, 1.0 + burpEnv * burpAmp * radialFalloff * elastic * waveMod);
      warpedUv = (p / bulgeScale) / vec2(aspect * 2.0, 2.0) + 0.5;
      burpGlow = burpEnv * radialFalloff;
    }

    if (bhPull > 0.001) {
      vec2 toBh = p - bhStart;
      float rBh = length(toBh);
      // Differential pull: stronger closer to bottom-right so H accelerates in first and S chases across!
      float invR = 1.0 / (rBh + 0.22);
      float pullPow = pow(bhPull, 1.32);
      // Inverse radial expansion draws every letter strictly INWARD toward bhStart (zero letters fly past!)
      float radialScale = 1.0 + pullPow * (2.65 * invR + 0.65);
      // Keplerian spiral twist bends straight lines into a tight swirling accretion stream
      float swirlAngle = -pullPow * (3.65 / (rBh + 0.34));
      vec2 infallP = bhStart + rot2(swirlAngle) * (toBh * radialScale);
      warpedUv = infallP / vec2(aspect * 2.0, 2.0) + 0.5;

      // Thermal compression heating as glyphs approach the event horizon
      infallHeat = clamp(bhPull * (1.15 / (rBh + 0.36)), 0.0, 1.0);

      // Flickering Matrix-Out rain bands ride along the actual radial infall coordinate into bhStart
      float streamSeed = hash11(floor(atan(toBh.y, toBh.x) * 9.0 + 17.0));
      float streamBand = fract(rBh * 5.2 + t * (2.8 + streamSeed * 1.6) + streamSeed * 4.3);
      matrixStreak = matrixOut * (0.42 + 0.58 * step(0.18, streamBand));
    }

    vec2 mUv;
    float wmEdge;
    vec4 wmSample = sampleWordmarkAt(warpedUv, aspect, mUv, wmEdge);
    float rawLuma = wmSample.x;
    float rawC = wmSample.y;

    if (rawC > 0.04 || wmEdge > 0.08) {
      int letterIdx = 7;
      for (int i = 0; i < 8; i++) {
        if (mUv.x >= uLetterEdges[i] && mUv.x < uLetterEdges[i + 1]) {
          letterIdx = i;
          break;
        }
      }
      if (mUv.x < uLetterEdges[0]) {
        letterIdx = 0;
      }

      // Organic fill outward from vertical center of each letter as its two worms dive inside
      float delay0 = hash11(float(letterIdx)) * 0.30;
      float delay1 = hash11(float(letterIdx + 8)) * 0.30;
      float letterArrival = min(delay0, delay1) * 0.58;
      float centerDistY = abs(mUv.y - 0.5) * 2.0;
      float cellJitter = hash21(cellIdx * 1.41) * 0.22;
      float arrive = letterArrival * 0.45 + centerDistY * 0.48 + cellJitter;
      float fillState = clamp((reveal * 1.56 - arrive) / 0.38, 0.0, 1.0);
      float wmLuma = clamp(rawLuma * pow(fillState, 0.72) * (1.0 + burpGlow * 0.24), 0.0, 1.0);

      // Flickering Matrix-Out shimmer while glyphs ride the spiral arm straight into the black hole
      if (matrixOut > 0.001) {
        float cellRand = hash21(cellIdx * 1.73 + floor(t * 16.0));
        float flicker = mix(1.0, 0.45 + 0.55 * step(0.22, cellRand), matrixOut * 0.72);
        wmLuma *= flicker * mix(1.0, 0.76 + 0.24 * step(0.16, matrixStreak), matrixOut * 0.8);
      }

      // NO mid-air eraser: every glyph vanishes ONLY at the black hole's event horizon (or final fade on rise)
      float dCorner = length(p - bhStart);
      float rHorizon = mix(0.08, 0.24, smoothstep(0.0, 0.42, bh)) * bhScale;
      float horizonCut = smoothstep(rHorizon * 0.82, rHorizon * 1.12, dCorner);
      float endSwallow = 1.0 - smoothstep(0.86, 1.0, bh);
      wmLuma *= mix(1.0, horizonCut, smoothstep(0.06, 0.28, bh)) * endSwallow * (1.0 - smoothstep(0.0, 0.18, rise));

      // Crimson sweep -> orange-amber -> hot white core as letters compress into the event horizon
      float isCrimsonSwept = smoothstep(mUv.x - 0.14, mUv.x + 0.02, sweep * 1.18);
      float fillSpark = step(0.66, fillState) * step(fillState, 0.90) * step(0.12, rawLuma);
      float burpHeat = burpGlow * 0.56;
      float baseHeat = max(fillSpark * 0.66, burpHeat);
      float heatVal = mix(
        baseHeat,
        clamp(0.62 + infallHeat * 0.36 + matrixStreak * 0.08, 0.0, 1.0),
        max(isCrimsonSwept, smoothstep(0.04, 0.36, bh))
      );

      if (wmLuma > outLuma) {
        outLuma = wmLuma;
        outHeat = heatVal;
        outMask = step(0.03, wmLuma);
        outMode = max(max(isCrimsonSwept * 0.8, burpGlow * 0.65), step(0.03, bh));
      }
    }
  }

  // ---- ACT 2b: Concentric ASCII Ripple Ring Radiating From (0.0, 0.0) ----
  if (burp > 0.01 && burp < 0.99 && bh < 0.08) {
    float ringRadius = burp * aspect * (isPortrait ? 0.76 : 0.92);
    float distC = length(p * vec2(1.0, 1.18));
    float ringWidth = mix(0.052, 0.095, burp) * (isPortrait ? 0.62 : 1.0);
    float ringEnv = (1.0 - smoothstep(0.55, 1.0, burp)) * smoothstep(0.0, 0.08, burp);
    float ring = exp(-pow((distC - ringRadius) / max(ringWidth, 0.015), 2.0)) * ringEnv;
    float grain = 0.64 + 0.36 * hash21(cellIdx * 1.9 + floor(burp * 18.0));
    float ringLuma = ring * grain * 0.90;
    if (ringLuma > outLuma) {
      outLuma = ringLuma;
      outHeat = clamp(0.42 + ring * 0.34, 0.0, 0.78);
      outMask = step(0.06, ringLuma);
      outMode = 0.72 * ring;
    }
  }

  // ---- ACT 4-5: Rotating Bottom-Right Black Hole -> Rises to Navbar -> White Hole ----
  float holeActive = smoothstep(0.02, 0.28, bh) * (1.0 - smoothstep(0.28, 0.92, burst));
  if (holeActive > 0.005) {
    // Work in scaled hole-local coordinates so the full accretion disk stays inside mobile screens
    vec2 relLocal = relHole / bhScale;
    float distLocal = length(relLocal);

    // Grows clearly visible at bottom-right; feeds & brightens; tightens with brief pre-burst pinch (5C)
    float rH = mix(0.08, 0.24, smoothstep(0.0, 0.42, bh)) * mix(1.0, 1.16, smoothstep(0.45, 0.95, bh));
    rH *= mix(1.0, 0.72, smoothstep(0.20, 0.88, rise));
    rH *= 1.0 - 0.16 * smoothstep(0.92, 1.0, rise);

    // Tilted equatorial accretion disk with EXPONENTIAL relativistic quasar spin-up (zero wobble!)
    float tiltAngle = -0.26 + rise * 0.34;
    vec2 axisLocal = rot2(tiltAngle) * relLocal;
    vec2 diskP = axisLocal;
    diskP.y *= mix(3.1, 1.95, rise);
    float rDisk = length(diskP);
    float angleDisk = atan(diskP.y, diskP.x);

    // 5A (0..0.54): MAD spin-up; 5B (0.54..1.0): sustained critical angular momentum
    float spinAccel = pow(rise, 2.45);
    float spinPhase = t * 2.6 + spinAccel * 68.0;
    float tightSpiral = mix(6.8, 22.0, pow(rise, 1.7));
    float omega = spinPhase / pow(max(rDisk, 0.16), 1.18);
    float swirl = angleDisk - omega - log(max(rDisk, 0.06)) * tightSpiral;
    float filaments = 0.48 + 0.52 * sin(swirl * 3.0) * 0.68 +
                      0.48 * vnoise3(vec3(cos(swirl) * 2.4, sin(swirl) * 2.4, rDisk * 4.5 - spinPhase * 0.22));
    // MAD choke stroboscopic flicker intensifies during sustained jet hold before detonation
    float critFlicker = mix(1.0, 0.68 + 0.32 * sin(spinPhase * 1.48), smoothstep(0.54, 1.0, rise));

    float diskInner = smoothstep(rH * 0.88, rH * 1.14, rDisk);
    float diskOuter = 1.0 - smoothstep(0.54, 1.05 + rise * 0.28, rDisk);
    float diskMask = diskInner * diskOuter;

    // Relativistic Doppler beaming (approaching edge visibly brighter & hotter)
    float doppler = clamp(0.72 - diskP.x * (0.76 + rise * 0.50), 0.28, 1.56);
    float frontBelt = diskMask * filaments * doppler * (1.0 + rise * 0.72) * critFlicker;

    // Bent gravitational-lensing photon arcs wrapping over top & under bottom
    float ringBand = exp(-pow((distLocal - rH * 1.10) / mix(0.048, 0.034, rise), 2.0));
    float arcAngle = atan(relLocal.y, relLocal.x);
    float lensingWeight = 0.58 + 0.42 * smoothstep(-0.35, 0.85, sin(arcAngle));
    float photonRing = ringBand * (0.72 + 0.28 * sin(arcAngle * 2.0 - spinPhase * 1.8)) * lensingWeight * (1.0 + rise * 0.50);

    // 5B: Recollimation shock pinch -> current-driven m=1 Kink Instability whip -> end-light fracture
    float jetEnv = smoothstep(0.38, 0.62, rise) * (1.0 - smoothstep(0.18, 0.68, burst));
    float kinkEnv = smoothstep(0.50, 1.0, rise);
    float jetY = abs(axisLocal.y);
    // Recollimation squeeze narrows the mid-jet before the tips blow out sideways
    float recollimPinch = 1.0 - 0.34 * exp(-pow((jetY - rH * 1.45) / 0.16, 2.0)) * smoothstep(0.35, 0.72, rise);
    float jetWidth = mix(0.036, 0.128, clamp(jetY * 0.58, 0.0, 1.0)) * recollimPinch;
    // Wild erratic m=1 corkscrew whip grows exponentially toward the polar ends
    float kinkAmp = (0.018 + pow(kinkEnv, 1.75) * 0.21) * smoothstep(rH * 0.85, rH + 0.55, jetY);
    float helixOffset = (
      sin(jetY * 18.0 - spinPhase * 2.2) +
      0.52 * kinkEnv * sin(jetY * 31.0 + spinPhase * 3.1)
    ) * kinkAmp;
    float jetDistX = axisLocal.x - helixOffset;
    float jetBeam = exp(-pow(jetDistX / max(jetWidth, 0.02), 2.0)) *
                    smoothstep(rH * 0.64, rH * 1.02, jetY) *
                    exp(-max(0.0, jetY - rH) * mix(1.42, 0.42, rise));
    // Bright recollimation shock knots riding outward + chaotic fracture near unstable polar tips
    float plasmaKnots = 0.52 + 0.72 * pow(max(0.0, sin(jetY * 9.5 - spinPhase * 1.95)), 4.0);
    float endNoise = vnoise3(vec3(jetDistX * 14.0, jetY * 10.0 - spinPhase * 0.45, kinkEnv * 3.2));
    float endFracture = mix(1.0, 0.35 + 0.95 * step(0.34, endNoise), kinkEnv * smoothstep(rH * 1.2, rH * 2.6, jetY));
    float polarJets = jetBeam * plasmaKnots * endFracture * jetEnv * (1.28 + kinkEnv * 0.42);

    // Inner razor edge grazing the void shadow
    float innerEdge = exp(-pow((distLocal - rH * 1.01) / 0.02, 2.0)) * (1.05 + rise * 0.45);

    float bhCombined = max(max(frontBelt, max(photonRing, innerEdge)), polarJets);

    // Keep dark event-horizon shadow intact (NO smooth white-hole crossfade!) until reconnection blowout snaps it open
    float insideHorizon = step(distLocal, rH * 0.94);
    float frontBeltOver = step(0.32, frontBelt) * step(relLocal.y, 0.05);
    float snapFlash = smoothstep(0.0, 0.24, burst) * (1.0 - smoothstep(0.24, 0.85, burst));
    float voidMask = 1.0 - insideHorizon * (1.0 - frontBeltOver) * (1.0 - snapFlash);
    float coreFlash = insideHorizon * snapFlash * (1.0 - distLocal / max(rH, 0.01) * 0.25) * 1.35;

    float bhLuma = clamp(max(bhCombined * voidMask, coreFlash) * holeActive * (1.18 + rise * 0.26), 0.0, 1.0);
    // Thermal heat: ember -> crimson -> orange -> hot cream -> pure white only on fractured knots & reconnection snap
    float bhHeat = clamp(0.40 + bhCombined * 0.44 + doppler * 0.14 * diskMask + polarJets * 0.38 + snapFlash * 0.55, 0.0, 1.0);

    // Ensure the black hole's pitch-void shadow visibly cuts cleanly over background/letters
    if (insideHorizon > 0.5 && whiten < 0.25 && frontBeltOver < 0.5 && holeActive > 0.3) {
      outLuma = 0.0;
      outMask = 0.0;
      outHeat = 0.0;
      outMode = 0.0;
    } else if (bhLuma > outLuma) {
      outLuma = bhLuma;
      outHeat = bhHeat;
      outMask = step(0.05, bhLuma);
      outMode = 1.0;
    }
  }

    // ---- ACT 6: White Hole Detonation — FULL-VIEWPORT ASCII Ejection (covers wide laptop!) ----
  if (burst > 0.01 && magnet < 0.99) {
    float expFade = 1.0 - smoothstep(0.66, 1.0, magnet);

    // Guarantee blast radius clears the FARTHEST corner of any 16:9 / 16:10 laptop viewport
    float maxCornerDist = length(vec2(aspect * 1.55, 1.35)) * 1.35;
    float radiusTarget = mix(0.12, maxCornerDist, pow(burst, 0.55));
    float angleHole = atan(relHole.y, relHole.x);

    // Primary & secondary expanding shockwave shells sweeping edge-to-edge
    float shockMain = exp(-pow((distHole - radiusTarget * 0.62) / 0.28, 2.0)) * (1.0 - magnet * 0.9);
    float shockEcho = exp(-pow((distHole - radiusTarget * 0.36) / 0.18, 2.0)) * (1.0 - burst * 0.65) * (1.0 - magnet);

    // Dense full-viewport drifting ASCII debris cloud + radial ejecta streaks
    float streakNoise = vnoise3(vec3(cos(angleHole) * 5.2, sin(angleHole) * 5.2, distHole * 1.4 - burst * 2.6));
    float cellSeed = hash21(cellIdx * 1.73 + 11.4);

    // ---- ACT 7: True Iron-Filings Dipole Magnetic Field Pull! ----
    // Real iron filings align along curved magnetic dipole loops: r = L * sin^2(theta)
    float accelPull = pow(magnet, 1.85); // Heavy inverse-square magnetic snap acceleration!
    float rC = max(distCrystal, 0.08);
    float thetaC = atan(relCrystal.y, relCrystal.x);
    float sinT = sin(thetaC);
    // Dipole field-line flux parameter (arcs out from top/bottom poles and loops back!)
    float dipoleL = rC / max(sinT * sinT + 0.26, 0.26);
    float fieldLines = pow(abs(sin(dipoleL * 5.6 - t * 0.8)), 5.0);
    // Radial dashed iron-filing segments streaming sharply inward along each dipole loop
    float filingFlow = fract(rC * 3.8 + accelPull * 4.8 + hash21(vec2(floor(dipoleL * 5.6), 4.1)));
    float filingStreak = fieldLines * smoothstep(0.32, 0.86, filingFlow) * smoothstep(2.6, 0.35, rC);

    // Pull scattered viewport particles sharply inward along radial field lines
    vec2 pullCoord = crystalPos + relCrystal * (1.0 + accelPull * 2.4 / (rC + 0.22));
    vec2 pullCell = floor(pullCoord * 18.0);
    float magGrain = hash21(pullCell * 1.31 + 7.9);

    float scatteredField = step(0.56 - burst * 0.10, mix(cellSeed, magGrain, smoothstep(0.08, 0.85, magnet))) *
                           smoothstep(radiusTarget + 0.45, 0.08, distHole) *
                           (0.55 + 0.45 * streakNoise);

    // Blend free-floating full-screen debris into razor-sharp dipole iron-filing streams
    float debrisLuma = max(
      scatteredField * (0.34 + 0.66 * hash21(cellIdx + 23.1)) * (1.0 - smoothstep(0.55, 0.98, magnet)),
      max(shockMain * 0.92, shockEcho * 0.72)
    );
    // Iron-filing field lines surge brightest during mid-magnet pull, then collapse into the crystal
    float filingEnv = smoothstep(0.06, 0.38, magnet) * (1.0 - smoothstep(0.76, 1.0, magnet));
    float filingLuma = filingStreak * filingEnv * 1.05;

    float combinedBurst = max(debrisLuma * expFade, filingLuma);

    if (combinedBurst > outLuma) {
      outLuma = clamp(combinedBurst, 0.0, 1.0);
      // White/orange detonation cools into crisp metallic chalk + sparse crimson spark streaks along filings
      float filingSpark = step(0.72, filingStreak) * filingEnv;
      outHeat = mix(
        clamp(0.92 - burst * 0.18 + shockMain * 0.2, 0.45, 1.0),
        filingSpark * 0.68,
        smoothstep(0.18, 0.72, magnet)
      );
      outMask = step(0.05, combinedBurst);
      outMode = mix(1.0, 0.0, smoothstep(0.28, 0.88, magnet));
    }
  }

  // ---- ACT 7: Magnetic Snap — Iron Filings Lock Into Hero 3D Crystal Monolith ----
  if (magnet > 0.18) {
    vec4 crystal = fieldCrystal3D(p, aspect, t, vec2(0.0));
    // Outer filings arrive first -> outer shell/facets clink into place -> core locks solid
    float snapWave = smoothstep(0.24, 0.98, magnet);
    float radialOrder = clamp(distCrystal * 0.28, 0.0, 0.22);
    float cellBias = hash21(cellIdx * 1.29) * 0.26 + radialOrder;
    float lockIn = smoothstep(cellBias, cellBias + 0.34, snapWave * 1.32);
    float crysLuma = crystal.x * lockIn;

    // Metallic snap spark right as each iron filing locks to a crystal facet
    float lockSpark = step(0.74, lockIn) * step(lockIn, 0.90) * step(0.16, crystal.x);
    float coolHeat = mix(lockSpark * 0.65, crystal.y, smoothstep(0.86, 1.0, lockIn));

    if (crysLuma > outLuma * 0.80) {
      outLuma = max(outLuma * (1.0 - lockIn), crysLuma);
      outHeat = coolHeat;
      outMask = step(0.05, outLuma);
      outMode = mix(0.4, 0.0, smoothstep(0.62, 0.96, magnet));
    }
  }

  return vec4(clamp(outLuma, 0.0, 1.0), clamp(outHeat, 0.0, 1.0), outMask, outMode);
}
`;

export function buildSceneFragmentShader(
  key: AsciiShaderKey,
  steps: FieldShaderStepConfig = DEFAULT_FIELD_STEPS,
): string {
  switch (key) {
    case 'shield':
      return `${SHARED_FIELD_HEADER}
#define CRYSTAL_STEPS ${steps.crystal}
${CRYSTAL_BODY}
void main() {
  vec2 cellIdx = floor(gl_FragCoord.xy);
  vec2 uvCell = (cellIdx + 0.5) / uGridSize;
  float aspect = uResolution.x / max(uResolution.y, 1.0);
  vec2 p = (uvCell - 0.5) * vec2(aspect * 2.0, 2.0);
  float t = uTime * (1.0 - uReducedMotion);
  vec2 ptrOff = (uPointer - 0.5) * 2.0 * uPointerActive * (1.0 - uReducedMotion);
  float wakeEnergy;
  float wakeCrimson;
  vec2 sampleP = computeSampleP(p, aspect, t, wakeEnergy, wakeCrimson);
  vec4 s = fieldCrystal3D(sampleP, aspect, t, ptrOff);
  outCell = finalizeSceneCell(s, p, t, wakeEnergy, wakeCrimson);
}
`;

    case 'wave':
      return `${SHARED_FIELD_HEADER}
#define TERRAIN_STEPS ${steps.terrain}
${TERRAIN_BODY}
void main() {
  vec2 cellIdx = floor(gl_FragCoord.xy);
  vec2 uvCell = (cellIdx + 0.5) / uGridSize;
  float aspect = uResolution.x / max(uResolution.y, 1.0);
  vec2 p = (uvCell - 0.5) * vec2(aspect * 2.0, 2.0);
  float t = uTime * (1.0 - uReducedMotion);
  vec2 ptrOff = (uPointer - 0.5) * 2.0 * uPointerActive * (1.0 - uReducedMotion);
  float wakeEnergy;
  float wakeCrimson;
  vec2 sampleP = computeSampleP(p, aspect, t, wakeEnergy, wakeCrimson);
  vec4 s = fieldTerrain3D(sampleP, t, ptrOff);
  outCell = finalizeSceneCell(s, p, t, wakeEnergy, wakeCrimson);
}
`;

    case 'nexus':
      return `${SHARED_FIELD_HEADER}
#define NEXUS_STEPS ${steps.nexus}
${NEXUS_BODY}
void main() {
  vec2 cellIdx = floor(gl_FragCoord.xy);
  vec2 uvCell = (cellIdx + 0.5) / uGridSize;
  float aspect = uResolution.x / max(uResolution.y, 1.0);
  vec2 p = (uvCell - 0.5) * vec2(aspect * 2.0, 2.0);
  float t = uTime * (1.0 - uReducedMotion);
  vec2 ptrOff = (uPointer - 0.5) * 2.0 * uPointerActive * (1.0 - uReducedMotion);
  float wakeEnergy;
  float wakeCrimson;
  vec2 sampleP = computeSampleP(p, aspect, t, wakeEnergy, wakeCrimson);
  vec4 s = fieldNexus3D(sampleP, t, ptrOff);
  outCell = finalizeSceneCell(s, p, t, wakeEnergy, wakeCrimson);
}
`;

    case 'saarthirx':
      return `${SHARED_FIELD_HEADER}
${SAARTHI_BODY}
void main() {
  vec2 cellIdx = floor(gl_FragCoord.xy);
  vec2 uvCell = (cellIdx + 0.5) / uGridSize;
  float aspect = uResolution.x / max(uResolution.y, 1.0);
  vec2 p = (uvCell - 0.5) * vec2(aspect * 2.0, 2.0);
  float t = uTime * (1.0 - uReducedMotion);
  vec2 ptrOff = (uPointer - 0.5) * 2.0 * uPointerActive * (1.0 - uReducedMotion);
  float wakeEnergy;
  float wakeCrimson;
  vec2 sampleP = computeSampleP(p, aspect, t, wakeEnergy, wakeCrimson);
  vec4 s = fieldSaarthi3D(sampleP, t, ptrOff);
  outCell = finalizeSceneCell(s, p, t, wakeEnergy, wakeCrimson);
}
`;

    case 'kdg':
      return `${SHARED_FIELD_HEADER}
${KDG_BODY}
void main() {
  vec2 cellIdx = floor(gl_FragCoord.xy);
  vec2 uvCell = (cellIdx + 0.5) / uGridSize;
  float aspect = uResolution.x / max(uResolution.y, 1.0);
  vec2 p = (uvCell - 0.5) * vec2(aspect * 2.0, 2.0);
  float t = uTime * (1.0 - uReducedMotion);
  vec2 ptrOff = (uPointer - 0.5) * 2.0 * uPointerActive * (1.0 - uReducedMotion);
  float wakeEnergy;
  float wakeCrimson;
  vec2 sampleP = computeSampleP(p, aspect, t, wakeEnergy, wakeCrimson);
  vec4 s = fieldKdg3D(sampleP, t, ptrOff);
  outCell = finalizeSceneCell(s, p, t, wakeEnergy, wakeCrimson);
}
`;

    case 'packet-flow':
      return `${SHARED_FIELD_HEADER}
${PACKET_BODY}
void main() {
  vec2 cellIdx = floor(gl_FragCoord.xy);
  vec2 uvCell = (cellIdx + 0.5) / uGridSize;
  float aspect = uResolution.x / max(uResolution.y, 1.0);
  vec2 p = (uvCell - 0.5) * vec2(aspect * 2.0, 2.0);
  float t = uTime * (1.0 - uReducedMotion);
  vec2 ptrOff = (uPointer - 0.5) * 2.0 * uPointerActive * (1.0 - uReducedMotion);
  float wakeEnergy;
  float wakeCrimson;
  vec2 sampleP = computeSampleP(p, aspect, t, wakeEnergy, wakeCrimson);
  vec4 s = fieldPacketMatrix(sampleP, t, ptrOff);
  outCell = finalizeSceneCell(s, p, t, wakeEnergy, wakeCrimson);
}
`;

    case 'lab-grid':
      return `${SHARED_FIELD_HEADER}
${LAB_BODY}
void main() {
  vec2 cellIdx = floor(gl_FragCoord.xy);
  vec2 uvCell = (cellIdx + 0.5) / uGridSize;
  float aspect = uResolution.x / max(uResolution.y, 1.0);
  vec2 p = (uvCell - 0.5) * vec2(aspect * 2.0, 2.0);
  float t = uTime * (1.0 - uReducedMotion);
  float wakeEnergy;
  float wakeCrimson;
  computeSampleP(p, aspect, t, wakeEnergy, wakeCrimson);
  vec4 s = fieldLabGrid(cellIdx, p, t);
  outCell = finalizeSceneCell(s, p, t, wakeEnergy, wakeCrimson);
}
`;

    case 'wordmark':
      return `${SHARED_FIELD_HEADER}
${WORDMARK_BODY}
void main() {
  vec2 cellIdx = floor(gl_FragCoord.xy);
  vec2 uvCell = (cellIdx + 0.5) / uGridSize;
  float aspect = uResolution.x / max(uResolution.y, 1.0);
  vec2 p = (uvCell - 0.5) * vec2(aspect * 2.0, 2.0);
  float t = uTime * (1.0 - uReducedMotion);
  vec2 ptrOff = (uPointer - 0.5) * 2.0 * uPointerActive * (1.0 - uReducedMotion);
  float wakeEnergy;
  float wakeCrimson;
  computeSampleP(p, aspect, t, wakeEnergy, wakeCrimson);
  vec4 s = fieldWordmark3D(uvCell, cellIdx, aspect, t, ptrOff);
  outCell = finalizeSceneCell(s, p, t, wakeEnergy, wakeCrimson);
}
`;

    case 'intro':
      return `${SHARED_FIELD_HEADER}
#define CRYSTAL_STEPS ${steps.crystal}
${CRYSTAL_BODY}
${INTRO_BODY}
void main() {
  vec2 cellIdx = floor(gl_FragCoord.xy);
  vec2 uvCell = (cellIdx + 0.5) / uGridSize;
  float aspect = uResolution.x / max(uResolution.y, 1.0);
  vec2 p = (uvCell - 0.5) * vec2(aspect * 2.0, 2.0);
  float t = uTime * (1.0 - uReducedMotion);
  vec4 intro = evaluateIntro(p, uvCell, cellIdx, aspect, t);
  float atmo = 0.0;
  if (uEnableDust > 0.5) {
    float flowA = sampleNoise2(p * 0.14 + vec2(t * 0.008, -t * 0.006));
    atmo = smoothstep(0.36, 0.85, flowA) * 0.045 * (1.0 - smoothstep(0.01, 0.16, uBlackHole));
  }
  float luma = max(intro.x, atmo);
  outCell = vec4(clamp(luma, 0.0, 1.0), intro.y, max(intro.z, step(0.08, intro.x)), intro.w);
}
`;
  }
}

export const ASCII_COMPOSITE_FRAGMENT_SHADER = /* glsl */ `#version 300 es
precision highp float;

out vec4 fragColor;

uniform vec2 uResolution;
uniform vec2 uCellSize;
uniform vec2 uGridSize;
uniform float uOpacity;
uniform float uTime;

uniform sampler2D uFieldTexFrom;
uniform sampler2D uFieldTexTo;
uniform sampler2D uNoiseTex;
uniform float uMorphActive;     // 0.0 when idle (single FBO), 1.0 during blend (dual FBO)
uniform float uMorphProgress;   // 0.0 .. 1.0

uniform sampler2D uAtlas;
uniform float uGlyphCount;
uniform vec2 uAtlasSlot;
uniform vec2 uAtlasTexSize;
uniform float uAtlasPad;
uniform float uEnableScanlines;

uniform sampler2D uImageTex;
uniform float uHasImage;
uniform float uImageMix;

const vec3 COL_INK     = vec3(0.9294, 0.9294, 0.9216); // #EDEDEB
const vec3 COL_MUTED   = vec3(0.5412, 0.5412, 0.5765); // #8A8A93
const vec3 COL_CRIMSON = vec3(0.8510, 0.1490, 0.2196); // #D92638
// Strict brand palette only — zero orange/amber/muddy ember haze

const float BAYER_4X4[16] = float[16](
   0.0 / 16.0,  8.0 / 16.0,  2.0 / 16.0, 10.0 / 16.0,
  12.0 / 16.0,  4.0 / 16.0, 14.0 / 16.0,  6.0 / 16.0,
   3.0 / 16.0, 11.0 / 16.0,  1.0 / 16.0,  9.0 / 16.0,
  15.0 / 16.0,  7.0 / 16.0, 13.0 / 16.0,  5.0 / 16.0
);

float bayer4x4(ivec2 cell) {
  return BAYER_4X4[(cell.x & 3) + ((cell.y & 3) << 2)];
}

vec2 curlFlowC(vec2 p, float t) {
  float s1 = sin(p.y * 2.4 + t * 0.9);
  float c1 = cos(p.x * 2.2 - t * 0.7);
  float s2 = sin((p.x - p.y) * 1.9 + t * 1.1);
  float c2 = cos((p.x + p.y) * 2.1 - t * 0.8);
  return vec2(s1 + 0.55 * s2, -c1 + 0.55 * c2);
}

float vnoiseC(vec3 p) {
  vec2 zOff = vec2(p.z * 0.173, p.z * 0.291);
  return texture(uNoiseTex, p.xy * 0.125 + zOff).r;
}

float hash21c(vec2 p) {
  p = fract(p * vec2(127.1, 311.7));
  p += dot(p, p + 34.23);
  return fract(p.x * p.y);
}

void main() {
  vec2 px = gl_FragCoord.xy;
  ivec2 cellIdx = ivec2(floor(px / uCellSize));
  vec2 cellLocal = fract(px / uCellSize);

  ivec2 maxIdx = ivec2(uGridSize) - ivec2(1);
  ivec2 safeIdx = clamp(cellIdx, ivec2(0), maxIdx);
  vec4 cell = texelFetch(uFieldTexFrom, safeIdx, 0);

  if (uMorphActive > 0.5) {
    float aspect = uResolution.x / max(uResolution.y, 1.0);
    vec2 uvCell = (vec2(safeIdx) + 0.5) / uGridSize;
    vec2 p = (uvCell - 0.5) * vec2(aspect * 2.0, 2.0);
    float prog = clamp(uMorphProgress, 0.0, 1.0);
    float t = uTime;

    // Exact original liquid curl-advection dissolve -> sweeping river bridge -> reform
    vec2 flowVel = curlFlowC(p, t + prog * 2.8);
    float liquidWave = vnoiseC(vec3(p * 1.55 - flowVel * 0.65, t * 0.35 + prog * 2.2));
    float organicBias = liquidWave * 0.82 + hash21c(vec2(safeIdx)) * 0.18;

    float riverEnv = pow(sin(prog * 3.14159265), 1.45);
    float riverField = vnoiseC(vec3(p * vec2(1.4, 2.2) - flowVel * (0.9 + prog * 0.8), prog * 3.5 + t * 0.5));
    float riverStream = smoothstep(0.42, 0.86, riverField) * riverEnv *
                        smoothstep(1.65, 0.18, length(p * vec2(0.82, 1.1)));

    if (prog < 0.46) {
      float dOut = pow(prog / 0.46, 1.25);
      vec2 advP = p - flowVel * (dOut * 0.48);
      vec2 advUv = clamp(advP / vec2(aspect * 2.0, 2.0) + 0.5, 0.0, 1.0);
      ivec2 advIdx = clamp(ivec2(floor(advUv * uGridSize)), ivec2(0), maxIdx);
      vec4 s = texelFetch(uFieldTexFrom, advIdx, 0);

      float keep = 1.0 - smoothstep(organicBias * 0.55, organicBias * 0.55 + 0.48, dOut * 1.15);
      float leadEdge = step(0.18, keep) * step(keep, 0.42) * step(0.12, s.r);

      float fgL = max(s.r * keep, riverStream * 0.62);
      float fgC = max(s.g * keep, max(leadEdge * 0.68, step(0.72, riverStream) * 0.55));
      float fgB = smoothstep(0.09, 0.20, fgL);
      cell = vec4(clamp(fgL, 0.0, 1.0), clamp(fgC, 0.0, 1.0), fgB, 0.0);
    } else if (prog <= 0.54) {
      float crest = smoothstep(0.55, 0.92, riverField);
      float fgL = riverStream * (0.45 + 0.55 * crest);
      float fgC = step(0.78, riverStream) * crest * 0.72;
      float fgB = smoothstep(0.09, 0.20, fgL);
      cell = vec4(clamp(fgL, 0.0, 1.0), clamp(fgC, 0.0, 1.0), fgB, 0.0);
    } else {
      float dIn = (prog - 0.54) / 0.46;
      float rem = pow(1.0 - dIn, 1.35);
      vec2 advP = p + flowVel * (rem * 0.48);
      vec2 advUv = clamp(advP / vec2(aspect * 2.0, 2.0) + 0.5, 0.0, 1.0);
      ivec2 advIdx = clamp(ivec2(floor(advUv * uGridSize)), ivec2(0), maxIdx);
      vec4 s = texelFetch(uFieldTexTo, advIdx, 0);

      float build = smoothstep(organicBias * 0.55, organicBias * 0.55 + 0.48, dIn * 1.15);
      float lockRim = step(0.72, build) * step(build, 0.92) * step(0.14, s.r);

      float fgL = max(s.r * build, riverStream * 0.62);
      float fgC = max(s.g * build, max(lockRim * 0.72, step(0.72, riverStream) * 0.55));
      float fgB = smoothstep(0.09, 0.20, fgL);
      cell = vec4(clamp(fgL, 0.0, 1.0), clamp(fgC, 0.0, 1.0), fgB, 0.0);
    }
  }

  float rawLuma = cell.r;
  float crimsonEnergy = cell.g;
  float isFg = cell.b;

  if (uHasImage > 0.5 && uImageMix > 0.001) {
    vec2 cellUv = (vec2(safeIdx) + 0.5) / uGridSize;
    vec3 imgCol = texture(uImageTex, vec2(cellUv.x, 1.0 - cellUv.y)).rgb;
    float imgLuma = smoothstep(0.06, 0.92, dot(imgCol, vec3(0.2126, 0.7152, 0.0722)));
    rawLuma = mix(rawLuma, imgLuma, uImageMix);
    isFg = max(isFg, smoothstep(0.08, 0.2, imgLuma) * uImageMix);
  }

  if (rawLuma < 0.03) {
    discard;
  }

  float bayer = bayer4x4(safeIdx) - 0.5;
  float ditherScale = mix(0.055, 1.0 / uGlyphCount, isFg);
  float dithered = clamp(rawLuma + bayer * ditherScale * 1.15, 0.0, 0.999);

  float bucket;
  if (isFg < 0.15) {
    bucket = floor(clamp(dithered * 3.0 / 0.16, 0.0, 2.999));
  } else {
    bucket = floor(clamp((dithered - 0.03) / 0.97, 0.0, 0.999) * uGlyphCount);
  }

  float innerW = uAtlasSlot.x - uAtlasPad * 2.0;
  float innerH = uAtlasSlot.y - uAtlasPad * 2.0;
  float atlasPxX = bucket * uAtlasSlot.x + uAtlasPad + cellLocal.x * innerW;
  float atlasPxY = uAtlasPad + (1.0 - cellLocal.y) * innerH;
  vec2 atlasUv = vec2(atlasPxX, atlasPxY) / uAtlasTexSize;

  float glyphAlpha = texture(uAtlas, atlasUv).a;
  if (glyphAlpha < 0.06) {
    discard;
  }

  float scanline = uEnableScanlines > 0.5 ? (1.0 - 0.035 * step(1.0, mod(px.y, 2.0))) : 1.0;

  float rawHeatMode = cell.a;
  vec3 tint = mix(COL_MUTED, COL_INK, smoothstep(0.16, 0.80, rawLuma));

  if (rawHeatMode > 0.05) {
    // Crisp #EDEDEB / #8A8A93 base with surgical #D92638 strictly on high-shear edges
    vec3 bhCol = crimsonEnergy > 0.93 ? COL_INK : COL_CRIMSON;
    float crimsonMask = smoothstep(0.46, 0.68, crimsonEnergy);
    tint = mix(tint, bhCol, clamp(rawHeatMode, 0.0, 1.0) * crimsonMask);
  } else {
    tint = mix(tint, COL_CRIMSON, smoothstep(0.28, 0.82, crimsonEnergy));
  }

  float alphaBase = mix(
    clamp(rawLuma * 1.05, 0.04, 0.11),
    clamp(0.26 + rawLuma * 0.74, 0.0, 1.0),
    isFg
  );

  float finalAlpha = glyphAlpha * alphaBase * scanline * uOpacity;
  fragColor = vec4(tint * finalAlpha, finalAlpha);
}
`;
