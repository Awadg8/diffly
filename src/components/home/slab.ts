import { BufferAttribute, BufferGeometry } from "three";

/** Steps in a quarter turn of the outline, and across the polished edge. */
const CORNER = 6;
const EDGE = 3;

/**
 * A plate with round corners and a fine polished edge, whose size is only known in the shader.
 * Each point says which corner it belongs to (`position`, as signs), which way the outline faces there (`aOut`)
 * and which way the surface faces (`normal`). SLAB_POINT puts these together for a block's own size.
 */
export function createSlab() {
  const position: number[] = [];
  const normal: number[] = [];
  const out: number[] = [];
  const index: number[] = [];
  const add = (p: number[], n: number[], o: number[]) => {
    position.push(...p);
    normal.push(...n);
    out.push(...o);
  };
  const around = 4 * (CORNER + 1);

  // Rings from the front face, over its edge, along the side and over the edge of the back.
  for (const side of [1, -1]) {
    for (let step = 0; step <= EDGE; step++) {
      const lean = ((side > 0 ? step : EDGE - step) / EDGE) * (Math.PI / 2);
      for (let quarter = 0; quarter < 4; quarter++) {
        const sx = quarter === 0 || quarter === 3 ? 1 : -1;
        const sy = quarter < 2 ? 1 : -1;
        for (let k = 0; k <= CORNER; k++) {
          const angle = (quarter + k / CORNER) * (Math.PI / 2);
          const x = Math.cos(angle);
          const y = Math.sin(angle);
          add([sx, sy, side], [x * Math.sin(lean), y * Math.sin(lean), side * Math.cos(lean)], [x, y]);
        }
      }
    }
  }
  const rings = 2 * (EDGE + 1);
  for (let ring = 0; ring < rings - 1; ring++) {
    for (let m = 0; m < around; m++) {
      const a = ring * around + m;
      const b = ring * around + ((m + 1) % around);
      index.push(a, a + around, b + around, a, b + around, b);
    }
  }
  const front = rings * around;
  add([0, 0, 1], [0, 0, 1], [0, 0]);
  add([0, 0, -1], [0, 0, -1], [0, 0]);
  const last = (rings - 1) * around;
  for (let m = 0; m < around; m++) {
    const next = (m + 1) % around;
    index.push(front, m, next, front + 1, last + next, last + m);
  }

  const geometry = new BufferGeometry();
  geometry.setAttribute("position", new BufferAttribute(new Float32Array(position), 3));
  geometry.setAttribute("normal", new BufferAttribute(new Float32Array(normal), 3));
  geometry.setAttribute("aOut", new BufferAttribute(new Float32Array(out), 2));
  geometry.setIndex(index);
  return geometry;
}

/** Larger plates have rounder corners. The edge stays equally fine, so it looks machined. */
export const SLAB_POINT = `
  float across = min(aSize.x, aSize.y);
  float corner = min(across * 0.5, 0.045 + across * 0.035);
  float edge = min(min(0.026, aSize.z * 0.35), corner);
  vec3 transformed = vec3(
    position.xy * (aSize.xy * 0.5 - corner) + aOut * (corner - edge) + normal.xy * edge,
    position.z * (aSize.z * 0.5 - edge) + normal.z * edge
  );`;
