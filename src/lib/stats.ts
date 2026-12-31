import type { CaseRecord } from './storage';

export interface SceneStat {
  label: string;
  n: number;
  hits: number;
  rate: number;
}

export interface LedgerStats {
  total: number;
  pending: number;
  closed: number;
  judged: number;
  hits: number;
  winRate: number | null;
  ciLow: number;
  ciHigh: number;
  liftPp: number;
  zScore: number;
  significant: boolean;
  scenes: SceneStat[];
  sandboxCount: number;
  avgConfidence: number | null;
  brier: number | null;
}

/** Wilson 95% 置信区间 */
export function wilson(wins: number, n: number, z = 1.96): [number, number] {
  if (n <= 0) return [0, 1];
  const p = wins / n;
  const denom = 1 + (z * z) / n;
  const center = (p + (z * z) / (2 * n)) / denom;
  const half = (z * Math.sqrt((p * (1 - p)) / n + (z * z) / (4 * n * n))) / denom;
  return [Math.max(0, center - half), Math.min(1, center + half)];
}

export function isHit(c: CaseRecord): boolean {
  if (c.result === null) return false;
  return c.prediction === 'yes' ? c.result === true : c.result === false;
}

export function summarize(cases: CaseRecord[]): LedgerStats {
  const closed = cases.filter((c) => c.result !== null);
  const n = closed.length;
  const hits = closed.filter(isHit).length;
  const rate = n ? hits / n : null;
  const [lo, hi] = n ? wilson(hits, n) : [0, 1];
  const z = n ? (hits / n - 0.5) / Math.sqrt(0.25 / n) : 0;

  const sceneMap = new Map<string, SceneStat>();
  for (const c of closed) {
    const key = c.scenarioLabel || '未分类';
    const s = sceneMap.get(key) ?? { label: key, n: 0, hits: 0, rate: 0 };
    s.n += 1;
    if (isHit(c)) s.hits += 1;
    s.rate = s.hits / s.n;
    sceneMap.set(key, s);
  }

  const conf = closed.filter((c) => typeof c.confidence === 'number');
  const avgConfidence = conf.length ? conf.reduce((s, c) => s + c.confidence, 0) / conf.length : null;

  // Brier 分数：把“达成概率”当预测值，与 0/1 真值比较，越小越好（0.25 = 抛硬币）
  const brier = n
    ? closed.reduce((s, c) => {
        const p = c.prediction === 'yes' ? c.probability : 1 - c.probability;
        const y = c.result ? 1 : 0;
        return s + (p - y) * (p - y);
      }, 0) / n
    : null;

  return {
    total: cases.length,
    pending: cases.length - n,
    closed: n,
    judged: n,
    hits,
    winRate: rate,
    ciLow: lo,
    ciHigh: hi,
    liftPp: rate === null ? 0 : (rate - 0.5) * 100,
    zScore: z,
    significant: n > 0 && Math.abs(z) > 1.96,
    scenes: Array.from(sceneMap.values()).sort((a, b) => b.n - a.n),
    sandboxCount: closed.filter((c) => c.source === 'sandbox').length,
    avgConfidence,
    brier,
  };
}
