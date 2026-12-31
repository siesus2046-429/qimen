/**
 * 推论层：把盘面结构（纯数学结果）翻译成
 *   ① 全局门控 ② 锚点健康度 ③ 矛盾诊断 + 现代策略 ④ 应期窗口 ⑤ 预测方向与置信度
 * 所有输出都是确定性函数，没有随机数，便于回测复核。
 */
import { Solar } from 'lunar-javascript';
import { DOOR_WUXING, GAN_WUXING, PALACE_META, SHENG, STAR_WUXING, ZHI_CHONG } from './constants';
import { relation, tianGanPalace, wangShuai } from './qimenEngine';
import type {
  AnchorSpec,
  Defect,
  GateFinding,
  Inference,
  Mediator,
  PalaceChart,
  QimenChart,
  ScenarioKey,
  StrategyItem,
  TimingWindow,
  WuXing,
} from './types';

/* ------------------------------------------------------------------ */
/* 通俗工程语义词典：把符号翻译成“系统组件”                              */
/* ------------------------------------------------------------------ */

export const DOOR_SEM: Record<string, string> = {
  开门: '入口通道 / 准入',
  休门: '缓冲带 / 休整',
  生门: '利润通道',
  伤门: '损耗通道',
  杜门: '阻断通道',
  景门: '曝光 / 信息通道',
  死门: '终止 / 清算通道',
  惊门: '预警 / 争议通道',
};

export const STAR_SEM: Record<string, string> = {
  天蓬: '风险敞口',
  天任: '承载与耐力',
  天冲: '突发推进',
  天辅: '规则与文书',
  天英: '曝光势能',
  天芮: '结构性病灶',
  天柱: '杠杆与口舌',
  天心: '统筹与管理',
  天禽: '中枢资源',
};

export const SHEN_SEM: Record<string, string> = {
  值符: '主控权',
  螣蛇: '纠缠反复',
  太阴: '暗线布局',
  六合: '撮合 / 中介',
  白虎: '硬冲突成本',
  玄武: '信息失真',
  九地: '潜伏 / 防守',
  九天: '高调 / 外扩',
};

export const GAN_SEM: Record<string, string> = {
  甲: '决策指令（隐于六仪）',
  乙: '迂回 / 柔性方案',
  丙: '曝光 / 势头',
  丁: '凭证 / 关键人',
  戊: '核心本金 / 预算',
  己: '沉没成本 / 杂务',
  庚: '硬约束 / 对手',
  辛: '差错 / 流程缺陷',
  壬: '变量 / 流动性',
  癸: '暗线 / 隐性条款',
};

export const DEFECT_SEM: Record<string, string> = {
  空亡: '缺口 / 未落地',
  门迫: '执行过载 / 反噬',
  击刑: '内部摩擦 / 断裂风险',
  入墓: '被锁定 / 无法动用',
};

/** 形如：利润通道 [执行过载/反噬] */
export function doorLabel(p: PalaceChart): string {
  const base = DOOR_SEM[p.door] ?? p.door;
  const tags = p.defects.filter((d) => d.kind === '门迫' || d.kind === '空亡').map((d) => DEFECT_SEM[d.kind]);
  return tags.length ? `${base} [${tags.join(' | ')}]` : base;
}

export function ganLabel(gan: string, palace?: PalaceChart): string {
  const base = GAN_SEM[gan] ?? gan;
  const tags = palace
    ? palace.defects.filter((d) => d.kind !== '门迫' && (d.who === gan || d.who === palace.name)).map((d) => DEFECT_SEM[d.kind])
    : [];
  return tags.length ? `${base} [${tags.join(' | ')}]` : base;
}

export function defectBadge(d: Defect): string {
  return `${d.kind}·${DEFECT_SEM[d.kind]}`;
}

/* ------------------------------------------------------------------ */
/* 场景 → 用神锚点（事前契约锁死）                                       */
/* ------------------------------------------------------------------ */

export interface AnchorDef {
  id: string;
  label: string;
  semantic: string;
  rule: string;
  weight: number;
  pick: (c: QimenChart) => { gong: number; basis: string };
}

export interface ScenarioDef {
  key: ScenarioKey;
  label: string;
  desc: string;
  questionExample: string;
  anchors: AnchorDef[];
}

function gongOfDoor(c: QimenChart, door: string): number {
  for (const g of c.ring) if (c.palaces[g].door === door) return g;
  return 0;
}
function gongOfShen(c: QimenChart, shen: string): number {
  for (const g of c.ring) if (c.palaces[g].shen === shen) return g;
  return 0;
}

