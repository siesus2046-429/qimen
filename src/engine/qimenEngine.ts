/**
 * 奇门遁甲排盘内核 —— 时家 · 拆补 · 转盘 · 寄坤二宫
 *
 * 历法部分（公历 → 四柱、节气、交节时刻、旬、旬空）全部由 lunar-javascript 提供，
 * 本文件不包含任何公历转干支 / 节气时间估算公式。
 * 排盘部分为纯函数：同一输入必然得到同一输出。
 */
import { Solar } from 'lunar-javascript';
import {
  DOOR_BY_GONG,
  DOOR_WUXING,
  GAN_WUXING,
  JI_XING,
  JU_TABLE,
  KE,
  PALACE_META,
  RING,
  RU_MU,
  SEQ9,
  SHEN_ORDER,
  SHENG,
  STAR_BY_GONG,
  STAR_ORIG_GONG,
  STAR_WUXING,
  YI_BY_XUN,
  YI_MA,
  YUAN_BY_ZHI,
  YUAN_NAME,
  ZHI,
  ZHI_TO_GONG,
  ZHI_WUXING,
} from './constants';
import type { Defect, PalaceChart, QimenChart, ScoreItem, WuXing } from './types';

export interface ChartInput {
  y: number;
  m: number;
  d: number;
  h: number;
  mi: number;
}

export type Relation = 'same' | 'aGeneratesB' | 'bGeneratesA' | 'aOvercomesB' | 'bOvercomesA';

export function relation(a: WuXing, b: WuXing): Relation {
  if (a === b) return 'same';
  if (SHENG[a] === b) return 'aGeneratesB';
  if (SHENG[b] === a) return 'bGeneratesA';
  if (KE[a] === b) return 'aOvercomesB';
  return 'bOvercomesA';
}

export function wangShuai(el: WuXing, ling: WuXing): { state: string; factor: number; text: string } {
  if (el === ling) return { state: '旺', factor: 1, text: '当令' };
  if (SHENG[ling] === el) return { state: '相', factor: 0.6, text: '令生' };
  if (SHENG[el] === ling) return { state: '休', factor: 0, text: '生令' };
  if (KE[el] === ling) return { state: '囚', factor: -0.5, text: '克令' };
  return { state: '死', factor: -1, text: '令克' };
}

const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));
const pad = (n: number) => String(n).padStart(2, '0');

function fmtSolar(y: number, m: number, d: number, h: number, mi: number): string {
  return `${y}-${pad(m)}-${pad(d)} ${pad(h)}:${pad(mi)}`;
}

/** 把 1..9 的宫号按给定步数在洛书数序上顺/逆行 */
function walkNumeric(from: number, steps: number, forward: boolean): number {
  let g = from;
  for (let i = 0; i < steps; i++) {
    g = forward ? (g % 9) + 1 : ((g + 7) % 9) + 1;
  }
  return g;
}

