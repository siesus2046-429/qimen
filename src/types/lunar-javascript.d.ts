/**
 * lunar-javascript 没有内置类型声明，这里只声明本工程实际用到的 API 子集。
 * 所有历法数据（四柱、节气、交节时刻、旬、旬空）均来自该库，工程内不手写任何历法估算公式。
 */
declare module 'lunar-javascript' {
  export interface Solar {
    getLunar(): Lunar;
    toYmd(): string;
    toYmdHms(): string;
    next(days: number, ignoreTimes?: boolean): Solar;
  }

  export interface JieQi {
    getName(): string;
    getSolar(): Solar;
  }

  export interface EightChar {
    getYear(): string;
    getMonth(): string;
    getDay(): string;
    getTime(): string;
    getYearGan(): string;
    getYearZhi(): string;
    getMonthGan(): string;
    getMonthZhi(): string;
    getDayGan(): string;
    getDayZhi(): string;
    getTimeGan(): string;
    getTimeZhi(): string;
    getDayXun(): string;
    getDayXunKong(): string;
    getTimeXun(): string;
    getTimeXunKong(): string;
    toString(): string;
  }

  export interface Lunar {
    getEightChar(): EightChar;
    getPrevJieQi(wholeDay?: boolean): JieQi;
    getNextJieQi(wholeDay?: boolean): JieQi;
    getJieQi(): string;
    getJieQiTable(): Record<string, Solar>;
    getDayInGanZhi(): string;
    getDayZhi(): string;
    getTimeInGanZhi(): string;
    getYearShengXiao(): string;
    toString(): string;
  }

  export const Solar: {
    fromYmdHms(year: number, month: number, day: number, hour: number, minute: number, second: number): Solar;
    fromYmd(year: number, month: number, day: number): Solar;
  };

  export const Lunar: unknown;
  export const LunarUtil: unknown;
}