export const SCENARIOS: Record<ScenarioKey, ScenarioDef> = {
  business: {
    key: 'business',
    label: '商业投融资',
    desc: '回款 / 融资 / 投入产出 / 加盟扩张',
    questionExample: '6月30日前 A 项目能否回款 50 万？',
    anchors: [
      {
        id: 'subject', label: '主体（我）', semantic: '经营主体', rule: '日干天盘落宫', weight: 0.3,
        pick: (c) => ({ gong: tianGanPalace(c, c.pillars.day.gan), basis: `日干 ${c.pillars.day.gan} 天盘落宫` }),
      },
      {
        id: 'project', label: '项目 / 标的', semantic: '项目标的', rule: '时干天盘落宫', weight: 0.25,
        pick: (c) => ({ gong: tianGanPalace(c, c.pillars.time.gan), basis: `时干 ${c.pillars.time.gan} 天盘落宫` }),
      },
      {
        id: 'capital', label: '本金', semantic: '核心本金', rule: '天盘戊落宫', weight: 0.25,
        pick: (c) => ({ gong: tianGanPalace(c, '戊'), basis: '天盘戊（甲子戊为资本）落宫' }),
      },
      {
        id: 'profit', label: '利润', semantic: '利润通道', rule: '生门落宫', weight: 0.2,
        pick: (c) => ({ gong: gongOfDoor(c, '生门'), basis: '生门落宫' }),
      },
    ],
  },
  career: {
    key: 'career',
    label: '职场与晋升',
    desc: '晋升 / 转岗 / 汇报关系 / 竞聘',
    questionExample: 'Q3 绩效评定能否拿到 P7 晋升？',
    anchors: [
      {
        id: 'subject', label: '主体（我）', semantic: '当事人', rule: '日干天盘落宫', weight: 0.3,
        pick: (c) => ({ gong: tianGanPalace(c, c.pillars.day.gan), basis: `日干 ${c.pillars.day.gan} 天盘落宫` }),
      },
      {
        id: 'post', label: '岗位 / 编制', semantic: '岗位通道', rule: '开门落宫', weight: 0.25,
        pick: (c) => ({ gong: gongOfDoor(c, '开门'), basis: '开门落宫' }),
      },
      {
        id: 'authority', label: '权柄 / 决策人', semantic: '主控权', rule: '值符落宫', weight: 0.2,
        pick: (c) => ({ gong: c.zhiFu.gong, basis: '值符宫' }),
      },
      {
        id: 'outcome', label: '结果 / 竞争者', semantic: '结果变量', rule: '时干天盘落宫', weight: 0.25,
        pick: (c) => ({ gong: tianGanPalace(c, c.pillars.time.gan), basis: `时干 ${c.pillars.time.gan} 天盘落宫` }),
      },
    ],
  },
  contract: {
    key: 'contract',
    label: '合同与法务',
    desc: '签约 / 履约 / 争议 / 诉讼',
    questionExample: '9月1日前对方能否按补充协议完成交割？',
    anchors: [
      {
        id: 'subject', label: '我方', semantic: '我方立场', rule: '日干天盘落宫', weight: 0.3,
        pick: (c) => ({ gong: tianGanPalace(c, c.pillars.day.gan), basis: `日干 ${c.pillars.day.gan} 天盘落宫` }),
      },
      {
        id: 'other', label: '对方', semantic: '对方立场', rule: '时干天盘落宫', weight: 0.25,
        pick: (c) => ({ gong: tianGanPalace(c, c.pillars.time.gan), basis: `时干 ${c.pillars.time.gan} 天盘落宫` }),
      },
      {
        id: 'doc', label: '文书 / 标的', semantic: '文书条款', rule: '景门落宫', weight: 0.25,
        pick: (c) => ({ gong: gongOfDoor(c, '景门'), basis: '景门落宫' }),
      },
      {
        id: 'dispute', label: '争议 / 风险', semantic: '争议敞口', rule: '惊门落宫', weight: 0.2,
        pick: (c) => ({ gong: gongOfDoor(c, '惊门'), basis: '惊门落宫' }),
      },
    ],
  },
  lost: {
    key: 'lost',
    label: '寻物定位',
    desc: '物品找回 / 遗失位置 / 寻找窗口',
    questionExample: '今晚 24 点前能否找回蓝牙耳机？',
    anchors: [
      {
        id: 'owner', label: '失主', semantic: '失主', rule: '日干天盘落宫', weight: 0.3,
        pick: (c) => ({ gong: tianGanPalace(c, c.pillars.day.gan), basis: `日干 ${c.pillars.day.gan} 天盘落宫` }),
      },
      {
        id: 'item', label: '物品', semantic: '物品', rule: '时干天盘落宫', weight: 0.45,
        pick: (c) => ({ gong: tianGanPalace(c, c.pillars.time.gan), basis: `时干 ${c.pillars.time.gan} 天盘落宫` }),
      },
      {
        id: 'place', label: '藏匿环境', semantic: '位置线索', rule: '玄武落宫', weight: 0.25,
        pick: (c) => ({ gong: gongOfShen(c, '玄武'), basis: '玄武落宫（暗处 / 视线外）' }),
      },
    ],
  },
  coop: {
    key: 'coop',
    label: '合作博弈',
    desc: '合资 / 分成 / 联盟 / 谈判',
    questionExample: '年底前双方能否签署联合运营协议并完成分成？',
    anchors: [
      {
        id: 'subject', label: '我方', semantic: '我方', rule: '日干天盘落宫', weight: 0.25,
        pick: (c) => ({ gong: tianGanPalace(c, c.pillars.day.gan), basis: `日干 ${c.pillars.day.gan} 天盘落宫` }),
      },
      {
        id: 'other', label: '对方', semantic: '对方', rule: '时干天盘落宫', weight: 0.25,
        pick: (c) => ({ gong: tianGanPalace(c, c.pillars.time.gan), basis: `时干 ${c.pillars.time.gan} 天盘落宫` }),
      },
      {
        id: 'deal', label: '协议 / 中介', semantic: '协议接口', rule: '六合落宫', weight: 0.25,
        pick: (c) => ({ gong: gongOfShen(c, '六合'), basis: '六合落宫' }),
      },
      {
        id: 'split', label: '利益分配', semantic: '分配通道', rule: '生门落宫', weight: 0.25,
        pick: (c) => ({ gong: gongOfDoor(c, '生门'), basis: '生门落宫' }),
      },
    ],
  },
};

export const SCENARIO_LIST: ScenarioDef[] = Object.values(SCENARIOS);

export function buildAnchors(chart: QimenChart, key: ScenarioKey): AnchorSpec[] {
  return SCENARIOS[key].anchors.map((def) => {
    const { gong, basis } = def.pick(chart);
    const p = chart.palaces[gong];
    return {
      id: def.id,
      label: def.label,
      semantic: def.semantic,
      weight: def.weight,
      rule: def.rule,
      gong,
      basis: `${basis}（${p.name}）`,
      score: p.score,
      health: Math.round((p.score + 100) / 2),
      defects: p.defects,
    };
  });
}

/* ------------------------------------------------------------------ */
/* ① 全局门控扫描                                                     */
/* ------------------------------------------------------------------ */

