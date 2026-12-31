import { Solar } from 'lunar-javascript';

const cases = [
  [2026, 5, 18, 14, 20],
  [2026, 10, 12, 20, 15],
];

for (const c of cases) {
  const solar = Solar.fromYmdHms(c[0], c[1], c[2], c[3], c[4], 0);
  const lunar = solar.getLunar();
  const ec = lunar.getEightChar();
  console.log('=== ', c.join('-'));
  console.log('dayGanZhi', lunar.getDayInGanZhi(), 'timeGanZhi', lunar.getTimeInGanZhi());
  console.log('eightchar', ec.getYear(), ec.getMonth(), ec.getDay(), ec.getTime());
  console.log('ec day', ec.getDayGan(), ec.getDayZhi(), 'time', ec.getTimeGan(), ec.getTimeZhi());
  console.log('jq current', JSON.stringify(lunar.getJieQi()));
  const prev = lunar.getPrevJieQi(true);
  console.log('prevJieQi', prev.getName(), prev.getSolar().toYmdHms());
  const prev2 = lunar.getPrevJieQi(false);
  console.log('prevJieQi(false)', prev2.getName(), prev2.getSolar().toYmdHms());
  console.log('nextJieQi', lunar.getNextJieQi(true).getName(), lunar.getNextJieQi(true).getSolar().toYmdHms());
  console.log('dayXun', ec.getDayXun && ec.getDayXun(), 'dayXunKong', ec.getDayXunKong && ec.getDayXunKong());
  console.log('timeXun', ec.getTimeXun && ec.getTimeXun(), 'timeXunKong', ec.getTimeXunKong && ec.getTimeXunKong());
  console.log('dayXunKong(lunar)', lunar.getDayXunKong && lunar.getDayXunKong());
  const t = lunar.getJieQiTable();
  console.log('jieqi table keys', Object.keys(t).join(','));
  console.log('has 驿马?', ['getZhiXing','getYiMa','getMaXing'].map(k => k + ':' + typeof lunar[k]).join(' '));
}
