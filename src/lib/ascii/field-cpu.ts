// Pure CPU mirror of the 8 morph fields used solely by the 2D Canvas fallback renderer.

export interface CpuCellSample {
  readonly luma: number;
  readonly crimson: boolean;
}

const PI = Math.PI;

function hash21(x: number, y: number): number {
  const n = Math.sin(x * 127.1 + y * 311.7) * 43758.5453123;
  return n - Math.floor(n);
}

function clamp01(v: number): number {
  return v < 0 ? 0 : v > 1 ? 1 : v;
}

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = clamp01((x - edge0) / (edge1 - edge0));
  return t * t * (3 - 2 * t);
}

function sdSegment(
  px: number,
  py: number,
  ax: number,
  ay: number,
  bx: number,
  by: number,
): number {
  const pax = px - ax;
  const pay = py - ay;
  const bax = bx - ax;
  const bay = by - ay;
  const denom = Math.max(bax * bax + bay * bay, 1e-5);
  const h = clamp01((pax * bax + pay * bay) / denom);
  const dx = pax - bax * h;
  const dy = pay - bay * h;
  return Math.hypot(dx, dy);
}

export function evaluateFieldCpu(
  id: number,
  px: number,
  py: number,
  uvX: number,
  uvY: number,
  col: number,
  row: number,
  t: number,
  aspect: number,
  wordmarkAlpha?: (u: number, v: number) => number,
): CpuCellSample {
  switch (id) {
    case 0: {
      // Shield / Faceted Prism
      const qx = px * 1.18;
      const qy = py * 1.18;
      const angleY = t * 0.42;
      const yScale = qy > 0 ? 1 - smoothstep(0, 0.85, qy) * 0.15 : 1;
      const widthFactor =
        qy < 0
          ? 1 - Math.pow(clamp01(-qy / 0.82), 1.45) * 0.92
          : 1 - Math.pow(clamp01(qy / 0.72), 1.8) * 0.24;
      const halfW = 0.56 * Math.max(widthFactor, 0.03) * yScale;
      const rotHalfW = Math.max(
        Math.abs(Math.cos(angleY)) * halfW +
          Math.abs(Math.sin(angleY)) * 0.16 * widthFactor,
        0.04,
      );
      const lx = qx / rotHalfW;
      const ly = qy / 0.76;
      const inside = Math.abs(lx) <= 1 && ly >= -1 && ly <= 0.96 ? 1 : 0;
      const edgeOuter = 1 - smoothstep(0, 0.09, Math.abs(Math.abs(lx) - 0.96));
      const ridgeCenter = 1 - smoothstep(0, 0.07, Math.abs(lx));
      const ridgeCross = 1 - smoothstep(0, 0.07, Math.abs(ly - 0.16));
      const luma = inside * (0.28 + Math.max(edgeOuter, ridgeCenter, ridgeCross) * 0.62);
      const apex = Math.hypot(qx, qy - 0.12) <= 0.06 && inside === 1;
      return { luma: clamp01(luma), crimson: apex };
    }

    case 1: {
      // Topographic wave
      const drift = t * 0.28;
      const elev =
        Math.sin(px * 2.1 + drift) * 0.42 +
        Math.cos(py * 2.6 - drift * 0.55) * 0.28 +
        Math.sin(px * 1.4 - py * 1.8 + drift * 0.7) * 0.24;
      const frac = ((elev * 0.5 + 0.5) * 6.5) % 1;
      const f = frac < 0 ? frac + 1 : frac;
      const contour = 1 - smoothstep(0, 0.14, Math.abs(f - 0.5));
      const vMask = 1 - smoothstep(0.35, 1.12, Math.abs(py));
      return { luma: clamp01(contour * 0.78 * vMask), crimson: elev > 0.72 && contour > 0.6 };
    }

    case 2: {
      // NeXus citation funnel
      let luma = 0;
      if (px < 0.48) {
        const normX = (px + 1.05) / 1.53;
        const funnelW = 0.68 + (0.06 - 0.68) * smoothstep(0.15, 0.96, normX);
        if (Math.abs(py) <= funnelW) {
          const rowF = ((py / Math.max(funnelW, 0.08) + 1) * 6.5) % 1;
          const r = rowF < 0 ? rowF + 1 : rowF;
          luma = (1 - smoothstep(0, 0.26, Math.abs(r - 0.5))) * 0.68;
        }
        const rail = 1 - smoothstep(0, 0.04, Math.abs(Math.abs(py) - funnelW));
        luma = Math.max(luma, rail * 0.85);
      }
      const dNode = Math.hypot(px - 0.52, py);
      if (dNode < 0.075) return { luma: 1, crimson: true };
      luma = Math.max(luma, (1 - smoothstep(0, 0.03, Math.abs(dNode - 0.16))) * 0.75);
      return { luma: clamp01(luma), crimson: false };
    }

    case 3: {
      // SaarthiRX waveform
      const nx = px * 0.92;
      if (Math.abs(nx) > 0.92) return { luma: 0, crimson: false };
      const barSpace = nx * 19;
      const barId = Math.floor(barSpace);
      const localX = Math.abs(barSpace - barId - 0.5);
      if (localX > 0.28) return { luma: 0, crimson: false };
      const env = Math.pow(1 - clamp01(Math.abs(barId + 0.5) / 19), 1.35);
      const wave = 0.52 + 0.48 * Math.sin(barId * 0.72 + t * 2.1);
      const amp = 0.1 + env * 0.54 * wave;
      const ay = Math.abs(py);
      if (Math.abs(ay - (amp + 0.075)) < 0.025) {
        return { luma: 0.92, crimson: amp > 0.42 };
      }
      if (ay <= amp) {
        return { luma: clamp01(0.4 + 0.6 * (1 - ay / amp)), crimson: false };
      }
      return { luma: 0, crimson: false };
    }

    case 4: {
      // KDG Dependency Graph
      const nodes: readonly [number, number, number, boolean][] = [
        [-0.78, 0.38, 0.055, false],
        [-0.78, -0.34, 0.055, false],
        [-0.24, 0.5, 0.05, false],
        [-0.24, 0.0, 0.072, true],
        [-0.24, -0.46, 0.05, false],
        [0.3, 0.3, 0.055, false],
        [0.3, -0.26, 0.055, false],
        [0.78, 0.04, 0.064, false],
      ];
      const edges: readonly [number, number][] = [
        [0, 2], [0, 3], [1, 3], [1, 4],
        [2, 5], [3, 5], [3, 6], [4, 6],
        [5, 7], [6, 7],
      ];
      let luma = 0;
      for (const [a, b] of edges) {
        const na = nodes[a];
        const nb = nodes[b];
        if (!na || !nb) continue;
        const d = sdSegment(px, py, na[0], na[1], nb[0], nb[1]);
        luma = Math.max(luma, (1 - smoothstep(0, 0.028, d)) * 0.65);
      }
      for (const [nx, ny, r, hot] of nodes) {
        const d = Math.hypot(px - nx, py - ny);
        if (d <= r) return { luma: 0.96, crimson: hot };
      }
      return { luma: clamp01(luma), crimson: false };
    }

    case 5: {
      // Packet flow
      const ySpan = 0.62;
      if (Math.abs(py) > ySpan + 0.08) return { luma: 0, crimson: false };
      const laneCoord = ((py + ySpan) / (2 * ySpan)) * 4;
      const laneId = Math.floor(laneCoord + 0.5);
      const laneDist = Math.abs(laneCoord - laneId);
      const rail = 1 - smoothstep(0, 0.09, laneDist);
      const dir = laneId % 2 === 0 ? 1 : -1;
      const speed = 0.35 + laneId * 0.09;
      const rawP = (px * 0.48 + 0.5) * 2 - t * speed * dir + laneId * 0.37;
      const packetPos = rawP - Math.floor(rawP);
      const inPacket = packetPos >= 0.76 && packetPos <= 0.94 && rail > 0.2;
      return {
        luma: clamp01(inPacket ? 0.92 : rail * 0.3),
        crimson: inPacket && packetPos >= 0.9,
      };
    }

    case 6: {
      // Lab ambient grid
      const major = col % 8 === 0 && row % 6 === 0;
      const line = col % 8 === 0 || row % 6 === 0;
      return {
        luma: major ? 0.26 : line ? 0.06 : 0,
        crimson: false,
      };
    }

    default: {
      // Wordmark
      if (!wordmarkAlpha) return { luma: 0, crimson: false };
      const isPortrait = aspect < 0.82;
      const drawW = isPortrait ? 0.94 : 0.92;
      const drawH = drawW * (aspect / (isPortrait ? 2.5 : 4));
      const u = (uvX - 0.5) / drawW + 0.5;
      const v = 0.5 - (uvY - 0.5) / Math.max(drawH, 0.001);
      if (u < 0 || u > 1 || v < 0 || v > 1) return { luma: 0, crimson: false };
      return { luma: wordmarkAlpha(u, v), crimson: false };
    }
  }
}

export function blendDispersion(progress: number): number {
  return Math.pow(Math.sin(clamp01(progress) * PI), 1.35);
}

export { hash21 };