export function scanGates(chart: QimenChart): GateFinding[] {
  const f = chart.flags;
  const gates: GateFinding[] = [];

  gates.push({
    id: 'fuyin',
    name: '伏吟死锁',
    hit: f.xingFuYin || f.menFuYin,
    severity: f.fuYin ? 'critical' : f.xingFuYin || f.menFuYin ? 'warn' : 'none',
    detail: f.fuYin
      ? '值符星回原宫、值使门回原宫，星门俱伏吟（位移 0 步）'
      : f.xingFuYin
        ? `九星伏吟（位移 0 步），八门未伏吟（值使落${chart.palaces[chart.zhiShi.gong].name}）`
        : f.menFuYin
          ? `八门伏吟（值使门仍在${chart.palaces[chart.zhiShi.gong].name}），九星位移 ${chart.shift} 步`
          : '无伏吟：星门均已离位',
    semantic: f.xingFuYin || f.menFuYin ? '状态机停在原地：所有通道回到初始位置，事情“不动”，不会被推着走' : '无死锁',
  });

  gates.push({
    id: 'fanyin',
    name: '反吟震荡',
    hit: f.xingFanYin || f.menFanYin,
    severity: f.fanYin ? 'critical' : f.xingFanYin || f.menFanYin ? 'warn' : 'none',
    detail: f.xingFanYin || f.menFanYin
      ? `星反吟=${f.xingFanYin ? '是' : '否'}、门反吟=${f.menFanYin ? '是' : '否'}（位移 ${chart.shift} 步，落对宫）`
      : '无反吟：未落对冲宫位',
    semantic: f.xingFanYin || f.menFanYin ? '往返震荡：结论会反复翻转，任何一次性重注都容易被“反向兑现”' : '无震荡',
  });

  gates.push({
    id: 'shigan-kong',
    name: '时干空亡',
    hit: f.shiGanKongWang,
    severity: f.shiGanKongWang ? 'warn' : 'none',
    detail: `时干 ${chart.pillars.time.gan} 天盘落${chart.palaces[tianGanPalace(chart, chart.pillars.time.gan)].name}，旬空为 ${chart.xunKong.text}`,
    semantic: f.shiGanKongWang ? '结果算子落空：承诺 / 结果尚未落地，账面与现实的差额还没被填补' : '结果算子落宫不空',
  });

  gates.push({
    id: 'shigan-mu',
    name: '时干入墓',
    hit: f.shiGanRuMu,
    severity: f.shiGanRuMu ? 'warn' : 'none',
    detail: `时干 ${chart.pillars.time.gan} 天盘是否落墓库宫：${f.shiGanRuMu ? '是' : '否'}`,
    semantic: f.shiGanRuMu ? '结果被锁进墓库：资产 / 权限 / 结论被冻结，除非冲开库门' : '结果算子未被锁库',
  });

  const fuPalace = chart.palaces[chart.zhiFu.gong];
  const fuBad = fuPalace.defects.length;
  gates.push({
    id: 'zhifu',
    name: '值符受制',
    hit: fuBad > 0 || fuPalace.score < -20,
    severity: fuPalace.score < -30 ? 'warn' : fuBad > 0 ? 'info' : 'none',
    detail: `值符 ${chart.zhiFu.star} 落${fuPalace.name}，能量 ${fuPalace.score}，缺陷 ${fuBad ? fuPalace.defects.map((d) => d.kind).join('、') : '无'}`,
    semantic: fuBad > 0 ? '主控权所在位置本身带伤：指挥节点有缺口，决策链容易断' : '主控节点结构干净',
  });

  const shiPalace = chart.palaces[chart.zhiShi.gong];
  const shiPo = shiPalace.defects.some((d) => d.kind === '门迫');
  gates.push({
    id: 'zhishi',
    name: '值使门迫',
    hit: shiPo,
    severity: shiPo ? 'warn' : 'none',
    detail: `值使 ${chart.zhiShi.door} 落${shiPalace.name}${shiPo ? '：门克宫（门迫）' : '：无门迫'}`,
    semantic: shiPo ? '执行口本身过载：越按流程硬推，反噬越大' : '执行口无门迫',
  });

  return gates;
}

/* ------------------------------------------------------------------ */
/* ③ 核心矛盾诊断 + 破局策略                                            */
/* ------------------------------------------------------------------ */

const REL_QUALITY: Record<string, number> = {
  bGeneratesA: 1, // 该锚点生主体 → 生我
  same: 0.5,
  aOvercomesB: 0, // 主体克该锚点 → 我克
  aGeneratesB: -0.3, // 主体生该锚点 → 我生（泄）
  bOvercomesA: -1, // 该锚点克主体 → 克我
};

const REL_TEXT: Record<string, string> = {
  bGeneratesA: '生我',
  same: '比和',
  aOvercomesB: '我克',
  aGeneratesB: '我生',
  bOvercomesA: '克我',
};

export interface PatternHit {
  id: 'A' | 'B' | 'C';
  name: string;
  detail: string;
  evidence: string;
}

/**
 * 范式库（张力检测）：三条确定性拓扑范式，判据全部是盘面布尔的组合，
 * 不含阈值调参，可直接复核。
 */
