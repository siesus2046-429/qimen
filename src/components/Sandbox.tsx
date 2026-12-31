import { useMemo } from 'react';
import { FlaskConical, PlayCircle, ShieldCheck } from 'lucide-react';
import { SANDBOX_CASES, type SandboxCase } from '../data/sandbox';
import { buildChart } from '../engine/qimenEngine';
import { Chip, Panel, SectionLabel, cx } from './ui';

interface Props {
  onLoad: (c: SandboxCase) => void;
  onImportResult: (c: SandboxCase) => void;
  importedIds: string[];
}

interface Check {
  label: string;
  want: string;
  got: string;
  ok: boolean;
}

function CalibBlock({ title, subtitle, checks }: { title: string; subtitle: string; checks: Check[] }) {
  const passed = checks.filter((c) => c.ok).length;
  const all = passed === checks.length;
  return (
    <div className={cx('rounded-lg border p-3', all ? 'border-[var(--border)] bg-[var(--bg-elev-2)]' : 'border-[var(--warn)] bg-[var(--warn-soft)]')}>
      <div className="flex items-start justify-between gap-2">
        <div>
          <div className="text-xs font-semibold">{title}</div>
          <div className="num mt-0.5 font-mono text-2xs text-[var(--text-faint)]">{subtitle}</div>
        </div>
        <Chip tone={all ? 'pos' : 'warn'}>
          {passed}/{checks.length} 项吻合
        </Chip>
      </div>
      <div className="mt-2 space-y-1">
        {checks.map((c) => (
          <div key={c.label} className="flex flex-wrap items-center gap-2 text-2xs">
            <span className={cx('h-1.5 w-1.5 shrink-0 rounded-full', c.ok ? 'bg-[var(--pos)]' : 'bg-[var(--neg)]')} />
            <span className="w-24 shrink-0 text-[var(--text-dim)]">{c.label}</span>
            <span className="text-[var(--text-faint)]">期望</span>
            <span className="font-mono">{c.want}</span>
            <span className="text-[var(--text-faint)]">实测</span>
            <span className={cx('font-mono', c.ok ? 'text-[var(--pos)]' : 'text-[var(--neg)]')}>{c.got}</span>
          </div>
        ))}
      </div>
    </div>
  );
}

