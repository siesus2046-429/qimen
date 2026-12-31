import type { WuXing } from './types';

export const GAN = ['甲', '乙', '丙', '丁', '戊', '己', '庚', '辛', '壬', '癸'] as const;
export const ZHI = ['子', '丑', '寅', '卯', '辰', '巳', '午', '未', '申', '酉', '戌', '亥'] as const;

export const GAN_WUXING: Record<string, WuXing> = {
  甲: '木', 乙: '木', 丙: '火', 丁: '火', 戊: '土',
  己: '土', 庚: '金', 辛: '金', 壬: '水', 癸: '水',
};

export const ZHI_WUXING: Record<string, WuXing> = {
  子: '水', 丑: '土', 寅: '木', 卯: '木', 辰: '土', 巳: '火',
  午: '火', 未: '土', 申: '金', 酉: '金', 戌: '土', 亥: '水',
};

/** 生：木→火→土→金→水→木 */
export const SHENG: Record<WuXing, WuXing> = { 木: '火', 火: '土', 土: '金', 金: '水', 水: '木' };
/** 克：木克土 土克水 水克火 火克金 金克木 */
export const KE: Record<WuXing, WuXing> = { 木: '土', 土: '水', 水: '火', 火: '金', 金: '木' };

export interface PalaceMeta {
  name: string;
  gua: string;
  wuxing: WuXing;
  direction: string;
  zhi: string[];
}

export const PALACE_META: Record<number, PalaceMeta> = {
  1: { name: '坎一宫', gua: '坎', wuxing: '水', direction: '正北', zhi: ['子'] },
  2: { name: '坤二宫', gua: '坤', wuxing: '土', direction: '西南', zhi: ['未', '申'] },
  3: { name: '震三宫', gua: '震', wuxing: '木', direction: '正东', zhi: ['卯'] },
  4: { name: '巽四宫', gua: '巽', wuxing: '木', direction: '东南', zhi: ['辰', '巳'] },
  5: { name: '中五宫', gua: '中', wuxing: '土', direction: '中宫', zhi: [] },
  6: { name: '乾六宫', gua: '乾', wuxing: '金', direction: '西北', zhi: ['戌', '亥'] },
  7: { name: '兑七宫', gua: '兑', wuxing: '金', direction: '正西', zhi: ['酉'] },
  8: { name: '艮八宫', gua: '艮', wuxing: '土', direction: '东北', zhi: ['丑', '寅'] },
  9: { name: '离九宫', gua: '离', wuxing: '火', direction: '正南', zhi: ['午'] },
};

/** 洛书九宫在页面上的排布顺序（离南在上） */
export const GRID_ORDER = [4, 9, 2, 3, 5, 7, 8, 1, 6];

/** 转盘用外圈环形序列（顺时针，不含中五宫） */
export const RING = [1, 8, 3, 4, 9, 2, 7, 6];

/** 九星原驻宫位（转盘初始位置） */
export const STAR_BY_GONG: Record<number, string> = {
  1: '天蓬', 8: '天任', 3: '天冲', 4: '天辅', 9: '天英', 2: '天芮', 7: '天柱', 6: '天心', 5: '天禽',
};
export const STAR_ORIG_GONG: Record<string, number> = {
  天蓬: 1, 天任: 8, 天冲: 3, 天辅: 4, 天英: 9, 天芮: 2, 天柱: 7, 天心: 6, 天禽: 5,
};
export const STAR_WUXING: Record<string, WuXing> = {
  天蓬: '水', 天任: '土', 天冲: '木', 天辅: '木', 天英: '火', 天芮: '土', 天柱: '金', 天心: '金', 天禽: '土',
};

/** 八门原驻宫位，环形顺序即 RING */
export const DOOR_BY_GONG: Record<number, string> = {
  1: '休门', 8: '生门', 3: '伤门', 4: '杜门', 9: '景门', 2: '死门', 7: '惊门', 6: '开门',
};
export const DOOR_ORIG_GONG: Record<string, number> = {
  休门: 1, 生门: 8, 伤门: 3, 杜门: 4, 景门: 9, 死门: 2, 惊门: 7, 开门: 6,
};
export const DOOR_WUXING: Record<string, WuXing> = {
  休门: '水', 生门: '土', 伤门: '木', 杜门: '木', 景门: '火', 死门: '土', 惊门: '金', 开门: '金',
};

export const SHEN_ORDER = ['值符', '螣蛇', '太阴', '六合', '白虎', '玄武', '九地', '九天'] as const;

/** 六仪三奇的布列顺序 */
export const SEQ9 = ['戊', '己', '庚', '辛', '壬', '癸', '丁', '丙', '乙'] as const;

/** 六甲旬首 → 所隐六仪 */
export const YI_BY_XUN: Record<string, string> = {
  甲子: '戊', 甲戌: '己', 甲申: '庚', 甲午: '辛', 甲辰: '壬', 甲寅: '癸',
};