export function detectPattern(chart: QimenChart, anchors: AnchorSpec[]): PatternHit | null {
  const ling = chart.monthLing.wuxing;
  const dayPalace = chart.palaces[tianGanPalace(chart, chart.pillars.day.gan)];
  const timePalace = chart.palaces[tianGanPalace(chart, chart.pillars.time.gan)];
  const wuPalace = chart.palaces[tianGanPalace(chart, '戊')];

  let shengGong = 0;
  for (const g of chart.ring) if (chart.palaces[g].door === '生门') shengGong = g;
  const shengPalace = chart.palaces[shengGong];

  // 范式 B：生门生助日干 && 天盘戊落空亡 / 击刑
  const shengToDay = relation(shengPalace.wuxing, dayPalace.wuxing) === 'aGeneratesB';
  const wuBad = wuPalace.defects.filter((d) => d.kind === '空亡' || d.kind === '击刑');
  if (shengToDay && wuBad.length) {
    return {
      id: 'B',
      name: '前端营收假象 × 后端资金链缺口',
      detail:
        `生门落${shengPalace.name}（${shengPalace.wuxing}）对日干宫（${dayPalace.wuxing}）成「生我」，利润通道在结构上是通的、账面流水跑得出来；` +
        `但天盘戊（核心本金）落${wuPalace.name}，带 ${wuBad.map((d) => d.kind).join(' + ')}——本金端存在隐性缺口或结构性损耗，赚来的毛利填不满本金黑洞。`,
      evidence: `生门宫(${shengPalace.wuxing}) 生 日干宫(${dayPalace.wuxing})；天盘戊宫 ${wuPalace.name} 四害＝${wuBad.map((d) => d.kind).join('、')}`,
    };
  }

  // 范式 C：日干旺相 && 时干宫克日干宫 && 时干宫见庚
  const dayState = wangShuai(GAN_WUXING[chart.pillars.day.gan], ling).state;
  const timeOverDay = relation(timePalace.wuxing, dayPalace.wuxing) === 'aOvercomesB';
  const timeHasGeng = timePalace.tianPanGan === '庚' || timePalace.diPanGan === '庚' || timePalace.tianPanJiGan === '庚';
  if ((dayState === '旺' || dayState === '相') && timeOverDay && timeHasGeng) {
    return {
      id: 'C',
      name: '主观意志过强 × 客观硬壁垒',
      detail:
        `日干 ${chart.pillars.day.gan}（${GAN_WUXING[chart.pillars.day.gan]}）在 ${ling} 月令下为「${dayState}」，我方资源与推进意愿都不缺；` +
        `但时干宫${timePalace.name}（${timePalace.wuxing}）克日干宫（${dayPalace.wuxing}），且该宫见庚（硬约束）——目标项目存在政策 / 技术 / 对手级阻断，强推只会把资源烧成沉没成本。`,
      evidence: `日干旺衰＝${dayState}；时干宫(${timePalace.wuxing}) 克 日干宫(${dayPalace.wuxing})；时干宫见庚＝${timeHasGeng ? '是' : '否'}`,
    };
  }

  // 范式 A（单宫判定）：
  //   1) 只检查目标宫（时干天盘落宫），不看值符宫、不看日干宫
  //   2) 全局伏吟局直接排除（死锁态由门控短路负责，不重复贴范式标签）
  //   3) 九星取月令「旺 / 相」两档（factor ≥ 0.6）：只认「旺」单档会因九星五行映射不均，
  //      使火令 / 水令（各仅 1 颗旺星）几乎不可能命中，命中率随月令相差近 3 倍
  //   4) 门：门迫；或（死门/杜门 且 该宫带 空亡/入墓/击刑 或 地盘干为庚）
  if (!chart.flags.fuYin) {
    const p = timePalace;
    const starWs = wangShuai(p.starWuxing, ling);
    const starTop = starWs.factor >= 0.6;
    const forced = p.defects.some((d) => d.kind === '门迫');
    const deadOrClosed = p.door === '死门' || p.door === '杜门';
    const hasCoreDefect = p.defects.some((d) => d.kind === '空亡' || d.kind === '入墓' || d.kind === '击刑');
    const diGeng = p.diPanGan === '庚';
    const doorOk = forced || (deadOrClosed && (hasCoreDefect || diGeng));

    if (starTop && doorOk) {
      const gateWhy = forced
        ? `${p.door} 构成门迫`
        : `${p.door} 闭塞，且${hasCoreDefect ? `该宫带 ${p.defects.map((d) => d.kind).join('、')}` : ''}${hasCoreDefect && diGeng ? '、' : ''}${diGeng ? '地盘干为庚（硬阻断）' : ''}`;
      return {
        id: 'A',
        name: '宏观风口 × 执行落地背离',
        detail:
          `目标宫${p.name} 的 ${p.star}（${p.starWuxing}）在 ${ling} 月令下为「${starWs.state}」（能级系数 ${starWs.factor}）——外部声势 / 叙事很足；` +
          `但此宫 ${gateWhy}——运营机制与客观规律相悖、或通道完全闭合。属于典型的「接不住流量的项目」：热度是真的，承接力是假的。`,
        evidence: `目标宫${p.name}：${p.star}(${p.starWuxing}) 月令＝${starWs.state}(factor ${starWs.factor})；门＝${p.door}${forced ? '（门迫）' : ''}；空/墓/刑＝${
          hasCoreDefect ? p.defects.map((d) => d.kind).join('、') : '无'
        }；地盘干＝${p.diPanGan}；全局伏吟＝否`,
      };
    }
  }

  return null;
}

export interface Contradiction {
  title: string;
  detail: string;
  kind: 'conflict' | 'support' | 'mixed';
  list: { anchor: AnchorSpec; rel: string; quality: number }[];
  pattern?: PatternHit;
  generic: { title: string; detail: string };
}

