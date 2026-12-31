import { ChevronDown, ShieldAlert, TrendingUp } from 'lucide-react';
import type { Inference, QimenChart } from '../engine/types';
import { Bar, Chip, Panel, SectionLabel, scoreTone, cx, type Tone } from './ui';

interface Props {
  chart: QimenChart;
  inference: Inference;
  semantic: boolean;
  onSelectGong: (g: number) => void;
}

function severityToTone(s: string): Tone {
  if (s === 'critical') return 'neg';
  if (s === 'warn') return 'warn';
  if (s === 'info') return 'accent';
  return 'neutral';
}

export function Cascade({ chart, inference, semantic, onSelectGong }: Props) {
  const pred = inference.prediction;
  const yes = pred.verdict === 'yes';

  return (
    <div className="space-y-3">
      {/* ---------------- 模型输出 ---------------- */}
      <Panel className="overflow-hidden">
        <div className="flex items-center justify-between border-b border-[var(--border)] px-4 py-2.5">
          <SectionLabel>模型输出 · 事前封存对象</SectionLabel>
          <Chip tone="accent">{inference.scenarioLabel}</Chip>
        </div>
        <div className="flex items-stretch gap-4 p-4">
          <div className="flex flex-col items-center justify-center rounded-lg border border-[var(--border)] bg-[var(--bg-elev-2)] px-4 py-3">
            <span className="text-[11px] font-semibold tracking-widest text-[var(--text-faint)]">方向</span>
            <span className={cx('text-3xl font-bold leading-tight', yes ? 'text-[var(--pos)]' : 'text-[var(--neg)]')}>{yes ? '成' : '败'}</span>
            <span className="text-2xs text-[var(--text-faint)]">True / False</span>
          </div>
          <div className="min-w-0 flex-1 space-y-2">
            <div className="flex items-baseline gap-2">
              <span className="num font-mono text-2xl font-semibold">{(pred.probability * 100).toFixed(1)}%</span>
              <span className="text-xs text-[var(--text-dim)]">P(达成)</span>
              <span className="num ml-auto font-mono text-xs text-[var(--text-dim)]">置信度 {pred.confidence}%</span>
            </div>
            <Bar value={pred.probability * 100} tone={yes ? 'pos' : 'neg'} />
            <div className="num text-2xs text-[var(--text-faint)]">加权结构分 S = {pred.weightedScore}</div>
          </div>
        </div>
        <details className="border-t border-[var(--border)] px-4 py-2">
          <summary className="flex items-center justify-between py-1 text-xs text-[var(--text-dim)]">
            <span>查看概率计算链（可复核）</span>
            <ChevronDown size={14} className="text-[var(--text-faint)]" />
          </summary>
          <ol className="space-y-1 pb-2 pl-4 text-2xs leading-5 text-[var(--text-dim)]">
            {pred.rationale.map((r, i) => (
              <li key={i} className="list-decimal">
                {r}
              </li>
            ))}
          </ol>
        </details>
      </Panel>

      {/* ---------------- ① 全局门控扫描 ---------------- */}
      <Panel className="p-4">
        <SectionLabel
          right={
            <div className="flex items-center gap-1">
              {inference.shortCircuit ? <Chip tone="neg">一票否决短路</Chip> : null}
              <Chip tone={inference.gatesSummary.tone === 'ok' ? 'pos' : inference.gatesSummary.tone === 'warn' ? 'warn' : 'neg'}>① 门控</Chip>
            </div>
          }
        >
          ① 全局门控扫描
        </SectionLabel>
        <div className="mt-2 flex items-start gap-2 rounded-lg bg-[var(--bg-elev-2)] p-2.5">
          <ShieldAlert size={15} className="mt-0.5 shrink-0 text-[var(--text-faint)]" />
          <p className="text-xs leading-5 text-[var(--text-dim)]">{inference.gatesSummary.text}</p>
        </div>
        <div className="mt-2 space-y-1">
          {inference.gates.map((g) => (
            <div
              key={g.id}
              className={cx(
                'rounded-lg border px-2.5 py-2',
                g.hit ? 'border-[var(--border-strong)] bg-[var(--bg-elev-2)]' : 'border-transparent opacity-55',
              )}
            >
              <div className="flex items-center gap-2">
                <span
                  className={cx(
                    'h-1.5 w-1.5 shrink-0 rounded-full',
                    g.hit
                      ? g.severity === 'critical'
                        ? 'bg-[var(--neg)]'
                        : g.severity === 'warn'
                          ? 'bg-[var(--warn)]'
                          : 'bg-[var(--accent)]'
                      : 'bg-[var(--text-faint)]',
                  )}
                />
                <span className="text-xs font-medium">{g.name}</span>
                {g.hit ? <Chip tone={severityToTone(g.severity)}>{g.severity === 'critical' ? '短路' : '命中'}</Chip> : <Chip>未命中</Chip>}
              </div>
              <p className="mt-1 pl-3.5 text-2xs leading-4 text-[var(--text-dim)]">{g.detail}</p>
              {g.hit ? <p className="mt-0.5 pl-3.5 text-2xs leading-4 text-[var(--text-faint)]">→ {g.semantic}</p> : null}
            </div>
          ))}
        </div>
      </Panel>

      {/* ---------------- ② 锚定节点健康度 ---------------- */}
      <Panel className="p-4">
        <SectionLabel right={<Chip tone="accent">② 锚点</Chip>}>② 锚定节点健康度</SectionLabel>
        <p className="mt-1 text-2xs text-[var(--text-faint)]">健康度 = (能量分 + 100) ÷ 2；点击任意一行展开「月令旺衰 + 四害」扣分明细。</p>
        <div className="mt-2 space-y-1">
          {inference.anchors.map((a) => {
            const p = chart.palaces[a.gong];
            return (
              <details key={a.id} className="rounded-lg border border-[var(--border)] bg-[var(--bg-elev-2)]">
                <summary className="flex items-center gap-2 px-2.5 py-2">
                  <span className="w-[5.5rem] shrink-0 truncate text-xs font-medium">{a.semantic}</span>
                  <span className="w-10 shrink-0 font-mono text-2xs text-[var(--text-faint)]">w{a.weight.toFixed(2)}</span>
                  <Bar value={a.health} tone={scoreTone(a.score)} />
                  <span className="num w-11 shrink-0 text-right font-mono text-xs">{a.score > 0 ? '+' : ''}{a.score}</span>
                  <ChevronDown size={13} className="shrink-0 text-[var(--text-faint)]" />
                </summary>
                <div className="border-t border-[var(--border)] px-2.5 py-2">
                  <div className="mb-1.5 flex flex-wrap items-center gap-1.5">
                    <Chip tone="neutral">{p.name}</Chip>
                    <Chip tone="neutral">{p.star}</Chip>
                    <Chip tone="neutral">{p.door}</Chip>
                    {a.defects.map((d, i) => (
                      <Chip key={i} tone="neg">{d.kind}</Chip>
                    ))}
                    <span className="text-2xs text-[var(--text-faint)]">{a.basis}</span>
                  </div>
                  <div className="space-y-1">
                    {p.breakdown.map((it, i) => (
                      <div key={i} className="flex items-start gap-2 text-2xs leading-4">
                        <span
                          className={cx(
                            'num w-9 shrink-0 text-right font-mono',
                            it.points > 0 ? 'text-[var(--pos)]' : it.points < 0 ? 'text-[var(--neg)]' : 'text-[var(--text-faint)]',
                          )}
                        >
                          {it.points > 0 ? '+' : ''}
                          {it.points}
                        </span>
                        <span className="min-w-0 flex-1">
                          <span className="text-[var(--text-dim)]">{it.label}</span>
                          <span className="text-[var(--text-faint)]"> — {it.note}</span>
                        </span>
                      </div>
                    ))}
                  </div>
                  <button
                    type="button"
                    onClick={() => onSelectGong(a.gong)}
                    className="mt-2 text-2xs text-[var(--accent)] hover:underline"
                  >
                    在盘面定位该宫 →
                  </button>
                </div>
              </details>
            );
          })}
        </div>
      </Panel>

      {/* ---------------- ③ 核心矛盾 + 破局策略 ---------------- */}
      <Panel className="p-4">
        <SectionLabel right={<Chip tone="accent">③ 诊断</Chip>}>③ 核心矛盾与破局策略</SectionLabel>
        <div
          className={cx(
            'mt-2 rounded-lg border-l-2 bg-[var(--bg-elev-2)] p-3',
            inference.contradiction.kind === 'conflict'
              ? 'border-l-[var(--neg)]'
              : inference.contradiction.kind === 'support'
                ? 'border-l-[var(--pos)]'
                : 'border-l-[var(--text-faint)]',
          )}
        >
          <div className="flex items-start gap-2">
            <TrendingUp size={14} className="mt-0.5 shrink-0 text-[var(--text-faint)]" />
            <p className="text-xs font-semibold leading-5">{inference.contradiction.title}</p>
          </div>
          {inference.contradiction.patternId ? (
            <div className="mt-1.5">
              <Chip tone="accent">
                范式{inference.contradiction.patternId} · {inference.contradiction.patternName}
              </Chip>
            </div>
          ) : null}
          <p className="mt-1.5 text-2xs leading-5 text-[var(--text-dim)]">{inference.contradiction.detail}</p>
          {inference.contradiction.genericTitle ? (
            <details className="mt-2">
              <summary className="text-2xs text-[var(--text-faint)]">通用背离算法输出（不依赖范式库，可对照）</summary>
              <p className="mt-1 text-2xs leading-5 text-[var(--text-dim)]">{inference.contradiction.genericTitle}</p>
              <p className="mt-0.5 text-2xs leading-5 text-[var(--text-faint)]">{inference.contradiction.genericDetail}</p>
            </details>
          ) : null}
        </div>

        {inference.mediators.length ? (
          <div className="mt-2 space-y-1.5">
            {inference.mediators.map((m, i) => (
              <div key={`${m.element}-${i}`} className="rounded-lg border border-[var(--border)] bg-[var(--bg-elev-2)] p-2.5">
                <div className="flex flex-wrap items-center gap-1.5">
                  <Chip tone="accent">通关算子 · {m.element}</Chip>
                  <span className="text-2xs text-[var(--text-dim)]">
                    {m.from} 克 {m.to}
                  </span>
                  <span className="num ml-auto font-mono text-2xs text-[var(--text-faint)]">
                    {m.gongName} · 能量 {m.score}
                  </span>
                </div>
                <p className="mt-1 text-2xs leading-5 text-[var(--text-dim)]">{m.text}</p>
                <p className="mt-0.5 text-2xs leading-5 text-[var(--text-faint)]">
                  {m.role}：{m.examples}
                </p>
              </div>
            ))}
          </div>
        ) : null}

        <div className="mt-3 space-y-2">
          {inference.strategies.map((s, i) => (
            <div key={i} className="rounded-lg border border-[var(--border)] p-2.5">
              <div className="flex items-start gap-2">
                <Chip tone={s.tag === '止损' ? 'neg' : s.tag === '通关' ? 'accent' : 'warn'}>{s.tag}</Chip>
                <p className="text-xs font-medium leading-5">{s.title}</p>
              </div>
              <p className="mt-1 text-2xs leading-5 text-[var(--text-dim)]">{s.detail}</p>
            </div>
          ))}
        </div>
      </Panel>

      {/* ---------------- ④ 应期时间窗口 ---------------- */}
      <Panel className="p-4">
        <SectionLabel right={<Chip tone="accent">④ 应期</Chip>}>④ 应期时间窗口</SectionLabel>
        <p className="mt-1 text-2xs text-[var(--text-faint)]">
          以起局日 {chart.solarText.slice(0, 10)} 为起点，向后扫描 75 天内的日支。空亡看冲填、入墓看冲库、马星看动。
        </p>
        <div className="mt-2 space-y-2">
          {inference.timing.map((t, i) => (
            <div key={i} className="rounded-lg border border-[var(--border)] bg-[var(--bg-elev-2)] p-2.5">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-medium">{t.label}</span>
                <span className="font-mono text-2xs text-[var(--text-faint)]">{t.zhi}</span>
              </div>
              <div className="mt-1.5 flex flex-wrap gap-1">
                {t.dates.length ? (
                  t.dates.map((d) => (
                    <span key={d} className="num rounded bg-[var(--accent-soft)] px-1.5 py-0.5 font-mono text-2xs text-[var(--accent)]">
                      {d}
                    </span>
                  ))
                ) : (
                  <span className="text-2xs text-[var(--text-faint)]">75 天内未出现该日支</span>
                )}
              </div>
              <p className="mt-1.5 text-2xs leading-4 text-[var(--text-faint)]">{t.reason}</p>
            </div>
          ))}
        </div>
      </Panel>
    </div>
  );
}