export function buildChart(input: ChartInput): QimenChart {
  const { y, m, d, h, mi } = input;
  const solar = Solar.fromYmdHms(y, m, d, h, mi, 0);
  const lunar = solar.getLunar();
  const ec = lunar.getEightChar();

  // ---------- 1. 历法数据（全部来自 lunar-javascript） ----------
  const yearGz = ec.getYear();
  const monthGz = ec.getMonth();
  const dayGz = ec.getDay();
  const timeGz = ec.getTime();

  const dayGan = dayGz.charAt(0);
  const dayZhi = dayGz.charAt(1);
  const timeGan = timeGz.charAt(0);
  const timeZhi = timeGz.charAt(1);

  const prevJQ = lunar.getPrevJieQi(false);
  const nextJQ = lunar.getNextJieQi(false);
  const jqName: string = prevJQ.getName();
  const jqSolar = prevJQ.getSolar();

  // ---------- 2. 拆补定局（节气取交节时刻；元取符头地支；无置闰） ----------
  const dayStemIdx = '甲乙丙丁戊己庚辛壬癸'.indexOf(dayGan);
  const back = dayStemIdx % 5; // 距最近的甲/己符头日的天数
  const fuTouSolar = solar.next(-back);
  const fuTouGz: string = fuTouSolar.getLunar().getDayInGanZhi();
  const fuTouZhi = fuTouGz.charAt(1);
  const yuanIdx = YUAN_BY_ZHI[fuTouZhi];
  const entry = JU_TABLE[jqName];
  const dun = entry.dun;
  const ju = entry.ju[yuanIdx];
  const forward = dun === '阳遁';

  // ---------- 3. 地盘：阳遁顺仪逆奇 / 阴遁逆仪顺奇，按宫位号 1→9 ----------
  const diPan: Record<number, string> = {};
  for (let i = 0; i < 9; i++) {
    const g = forward ? ((ju - 1 + i) % 9) + 1 : ((ju - 1 - i + 18) % 9) + 1;
    diPan[g] = SEQ9[i];
  }
  const diGanGong: Record<string, number> = {};
  for (let g = 1; g <= 9; g++) diGanGong[diPan[g]] = g;

  // ---------- 4. 旬首 / 值符 / 值使 ----------
  const xun: string = ec.getTimeXun(); // 例：甲辰
  const xunYi: string = YI_BY_XUN[xun];
  const xunGong = diGanGong[xunYi]; // 旬首地盘宫
  const jiKun = xunGong === 5; // 旬首落中五 → 寄坤二
  const xunEffGong = jiKun ? 2 : xunGong;

  const zhiFuStar = jiKun ? '天禽' : STAR_BY_GONG[xunGong];
  const zhiShiDoor = DOOR_BY_GONG[xunEffGong];

  // 值符随时干：时干在地盘之宫（时干为甲即旬首时，落旬首原位 → 伏吟）
  const shiGanRawGong = timeGan === '甲' ? xunGong : diGanGong[timeGan];
  const shiGanGong = shiGanRawGong === 5 ? 2 : shiGanRawGong; // 落中五寄坤二

  const ringIdx = (g: number) => RING.indexOf(g === 5 ? 2 : g);
  const shift = (ringIdx(shiGanGong) - ringIdx(xunEffGong) + 8) % 8; // 0 = 星伏吟，4 = 星反吟

  const starAt: Record<number, string> = {};
  const tianGanAt: Record<number, string> = {};
  for (let i = 0; i < 8; i++) {
    const p = RING[i];
    const srcGong = RING[(i - shift + 8) % 8];
    const star = STAR_BY_GONG[srcGong];
    starAt[p] = star;
    tianGanAt[p] = diPan[STAR_ORIG_GONG[star]];
  }
  const zhiFuGong = shiGanGong;

  // 天盘干 → 落宫
  const tianGanGong: Record<string, number> = {};
  for (const p of RING) tianGanGong[tianGanAt[p]] = p;
  // 天禽寄干（随天芮星同宫）
  let jiGanPalace = 0;
  for (const p of RING) if (starAt[p] === '天芮') jiGanPalace = p;
  tianGanGong[diPan[5]] = jiGanPalace;

  // 值使随时宫：从旬首（寄）宫起甲，阳遁顺数九宫 / 阴遁逆数九宫，数至时支
  const step = (ZHI.indexOf(timeZhi as (typeof ZHI)[number]) - ZHI.indexOf(xun.charAt(1) as (typeof ZHI)[number]) + 12) % 12;
  let zhiShiGong = walkNumeric(xunEffGong, step, forward);
  if (zhiShiGong === 5) zhiShiGong = 2; // 值使落中五 → 寄坤二

  // 八门：值使门落其宫，其余按 [休,生,伤,杜,景,死,惊,开] 环形顺序排布
  const doorOrigIdx = RING.indexOf(xunEffGong);
  const doorAt: Record<number, string> = {};
  for (let i = 0; i < 8; i++) {
    const p = RING[i];
    const srcIdx = (doorOrigIdx + (i - ringIdx(zhiShiGong)) + 16) % 8;
    doorAt[p] = DOOR_BY_GONG[RING[srcIdx]];
  }

  // 八神：小值符随大值符星，阳遁顺时针 / 阴遁逆时针
  const shenAt: Record<number, string> = {};
  const fuIdx = ringIdx(zhiFuGong);
  for (let i = 0; i < 8; i++) {
    const p = RING[forward ? (fuIdx + i) % 8 : (fuIdx - i + 8) % 8];
    shenAt[p] = SHEN_ORDER[i];
  }

  // ---------- 5. 旬空 / 驿马 / 月令 ----------
  const kongText: string = ec.getTimeXunKong(); // 例：寅卯
  const kongZhi = [kongText.charAt(0), kongText.charAt(1)];
  const kongGongs = Array.from(new Set(kongZhi.map((z) => ZHI_TO_GONG[z])));
  const maZhi = YI_MA[timeZhi];
  const maGong = ZHI_TO_GONG[maZhi];

  const monthZhi = monthGz.charAt(1);
  const monthLingEl = ZHI_WUXING[monthZhi];

  // ---------- 6. 逐宫装配 + 四害 + 能量得分 ----------
  const palaces: Record<number, PalaceChart> = {};
  for (let g = 1; g <= 9; g++) {
    const meta = PALACE_META[g];
    if (g === 5) {
      palaces[g] = {
        gong: 5, name: meta.name, gua: meta.gua, wuxing: meta.wuxing, direction: meta.direction, zhi: meta.zhi,
        isCenter: true,
        diPanGan: diPan[5], jiGan: null,
        star: '天禽', starWuxing: '土', starOrigGong: 5,
        tianPanGan: '—', tianPanJiGan: null,
        door: '—', doorWuxing: '土', doorState: '—', starState: '—', shen: '—',
        kongWang: false, defects: [], score: 0,
        breakdown: [{ label: '中五宫（寄坤二宫）', points: 0, note: '中五宫不独立成宫，天禽星与中宫地盘干寄于坤二宫参与转盘' }],
      };
      continue;
    }

    const star = starAt[g];
    const tianGan = tianGanAt[g];
    const jiTianGan = star === '天芮' ? diPan[5] : null;
    const door = doorAt[g];
    const shen = shenAt[g];
    const doorEl = DOOR_WUXING[door];
    const starEl = STAR_WUXING[star];
    const ganEl = GAN_WUXING[tianGan];
    const palaceEl = meta.wuxing;

    const breakdown: ScoreItem[] = [];
    const defects: Defect[] = [];

    // 6.1 八门 × 宫位
    const rDoor = relation(doorEl, palaceEl);
    if (rDoor === 'same') breakdown.push({ label: `八门 × 宫位：${door}(${doorEl}) 与 ${meta.name}(${palaceEl}) 比和`, points: 14, note: '门气与宫气同频，执行力强' });
    else if (rDoor === 'bGeneratesA') breakdown.push({ label: `八门 × 宫位：宫生门（${palaceEl}生${doorEl}）`, points: 12, note: '环境供给通道，属得地' });
    else if (rDoor === 'aGeneratesB') breakdown.push({ label: `八门 × 宫位：门生宫（${doorEl}生${palaceEl}）`, points: 5, note: '通道能量外泄，能做事但消耗大' });
    else if (rDoor === 'aOvercomesB') {
      breakdown.push({ label: `八门 × 宫位：门克宫（${doorEl}克${palaceEl}）· 门迫`, points: -26, note: '通道压迫宫位：执行过载，越用力越反噬' });
      defects.push({ kind: '门迫', who: door, detail: `${door}(${doorEl})克${meta.name}(${palaceEl})`, penalty: -26, semantic: '执行过载/反噬' });
    } else {
      breakdown.push({ label: `八门 × 宫位：宫克门（${palaceEl}克${doorEl}）`, points: -16, note: '环境压制通道，行动受阻' });
    }

    // 6.2 九星 × 宫位
    const rStar = relation(starEl, palaceEl);
    if (rStar === 'same') breakdown.push({ label: `九星 × 宫位：${star}(${starEl}) 与宫比和`, points: 8, note: '天时与地利同频' });
    else if (rStar === 'bGeneratesA') breakdown.push({ label: `九星 × 宫位：宫生星（${palaceEl}生${starEl}）`, points: 6, note: '环境滋养该算子' });
    else if (rStar === 'aGeneratesB') breakdown.push({ label: `九星 × 宫位：星生宫（${starEl}生${palaceEl}）`, points: 3, note: '算子能量外泄' });
    else if (rStar === 'aOvercomesB') breakdown.push({ label: `九星 × 宫位：星克宫（${starEl}克${palaceEl}）`, points: -8, note: '算子与承载环境相斥' });
    else breakdown.push({ label: `九星 × 宫位：宫克星（${palaceEl}克${starEl}）`, points: -6, note: '环境压制算子' });

    // 6.3 天盘干 × 宫位
    const rGan = relation(ganEl, palaceEl);
    if (rGan === 'same') breakdown.push({ label: `天盘干 × 宫位：${tianGan}(${ganEl}) 与宫比和`, points: 4, note: '该宫干气自洽' });
    else if (rGan === 'bGeneratesA') breakdown.push({ label: `天盘干 × 宫位：宫生干（${palaceEl}生${ganEl}）`, points: 4, note: '环境托举该干' });
    else if (rGan === 'aGeneratesB') breakdown.push({ label: `天盘干 × 宫位：干生宫（${ganEl}生${palaceEl}）`, points: 1, note: '该干能量被宫位吸收' });
    else if (rGan === 'aOvercomesB') breakdown.push({ label: `天盘干 × 宫位：干克宫（${ganEl}克${palaceEl}）`, points: -6, note: '该干与宫位相冲' });
    else breakdown.push({ label: `天盘干 × 宫位：宫克干（${palaceEl}克${ganEl}）`, points: -5, note: '该干受宫位压制' });

    // 6.4 月令旺衰
    const wsDoor = wangShuai(doorEl, monthLingEl);
    breakdown.push({ label: `月令旺衰：${door}(${doorEl}) 在 ${monthZhi}月(${monthLingEl}) 令下为「${wsDoor.state}」`, points: Math.round(wsDoor.factor * 18), note: `月令${wsDoor.text}，旺相休囚死系数 ${wsDoor.factor}` });
    const wsStar = wangShuai(starEl, monthLingEl);
    breakdown.push({ label: `月令旺衰：${star}(${starEl}) 为「${wsStar.state}」`, points: Math.round(wsStar.factor * 12), note: `月令${wsStar.text}，系数 ${wsStar.factor}` });
    const wsGan = wangShuai(ganEl, monthLingEl);
    breakdown.push({ label: `月令旺衰：${tianGan}(${ganEl}) 为「${wsGan.state}」`, points: Math.round(wsGan.factor * 6), note: `月令${wsGan.text}，系数 ${wsGan.factor}` });

    // 6.5 四害：空亡 / 击刑 / 入墓
    const kongWang = kongGongs.includes(g);
    if (kongWang) {
      breakdown.push({ label: `空亡：${kongZhi.join('')}空，落${meta.name}`, points: -30, note: '该宫落旬空，象未落地，需冲填' });
      defects.push({ kind: '空亡', who: meta.name, detail: `时柱旬空 ${kongZhi.join('')} → ${meta.name}`, penalty: -30, semantic: '缺口/未落地' });
    }

    const ganCands: string[] = jiTianGan ? [tianGan, jiTianGan] : [tianGan];
    for (const gan of ganCands) {
      const jx = JI_XING[gan];
      if (jx && jx.gong === g) {
        breakdown.push({ label: `击刑：天盘${gan}落${meta.name}`, points: -26, note: jx.reason });
        defects.push({ kind: '击刑', who: gan, detail: jx.reason, penalty: -26, semantic: '内部摩擦/断裂风险' });
      }
      const rm = RU_MU[gan];
      if (rm && rm.gong === g) {
        breakdown.push({ label: `入墓：天盘${gan}落${meta.name}`, points: -22, note: rm.reason });
        defects.push({ kind: '入墓', who: gan, detail: rm.reason, penalty: -22, semantic: '冻结/被埋没/无法动用' });
      }
    }

    const score = clamp(Math.round(breakdown.reduce((s, it) => s + it.points, 0)), -100, 100);

    palaces[g] = {
      gong: g, name: meta.name, gua: meta.gua, wuxing: meta.wuxing, direction: meta.direction, zhi: meta.zhi,
      isCenter: false,
      diPanGan: diPan[g], jiGan: g === 2 ? diPan[5] : null,
      star, starWuxing: starEl, starOrigGong: STAR_ORIG_GONG[star],
      tianPanGan: tianGan, tianPanJiGan: jiTianGan,
      door, doorWuxing: doorEl, doorState: wsDoor.state, starState: wsStar.state, shen,
      kongWang, defects, score, breakdown,
    };
  }

  // ---------- 7. 全局门控标记 ----------
  const xingFuYin = shift === 0;
  const menFuYin = zhiShiGong === xunEffGong;
  const xingFanYin = shift === 4;
  const menFanYin = ringIdx(zhiShiGong) === (ringIdx(xunEffGong) + 4) % 8;

  const shiGanTianGong = tianGanGong[timeGan] ?? tianGanGong[xunYi];
  const shiGanPalace = palaces[shiGanTianGong];
  const shiGanKongWang = shiGanPalace ? shiGanPalace.kongWang : false;
  const shiGanRuMu = shiGanPalace
    ? shiGanPalace.defects.some((dd) => dd.kind === '入墓' && (dd.who === timeGan || dd.who === xunYi))
    : false;

  const notes: string[] = [
    `节气：${jqName}（交节 ${jqSolar.toYmdHms()}）→ ${dun}${['一', '二', '三', '四', '五', '六', '七', '八', '九'][ju - 1]}局`,
    `拆补：符头日 ${fuTouGz}（${fuTouSolar.toYmd()}）→ ${YUAN_NAME[yuanIdx]} → 取${jqName}${YUAN_NAME[yuanIdx]} ${ju} 局（无置闰）`,
    `旬首 ${xun}${xunYi} 地盘落${PALACE_META[xunGong].name}${jiKun ? '（寄坤二宫）' : ''} → 值符 ${zhiFuStar}、值使 ${zhiShiDoor}`,
  ];

  return {
    input,
    solarText: fmtSolar(y, m, d, h, mi),
    lunarText: `${lunar.toString()} ${lunar.getYearShengXiao ? lunar.getYearShengXiao() + '年' : ''}`.trim(),
    pillars: {
      year: { gan: yearGz.charAt(0), zhi: yearGz.charAt(1), gz: yearGz },
      month: { gan: monthGz.charAt(0), zhi: monthGz.charAt(1), gz: monthGz },
      day: { gan: dayGan, zhi: dayZhi, gz: dayGz },
      time: { gan: timeGan, zhi: timeZhi, gz: timeGz },
    },
    jieQi: {
      name: jqName,
      at: jqSolar.toYmdHms(),
      nextName: nextJQ.getName(),
      nextAt: nextJQ.getSolar().toYmdHms(),
    },
    fuTou: {
      gz: fuTouGz,
      date: fuTouSolar.toYmd(),
      zhi: fuTouZhi,
      yuan: yuanIdx,
      yuanName: YUAN_NAME[yuanIdx],
    },
    dun,
    ju,
    juText: `${dun}${['一', '二', '三', '四', '五', '六', '七', '八', '九'][ju - 1]}局`,
    xunShou: { xun, yi: xunYi, gong: xunGong, gongText: PALACE_META[xunGong].name, jiKun },
    zhiFu: { star: zhiFuStar, origGong: xunGong, gong: zhiFuGong, starOrigGong: STAR_ORIG_GONG[zhiFuStar] },
    zhiShi: { door: zhiShiDoor, origGong: xunEffGong, gong: zhiShiGong },
    xunKong: { zhi: kongZhi, gongs: kongGongs, text: kongZhi.join('') },
    maXing: { zhi: maZhi, gong: maGong, basis: `时支 ${timeZhi} 所属三合局 → 马星在 ${maZhi}（${PALACE_META[maGong].name}）` },
    monthLing: { zhi: monthZhi, wuxing: monthLingEl },
    palaces,
    ring: RING,
    flags: {
      xingFuYin, menFuYin, xingFanYin, menFanYin,
      fuYin: xingFuYin && menFuYin,
      fanYin: xingFanYin && menFanYin,
      shiGanKongWang,
      shiGanRuMu,
    },
    tianGanGong,
    diGanGong,
    shift,
    notes,
  };
}

/** 天盘干落宫（甲隐于旬首六仪） */
export function tianGanPalace(chart: QimenChart, gan: string): number {
  if (gan === '甲') return chart.tianGanGong[chart.xunShou.yi];
  return chart.tianGanGong[gan];
}

/** 某干在盘面上的全部信息（用于右栏“算子解剖学习镜”） */
export function ganSnapshot(chart: QimenChart, gan: string): {
  gan: string;
  wuxing: WuXing;
  tianGong: number;
  diGong: number;
  defects: Defect[];
} {
  const tianGong = tianGanPalace(chart, gan);
  const diGong = chart.diGanGong[gan] ?? 0;
  const defects = tianGong ? chart.palaces[tianGong].defects.filter((dd) => dd.who === gan) : [];
  return { gan, wuxing: GAN_WUXING[gan], tianGong, diGong, defects };
}