export function diagnose(chart: QimenChart, anchors: AnchorSpec[]): Contradiction {
  const subject = anchors[0];
  const sp = chart.palaces[subject.gong];

  const list = anchors.slice(1).map((a) => {
    const p = chart.palaces[a.gong];
    const rel = relation(p.wuxing, sp.wuxing);
    return { anchor: a, rel, quality: REL_QUALITY[rel] };
  });

  // 找“关系看起来好、但节点自身带伤”的最大背离
  let worst = list[0];
  let worstGap = -999;
  for (const it of list) {
    const actual = it.anchor.score / 100; // -1..1
    const gap = it.quality - actual;
    if (gap > worstGap) {
      worstGap = gap;
      worst = it;
    }
  }

  const defectsTxt = worst.anchor.defects.length
    ? worst.anchor.defects.map((d) => `${d.kind}（${d.semantic}）`).join(' + ')
    : '无明显缺陷';
  const wp = chart.palaces[worst.anchor.gong];

  let kind: Contradiction['kind'] = 'mixed';
  let title = '';
  let detail = '';

  if (worstGap > 0.35) {
    kind = 'conflict';
    title = `${worst.anchor.semantic}「${REL_TEXT[worst.rel]}」主体，但供给端本身带伤（${defectsTxt}）`;
    detail =
      `形式关系上，${worst.anchor.semantic}所在${wp.name}（${wp.wuxing}）对主体宫${sp.name}（${sp.wuxing}）是「${REL_TEXT[worst.rel]}」，` +
      `说明这条路径在结构上是通的；但该宫能量仅 ${wp.score}（健康度 ${worst.anchor.health}），` +
      `${defectsTxt === '无明显缺陷' ? '能量偏低' : `带 ${defectsTxt}`}。` +
      `结论：机会不是不存在，而是“通道在、供给端失效”——账面预期和实际现金流供给之间存在断点，不能按通道畅通来定价。`;
  } else if (worstGap < -0.35) {
    kind = 'support';
    title = `${worst.anchor.semantic}虽处「${REL_TEXT[worst.rel]}」，但节点本身强健（能量 ${wp.score}），是真正承接点`;
    detail =
      `${worst.anchor.semantic}落${wp.name}，能量 ${wp.score}（健康度 ${worst.anchor.health}），` +
      `对主体宫的关系是「${REL_TEXT[worst.rel]}」。表面上不占关系优势，实际是本局最硬的承重墙。` +
      `结论：本局的抓手在这个节点上，而不是在看起来“生我”的那条通道上。`;
  } else {
    kind = 'mixed';
    title = `结构基本自洽：主体宫 ${sp.score}，各锚点无明显背离`;
    detail =
      `主体落${sp.name}（能量 ${sp.score}），各用神锚点与主体的生克关系与自身能量大体匹配：` +
      list.map((it) => `${it.anchor.semantic}「${REL_TEXT[it.rel]}」能量 ${it.anchor.score}`).join('；') +
      `。结论：没有结构性短路，判断主要取决于主体自身的健康度和时间窗口。`;
  }

  const generic = { title, detail };
  const pattern = detectPattern(chart, anchors);
  if (pattern) {
    return {
      title: `范式${pattern.id}｜${pattern.name}`,
      detail: `${pattern.detail}（判据：${pattern.evidence}）`,
      kind: 'conflict',
      list,
      pattern,
      generic,
    };
  }
  return { title, detail, kind, list, generic };
}

export function buildStrategies(
  chart: QimenChart,
  anchors: AnchorSpec[],
  contradiction: Contradiction,
  mediators: Mediator[] = [],
): StrategyItem[] {
  const out: StrategyItem[] = [];
  const allDefects = anchors.flatMap((a) => a.defects.map((d) => ({ ...d, anchor: a })));
  const has = (k: Defect['kind']) => allDefects.some((d) => d.kind === k);
  const f = chart.flags;

  if (has('空亡')) {
    const names = Array.from(new Set(allDefects.filter((d) => d.kind === '空亡').map((d) => d.anchor.semantic))).join('、');
    out.push({
      title: `补缺口：把「${names}」从口头变成可核验凭证`,
      detail:
        '空亡 = 账面有、落地无。要求对方提供对账单、银行流水、验收单、第三方审计或保证金；把付款/交付拆成里程碑，每个里程碑对应一份可验证文件。核验日以应期窗口为准，不用“再等等看”。',
      tag: '尽调',
    });
  }
  if (has('门迫')) {
    out.push({
      title: '降载：门迫是“强度 × 承载力”失配，不是态度问题',
      detail:
        '过载通道继续加码只会加速反噬。压缩规模（金额、账期、人力）、拉长周期、把一次性承诺改成阶段性承诺；同时给这条通道设置硬上限（止损线），触发即停，不做情感加码。',
      tag: '止损',
    });
  }
  if (has('击刑')) {
    out.push({
      title: '拆内耗：击刑指出内部摩擦 / 结构性断裂点',
      detail:
        '把责任边界、分成比例、验收口径写成书面条款；单一依赖（单一客户、单一供应商、单一关键人）要做备份或替换测试；必要时引入第三方（律师、监理、平台方）做仲裁接口，避免用“关系”替代机制。',
      tag: '结构',
    });
  }
  if (has('入墓')) {
    out.push({
      title: '解锁定：入墓 = 资产 / 权限 / 结论被冻结',
      detail:
        '先确认被锁的是什么：押金、保证金、审批权、账号权限还是应收款。解押、置换担保、缩短账期、拆分审批链；在解锁动作完成前，不追加新的投入或承诺。',
      tag: '止损',
    });
  }
  for (const m of mediators) {
    out.push({
      title: `通关算子：引入「${m.element}」属性中介（${m.role}）`,
      detail: `${m.text} 用法：不要由你本人直接去硬压 / 硬顶，把这一环交给具备「${m.element}」属性的第三方或机制去承接——${m.examples}。`,
      tag: '通关',
    });
  }
  if (f.fuYin || f.xingFuYin || f.menFuYin) {
    out.push({
      title: '伏吟：不做结构性变更，用时间换空间',
      detail:
        '星门回原位的局，任何“主动出击”都会被弹回。当前最优动作是维持现状、守住既有现金、把决策推迟到应期窗口；如果必须动作，只做可撤销的小额动作。',
      tag: '节奏',
    });
  }
  if (f.fanYin || f.xingFanYin || f.menFanYin) {
    out.push({
      title: '反吟：避免一次性重注，用可逆试探换信息',
      detail:
        '反吟局的结论会来回翻转。把大额承诺拆成 2–3 个可撤销的小额节点，每个节点结束后重新评估；设置 3 周内的复盘点，别用“已经决定了”绑架自己。',
      tag: '节奏',
    });
  }
  if (f.shiGanKongWang || f.shiGanRuMu) {
    out.push({
      title: '把验收标准写成可量化条款',
      detail:
        '结果算子落空 / 入墓时，“应该会好”是无效论据。定义清楚：金额、数量、验收人、验收日期、违约后果。缺一项，这条预测就不具备可证伪性。',
      tag: '信息',
    });
  }
  if (!out.length) {
    out.push({
      title: '结构无硬伤：按计划推进并锁定窗口',
      detail: '四个用神节点无空、无迫、无刑、无墓，且门控未触发死锁 / 震荡。按既定节奏执行，在应期窗口前完成关键动作，并在截止日当天结案复盘。',
      tag: '节奏',
    });
  }
  return out;
}

