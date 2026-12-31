export type WuXing = '木' | '火' | '土' | '金' | '水';

export type DefectKind = '空亡' | '门迫' | '击刑' | '入墓';

export interface Defect {
  kind: DefectKind;
  /** 受影响的算子（门 / 干） */
  who: string;
  detail: string;
  /** 扣分（负值） */
  penalty: number;
  /** 通俗工程语义标签 */
  semantic: string;
}

export interface ScoreItem {
  label: string;
  points: number;
  note: string;
}

export interface PalaceChart {
  gong: number;
  name: string;
  gua: string;
  wuxing: WuXing;
  direction: string;
  zhi: string[];
  isCenter: boolean;
  /** 地盘干（本宫） */
  diPanGan: string;
  /** 中五宫寄坤二宫的地盘干（仅坤二宫有值） */
  jiGan: string | null;
  star: string;
  starWuxing: WuXing;
  starOrigGong: number;
  /** 天盘干（随星而转，来自星的原驻宫地盘干） */
  tianPanGan: string;
  /** 天禽星寄干（仅天芮所在宫有值） */
  tianPanJiGan: string | null;
  door: string;
  doorWuxing: WuXing;
  /** 门在月令下的旺衰（旺/相/休/囚/死） */
  doorState: string;
  /** 星在月令下的旺衰 */
  starState: string;
  shen: string;
  kongWang: boolean;
  defects: Defect[];
  score: number;
  breakdown: ScoreItem[];
}

export interface QimenChart {
  input: { y: number; m: number; d: number; h: number; mi: number };
  solarText: string;
  lunarText: string;
  pillars: {
    year: { gan: string; zhi: string; gz: string };
    month: { gan: string; zhi: string; gz: string };
    day: { gan: string; zhi: string; gz: string };
    time: { gan: string; zhi: string; gz: string };
  };
  jieQi: { name: string; at: string; nextName: string; nextAt: string };
  fuTou: { gz: string; date: string; zhi: string; yuan: number; yuanName: string };
  dun: '阳遁' | '阴遁';
  ju: number;
  /** 例如：阳遁七局 */
  juText: string;
  xunShou: { xun: string; yi: string; gong: number; gongText: string; jiKun: boolean };
  zhiFu: { star: string; origGong: number; gong: number; starOrigGong: number };
  zhiShi: { door: string; origGong: number; gong: number };
  xunKong: { zhi: string[]; gongs: number[]; text: string };
  maXing: { zhi: string; gong: number; basis: string };
  monthLing: { zhi: string; wuxing: WuXing };
  palaces: Record<number, PalaceChart>;
  ring: number[];
  flags: {
    xingFuYin: boolean;
    menFuYin: boolean;
    xingFanYin: boolean;
    menFanYin: boolean;
    fuYin: boolean;
    fanYin: boolean;
    shiGanKongWang: boolean;
    shiGanRuMu: boolean;
  };
  /** 天盘干 → 落宫 */
  tianGanGong: Record<string, number>;
  /** 地盘干 → 落宫 */
  diGanGong: Record<string, number>;
  /** 转盘位移（环形步数，0=伏吟，4=反吟） */
  shift: number;
  notes: string[];
}

export type ScenarioKey =
  | 'business'
  | 'career'
  | 'contract'
  | 'lost'
  | 'coop'
  | 'sales';

export interface AnchorSpec {
  id: string;
  label: string;
  semantic: string;
  weight: number;
  /** 取得用神宫位的规则说明 */
  rule: string;
  /** 该用神宫位（1..9） */
  gong: number;
  /** 该用神宫位上取到的具体算子 */
  basis: string;
  score: number;
  health: number;
  defects: Defect[];
}

export interface GateFinding {
  id: string;
  name: string;
  hit: boolean;
  severity: 'none' | 'info' | 'warn' | 'critical';
  detail: string;
  /** 通俗语义 */
  semantic: string;
}

export interface StrategyItem {
  title: string;
  detail: string;
  tag: '止损' | '尽调' | '通关' | '节奏' | '结构' | '信息';
}

export interface TimingWindow {
  label: string;
  zhi: string;
  dates: string[];
  reason: string;
  /** V2：此日该干什么 */
  action?: string;
  /** V2：是否由核心锚点的空 / 墓推出 */
  core?: boolean;
}

/** V2：寻物场景专属的三维物理寻址雷达 */
export interface LostRadar {
  displacement: 'zero' | 'moving';
  displacementText: string;
  direction: string;
  heightBand: 'high' | 'mid' | 'low';
  heightText: string;
  container: string;
  shen: string;
  gongName: string;
  note: string;
}

export interface Prediction {
  verdict: 'yes' | 'no';
  probability: number;
  confidence: number;
  weightedScore: number;
  rationale: string[];
  /** V2：跨宫生克矢量分（客＝时干宫，主＝日干宫） */
  vector: number;
  vectorNote: string;
  /** V2：木桶短板熔断 */
  shortBoard: { penalty: number; anchor: string; reason: string } | null;
  /** V2：命中范式 A/B/C 时的锁定标记 */
  patternLocked: string | null;
  /** V2：三态战术门 GO / NO-GO / CONDITIONAL HOLD */
  state: 'go' | 'nogo' | 'hold';
  /** V2：拉锯挂起时的对冲叙述与唯一放行条件 */
  hold?: { conflict: string; release: string } | null;
  /** V2：伏吟 / 同宫等门控的场景化判定说明 */
  gateNote?: string;
}

/** 五行通关算子：A 克 B 时，取 A 所生、且能生 B 的那一行（中介） */
export interface Mediator {
  element: WuXing;
  from: string;
  to: string;
  gong: number;
  gongName: string;
  carrier: string;
  score: number;
  role: string;
  examples: string;
  text: string;
}

export interface Inference {
  scenario: ScenarioKey;
  scenarioLabel: string;
  anchors: AnchorSpec[];
  gates: GateFinding[];
  gatesSummary: { text: string; tone: 'ok' | 'warn' | 'critical' };
  weightedScore: number;
  contradiction: {
    title: string;
    detail: string;
    /** 范式判据（原样留出处，仅用于算式溯源） */
    evidence?: string;
    kind: 'conflict' | 'support' | 'mixed';
    patternId?: string;
    patternName?: string;
    genericTitle?: string;
    genericDetail?: string;
  };
  mediators: Mediator[];
  /** 通俗解说：一句话结论 + 口语化推论链（给不想看算式的人） */
  narrative: {
    oneLine: string;
    chain: { label: string; text: string }[];
    action: string;
  };
  /** V2：寻物场景的三维寻址雷达（其它场景为 null） */
  radar: LostRadar | null;
  /** 门控一票否决短路（全局伏吟 / 反吟） */
  shortCircuit: boolean;
  strategies: StrategyItem[];
  timing: TimingWindow[];
  prediction: Prediction;
}
