/**
 * Generates a deterministic, seamlessly tileable 256x256 grayscale noise buffer
 * (single-channel R8 / 64 KB VRAM). Uploaded once at WebGL2 init to replace all
 * expensive live 3D procedural `vnoise3()` hash loops in Pass 1.
 */
function latticeHash(x: number, y: number, period: number, seed: number): number {
  const xi = ((x % period) + period) % period;
  const yi = ((y % period) + period) % period;
  let h = (xi * 374761393 + yi * 668265263 + seed * 1442695041) | 0;
  h = ((h ^ (h >>> 13)) * 1274126177) | 0;
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

function periodicSmoothNoise(
  u: number,
  v: number,
  period: number,
  seed: number,
): number {
  const x = u * period;
  const y = v * period;
  const ix = Math.floor(x);
  const iy = Math.floor(y);
  const fx = x - ix;
  const fy = y - iy;
  const sx = fx * fx * (3 - 2 * fx);
  const sy = fy * fy * (3 - 2 * fy);

  const n00 = latticeHash(ix, iy, period, seed);
  const n10 = latticeHash(ix + 1, iy, period, seed);
  const n01 = latticeHash(ix, iy + 1, period, seed);
  const n11 = latticeHash(ix + 1, iy + 1, period, seed);

  const nx0 = n00 + (n10 - n00) * sx;
  const nx1 = n01 + (n11 - n01) * sx;
  return nx0 + (nx1 - nx0) * sy;
}

let cachedNoiseData: Uint8Array | null = null;
export const NOISE_TEXTURE_SIZE = 256;

export function getTileableNoiseBytes(): Uint8Array {
  if (cachedNoiseData) return cachedNoiseData;

  const size = NOISE_TEXTURE_SIZE;
  const data = new Uint8Array(size * size);

  for (let y = 0; y < size; y += 1) {
    const v = y / size;
    for (let x = 0; x < size; x += 1) {
      const u = x / size;
      // Two seamless periodic octaves emulate smooth curl-like value noise
      const o1 = periodicSmoothNoise(u, v, 8, 17);
      const o2 = periodicSmoothNoise(u, v, 16, 53);
      const o3 = periodicSmoothNoise(u, v, 32, 97);
      const val = o1 * 0.56 + o2 * 0.30 + o3 * 0.14;
      data[y * size + x] = Math.min(255, Math.max(0, Math.round(val * 255)));
    }
  }

  cachedNoiseData = data;
  return data;
}