/* ------------------------------------------------------------------ */
/* ④ 应期窗口                                                          */
/* ------------------------------------------------------------------ */

const pad2 = (n: number) => String(n).padStart(2, '0');

function nextDatesWithZhi(chart: QimenChart, targets: string[], maxDays = 75, take = 3): string[] {
  const out: string[] = [];
  const base = new Date(chart.input.y, chart.input.m - 1, chart.input.d);
  for (let i = 0; i < maxDays && out.length < take; i++) {
    const d = new Date(base.getTime() + i * 86400000);
    const y = d.getFullYear();
    const m = d.getMonth() + 1;
    const day = d.getDate();
    const zhi = Solar.fromYmd(y, m, day).getLunar().getDayZhi();
    if (targets.includes(zhi)) out.push(`${y}-${pad2(m)}-${pad2(day)}（${zhi}日）`);
  }
  return out;
}

const MU_ZHI_BY_GONG: Record<number, string> = { 6: '戌', 8: '丑', 4: '辰', 2: '未' };

export function buildTiming(chart: QimenChart, anchors: AnchorSpec[]): TimingWindow[] {
  const wins: TimingWindow[] = [];
  const seen = new Set<string>();
  const push = (w: TimingWindow) => {
    if (seen.has(w.label)) return;
    seen.add(w.label);
    wins.push(w);
  };

  // 1) 空亡：冲空 / 填实
  for (const k of chart.xunKong.zhi) {
    const chong = ZHI_CHONG[k];
    push({
      label: `冲空 · ${chong}日`,
      zhi: chong,
      dates: nextDatesWithZhi(chart, [chong]),
      reason: `旬空 ${chart.xunKong.text}，${chong} 冲 ${k} 为空亡被冲开（事情开始有动静、信息浮出）`,
    });
    push({
      label: `填实 · ${k}日`,
      zhi: k,
      dates: nextDatesWithZhi(chart, [k]),
      reason: `${k} 日填实旬空（缺口落地，可验收）`,
    });
  }

  // 2) 入墓：冲开墓库
  for (const a of anchors) {
    const mu = a.defects.find((d) => d.kind === '入墓');
    if (mu) {
      const ku = MU_ZHI_BY_GONG[a.gong];
      if (ku) {
        const chong = ZHI_CHONG[ku];
        push({
          label: `冲墓 · ${chong}日（解${a.semantic}之锁）`,
          zhi: chong,
          dates: nextDatesWithZhi(chart, [chong]),
          reason: `${a.semantic}落${chart.palaces[a.gong].name}入${ku}墓，${chong} 日冲开库门`,
        });
      }
    }
  }

  // 3) 马星
  push({
    label: `马星动 · ${chart.maXing.zhi}日`,
    zhi: chart.maXing.zhi,
    dates: nextDatesWithZhi(chart, [chart.maXing.zhi]),
    reason: `${chart.maXing.basis}：马星值日 → 位移、交接、物流、人员变动类事件高发`,
  });

  return wins;
}

/* ------------------------------------------------------------------ */
/* ⑤ 预测方向 + 置信度                                                 */
/* ------------------------------------------------------------------ */

export function predict(chart: QimenChart, anchors: AnchorSpec[]): Inference['prediction'] {
  const weighted = anchors.reduce((s, a) => s + a.weight * a.score, 0);
  let p = 0.5 + 0.0035 * weighted;
  const rationale: string[] = [];

  rationale.push(
    `加权结构分 S = Σ(wᵢ·scoreᵢ) = ${anchors.map((a) => `${a.weight.toFixed(2)}×${a.score}`).join(' + ')} = ${weighted.toFixed(1)}`,
  );
  rationale.push(`基础概率 p₀ = 0.5 + 0.0035·S = ${p.toFixed(3)}`);

  if (chart.flags.fuYin || chart.flags.xingFuYin || chart.flags.menFuYin) {
    const before = p;
    p = 0.5 + (p - 0.5) * 0.45 - 0.06;
    rationale.push(`伏吟修正：p = 0.5 + (p₀-0.5)×0.45 − 0.06 → ${before.toFixed(3)} → ${p.toFixed(3)}（死锁局：向 0.5 收缩，并偏向“维持现状 = 未达成”）`);
  }
  if (chart.flags.fanYin || chart.flags.xingFanYin || chart.flags.menFanYin) {
    const before = p;
    p = 0.5 + (p - 0.5) * 0.4;
    rationale.push(`反吟修正：p = 0.5 + (p-0.5)×0.4 → ${before.toFixed(3)} → ${p.toFixed(3)}（震荡局：结论易翻转，向 0.5 收缩）`);
  }
  if (chart.flags.shiGanKongWang) {
    const before = p;
    p -= 0.08;
    rationale.push(`时干空亡修正：p − 0.08 → ${before.toFixed(3)} → ${p.toFixed(3)}（结果未落地）`);
  }
  if (chart.flags.shiGanRuMu) {
    const before = p;
    p -= 0.05;
    rationale.push(`时干入墓修正：p − 0.05 → ${before.toFixed(3)} → ${p.toFixed(3)}（结果被锁库）`);
  }

  p = Math.max(0.05, Math.min(0.95, p));
  const verdict: 'yes' | 'no' = p >= 0.5 ? 'yes' : 'no';
  let confidence = Math.round(Math.max(50, Math.min(90, Math.max(p, 1 - p) * 100)));

  // 门控一票否决：全局伏吟 / 反吟 → 置信度封顶 60%
  if (chart.flags.fuYin || chart.flags.fanYin) {
    const before = confidence;
    confidence = Math.min(confidence, 60);
    rationale.push(
      `门控一票否决：全局${chart.flags.fuYin ? '伏吟' : '反吟'}短路 → 置信度封顶 ${before > 60 ? `60%（原 ${before}%）` : `${confidence}%`}`,
    );
  }

  return { verdict, probability: Number(p.toFixed(3)), confidence, weightedScore: Number(weighted.toFixed(1)), rationale };
}

