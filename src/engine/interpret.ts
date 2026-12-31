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
  sales: {
    key: 'sales',
    label: '业务拓展与销售',
    desc: '拓客 / 新市场 / 大单 / 渠道代理',
    questionExample: 'Q1 内能否新签 3 家区域代理？',
    anchors: [
      {
        id: 'subject', label: '当事人', semantic: '当事人', rule: '日干天盘落宫', weight: 0.3,
        pick: (c) => ({ gong: tianGanPalace(c, c.pillars.day.gan), basis: `日干 ${c.pillars.day.gan} 天盘落宫` }),
      },
      {
        id: 'target', label: '目标客户 / 新市场', semantic: '目标客户', rule: '时干天盘落宫', weight: 0.25,
        pick: (c) => ({ gong: tianGanPalace(c, c.pillars.time.gan), basis: `时干 ${c.pillars.time.gan} 天盘落宫` }),
      },
      {
        id: 'deal', label: '成交 / 订单', semantic: '成交通道', rule: '生门落宫', weight: 0.25,
        pick: (c) => ({ gong: gongOfDoor(c, '生门'), basis: '生门落宫（成交 / 产出）' }),
      },
      {
        id: 'authority', label: '拍板人', semantic: '拍板权', rule: '值符落宫', weight: 0.2,
        pick: (c) => ({ gong: c.zhiFu.gong, basis: '值符宫（最终签批的那个人）' }),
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
  evidence?: string;
  kind: 'conflict' | 'support' | 'mixed';
  list: { anchor: AnchorSpec; rel: string; quality: number }[];
  pattern?: PatternHit;
  generic: { title: string; detail: string };
}

/* 矛盾详述的收尾句：同一个“通道在、供给端失效”，六个场景的说法不一样 */
function supplyPhrase(scenario: ScenarioKey): string {
  const tail: Record<ScenarioKey, string> = {
    business:
      '结论：机会不是不存在，而是“通道在、供给端失效”——账面预期和实际现金流供给之间存在断点，不能按通道畅通来定价。',
    career:
      '结论：机会不是不存在，而是“通道在、兑现能力失效”——口头认可和真正落到你头上的名额、预算之间存在断点，不能按“领导答应了”来算。',
    contract:
      '结论：不是没有约定，而是“条款在、履行能力失效”——纸面权利和对方真实的履约能力之间存在断点，不能按“写了就算”来定价。',
    lost:
      '结论：不是完全没有线索，而是“方向在、线索本身失效”——印象里的位置和东西实际的位置之间存在断点，不能按“我记得放在那”去找。',
    coop:
      '结论：不是谈不拢，而是“框架在、兑现能力失效”——意向和真正落到分工、分成上的投入之间存在断点，不能按“说好了”来推进。',
    sales:
      '结论：不是没人要，而是“线索在、成交能力失效”——客户的口头兴趣和真正落到预算、签字上的动作之间存在断点，不能按“他挺有意向”来排单。',
  };
  return tail[scenario] ?? tail.business;
}

export function diagnose(chart: QimenChart, anchors: AnchorSpec[], scenario: ScenarioKey = 'business'): Contradiction {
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
      `说明这条路径在结构上是通的；但这一格的问题不小：` +
      `${defectsTxt === '无明显缺陷' ? '能量偏低' : `带 ${defectsTxt}`}。` +
      supplyPhrase(scenario);
  } else if (worstGap < -0.35) {
    kind = 'support';
    title = `${worst.anchor.semantic}虽处「${REL_TEXT[worst.rel]}」，但节点本身强健（能量 ${wp.score}），是真正承接点`;
    detail =
      `${worst.anchor.semantic}落${wp.name}，底子扎实，` +
      `对主体宫的关系是「${REL_TEXT[worst.rel]}」。表面上不占关系优势，实际是本局最硬的承重墙。` +
      `结论：本局的抓手在这个节点上，而不是在看起来“生我”的那条通道上。`;
  } else {
    kind = 'mixed';
    title = `结构基本自洽：主体宫 ${sp.score}，各锚点无明显背离`;
    detail =
      `主体落${sp.name}，各用神锚点与主体的生克关系与自身底子大体匹配：` +
      list.map((it) => `${it.anchor.semantic}「${REL_TEXT[it.rel]}」`).join('；') +
      `。结论：没有结构性短路，判断主要取决于主体自身的健康度和时间窗口。`;
  }

  const generic = { title, detail };
  const pattern = detectPattern(chart, anchors);
  if (pattern) {
    return {
      title: `范式${pattern.id}｜${pattern.name}`,
      detail: pattern.detail,
      evidence: pattern.evidence,
      kind: 'conflict',
      list,
      pattern,
      generic,
    };
  }
  return { title, detail, kind, list, generic };
}

/* ------------------------------------------------------------------ */
/* 场景化策略措辞：同一类毛病，不同场景该说的话不一样                    */
/* ------------------------------------------------------------------ */

interface ScenarioCopy {
  kongWang: (names: string) => StrategyItem;
  menPo: () => StrategyItem;
  jiXing: () => StrategyItem;
  ruMu: () => StrategyItem;
  fuYin: () => StrategyItem;
  fanYin: () => StrategyItem;
  acceptance: () => StrategyItem;
  clean: () => StrategyItem;
}

/* 通关算子的“用法举例”也按场景换：寻物不该出现律师函与审计 */
const MEDIATOR_EXAMPLES: Partial<Record<ScenarioKey, string>> = {
  career: '找一个不直接相关的中间人（跨部门同事、HR、更高一层的 leader）替你把话递上去',
  contract: '通过律师、公证或居间方走形式，别自己硬顶',
  lost: '换个视角或换个人来接手找（前台、服务台、同事、店家），或改走另一条回溯路径',
  coop: '引入有裁决权或有资源的第三方（平台方、共同投资人、行业熟人）做接口',
  sales: '通过内部支持（售前、技术顾问、高层背书）或客户方内部的推进者替你说话',
};

export const SCENARIO_COPY: Record<ScenarioKey, ScenarioCopy> = {
  business: {
    kongWang: (names) => ({
      title: `补缺口：把「${names}」从口头变成可核验凭证`,
      detail:
        '空亡 = 账面有、落地无。要求对方提供对账单、银行流水、验收单、第三方审计或保证金；把付款/交付拆成里程碑，每个里程碑对应一份可验证文件。核验日以应期窗口为准，不用“再等等看”。',
      tag: '尽调',
    }),
    menPo: () => ({
      title: '降载：门迫是“强度 × 承载力”失配，不是态度问题',
      detail:
        '过载通道继续加码只会加速反噬。压缩规模（金额、账期、人力）、拉长周期、把一次性承诺改成阶段性承诺；同时给这条通道设置硬上限（止损线），触发即停，不做情感加码。',
      tag: '止损',
    }),
    jiXing: () => ({
      title: '拆内耗：击刑指出内部摩擦 / 结构性断裂点',
      detail:
        '把责任边界、分成比例、验收口径写成书面条款；单一依赖（单一客户、单一供应商、单一关键人）要做备份或替换测试；必要时引入第三方（律师、监理、平台方）做仲裁接口，避免用“关系”替代机制。',
      tag: '结构',
    }),
    ruMu: () => ({
      title: '解锁定：入墓 = 资产 / 权限 / 结论被冻结',
      detail:
        '先确认被锁的是什么：押金、保证金、审批权、账号权限还是应收款。解押、置换担保、缩短账期、拆分审批链；在解锁动作完成前，不追加新的投入或承诺。',
      tag: '止损',
    }),
    fuYin: () => ({
      title: '伏吟：不做结构性变更，用时间换空间',
      detail:
        '星门回原位的局，任何“主动出击”都会被弹回。当前最优动作是维持现状、守住既有现金、把决策推迟到应期窗口；如果必须动作，只做可撤销的小额动作。',
      tag: '节奏',
    }),
    fanYin: () => ({
      title: '反吟：避免一次性重注，用可逆试探换信息',
      detail:
        '反吟局的结论会来回翻转。把大额承诺拆成 2–3 个可撤销的小额节点，每个节点结束后重新评估；设置 3 周内的复盘点，别用“已经决定了”绑架自己。',
      tag: '节奏',
    }),
    acceptance: () => ({
      title: '把验收标准写成可量化条款',
      detail:
        '结果算子落空 / 入墓时，“应该会好”是无效论据。定义清楚：金额、数量、验收人、验收日期、违约后果。缺一项，这条预测就不具备可证伪性。',
      tag: '信息',
    }),
    clean: () => ({
      title: '结构无硬伤：按计划推进并锁定窗口',
      detail: '四个用神节点无空、无迫、无刑、无墓，且门控未触发死锁 / 震荡。按既定节奏执行，在应期窗口前完成关键动作，并在截止日当天结案复盘。',
      tag: '节奏',
    }),
  },
  career: {
    kongWang: (names) => ({
      title: `补凭据：把「${names}」的承诺落到纸面`,
      detail:
        '职场里的空亡 = 口头答应、名额没批、文件没下。把汇报材料、KPI 口径、上级许诺都换成邮件/会议纪要确认；晋升要靠能拿得出来的业绩证据，不能靠“领导说会考虑”。',
      tag: '信息',
    }),
    menPo: () => ({
      title: '降调：别用加班时长硬顶',
      detail:
        '门迫 = 劲使太满、方向别扭。这时候加量只会显得难带。把产出收敛到一两件能被拍板人看见的事，其他先做减法；不在流程里跟人较劲。',
      tag: '止损',
    }),
    jiXing: () => ({
      title: '拆内耗：别在一条线里死磕',
      detail:
        '击刑 = 内部关系摩擦。先分清楚谁是决策人、谁在拖、矛盾是流程问题还是人的问题；能书面说清就别靠饭局；必要时找 HR 或更高一层当仲裁接口。',
      tag: '结构',
    }),
    ruMu: () => ({
      title: '解锁定：卡住的是权限还是名额',
      detail:
        '入墓 = 权限 / 编制 / 预算被冻结。弄清楚卡在哪一环（编制、预算、审批），直接找那条线的 owner 要一个明确答复；解锁前别再额外加码承诺。',
      tag: '止损',
    }),
    fuYin: () => ({
      title: '伏吟：这轮别换赛道，先把现有的事做扎实',
      detail:
        '组织里位置一动就反弹的时期（编制冻了、领导在观望）。不主动提转岗、不越级汇报；把手上的事做到可看见，把下一次沟通留到应期窗口。真要动，只做可撤回的小动作（试听、内部转岗面试）。',
      tag: '节奏',
    }),
    fanYin: () => ({
      title: '反吟：评估口径会来回变，别把话说死',
      detail:
        '这阵子风向容易翻烧饼（政策、上级、KPI 都可能改）。别在会上把话说绝；承诺分步给，每次沟通后留一份纪要，方便风向变了还能兜回来。',
      tag: '节奏',
    }),
    acceptance: () => ({
      title: '把晋升 / 考核的验收标准问到明确',
      detail:
        '结果没落地之前，“应该有戏”是无效论据。把标准问清楚：具体指标、谁来评、什么时候出结果、不达标会怎样；落成邮件或会议纪要，缺哪条就补哪条。',
      tag: '信息',
    }),
    clean: () => ({
      title: '结构无硬伤：按原计划推进，评审前把纸面证据补齐',
      detail: '没有空、迫、刑、墓这类硬伤，也没踩到死锁。按现在的节奏做就行；到窗口期前后主动汇报一次，评审前把业绩、指标口径、上级认可都落成可查的记录。',
      tag: '节奏',
    }),
  },
  contract: {
    kongWang: (names) => ({
      title: `补条款：把「${names}」写进书面`,
      detail:
        '合同里的空亡 = 说过了但没落纸。口头承诺、微信里的话，争议时都不作数。补补充协议、写清验收标准与违约后果，把付款节点绑在可验证的交付件上。',
      tag: '尽调',
    }),
    menPo: () => ({
      title: '降对抗：别把谈判推成硬碰硬',
      detail:
        '门迫 = 力度压过了对方的承载力。对方已经在顶，再加压只会把履约变成对抗。把一次性大条件拆成阶段性条件，给对方留台阶。',
      tag: '止损',
    }),
    jiXing: () => ({
      title: '拆条款内耗：谁签、谁验、谁付',
      detail:
        '击刑 = 条文之间互相打架。责任、验收、违约三处口径要统一；有矛盾条款先改掉，别等出事再解释。',
      tag: '结构',
    }),
    ruMu: () => ({
      title: '解冻结：别让程序卡死实体权利',
      detail:
        '入墓 = 审批链 / 担保 / 账户被锁。先解押或换担保方式，避开“等内部流程”的无期限等待；解锁前不追加付款。',
      tag: '止损',
    }),
    fuYin: () => ({
      title: '伏吟：别急着改条款结构，先冻结现状',
      detail:
        '对方现在动不了、或内部流程卡着的阶段。别抢先发起谈判或单方变更；先把履行现状固定下来（函件、往来记录、时间戳），等应期窗口再谈修改。',
      tag: '节奏',
    }),
    fanYin: () => ({
      title: '反吟：对方立场会反复，每一步都留退路',
      detail:
        '对方可能今天同意明天否认。所有让步都要写成书面、附条件；谈判节奏不要一口气给完，留出可以收回的余地。',
      tag: '节奏',
    }),
    acceptance: () => ({
      title: '把“履行完了没有”写成可查的标准',
      detail:
        '结果条款没落地时，“履行得差不多了”不算数。写清交付物、验收人、验收日期、逾期后果；每完成一段签一次确认单。',
      tag: '信息',
    }),
    clean: () => ({
      title: '结构无硬伤：按时间表履行，每个节点留书面确认',
      detail: '条款与履行都没触礁，按原节奏走；每完成一段签一次确认单，别省验收件，免得后面靠口头回忆。',
      tag: '节奏',
    }),
  },
  lost: {
    kongWang: (names) => ({
      title: `补回忆：把「${names}」的线索补齐`,
      detail:
        '空亡 = 线索对不上号。别凭印象找：把时间线写出来（最后一次见到是什么时候、穿的什么、走过哪条路），翻当时的付款记录和照片反推位置；找当天见过你的人问一句。',
      tag: '信息',
    }),
    menPo: () => ({
      title: '换找法：方向不对，再用劲也白搭',
      detail:
        '门迫 = 力气用错方向。反复翻同一个地方只会越来越焦躁。换成倒序回溯（最后动过的地方往前推），或者换人换视角再看一遍。',
      tag: '止损',
    }),
    jiXing: () => ({
      title: '别赌气：越急越找不到',
      detail:
        '击刑 = 自己跟自己较劲。先停下反复翻找同一处，把“肯定在车里”这类执念放掉；公共场合先问前台、服务台、失物招领。',
      tag: '结构',
    }),
    ruMu: () => ({
      title: '翻暗处：被压住的地方先查',
      detail:
        '入墓 = 被东西盖住、塞进角落。重点查地缝、箱底、包夹层、座椅下方、充电口附近这类平时不会扫一眼的地方。',
      tag: '止损',
    }),
    fuYin: () => ({
      title: '伏吟：别乱动，坐下来把时间线捋一遍',
      detail:
        '这种事上越折腾越乱（东西自己不会移动，是你反复翻找把现场翻乱了）。先别新增翻找范围，把最后一次见它的时间、动作、路线按顺序写下来；等应期那几天再回头，往往一眼看到。',
      tag: '节奏',
    }),
    fanYin: () => ({
      title: '反吟：记忆和判断会反复，别只信一个印象',
      detail:
        '“我记得明明放这儿了”这种判断容易来回摇摆。把每次想起来的说法写下时间，给它们打上可信度；别把全部希望压在一条记忆上，两条线索同时找。',
      tag: '节奏',
    }),
    acceptance: () => ({
      title: '把“找到了”先定义清楚，才知道该查什么',
      detail:
        '结果没落地前，“应该还在家里”是无效判断。先把范围说死：哪几间房、哪几件衣服、哪几个包、哪些时间点之后没动过；列完齐活，就按清单逐项销号，避免反复猜。',
      tag: '信息',
    }),
    clean: () => ({
      title: '结构无硬伤：按原来的找法继续，别中途改主意',
      detail: '这一局没有明显短板。把搜索范围固定下来，按原路线走完一遍；别一会儿翻车里一会儿翻柜子，注意力散了更找不到。',
      tag: '节奏',
    }),
  },
  coop: {
    kongWang: (names) => ({
      title: `补条款：把「${names}」的分成与义务写实`,
      detail:
        '合作关系里的空亡 = 意向热、条款空。出资、分工、分成、退出这四项，没写进协议的一律当作没有；先出备忘录再谈细则。',
      tag: '尽调',
    }),
    menPo: () => ({
      title: '降对抗：别拿强势条款压人',
      detail:
        '门迫 = 条件开过头，对方接不住。强压式条款就算签了也难履约，把独占、排他这类硬条件改成阶段性兑现。',
      tag: '止损',
    }),
    jiXing: () => ({
      title: '拆内耗：先把谁说了算定清楚',
      detail:
        '击刑 = 决策口径打架。谁签字、谁定优先级、起分歧怎么断，先写清楚再谈钱；可以引入一个有裁决权的中间人。',
      tag: '结构',
    }),
    ruMu: () => ({
      title: '解锁定：先把决策卡点捅开',
      detail:
        '入墓 = 关键人或决策被压住（内部审批没过、资源没到位）。给对接人准备好能往上递的说明材料，别只跟你面前那个人谈。',
      tag: '止损',
    }),
    fuYin: () => ({
      title: '伏吟：先不动结构，把现状维持住',
      detail:
        '对方决策层被卡着、或内部意见不一的阶段。不要硬推签约或调整分成比例；维持现有合作节奏，把瓶颈记录成证据，等应期窗口再谈。',
      tag: '节奏',
    }),
    fanYin: () => ({
      title: '反吟：对方态度会来回，条款别一次给死',
      detail:
        '反吟局里同一件事会被反复推翻。把合作条件拆成阶段，每阶段设一个复盘点；不要一次让出全部筹码。',
      tag: '节奏',
    }),
    acceptance: () => ({
      title: '把分工与分成写成可验收的条款',
      detail:
        '结果没落地前，“说好一起干”是无效论据。写明各自投入、分成比例、结算周期、退出情形；每一条都要有能对照的凭证。',
      tag: '信息',
    }),
    clean: () => ({
      title: '结构无硬伤：按原节奏推进，沟通留痕',
      detail: '合作结构没有明显毛病。维持既有节奏，每次沟通留一份纪要；实质让步等到应期窗口再谈，现在不必先让。',
      tag: '节奏',
    }),
  },
  sales: {
    kongWang: (names) => ({
      title: `补证据：把「${names}」变成对方拿得走的凭据`,
      detail:
        '销售里的空亡 = 客户嘴上说有兴趣，预算其实没批。别只留一句“后续联系”，递出去一份能带走的材料（报价单、同类案例、试用账号、排期表），并要到明确的下一步时间点。',
      tag: '信息',
    }),
    menPo: () => ({
      title: '降攻势：跟太急会把单子压黄',
      detail:
        '门迫 = 推进力度超过对方的承受。连环电话、频繁催促会把客户推到防御姿态；把节奏调成对方能接的频率，先接住他的顾虑再谈成交。',
      tag: '止损',
    }),
    jiXing: () => ({
      title: '拆内耗：先确认谁真的能拍板',
      detail:
        '击刑 = 内部口径打架，或有人暗中拆台。弄清楚谁是最终签批人、谁总在说“再看看”；同一份方案不要出现两种报价。',
      tag: '结构',
    }),
    ruMu: () => ({
      title: '解锁定：卡住的是预算还是流程',
      detail:
        '入墓 = 单子被冻结（预算年度、采购流程、上一级审批）。找到卡点上的负责人，递一份能继续往上走的书面申请，别只在原对接人那里催。',
      tag: '止损',
    }),
    fuYin: () => ({
      title: '伏吟：这阵子别硬推，先把手上的线索焐热',
      detail:
        '客户内部没动静、预算没批的阶段。别频繁催单、别再铺新线索；把已有的客户资料补齐（决策链、痛点、报价口径），等应期窗口再启动推进。',
      tag: '节奏',
    }),
    fanYin: () => ({
      title: '反吟：客户的答复会反复，别把资源一次押上',
      detail:
        '同一单可能今天说成、明天喊停。把方案拆成可撤回的节点（先小范围试点、先签框架），不要一次押上全部折扣和人力。',
      tag: '节奏',
    }),
    acceptance: () => ({
      title: '把客户的“下一步”写成明确条件',
      detail:
        '结果没落地前，“他们挺有意向”是无效判断。把下一步落实到：什么时间、谁签字、签什么、金额多少；没有这一步的商机不算商机。',
      tag: '信息',
    }),
    clean: () => ({
      title: '结构无硬伤：按原计划推进，主动提“下一步”',
      detail: '没有明显短板。先把客户的决策链补齐（谁签字、预算在哪），到窗口期主动约一次“下一步”的确认，别只等对方回消息。',
      tag: '节奏',
    }),
  },
};

export function buildStrategies(
  chart: QimenChart,
  anchors: AnchorSpec[],
  contradiction: Contradiction,
  mediators: Mediator[] = [],
  scenario: ScenarioKey = 'business',
): StrategyItem[] {
  const out: StrategyItem[] = [];
  const cp = SCENARIO_COPY[scenario] ?? SCENARIO_COPY.business;
  const allDefects = anchors.flatMap((a) => a.defects.map((d) => ({ ...d, anchor: a })));
  const has = (k: Defect['kind']) => allDefects.some((d) => d.kind === k);
  const f = chart.flags;

  if (has('空亡')) {
    const names = Array.from(new Set(allDefects.filter((d) => d.kind === '空亡').map((d) => d.anchor.semantic))).join('、');
    out.push(cp.kongWang(names));
  }
  if (has('门迫')) out.push(cp.menPo());
  if (has('击刑')) out.push(cp.jiXing());
  if (has('入墓')) out.push(cp.ruMu());
  for (const m of mediators) {
    out.push({
      title: `通关算子：引入「${m.element}」属性中介（${m.role}）`,
      detail: `${m.text} 用法：不要由你本人直接去硬压 / 硬顶，把这一环交给具备「${m.element}」属性的第三方或机制去承接——${MEDIATOR_EXAMPLES[scenario] ?? m.examples}。`,
      tag: '通关',
    });
  }
  if (f.fuYin || f.xingFuYin || f.menFuYin) out.push(cp.fuYin());
  if (f.fanYin || f.xingFanYin || f.menFanYin) out.push(cp.fanYin());
  if (f.shiGanKongWang || f.shiGanRuMu) out.push(cp.acceptance());
  if (!out.length) out.push(cp.clean());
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

const TIMING_ACTION: Record<ScenarioKey, { kong: string; mu: string; tp: string; moving: string }> = {
  business: { kong: '此日适合催款摊牌、要一个书面答复', mu: '此日适合解押、走审批、把卡住的那一环捅开', tp: '此日适合收口、验收、把结论要回来', moving: '此日适合出门、交接、当面谈，别隔着屏幕拖' },
  career: { kong: '此日适合把口头承诺要成邮件 / 纪要', mu: '此日适合找那条线的 owner 要一个明确答复', tp: '此日适合提交材料、等结果', moving: '此日适合约一次正式沟通、当面汇报' },
  contract: { kong: '此日适合补条款、把口头补成书面', mu: '此日适合解押 / 换担保 / 推审批链', tp: '此日适合要对方给验收或付款', moving: '此日适合面签、交换文本、走交割' },
  lost: { kong: '此日信息会露头，适合翻旧线索、问人', mu: '此日适合翻死角、把被压住的地方掀开', tp: '此日适合回头再查一遍，容易一眼看到', moving: '此日适合出门沿线找回、问司机或店家' },
  coop: { kong: '此日适合把分成、退出条款谈死', mu: '此日适合找对方决策层、把卡点捅开', tp: '此日适合定稿、签字', moving: '此日适合面谈、约饭局或正式会议' },
  sales: { kong: '此日适合递材料、要一个明确的下一步', mu: '此日适合推审批、找真正的拍板人谈', tp: '此日适合催一次签单 / 确认预算', moving: '此日适合上门拜访、当面演示' },
};

export function buildTiming(chart: QimenChart, anchors: AnchorSpec[], scenario: ScenarioKey = 'business'): TimingWindow[] {
  const TA = TIMING_ACTION[scenario] ?? TIMING_ACTION.business;
  const wins: TimingWindow[] = [];
  const seen = new Set<string>();
  const push = (w: TimingWindow) => {
    if (seen.has(w.label)) return;
    seen.add(w.label);
    wins.push(w);
  };

  // V2：应期只钉“这一局真正带空 / 墓的用神锚点”，不无差别扫全盘旬空
  const core = anchors.filter((a) => a.defects.some((d) => d.kind === '空亡' || d.kind === '入墓'));

  for (const a of core) {
    if (a.defects.some((d) => d.kind === '空亡')) {
      // V2.1 修复：不再写死旬空的第一位。一旬两空分落两宫（如甲辰旬空寅卯：寅在艮八、卯在震三），
      // 必须先求出“该用神所在宫的宫支 ∩ 旬空”的那一问，再取它的六冲地支去定日。
      const palaceZhi = chart.palaces[a.gong].zhi;
      const hitKong = palaceZhi.filter((z) => chart.xunKong.zhi.includes(z));
      const kz = hitKong[0] ?? chart.xunKong.zhi[0];
      const chong = ZHI_CHONG[kz];
      push({
        label: `冲空 · ${chong}日`,
        zhi: chong,
        dates: nextDatesWithZhi(chart, [chong]),
        reason:
          `「${a.semantic}」落${chart.palaces[a.gong].name}，该宫宫支 ${palaceZhi.join('/')} 与旬空 ${chart.xunKong.zhi.join('/')} 交于「${kz}」。` +
          `${chong} 日冲空：${kz} 被冲开，这一头的缺口会掀出来；${kz} 日填实：空处被填上，事情才落地。` +
          `冲空看波动，填实看兑现——要结果就盯 ${kz} 日，要撬动就等 ${chong} 日。`,
        action: TA.kong,
        core: true,
      });
    }
    if (a.defects.some((d) => d.kind === '入墓')) {
      const ku = MU_ZHI_BY_GONG[a.gong];
      if (ku) {
        const chong = ZHI_CHONG[ku];
        push({
          label: `冲墓 · ${chong}日`,
          zhi: chong,
          dates: nextDatesWithZhi(chart, [chong]),
          reason: `「${a.semantic}」落${chart.palaces[a.gong].name}入${ku}墓，${chong} 日冲库——被锁住的那一环能拧开`,
          action: TA.mu,
          core: true,
        });
      }
    }
  }

  if (!wins.length) {
    const tp = chart.palaces[tianGanPalace(chart, chart.pillars.time.gan)];
    const z = tp.zhi[0] ?? chart.maXing.zhi;
    push({
      label: `时干宫值日 · ${z}日`,
      zhi: z,
      dates: nextDatesWithZhi(chart, [z]),
      reason: `核心锚点既无空也无墓，应期改看时干宫${tp.name}的值日——这一日事情最容易水落石出`,
      action: TA.tp,
      core: true,
    });
  }

  push({
    label: `马星动 · ${chart.maXing.zhi}日`,
    zhi: chart.maXing.zhi,
    dates: nextDatesWithZhi(chart, [chart.maXing.zhi]),
    reason: chart.maXing.basis,
    action: TA.moving,
  });

  // 只留最核心的 1~2 条
  return wins.slice(0, 2);
}

/* ------------------------------------------------------------------ */
/* ⑤ 预测方向 + 置信度                                                 */
/* ------------------------------------------------------------------ */

/* ---------------- V2：跨宫生克矢量 / 木桶熔断 / 三态战术门 ---------------- */

const GEN5: Record<WuXing, WuXing> = { 木: '火', 火: '土', 土: '金', 金: '水', 水: '木' };
const OVR5: Record<WuXing, WuXing> = { 木: '土', 土: '水', 水: '火', 火: '金', 金: '木' };

/** 方向概率：p = 0.5 + 0.004·(S + 12)（V2.2 精确边界标定）
 *  反解阈值：GO 需 p > 0.62 ⇔ S > +18；NO-GO 需 p < 0.38 ⇔ S < −42。
 *  于是 S ∈ [−42, +18] 一律落 CONDITIONAL HOLD —— 常规摩擦盘全进“破局指导区”，
 *  只有结构分真正超过 +18 的硬盘才放行 GO，平庸盘（S ≈ 3）绝无可能混进 GO。 */
const SCORE_SLOPE = 0.004;
const SCORE_PIVOT = 12;

/** 跨宫生克矢量：客（时干宫 / 目标）对主（日干宫 / 我） */
function vectorOf(guest: WuXing, host: WuXing): { v: number; note: string } {
  if (guest === host) return { v: 8, note: '主客比和：同频同速，推进不费劲，也不加速' };
  if (GEN5[guest] === host) return { v: 18, note: '客生主：外部资源往你这边送，借得上力' };
  if (GEN5[host] === guest) return { v: -12, note: '主生客：你在单向供给对方，越推越耗' };
  if (OVR5[guest] === host) return { v: -22, note: '客克主：客观压制，用力越大被压回来越狠' };
  return { v: -5, note: '主克客：你压得住，但每一分推进都要付攻坚成本' };
}

/** 各场景的“核心锚点”：木桶熔断优先看这些指定死穴 */
const CORE_ANCHOR_IDS: Record<ScenarioKey, string[]> = {
  business: ['capital'],
  career: ['post'],
  contract: ['doc', 'other'],
  lost: ['item'],
  coop: ['deal'],
  sales: ['deal'],
};

export function predict(
  chart: QimenChart,
  anchors: AnchorSpec[],
  scenario: ScenarioKey = 'business',
  pattern?: { id: string; name: string } | null,
): Inference['prediction'] {
  const rationale: string[] = [];
  const f = chart.flags;

  // ① 加权结构分（底数）
  const weighted = anchors.reduce((s, a) => s + a.weight * a.score, 0);
  let S = weighted;
  rationale.push(
    `加权结构分 S = Σ(wᵢ·scoreᵢ) = ${anchors.map((a) => `${a.weight.toFixed(2)}×${a.score}`).join(' + ')} = ${weighted.toFixed(1)}`,
  );

  // ② 跨宫生克矢量（客＝时干宫，主＝日干宫）
  const dayPalace = chart.palaces[tianGanPalace(chart, chart.pillars.day.gan)];
  const timePalace = chart.palaces[tianGanPalace(chart, chart.pillars.time.gan)];
  const vec = vectorOf(timePalace.wuxing, dayPalace.wuxing);
  S += vec.v;
  rationale.push(
    `跨宫生克矢量（时干宫${timePalace.name}·${timePalace.wuxing} 对 日干宫${dayPalace.name}·${dayPalace.wuxing}）：${vec.v >= 0 ? '+' : ''}${vec.v} → S = ${S.toFixed(1)}（${vec.note}）`,
  );

  // ③ 木桶短板熔断：核心锚点见底，或任一锚点同时带两项以上四害（真死穴）→ 直接扣分，不许被平均。
  //    非核心锚点“只是分低”不熔断——否则随机时辰里半数以上都会中招，熔断就失去稀缺性与指向性。
  const coreIds = CORE_ANCHOR_IDS[scenario] ?? [];
  const byScore = [...anchors].sort((a, b) => a.score - b.score);
  const coreHit = anchors.find((a) => coreIds.includes(a.id) && (a.score <= -35 || a.defects.length >= 2));
  const flawHit = byScore.find((a) => a.defects.length >= 2);
  let shortBoard: Inference['prediction']['shortBoard'] = null;
  if (coreHit || flawHit) {
    const hit = (coreHit ?? flawHit)!;
    const penalty = coreHit ? 35 : 25;
    S -= penalty;
    shortBoard = {
      penalty,
      anchor: hit.semantic,
      reason: `${hit.semantic}${coreHit ? '（核心锚点）' : ''}${
        hit.defects.length >= 2 ? `同时带 ${hit.defects.map((d) => d.kind).join(' + ')}` : ' 这一格能量见底'
      }`,
    };
    rationale.push(`木桶熔断：${shortBoard.reason} → S − ${penalty} → ${S.toFixed(1)}（否决均值稀释）`);
  }

  // ④ 方向概率：以随机时辰的中位结构分为枢轴做再中心化（平庸盘 = 五五开）
  let p = 0.5 + SCORE_SLOPE * (S + SCORE_PIVOT);
  rationale.push(
    `方向概率 p = 0.5 + ${SCORE_SLOPE}×(S + ${SCORE_PIVOT}) = 0.5 + ${SCORE_SLOPE}×(${S.toFixed(1)} + ${SCORE_PIVOT}) = ${p.toFixed(3)}` +
      `（斜率 0.004 / 枢轴 S₁ = ${SCORE_PIVOT}：反解阈值 = S > +18 才放行 GO、S < −42 才判 NO-GO，中间全是 HOLD 破局区）`,
  );

  // ⑤ 伏吟按场景分流：寻物 = 零位移（高概率找回）；进攻型 = 短期推不动（低概率 + 高确定性）
  const isLost = scenario === 'lost';
  const sameGong = tianGanPalace(chart, chart.pillars.day.gan) === tianGanPalace(chart, chart.pillars.time.gan);
  let gateNote = '';
  if (f.fuYin) {
    if (isLost) {
      p = Math.max(p, 0.8);
      gateNote = '全局伏吟：星门原位 = 东西没动（零位移），高确定性地指向「还在原处」';
    } else {
      p = Math.min(p, 0.3);
      gateNote = '全局伏吟：盘面锁死，短期推不动，高确定性判定「此局不宜发动」';
    }
    rationale.push(`伏吟·${isLost ? '寻物' : '进攻'}分流：${isLost ? 'p → max(p, 0.80)' : 'p → min(p, 0.30)'} → ${p.toFixed(3)}`);
  }
  if (isLost && sameGong) {
    p = Math.max(p, 0.8);
    rationale.push('寻物·日时同宫：人和东西在同一宫位 = 没换地方 → p → max(p, 0.80)');
  }
  if (f.fanYin) {
    p = 0.5 + (p - 0.5) * 0.75;
    rationale.push(`反吟修正：p = 0.5 + (p−0.5)×0.75 → ${p.toFixed(3)}（局面来回翻，可信区间收窄）`);
  }
  if (f.shiGanKongWang) {
    p -= 0.06;
    rationale.push(`时干空亡：p − 0.06 → ${p.toFixed(3)}（结果没落地）`);
  }
  if (f.shiGanRuMu) {
    p -= 0.05;
    rationale.push(`时干入墓：p − 0.05 → ${p.toFixed(3)}（结果被锁住）`);
  }

  // ⑥ 范式强制对齐：命中 A/B/C 一律锁死负面（寻物 + 伏吟 属零位移语义，不参与翻转）
  if (pattern && !(isLost && f.fuYin)) {
    const before = p;
    p = Math.min(p, 0.32);
    rationale.push(`范式${pattern.id}「${pattern.name}」强制对齐：p ≤ 0.32 → ${before.toFixed(3)} → ${Math.min(before, 0.32).toFixed(3)}`);
  }

  p = Math.max(0.05, Math.min(0.95, p));

  // ⑦ 置信度 = 信号清晰度（与概率 p 解耦）
  let clarity = 52 + Math.min(34, Math.abs(S) * 0.16);
  if (f.fuYin) clarity = Math.max(clarity, 78);
  if (pattern) clarity = Math.max(clarity, 82);
  if (shortBoard) clarity += 8;
  if (f.fanYin) clarity -= 12;
  if (f.shiGanKongWang || f.shiGanRuMu) clarity -= 6;
  const confidence = Math.round(Math.max(50, Math.min(92, clarity)));
  rationale.push(`置信度（信号清晰度）：由 |S|、门控强度、短板明确度综合 → ${confidence}%`);

  const verdict: 'yes' | 'no' = p >= 0.5 ? 'yes' : 'no';
  const state: Inference['prediction']['state'] = p > 0.62 ? 'go' : p < 0.38 ? 'nogo' : 'hold';

  return {
    verdict,
    probability: Number(p.toFixed(3)),
    confidence,
    weightedScore: Number(weighted.toFixed(1)),
    rationale,
    vector: vec.v,
    vectorNote: vec.note,
    shortBoard,
    patternLocked: pattern ? pattern.id : null,
    state,
    gateNote,
  };
}

/* ---------------- V2：寻物专属三维物理寻址雷达 ---------------- */

const GAN_HINT: Record<string, string> = {
  甲: '木架 / 衣柜顶层', 乙: '书本、毛巾这类绵软物里', 丙: '明亮处（窗台、灯下）',
  丁: '插头、充电口附近', 戊: '厚重箱子底下', 己: '衣兜 / 垃圾桶边', 庚: '金属夹缝',
  辛: '首饰盒、钥匙串旁', 壬: '有水的容器旁', 癸: '鞋柜、下水口附近',
};

export function buildLostRadar(chart: QimenChart): NonNullable<Inference['radar']> {
  const tg = tianGanPalace(chart, chart.pillars.time.gan);
  const dg = tianGanPalace(chart, chart.pillars.day.gan);
  const p = chart.palaces[tg];
  const f = chart.flags;
  const sameGong = tg === dg;
  const zero = f.fuYin || sameGong;
  const moving = !zero && (f.fanYin || f.shiGanKongWang || chart.maXing.gong === tg);

  const displacementText = zero
    ? `零位移：${f.fuYin ? '全局伏吟、星门归位' : '日时同宫'}——东西根本没换地方。别往外找，就把常驻范围（家 / 工位 / 每天背的那个包）从头翻一遍。`
    : moving
      ? `在移动途中遗落：${f.fanYin ? '反吟' : f.shiGanKongWang ? '时干乘空' : '马星临时干宫'}——大概率是在路上、车上、换衣服那一刻掉的，别只守着一个地方翻。`
      : '半静止：范围没跑远，但有几处平时不翻的死角没查过。';

  const highSet = ['九天', '天冲', '景门', '天英', '开门'];
  const lowSet = ['九地', '死门', '杜门', '太阴', '玄武', '天蓬'];
  const high = highSet.includes(p.star) || highSet.includes(p.door) || highSet.includes(p.shen);
  const low = lowSet.includes(p.star) || lowSet.includes(p.door) || lowSet.includes(p.shen);
  const heightBand: 'high' | 'mid' | 'low' = high && !low ? 'high' : low ? 'low' : 'mid';
  const heightText =
    heightBand === 'high'
      ? '高处：台面上、柜顶、书架上层——视线扫得到、但不是随手放的位置'
      : heightBand === 'low'
        ? '贴地：离地 50cm 以内、抽屉暗格、被东西盖住的阴影里'
        : '中位：桌面、椅面、随手一搁的那种高度，看得见但容易略过';

  const byWx: Record<WuXing, string> = {
    木: '衣物口袋、布袋 / 纸袋夹层、书刊纸张堆里',
    火: '插座、充电线、电器旁或灯下',
    土: '杂物纸箱下、家具底部、地面缝隙',
    金: '金属箱柜、钥匙抽屉、电子产品旁',
    水: '洗手间、水槽边、杯瓶或饮水机旁',
  };

  return {
    displacement: zero ? 'zero' : 'moving',
    displacementText,
    direction: `${p.direction}（时干落${p.name}）`,
    heightBand,
    heightText,
    container: `${byWx[p.wuxing]}；再看这一层的盘干提示：${GAN_HINT[p.tianPanGan] ?? '随手放的地方'}。`,
    shen: p.shen,
    gongName: p.name,
    note: `时干落${p.name}（${p.gua}，属${p.wuxing}），八神${p.shen}${p.shen === '玄武' ? '——玄武 = 被遮挡、视线外、可能被人挪过' : p.shen === '太阴' ? '——太阴 = 暗处、被东西压着' : ''}。`,
  };
}

/* ------------------------------------------------------------------ */
/* 通俗解说：一句话结论 + 口语化推论链                                    */
/* ------------------------------------------------------------------ */

export function buildNarrative(
  chart: QimenChart,
  scenario: ScenarioKey,
  anchors: Inference['anchors'],
  gatesSummary: Inference['gatesSummary'],
  contradiction: { title: string; detail: string },
  mediators: Inference['mediators'],
  strategies: Inference['strategies'],
  timing: Inference['timing'],
  prediction: Inference['prediction'],
  shortCircuit: boolean,
): Inference['narrative'] {
  const sorted = [...anchors].sort((a, b) => b.score - a.score);
  const best = sorted[0];
  const worst = sorted[sorted.length - 1];
  const pct = Math.round(prediction.probability * 100);
  const yes = prediction.verdict === 'yes';

  const isLostN = scenario === 'lost';
  const verdictWord =
    prediction.state === 'hold'
      ? '拉锯挂起 · 需前置破局'
      : prediction.state === 'go'
        ? isLostN
          ? '东西没走远，按下面的位置去找'
          : '这一局站在你这边，可以动手'
        : isLostN
          ? '不乐观，东西多半已不在原处'
          : '这一局不成，别硬推';

  const shape = (a: Inference['anchors'][number]) =>
    a.score >= 30 ? '很顺' : a.score >= 10 ? '算顺' : a.score > -10 ? '不功不过' : a.score > -30 ? '有点吃瘪' : '很糟';
  const why = (a: Inference['anchors'][number]) =>
    a.defects.length ? a.defects.map((d) => d.semantic).join('、') : '本身没毛病';

  const worstLine = worst.defects.length
    ? `真正拦路的是「${worst.semantic}」——${why(worst)}`
    : `拖后腿的是「${worst.semantic}」——本身没毛病，只是给不上力`;
  const oneLine =
    `一句话：${verdictWord}。${worstLine}；还能指望的是「${best.semantic}」——${why(best)}。` +
    (shortCircuit ? '而且这一局总体被锁着，硬来没用。' : '');

  const boardNote = chart.flags.fuYin
    ? '星和门都留在原来的位置，这种局叫「伏吟」——像车挂了空挡还在踩油门：动静不小，车不走。这时候硬推，反弹回来的是自己。'
    : chart.flags.fanYin
      ? '星门反吟，局面会翻烧饼：今天觉得行、明天又推翻。别一次性下重注。'
      : '没有伏吟也没有反吟，盘面是活的，下面的判断可以当真。';

  const first = strategies[0];
  const t0 = timing[0];

  const chain: { label: string; text: string }[] = [
    {
      label: '① 先看这盘的气场',
      text: `${boardNote} 眼下是${chart.monthLing.zhi}月，${chart.monthLing.wuxing}当令——属${chart.monthLing.wuxing}的人和事此刻正当红，被它克住的那一类就吃瘪。`,
    },
    {
      label: '② 谁在帮忙、谁在拖后腿',
      text:
        `按「${SCENARIOS[scenario].label}」这个看法，这件事要看这几样：` +
        anchors.map((a) => `${a.semantic}（${shape(a)}${a.defects.length ? '，' + why(a) : ''}）`).join('；') +
        '。不用记宫位和分数——只要分得清哪个是助力、哪个是阻力。',
    },
    {
      label: '③ 有没有踩到总闸',
      text: shortCircuit ? `踩到了。${gatesSummary.text}` : gatesSummary.text,
    },
    {
      label: '④ 到底卡在哪',
      text: `盘面摆出来的主要矛盾是「${contradiction.title}」。说直白点：${contradiction.detail}`,
    },
    {
      label: '⑤ 那该怎么办',
      text:
        (mediators.length
          ? `硬碰硬没用——要找的是一个能同时接住两头的中间人（五行属${mediators[0].element}），盘面上落在${mediators[0].gongName}那一格，这是能借力、能把话递进去的口子。`
          : '没有出现硬碰硬的死结，按下面的清单顺着走就行。') +
        (first ? ` 眼下最该先做的一件事：${first.title}。` : ''),
    },
    {
      label: '⑥ 什么时候会有动静',
      text: t0
        ? `时间上先看 ${t0.dates.slice(0, 3).join('、') || '75 天内没有对应的日子'}：这几天事情容易露头（${t0.reason}）。`
        : '这局没扫出明确的日支窗口，就按你自己的截止日倒排节点。',
    },
    {
      label: '⑦ 这句结论怎么读',
      text: `现在写下的判断是「${yes ? '成' : '不成'}」。置信度说的是“信号有多清晰”，不是“成功率”——两件事，别混。这句封存后不能再改，到期只录 True / False。`,
    },
  ];

  return {
    oneLine,
    chain,
    action: first ? `建议动作（${first.tag}）：${first.title}` : `先守住「${best.semantic}」这条线。`,
  };
}

/* ------------------------------------------------------------------ */
/* 汇总                                                               */
/* ------------------------------------------------------------------ */

export function interpret(chart: QimenChart, scenario: ScenarioKey): Inference {
  const anchors = buildAnchors(chart, scenario);
  const gates = scanGates(chart);
  const contradiction = diagnose(chart, anchors, scenario);
  const mediators = buildMediators(chart, anchors, scenario);
  const strategies = buildStrategies(chart, anchors, contradiction, mediators, scenario);
  const timing = buildTiming(chart, anchors, scenario);
  const prediction = predict(chart, anchors, scenario, contradiction.pattern);

  // V2：三态战术门 —— 拉锯区间必须给出对冲双方与唯一放行条件，不许说“五五开”
  if (prediction.state === 'hold') {
    const sortedByScore = [...anchors].sort((a, b) => b.score - a.score);
    const top = sortedByScore[0];
    const low = sortedByScore[sortedByScore.length - 1];
    prediction.hold = {
      conflict:
        `「${top.semantic}」这条线是通的${top.defects.length ? `（只是还带着 ${top.defects.map((d) => d.kind).join('、')}）` : ''}，` +
        `但「${low.semantic}」这一头掉链子${low.defects.length ? `（${low.defects.map((d) => d.semantic).join('、')}）` : '，给不上力'}` +
        ` —— 正负正好对冲，账面既不能判成、也不能判败。`,
      release: strategies[0]
        ? `唯一放行条件：${strategies[0].title}——这一条没做完之前，一律不许签约 / 投入 / 表态。`
        : '唯一放行条件：补齐最弱那一项之前，一律不许签约 / 投入 / 表态。',
    };
  }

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

  const narrative = buildNarrative(
    chart,
    scenario,
    anchors,
    summary,
    contradiction,
    mediators,
    strategies,
    timing,
    prediction,
    critical.length > 0,
  );

  return {
    scenario,
    scenarioLabel: SCENARIOS[scenario].label,
    narrative,
    radar: scenario === 'lost' ? buildLostRadar(chart) : null,
    anchors,
    gates,
    gatesSummary: summary,
    weightedScore: prediction.weightedScore,
    contradiction: {
      title: contradiction.title,
      detail: contradiction.detail,
      evidence: contradiction.pattern ? contradiction.evidence : undefined,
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
/* 通关算子的角色词也按场景换：同一个「金」，寻物场景里是“硬证据”，不是“审计” */
export const MEDIATOR_ROLE_BY_SCENARIO: Record<ScenarioKey, Record<WuXing, string>> = {
  business: { 水: '柔性中介 / 居间缓冲', 木: '规则与文书通道', 火: '公开议程与曝光', 土: '承载平台与资产方', 金: '硬性约束与审计' },
  career: { 水: '好说话的中间层 / 缓冲人', 木: '流程与立项渠道', 火: '能被看见的场合（汇报会 / 复盘 / 公开项目）', 土: '资源方 / 上级手里的预算', 金: '硬规则（考核、制度、竞聘标准）' },
  contract: { 水: '和解与私下沟通渠道', 木: '条款与流程设计', 火: '公开举证与舆论压力', 土: '担保 / 第三方托管', 金: '律师、仲裁、法院' },
  lost: { 水: '问人、私下打听', 木: '按记录回溯（消费记录、出门路线）', 火: '公共场合问一句（前台 / 服务台 / 群公告）', 土: '固定放置区（随身包、工位、常用抽屉）', 金: '硬证据（监控录像、门禁、支付记录）' },
  coop: { 水: '居间缓冲 / 非正式沟通', 木: '协议与分工条款', 火: '公开会议与共同目标', 土: '共同出资 / 押金池', 金: '外部裁决（律师 / 仲裁 / 监管）' },
  sales: { 水: '客户内部的引荐人 / 中间人', 木: '试单、方案文档与流程', 火: '公开案例与同行背书', 土: '客户预算池 / 平台资源', 金: '预算与审批制度（采购流程、合同）' },
};

export function buildMediators(chart: QimenChart, anchors: AnchorSpec[], scenario: ScenarioKey = 'business'): Mediator[] {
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
    const scopedRole = MEDIATOR_ROLE_BY_SCENARIO[scenario]?.[element] ?? role.role;
    out.push({
      element,
      from: attacker,
      to: defender,
      gong: best ? best.gong : 0,
      gongName: best ? chart.palaces[best.gong].name : '盘面无载体',
      carrier: best ? best.carrier : '—',
      score: best ? best.score : 0,
      role: scopedRole,
      examples: MEDIATOR_EXAMPLES[scenario] ?? role.examples,
      text:
        `${attacker}克${defender}，硬碰硬只会互相消耗；通关五行取「${element}」（${attacker}生${element}，${element}生${defender}）。` +
        `盘面载体：${best ? `${chart.palaces[best.gong].name} · ${best.carrier}` : '无'}。`,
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
