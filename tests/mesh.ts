import type * as THREE from 'three';

/**
 * Edges of a mesh that only one triangle has, or that two run along the same way (a hole, or a
 * face turned inside out), vertices in the same place being the same vertex. 0: a closed skin.
 */
export function openEdges(g: THREE.BufferGeometry): number {
  const pos = g.attributes.position, idx = g.index;
  const key = (n: number) => {
    const i = idx ? idx.getX(n) : n;
    return [pos.getX(i), pos.getY(i), pos.getZ(i)].map((v) => Math.round(v * 1e5)).join(',');
  };
  const edges = new Map<string, number>();
  const count = idx ? idx.count : pos.count;
  for (let t = 0; t < count; t += 3) {
    const k = [key(t), key(t + 1), key(t + 2)];
    if (new Set(k).size < 3) continue; // (a sliver where the wood's seam is: no face)
    for (let e = 0; e < 3; e++) {
      const a = k[e], b = k[(e + 1) % 3];
      const back = `${b}|${a}`, left = edges.get(back) ?? 0;
      if (left > 0) edges.set(back, left - 1);
      else edges.set(`${a}|${b}`, (edges.get(`${a}|${b}`) ?? 0) + 1);
    }
  }
  return [...edges.values()].reduce((n, v) => n + v, 0);
}