/* ------------------------------------------------------------------ */
/* 汇总                                                               */
/* ------------------------------------------------------------------ */

export function interpret(chart: QimenChart, scenario: ScenarioKey): Inference {
  const anchors = buildAnchors(chart, scenario);
  const gates = scanGates(chart);
  const contradiction = diagnose(chart, anchors);
  const mediators = buildMediators(chart, anchors);
  const strategies = buildStrategies(chart, anchors, contradiction, mediators);
  const timing = buildTiming(chart, anchors);
  const prediction = predict(chart, anchors);

  const critical = gates.filter((g) => g.hit && g.severity === 'critical');
  const warns = gates.filter((g) => g.hit && (g.severity === 'warn' || g.severity === 'info'));

  let summary: Inference['gatesSummary'];
  if (critical.length) {
    summary = {
      tone: 'critical',
      text: `门控短路：命中 ${critical.map((g) => g.name).join(' / ')}，置信度被封顶，先按“不动 / 可逆试探”处理，再等应期窗口。`,
    };
  } else if (warns.length) {
    summary = {
      tone: 'warn',
      text: `门控部分失效：${warns.map((g) => g.name).join('、')}，预测已按规则折减，需在应期窗口复核。`,
    };
  } else {
    summary = { tone: 'ok', text: '门控通过：无伏吟死锁、无反吟震荡，时干不空不墓，预测按锚点结构分直接输出。' };
  }

  return {
    scenario,
    scenarioLabel: SCENARIOS[scenario].label,
    anchors,
    gates,
    gatesSummary: summary,
    weightedScore: prediction.weightedScore,
    contradiction: {
      title: contradiction.title,
      detail: contradiction.detail,
      kind: contradiction.kind,
      patternId: contradiction.pattern?.id,
      patternName: contradiction.pattern?.name,
      // 未命中任何具名范式时，标题/正文本身就是通用主客生克兜底，不再重复挂「通用算法」折叠区
      genericTitle: contradiction.pattern ? contradiction.generic.title : undefined,
      genericDetail: contradiction.pattern ? contradiction.generic.detail : undefined,
    },
    mediators,
    shortCircuit: critical.length > 0,
    strategies,
    timing,
    prediction,
  };
}

/** 供右栏“算子解剖学习镜”使用的分子/分母式结构公式 */
export interface Dissection {
  title: string;
  formula: string;
  numerator: string;
  denominator: string;
  reading: string;
  score?: number;
  breakdown?: { label: string; points: number; note: string }[];
}

export function dissectPalace(chart: QimenChart, gong: number): Dissection {
  const p = chart.palaces[gong];
  if (p.isCenter) {
    return {
      title: `中五宫 · 天禽`,
      formula: '分子(中枢干) ÷ 分母(不独立成宫)',
      numerator: `地盘干 ${p.diPanGan}（中五宫寄坤二宫，随天芮星同转）`,
      denominator: '中五宫无门无神，不独立计分，所有作用通过坤二宫体现',
      reading: '看到中五宫的干，要到坤二宫去看它的落点：它是“中枢资源”，但不单独成事。',
      score: 0,
      breakdown: p.breakdown,
    };
  }
  return {
    title: `${p.name} · ${p.star} / ${p.door} / ${p.shen}`,
    formula: '分子(动态输入) ÷ 分母(底层现实)',
    numerator: `天盘干 ${p.tianPanGan}${p.tianPanJiGan ? ' + 寄干 ' + p.tianPanJiGan : ''}（随 ${p.star} 转入）· ${p.door} 落此 · ${p.shen} 加持`,
    denominator: `宫位 ${p.name}（${p.wuxing}）· 地盘干 ${p.diPanGan}${p.jiGan ? ' + 寄干 ' + p.jiGan : ''} · 月令 ${chart.monthLing.zhi}月(${chart.monthLing.wuxing})`,
    reading:
      `分子是“这一层正在发生什么”：${p.star}（${STAR_SEM[p.star]}）携带天盘干 ${p.tianPanGan}（${GAN_SEM[p.tianPanGan]}）落进来，${p.door}（${DOOR_SEM[p.door]}）在这里执行，${p.shen}（${SHEN_SEM[p.shen]}）是外部态势。` +
      `分母是“这一层必须遵守什么”：${p.name}属${p.wuxing}，地盘干 ${p.diPanGan}（${GAN_SEM[p.diPanGan]}）是原始输入，月令${chart.monthLing.wuxing}决定它的旺衰。` +
      `两者相除 → 能量 ${p.score}。${p.defects.length ? `扣分来自：${p.defects.map((d) => d.kind).join('、')}。` : '无四害扣分。'}`,
    score: p.score,
    breakdown: p.breakdown,
  };
}

