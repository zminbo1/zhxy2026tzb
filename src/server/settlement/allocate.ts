/**
 * BR-507 最大余额法：把整数 total（分）按权重拆成若干整数份，保证各份之和严格等于 total。
 * - 先各自向下取整；剩余的分逐个给小数部分（余数）最大的项；
 * - 余数相同时按传入顺序（调用方负责按“村集体 > 贡献村民 > 运营主体；同类按 id 升序”排列）。
 * 全程使用 BigInt，避免大数乘法溢出。
 */
export function allocate(total: number, weights: number[]): number[] {
  if (!Number.isInteger(total) || total < 0) throw new Error(`allocate: total 必须是非负整数，收到 ${total}`);
  if (weights.length === 0) return [];
  weights.forEach((w) => {
    if (!Number.isInteger(w) || w < 0) throw new Error(`allocate: 权重必须是非负整数，收到 ${w}`);
  });
  const W = weights.reduce((a, b) => a + BigInt(b), 0n);
  if (W === 0n) throw new Error("allocate: 权重之和为 0");
  const T = BigInt(total);
  const base: bigint[] = [];
  const rem: bigint[] = [];
  let used = 0n;
  for (const w of weights) {
    const prod = T * BigInt(w);
    const q = prod / W;
    base.push(q);
    rem.push(prod % W);
    used += q;
  }
  let left = Number(T - used);
  const order = weights
    .map((_, i) => i)
    .filter((i) => weights[i] > 0)
    .sort((a, b) => (rem[b] > rem[a] ? 1 : rem[b] < rem[a] ? -1 : a - b));
  for (let k = 0; left > 0 && k < order.length; k++, left--) {
    base[order[k]] += 1n;
  }
  return base.map((x) => Number(x));
}

/** 均分：n 份，最大余额法 */
export function allocateEqually(total: number, n: number): number[] {
  return allocate(total, Array.from({ length: n }, () => 1));
}

/** 字符串 id 升序比较（稳定、与区域设置无关） */
export function byId<T extends { id: string }>(a: T, b: T): number {
  return a.id < b.id ? -1 : a.id > b.id ? 1 : 0;
}
