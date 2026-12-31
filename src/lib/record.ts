import type { ChartInput } from '../engine/qimenEngine';
import type { Inference, QimenChart, ScenarioKey } from '../engine/types';
import { ENGINE_VERSION, newId, type CaseRecord } from './storage';

export interface Draft {
  chartTime: string;
  scenario: ScenarioKey;
  question: string;
  deadline: string;
  lockedAt: string;
}

const p2 = (n: number) => String(n).padStart(2, '0');

export function toLocalInput(d: Date): string {
  return `${d.getFullYear()}-${p2(d.getMonth() + 1)}-${p2(d.getDate())}T${p2(d.getHours())}:${p2(d.getMinutes())}`;
}

export function parseLocalInput(s: string): ChartInput {
  const [datePart, timePart = '00:00'] = s.split('T');
  const [y, m, d] = datePart.split('-').map(Number);
  const [h, mi] = timePart.split(':').map(Number);
  return { y, m, d, h: h || 0, mi: mi || 0 };
}

export function addDaysDate(d: Date, n: number): string {
  const x = new Date(d.getTime());
  x.setDate(x.getDate() + n);
  return `${x.getFullYear()}-${p2(x.getMonth() + 1)}-${p2(x.getDate())}`;
}

export function buildRecord(
  draft: Draft,
  chart: QimenChart,
  inf: Inference,
  extra?: { result?: boolean | null; reviewNote?: string; source?: 'manual' | 'sandbox'; id?: string; createdAt?: string },
): CaseRecord {
  const flags: string[] = [];
  if (chart.flags.fuYin) flags.push('星门俱伏吟');
  else if (chart.flags.xingFuYin) flags.push('星伏吟');
  else if (chart.flags.menFuYin) flags.push('门伏吟');
  if (chart.flags.fanYin) flags.push('星门俱反吟');
  else if (chart.flags.xingFanYin) flags.push('星反吟');
  else if (chart.flags.menFanYin) flags.push('门反吟');
  if (chart.flags.shiGanKongWang) flags.push('时干空亡');
  if (chart.flags.shiGanRuMu) flags.push('时干入墓');

  return {
    id: extra?.id ?? newId(),
    createdAt: extra?.createdAt ?? new Date().toISOString(),
    scenario: draft.scenario,
    scenarioLabel: inf.scenarioLabel,
    question: draft.question,
    deadline: draft.deadline,
    chartTime: draft.chartTime,
    chartText: chart.solarText,
    pillars: `${chart.pillars.year.gz} ${chart.pillars.month.gz} ${chart.pillars.day.gz} ${chart.pillars.time.gz}`,
    juText: chart.juText,
    xunShou: `${chart.xunShou.xun}${chart.xunShou.yi} · ${chart.xunShou.gongText}${chart.xunShou.jiKun ? '（寄坤二）' : ''}`,
    zhiFu: `${chart.zhiFu.star}落${chart.palaces[chart.zhiFu.gong].name}`,
    zhiShi: `${chart.zhiShi.door}落${chart.palaces[chart.zhiShi.gong].name}`,
    xunKong: chart.xunKong.text,
    maXing: `${chart.maXing.zhi}（${chart.palaces[chart.maXing.gong].name}）`,
    flags,
    prediction: inf.prediction.verdict,
    probability: inf.prediction.probability,
    confidence: inf.prediction.confidence,
    weightedScore: inf.prediction.weightedScore,
    anchors: inf.anchors.map((a) => ({
      label: a.label,
      semantic: a.semantic,
      gong: a.gong,
      gongName: chart.palaces[a.gong].name,
      score: a.score,
    })),
    gates: inf.gates.filter((g) => g.hit).map((g) => g.name),
    headline: inf.contradiction.title,
    strategies: inf.strategies.map((s) => `[${s.tag}] ${s.title}`),
    timing: inf.timing.slice(0, 4).map((t) => `${t.label}：${t.dates[0] ?? '75天内无'}`),
    result: extra?.result ?? null,
    reviewNote: extra?.reviewNote ?? '',
    closedAt: extra?.result === undefined || extra?.result === null ? null : new Date().toISOString(),
    source: extra?.source ?? 'manual',
    engineVersion: ENGINE_VERSION,
  };
}
