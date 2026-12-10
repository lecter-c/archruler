/** 2 ondalık basamağa yuvarlar; -0 değerini 0 yapar. */
export function round2(x: number): number {
  const r = Math.round((x + Number.EPSILON) * 100) / 100;
  return r === 0 ? 0 : r;
}