/** 二十四节气 · 三元局数表（拆补法，无置闰）。ju = [上元, 中元, 下元] */
export const JU_TABLE: Record<string, { dun: '阳遁' | '阴遁'; ju: [number, number, number] }> = {
  冬至: { dun: '阳遁', ju: [1, 7, 4] },
  小寒: { dun: '阳遁', ju: [2, 8, 5] },
  大寒: { dun: '阳遁', ju: [3, 9, 6] },
  立春: { dun: '阳遁', ju: [8, 5, 2] },
  雨水: { dun: '阳遁', ju: [9, 6, 3] },
  惊蛰: { dun: '阳遁', ju: [1, 7, 4] },
  春分: { dun: '阳遁', ju: [3, 9, 6] },
  清明: { dun: '阳遁', ju: [4, 1, 7] },
  谷雨: { dun: '阳遁', ju: [5, 2, 8] },
  立夏: { dun: '阳遁', ju: [4, 1, 7] },
  小满: { dun: '阳遁', ju: [5, 2, 8] },
  芒种: { dun: '阳遁', ju: [6, 3, 9] },
  夏至: { dun: '阴遁', ju: [9, 3, 6] },
  小暑: { dun: '阴遁', ju: [8, 2, 5] },
  大暑: { dun: '阴遁', ju: [7, 1, 4] },
  立秋: { dun: '阴遁', ju: [2, 5, 8] },
  处暑: { dun: '阴遁', ju: [1, 4, 7] },
  白露: { dun: '阴遁', ju: [9, 3, 6] },
  秋分: { dun: '阴遁', ju: [7, 1, 4] },
  寒露: { dun: '阴遁', ju: [6, 9, 3] },
  霜降: { dun: '阴遁', ju: [5, 8, 2] },
  立冬: { dun: '阴遁', ju: [6, 9, 3] },
  小雪: { dun: '阴遁', ju: [5, 8, 2] },
  大雪: { dun: '阴遁', ju: [4, 7, 1] },
};

/** 击刑：六仪天盘干落特定宫位 */
export const JI_XING: Record<string, { gong: number; reason: string }> = {
  戊: { gong: 3, reason: '甲子戊刑于卯（震三）' },
  己: { gong: 2, reason: '甲戌己刑于未（坤二）' },
  庚: { gong: 8, reason: '甲申庚刑于寅（艮八）' },
  辛: { gong: 9, reason: '甲午辛刑于午（离九）' },
  壬: { gong: 4, reason: '甲辰壬自刑于辰（巽四）' },
  癸: { gong: 4, reason: '甲寅癸刑于巳（巽四）' },
};

/** 入墓：天盘干落墓库宫位 */
export const RU_MU: Record<string, { gong: number; reason: string }> = {
  乙: { gong: 6, reason: '乙木墓于戌（乾六）' },
  丙: { gong: 6, reason: '丙火墓于戌（乾六）' },
  戊: { gong: 6, reason: '戊土墓于戌（乾六）' },
  丁: { gong: 8, reason: '丁火墓于丑（艮八）' },
  己: { gong: 8, reason: '己土墓于丑（艮八）' },
  庚: { gong: 8, reason: '庚金墓于丑（艮八）' },
  辛: { gong: 4, reason: '辛金墓于辰（巽四）' },
  壬: { gong: 4, reason: '壬水墓于辰（巽四）' },
  癸: { gong: 2, reason: '癸水墓于未（坤二）' },
};

/** 地支 → 宫位（用于空亡、应期） */
export const ZHI_TO_GONG: Record<string, number> = {
  子: 1, 丑: 8, 寅: 8, 卯: 3, 辰: 4, 巳: 4, 午: 9, 未: 2, 申: 2, 酉: 7, 戌: 6, 亥: 6,
};

/** 驿马：时支三合局 → 马星地支（申子辰马在寅，寅午戌马在申，巳酉丑马在亥，亥卯未马在巳） */
export const YI_MA: Record<string, string> = {
  申: '寅', 子: '寅', 辰: '寅',
  寅: '申', 午: '申', 戌: '申',
  巳: '亥', 酉: '亥', 丑: '亥',
  亥: '巳', 卯: '巳', 未: '巳',
};

/** 地支六冲 */
export const ZHI_CHONG: Record<string, string> = {
  子: '午', 午: '子', 丑: '未', 未: '丑', 寅: '申', 申: '寅',
  卯: '酉', 酉: '卯', 辰: '戌', 戌: '辰', 巳: '亥', 亥: '巳',
};

/** 符头地支 → 元（0 上元 / 1 中元 / 2 下元） */
export const YUAN_BY_ZHI: Record<string, number> = {
  子: 0, 午: 0, 卯: 0, 酉: 0,
  寅: 1, 申: 1, 巳: 1, 亥: 1,
  辰: 2, 戌: 2, 丑: 2, 未: 2,
};

export const YUAN_NAME = ['上元', '中元', '下元'] as const;
