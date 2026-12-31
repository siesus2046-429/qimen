import type { ScenarioKey } from '../engine/types';

export interface SandboxCase {
  id: string;
  title: string;
  subtitle: string;
  chartTime: string;
  scenario: ScenarioKey;
  question: string;
  deadline: string;
  brief: string;
  answerKey: string[];
  /** 示例设定的历史结局（仅作回测演示，不是真实统计样本） */
  historyResult: boolean;
  historyNote: string;
}

export const SANDBOX_CASES: SandboxCase[] = [
  {
    id: 'sb-franchise',
    title: '餐饮加盟亏损局',
    subtitle: '商业投融资 · 拆补转盘 · 侵蚀型结构',
    chartTime: '2026-05-18T14:20',
    scenario: 'business',
    question: '到 2026-07-31，该餐饮加盟店单月经营现金流能否转正？',
    deadline: '2026-07-31',
    brief:
      '华东某餐饮加盟店连续 5 个月亏损：房租 + 人力刚性支出高，总部要求 7 月底前看到“单月现金流转正”的书面证据，否则启动关店清算。创始人希望再注资一次。',
    answerKey: [
      '阳遁七局 · 丁未时（立夏下元，符头己丑）',
      '旬首甲辰壬在坤二宫 → 值符天芮、值使死门',
      '时干丁落艮八宫：旬空（寅卯）+ 入墓（丁墓丑）→ 结果算子“空而入库”',
      '生门同为利润通道，落艮八 → 利润通道与结果算子同宫受损',
    ],
    historyResult: false,
    historyNote:
      '示例设定：7 月底未转正，8 月中旬关店。核心问题不是“不努力”，而是利润通道与结果算子同落空墓——验收证据始终拿不出来，追加注资被拖进无底洞。',
  },
  {
    id: 'sb-earphone',
    title: '蓝牙耳机伏吟寻回局',
    subtitle: '寻物定位 · 全局星门伏吟 · 静止结构',
    chartTime: '2026-10-12T20:15',
    scenario: 'lost',
    question: '今晚 24 点前，能否找回丢失的蓝牙耳机？',
    deadline: '2026-10-12',
    brief:
      '晚上 20:15 发现耳机不见了，回忆最后一次使用是在客厅。当晚 24 点前要出门赶高铁，需要判断：是继续翻找，还是先走、之后再找。',
    answerKey: [
      '阴遁三局 · 甲戌时（寒露下元，符头己未当日）',
      '时干为甲 → 值符回原位：全局星门伏吟',
      '值符天芮 + 值使死门 同落坤二宫（旬首甲戌己在坤二）',
      '旬空申酉：坤二（申）与兑七（酉）落空',
    ],
    historyResult: true,
    historyNote:
      '示例设定：当晚 23:40 在沙发缝里找回。伏吟主“不动”，物品未位移——它就在原地，需要的是把“找”的范围收窄到原位而不是扩大搜索。',
  },
];
