import { buildChart } from '../src/engine/qimenEngine';

const cases = [
  { label: 'CASE 1', input: { y: 2026, m: 5, d: 18, h: 14, mi: 20 }, expect: '阳遁七局·丁未时·值符天冲落巽四·值使伤门落乾六' },
  { label: 'CASE 2', input: { y: 2026, m: 10, d: 12, h: 20, mi: 15 }, expect: '阴遁三局·甲戌时·全局星门伏吟·值符天芮死门落坤二' },
  { label: 'BOUNDARY 立夏前', input: { y: 2026, m: 5, d: 5, h: 10, mi: 0 }, expect: '谷雨（交节 19:48 之前）' },
];

for (const c of cases) {
  const ch = buildChart(c.input);
  console.log('\n=====', c.label, c.input, '=====');
  console.log('四柱:', ch.pillars.year.gz, ch.pillars.month.gz, ch.pillars.day.gz, ch.pillars.time.gz);
  console.log('节气:', ch.jieQi.name, ch.jieQi.at, '| 下一节气', ch.jieQi.nextName, ch.jieQi.nextAt);
  console.log('符头:', ch.fuTou.gz, ch.fuTou.date, ch.fuTou.yuanName, '→', ch.juText);
  console.log('旬首:', ch.xunShou.xun, ch.xunShou.yi, '宫', ch.xunShou.gong, '| 值符', ch.zhiFu.star, '落', ch.zhiFu.gong, '| 值使', ch.zhiShi.door, '落', ch.zhiShi.gong);
  console.log('旬空:', ch.xunKong.text, ch.xunKong.gongs.join(','), '| 驿马:', ch.maXing.zhi, ch.maXing.gong, '| 月令', ch.monthLing);
  console.log('flags:', JSON.stringify(ch.flags), 'shift', ch.shift);
  for (let g = 1; g <= 9; g++) {
    const p = ch.palaces[g];
    console.log(
      ` ${p.name} 地盘[${p.diPanGan}${p.jiGan ? '+' + p.jiGan : ''}] 天盘[${p.tianPanGan}${p.tianPanJiGan ? '+' + p.tianPanJiGan : ''}] ${p.star} ${p.door} ${p.shen} score=${p.score} 缺陷=${p.defects.map((d) => d.kind + '(' + d.who + ')').join(',') || '-'}`,
    );
  }
  console.log('天盘干→宫:', JSON.stringify(ch.tianGanGong));
  console.log('期望:', c.expect);
}
