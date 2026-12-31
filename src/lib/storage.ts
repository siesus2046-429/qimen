import type { ScenarioKey } from '../engine/types';

export const ENGINE_VERSION = 'qimen-engine-1.0.0';

export interface CaseAnchorSnapshot {
  label: string;
  semantic: string;
  gong: number;
  gongName: string;
  score: number;
}

export interface CaseRecord {
  id: string;
  createdAt: string;
  scenario: ScenarioKey;
  scenarioLabel: string;
  question: string;
  deadline: string;
  /** 起局时刻（本地时间字符串 YYYY-MM-DDTHH:mm） */
  chartTime: string;
  chartText: string;
  pillars: string;
  juText: string;
  xunShou: string;
  zhiFu: string;
  zhiShi: string;
  xunKong: string;
  maXing: string;
  flags: string[];
  prediction: 'yes' | 'no';
  probability: number;
  confidence: number;
  weightedScore: number;
  anchors: CaseAnchorSnapshot[];
  gates: string[];
  headline: string;
  strategies: string[];
  timing: string[];
  result: boolean | null;
  reviewNote: string;
  closedAt: string | null;
  source: 'manual' | 'sandbox';
  engineVersion: string;
}

const CASES_KEY = 'qimen.workbench.cases.v1';
const PREFS_KEY = 'qimen.workbench.prefs.v1';

export interface Prefs {
  theme: 'dark' | 'light';
  semantic: boolean;
  spotlight: boolean;
}

const DEFAULT_PREFS: Prefs = { theme: 'dark', semantic: true, spotlight: true };

export function loadCases(): CaseRecord[] {
  try {
    const raw = localStorage.getItem(CASES_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter((c) => c && typeof c.id === 'string' && typeof c.question === 'string');
  } catch {
    return [];
  }
}

export function saveCases(cases: CaseRecord[]): void {
  try {
    localStorage.setItem(CASES_KEY, JSON.stringify(cases));
  } catch {
    /* 存储不可用时静默降级：数据仍在内存中，可导出 JSON */
  }
}

export function loadPrefs(): Prefs {
  try {
    const raw = localStorage.getItem(PREFS_KEY);
    if (!raw) return { ...DEFAULT_PREFS };
    return { ...DEFAULT_PREFS, ...JSON.parse(raw) };
  } catch {
    return { ...DEFAULT_PREFS };
  }
}

export function savePrefs(p: Prefs): void {
  try {
    localStorage.setItem(PREFS_KEY, JSON.stringify(p));
  } catch {
    /* ignore */
  }
}

export function newId(): string {
  const rnd = Math.random().toString(36).slice(2, 7);
  return `c_${Date.now().toString(36)}_${rnd}`;
}

export interface BackupFile {
  app: 'qimen-decision-workbench';
  version: 1;
  exportedAt: string;
  count: number;
  cases: CaseRecord[];
}

export function buildBackup(cases: CaseRecord[]): BackupFile {
  return {
    app: 'qimen-decision-workbench',
    version: 1,
    exportedAt: new Date().toISOString(),
    count: cases.length,
    cases,
  };
}

export function parseBackup(text: string): CaseRecord[] {
  const data = JSON.parse(text);
  const list: unknown = Array.isArray(data) ? data : data?.cases;
  if (!Array.isArray(list)) throw new Error('JSON 结构不是案例数组，缺少 cases 字段');
  const out: CaseRecord[] = [];
  for (const item of list) {
    if (!item || typeof item !== 'object') continue;
    const c = item as Partial<CaseRecord>;
    if (typeof c.id !== 'string' || typeof c.question !== 'string') continue;
    out.push({
      id: c.id,
      createdAt: c.createdAt ?? new Date().toISOString(),
      scenario: (c.scenario ?? 'business') as ScenarioKey,
      scenarioLabel: c.scenarioLabel ?? '未分类',
      question: c.question,
      deadline: c.deadline ?? '',
      chartTime: c.chartTime ?? '',
      chartText: c.chartText ?? '',
      pillars: c.pillars ?? '',
      juText: c.juText ?? '',
      xunShou: c.xunShou ?? '',
      zhiFu: c.zhiFu ?? '',
      zhiShi: c.zhiShi ?? '',
      xunKong: c.xunKong ?? '',
      maXing: c.maXing ?? '',
      flags: Array.isArray(c.flags) ? c.flags : [],
      prediction: c.prediction === 'no' ? 'no' : 'yes',
      probability: typeof c.probability === 'number' ? c.probability : 0.5,
      confidence: typeof c.confidence === 'number' ? c.confidence : 50,
      weightedScore: typeof c.weightedScore === 'number' ? c.weightedScore : 0,
      anchors: Array.isArray(c.anchors) ? c.anchors : [],
      gates: Array.isArray(c.gates) ? c.gates : [],
      headline: c.headline ?? '',
      strategies: Array.isArray(c.strategies) ? c.strategies : [],
      timing: Array.isArray(c.timing) ? c.timing : [],
      result: c.result === true ? true : c.result === false ? false : null,
      reviewNote: c.reviewNote ?? '',
      closedAt: c.closedAt ?? null,
      source: c.source === 'sandbox' ? 'sandbox' : 'manual',
      engineVersion: c.engineVersion ?? ENGINE_VERSION,
    });
  }
  if (!out.length) throw new Error('未解析到任何有效案例');
  return out;
}