export function dissectGan(chart: QimenChart, gan: string): Dissection {
  const tg = tianGanPalace(chart, gan);
  const dg = chart.diGanGong[gan] ?? 0;
  const tp = chart.palaces[tg];
  const dp = chart.palaces[dg];
  const defects = tp.defects.filter((d) => d.who === gan);
  return {
    title: `${gan}（${GAN_WUXING[gan]}）· 天盘 ${tp.name} / 地盘 ${dp.name}`,
    formula: '分子(天盘干·动态输入) ÷ 分母(地盘干·底层现实)',
    numerator: `${gan} 在天盘落${tp.name}，与 ${tp.star}、${tp.door} 同宫，被 ${tp.shen} 影响`,
    denominator: `${gan} 在地盘${dp.name}（${dp.name}${dp.wuxing}），为原始格局位置${chart.xunShou.yi === gan ? '（当前旬首六仪，甲隐于此）' : ''}`,
    reading:
      `${GAN_SEM[gan]} 这个算子：天盘落${tp.name}说明它此刻的“状态”，地盘落${dp.name}说明它的“底子”。` +
      `${tp.name}能量 ${tp.score}，${defects.length ? `该干在此处命中 ${defects.map((d) => d.kind + '（' + d.detail + '）').join('、')}，这是硬缺陷，不是形容词。` : '该干在此处无四害，属结构干净。'}`,
    score: tp.score,
    breakdown: tp.breakdown,
  };
}

/* ------------------------------------------------------------------ */
/* 五行通关算子 + 干组合                                               */
/* ------------------------------------------------------------------ */

const MEDIATOR_ROLE: Record<WuXing, { role: string; examples: string }> = {
  水: { role: '柔性中介 / 居间缓冲', examples: '法务顾问、第三方财务居间、私下沟通渠道、可回旋的账期安排' },
  木: { role: '规则与文书通道', examples: '合同条款设计、合规流程、内容 / 增长团队、小范围试点' },
  火: { role: '公开议程与曝光', examples: '公开对账、品牌公关、董事会或监管议程、第三方披露' },
  土: { role: '承载平台与资产方', examples: '平台方托管、担保资产、共同账户、保证金池' },
  金: { role: '硬性约束与审计', examples: '审计、律师函、履约保函、监管裁定' },
};

/**
 * 通关算子：A 克 B 时，取「A 所生、且能生 B」的那一行作为中介（金克木取水、木克土取火…），
 * 再在盘面上定位该五行的最高能量载体，输出具体可执行角色。
 */
export function buildMediators(chart: QimenChart, anchors: AnchorSpec[]): Mediator[] {
  const out: Mediator[] = [];
  const seen = new Set<string>();
  const subj = anchors[0];
  const sp = chart.palaces[subj.gong];

  for (const a of anchors.slice(1)) {
    const p = chart.palaces[a.gong];
    const rel = relation(p.wuxing, sp.wuxing);
    let attacker: WuXing | null = null;
    let defender: WuXing | null = null;
    if (rel === 'aOvercomesB') {
      attacker = p.wuxing;
      defender = sp.wuxing;
    } else if (rel === 'bOvercomesA') {
      attacker = sp.wuxing;
      defender = p.wuxing;
    }
    if (!attacker || !defender) continue;

    const element = SHENG[attacker];
    const key = `${attacker}->${element}->${defender}`;
    if (seen.has(key)) continue;
    seen.add(key);

    let best: { gong: number; carrier: string; score: number } | null = null;
    for (const g of chart.ring) {
      const q = chart.palaces[g];
      const carriers: string[] = [];
      if (q.doorWuxing === element) carriers.push(`${q.door}(${element})`);
      if (q.starWuxing === element) carriers.push(`${q.star}(${element})`);
      if (GAN_WUXING[q.tianPanGan] === element) carriers.push(`天盘${q.tianPanGan}(${element})`);
      if (q.wuxing === element) carriers.push(`${q.name}(${element})`);
      if (carriers.length && (!best || q.score > best.score)) best = { gong: g, carrier: carriers.join(' / '), score: q.score };
    }

    const role = MEDIATOR_ROLE[element];
    out.push({
      element,
      from: attacker,
      to: defender,
      gong: best ? best.gong : 0,
      gongName: best ? chart.palaces[best.gong].name : '盘面无载体',
      carrier: best ? best.carrier : '—',
      score: best ? best.score : 0,
      role: role.role,
      examples: role.examples,
      text:
        `${attacker}克${defender}，硬碰硬只会互相消耗；通关五行取「${element}」（${attacker}生${element}，${element}生${defender}）。` +
        `盘面载体：${best ? `${chart.palaces[best.gong].name} · ${best.carrier}（能量 ${best.score}）` : '无'}。`,
    });
  }
  return out;
}

/** 干组合（天盘干加地盘干）的结构语义：分子 = 当下动作，分母 = 底层条件 */
export function dissectGanPair(chart: QimenChart, gong: number): Dissection {
  const p = chart.palaces[gong];
  const t = p.tianPanGan;
  const d = p.diPanGan;
  const rel = relation(GAN_WUXING[t], GAN_WUXING[d]);
  const verdict =
    rel === 'aOvercomesB'
      ? '天盘干克地盘干：主动动作压过底层条件，推进有力，但阻力真实存在（硬碰硬）'
      : rel === 'bOvercomesA'
        ? '地盘干克天盘干：底层条件反制当前动作，越用力越被反弹'
        : rel === 'aGeneratesB'
          ? '天盘干生地盘干：当前动作在给底层输血，投入大、回收慢'
          : rel === 'bGeneratesA'
            ? '地盘干生天盘干：底层条件托举当前动作，顺势可成'
            : '两干比和：动作与条件同频，放大效应明显（吉凶取决于宫位本身的四害）';
  return {
    title: `${t} 加 ${d}`,
    formula: '分子(天盘干·当下动作) ÷ 分母(地盘干·底层条件)',
    numerator: `${t}：${GAN_SEM[t]}（${GAN_WUXING[t]}）· 天盘落${p.name}`,
    denominator: `${d}：${GAN_SEM[d]}（${GAN_WUXING[d]}）· ${p.name}原驻地盘干`,
    reading: `结构判读：${verdict}。本宫能量 ${p.score}${
      p.defects.length ? `，并带 ${p.defects.map((x) => x.kind).join('、')}——四害优先级高于干组合语义。` : '，无四害，干组合语义可直读。'
    }`,
    score: p.score,
    breakdown: p.breakdown,
  };
}