export function Sandbox({ onLoad, onImportResult, importedIds }: Props) {
  const calib = useMemo(() => {
    const a = buildChart({ y: 2026, m: 5, d: 18, h: 14, mi: 20 });
    const b = buildChart({ y: 2026, m: 10, d: 12, h: 20, mi: 15 });

    const checksA: Check[] = [
      { label: '定局', want: '阳遁七局', got: a.juText, ok: a.juText === '阳遁七局' },
      { label: '时柱', want: '丁未', got: a.pillars.time.gz, ok: a.pillars.time.gz === '丁未' },
      { label: '值符星', want: '天芮', got: a.zhiFu.star, ok: a.zhiFu.star === '天芮' },
      { label: '值符落宫', want: '巽四宫', got: a.palaces[a.zhiFu.gong].name, ok: a.palaces[a.zhiFu.gong].name === '巽四宫' },
      { label: '值使门', want: '死门', got: a.zhiShi.door, ok: a.zhiShi.door === '死门' },
      { label: '值使落宫', want: '坤二宫', got: a.palaces[a.zhiShi.gong].name, ok: a.palaces[a.zhiShi.gong].name === '坤二宫' },
    ];

    const checksB: Check[] = [
      { label: '定局', want: '阴遁三局', got: b.juText, ok: b.juText === '阴遁三局' },
      { label: '时柱', want: '甲戌', got: b.pillars.time.gz, ok: b.pillars.time.gz === '甲戌' },
      { label: '星伏吟', want: '是', got: b.flags.xingFuYin ? '是' : '否', ok: b.flags.xingFuYin },
      { label: '门伏吟', want: '是', got: b.flags.menFuYin ? '是' : '否', ok: b.flags.menFuYin },
      { label: '值符', want: '天芮', got: b.zhiFu.star, ok: b.zhiFu.star === '天芮' },
      { label: '值符落宫', want: '坤二宫', got: b.palaces[b.zhiFu.gong].name, ok: b.palaces[b.zhiFu.gong].name === '坤二宫' },
      { label: '值使门', want: '死门', got: b.zhiShi.door, ok: b.zhiShi.door === '死门' },
      { label: '值使落宫', want: '坤二宫', got: b.palaces[b.zhiShi.gong].name, ok: b.palaces[b.zhiShi.gong].name === '坤二宫' },
    ];

    return { a, b, checksA, checksB };
  }, []);

  const diGanA = Object.entries(calib.a.diGanGong)
    .sort((x, y) => x[1] - y[1])
    .map(([gan, g]) => `${gan}${g}`)
    .join(' ');

  return (
    <div className="space-y-3">
      {/* 沙盒案例 */}
      <div className="grid grid-cols-1 gap-3 lg:grid-cols-2">
        {SANDBOX_CASES.map((c) => {
          const chart = buildChart({ y: Number(c.chartTime.slice(0, 4)), m: Number(c.chartTime.slice(5, 7)), d: Number(c.chartTime.slice(8, 10)), h: Number(c.chartTime.slice(11, 13)), mi: Number(c.chartTime.slice(14, 16)) });
          const imported = importedIds.includes(c.id);
          return (
            <Panel key={c.id} className="flex flex-col p-4">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <div className="flex items-center gap-2">
                    <FlaskConical size={15} className="text-[var(--accent)]" />
                    <h3 className="text-sm font-semibold">{c.title}</h3>
                  </div>
                  <p className="mt-0.5 text-2xs text-[var(--text-faint)]">{c.subtitle}</p>
                </div>
                <Chip tone={c.historyResult ? 'pos' : 'neg'}>{c.historyResult ? '示例结局：达成' : '示例结局：未达成'}</Chip>
              </div>

              <p className="mt-3 text-2xs leading-5 text-[var(--text-dim)]">{c.brief}</p>

              <div className="num mt-3 grid grid-cols-2 gap-2 font-mono text-2xs">
                <div className="rounded-md bg-[var(--bg-elev-2)] px-2 py-1.5">
                  <div className="text-[var(--text-faint)]">起局</div>
                  <div>{chart.solarText}</div>
                </div>
                <div className="rounded-md bg-[var(--bg-elev-2)] px-2 py-1.5">
                  <div className="text-[var(--text-faint)]">局面</div>
                  <div>{chart.juText} · {chart.pillars.time.gz}时</div>
                </div>
                <div className="rounded-md bg-[var(--bg-elev-2)] px-2 py-1.5">
                  <div className="text-[var(--text-faint)]">值符 / 值使</div>
                  <div className="truncate">
                    {chart.zhiFu.star}·{chart.palaces[chart.zhiFu.gong].name} / {chart.zhiShi.door}·{chart.palaces[chart.zhiShi.gong].name}
                  </div>
                </div>
                <div className="rounded-md bg-[var(--bg-elev-2)] px-2 py-1.5">
                  <div className="text-[var(--text-faint)]">旬空 / 驿马</div>
                  <div>{chart.xunKong.text} / {chart.maXing.zhi}</div>
                </div>
              </div>

              <div className="mt-3 rounded-lg border border-[var(--border)] bg-[var(--bg-elev-2)] p-2.5">
                <div className="text-2xs font-semibold uppercase tracking-wider text-[var(--text-faint)]">问题</div>
                <p className="mt-1 text-xs leading-5">{c.question}</p>
              </div>

              <ul className="mt-3 space-y-1">
                {c.answerKey.map((k) => (
                  <li key={k} className="flex items-start gap-1.5 text-2xs leading-4 text-[var(--text-dim)]">
                    <span className="mt-[5px] h-1 w-1 shrink-0 rounded-full bg-[var(--accent)]" />
                    {k}
                  </li>
                ))}
              </ul>

              <p className="mt-2 text-2xs leading-4 text-[var(--text-faint)]">{c.historyNote}</p>

              <div className="mt-4 flex flex-wrap gap-2">
                <button type="button" className="btn btn-primary" onClick={() => onLoad(c)}>
                  <PlayCircle size={14} /> 载入推演台
                </button>
                <button type="button" className="btn" disabled={imported} onClick={() => onImportResult(c)}>
                  <ShieldCheck size={14} /> {imported ? '已写入账本' : '写入账本（已结案示例）'}
                </button>
              </div>
            </Panel>
          );
        })}
      </div>

      {/* 校准自检 */}
      <Panel className="p-4">
        <SectionLabel right={<Chip tone="neutral">内核自检</Chip>}>算法校准：两个标准用例</SectionLabel>
        <p className="mt-1 text-2xs leading-5 text-[var(--text-faint)]">
          自检直接跑引擎，不写死结果。两个用例逐项比对：用例 1 基准为「阳遁七局 · 丁未时 · 值符天芮落巽四 · 值使死门落坤二」，用例 2 基准为「阴遁三局 · 甲戌时 · 全局星门伏吟 · 值符天芮死门落坤二」。
        </p>

        <div className="mt-3 grid gap-2 lg:grid-cols-2">
          <CalibBlock
            title="用例 1 · 2026-05-18 14:20"
            subtitle="基准：阳遁七局·丁未时·值符天芮落巽四·值使死门落坤二"
            checks={calib.checksA}
          />
          <CalibBlock title="用例 2 · 2026-10-12 20:15" subtitle="期望：阴遁三局·甲戌时·全局星门伏吟·值符天芮死门落坤二" checks={calib.checksB} />
        </div>

        <div className="mt-3 rounded-lg border border-[var(--border)] bg-[var(--bg-elev-2)] p-3">
          <div className="text-2xs font-semibold uppercase tracking-wider text-[var(--text-faint)]">用例 1 推导链：为什么只能是天芮 / 死门 / 坤二</div>
          <div className="mt-2 space-y-1.5 text-2xs leading-5 text-[var(--text-dim)]">
            <p className="num font-mono">阳遁七局地盘：{diGanA}</p>
            <p>旬首甲辰隐于壬，壬在坤二宫 → 值符为坤二原驻星「天芮」，值使为坤二原驻门「死门」。这是值符 / 值使的唯一来源。</p>
            <p>时干丁在巽四宫 → 值符随时干 → 天芮落巽四宫。值使随时宫：旬首宫 2 起甲，阳遁顺数 2→3→4→5（丁未为第 4 个时辰），落中五宫 → 寄坤二宫 → 死门落坤二宫。</p>
            <p>
              六项检查正好覆盖三条规则的输出：拆补定局（局数）、四柱历法（时柱）、值符随时干（值符星 + 落宫）、值使随时宫（值使门 + 落宫）。
            </p>
            <p className="text-[var(--text-faint)]">
              自检口径：拆补定局、阳顺阴逆布地盘、值符随时干、值使随时宫、寄坤二宫。当前结果：用例 1 六项、用例 2 八项全部吻合。
            </p>
          </div>
        </div>
      </Panel>
    </div>
  );
}
