import { ChevronDown, Compass, ShieldAlert, TrendingUp } from 'lucide-react';
import type { Inference, QimenChart } from '../engine/types';
import { Chip, Panel, SectionLabel, cx, scoreTone, type Tone } from './ui';

interface Props {
  chart: QimenChart;
  inference: Inference;
  semantic: boolean;
  onSelectGong: (g: number) => void;
}

const S = ({ children }: { children: React.ReactNode }) => (
  <details className="rounded-lg border border-[var(--border)] px-3 py-2">
    <summary className="flex cursor-pointer items-center justify-between text-2xs text-[var(--text-faint)]">
      <span>算式溯源</span>
      <ChevronDown size={13} />
    </summary>
    <div className="mt-1.5 space-y-1 text-2xs leading-5 text-[var(--text-dim)]">{children}</div>
  </details>
);

function stateOf(score: number): string {
  if (score >= 30) return '很顺';
  if (score >= 10) return '算顺';
  if (score > -10) return '不功不过';
  if (score > -30) return '有点吃瘪';
  return '很糟';
}

export function Cascade({ chart, inference, onSelectGong }: Props) {
  const pred = inference.prediction;
  const yes = pred.verdict === 'yes';
  const stateTone: Tone = pred.state === 'go' ? 'pos' : pred.state === 'nogo' ? 'neg' : 'warn';
  const stateCode = pred.state === 'go' ? 'GO' : pred.state === 'nogo' ? 'NO-GO' : 'CONDITIONAL HOLD';
  const isLostScenario = inference.scenario === 'lost';
  const stateTitle =
    pred.state === 'go'
      ? isLostScenario
        ? '还在原处，按下面的位置去找'
        : '可以推进'
      : pred.state === 'nogo'
        ? isLostScenario
          ? '不乐观，东西多半已被挪走'
          : '停手，这一局不成'
        : '拉锯挂起 · 需前置破局';

  return (
    <div className="space-y-3">
      {/* ---------------- 主结论 · 三态战术门 ---------------- */}
      <Panel className="overflow-hidden">
        <div className="flex items-center justify-between border-b border-[var(--border)] px-4 py-2.5">
          <SectionLabel>主结论 · 三态战术门</SectionLabel>
          <div className="flex items-center gap-1.5">
            <Chip tone={stateTone}>{stateCode}</Chip>
            <Chip tone="accent">{inference.scenarioLabel}</Chip>
          </div>
        </div>
        <div className="p-4">
          <p className={cx('text-lg font-semibold leading-7', pred.state === 'hold' ? 'text-[var(--warn)]' : '')}>
            {stateTitle}
          </p>

          {pred.state === 'hold' && pred.hold ? (
            <div className="mt-2 space-y-1.5 rounded-lg border-l-2 border-l-[var(--warn)] bg-[var(--bg-elev-2)] p-3">
              <p className="text-xs leading-5">{pred.hold.conflict}</p>
              <p className="text-xs font-semibold leading-5 text-[var(--warn)]">{pred.hold.release}</p>
            </div>
          ) : (
            <p className="mt-1 text-xs leading-5 text-[var(--text-dim)]">
              {pred.state === 'go'
                ? '盘面站在你这边，按计划推进；关键动作压在应期窗口里做。'
                : '盘面不站在你这边：硬推只会把资源烧成沉没成本，先停手、先把短板补掉。'}
            </p>
          )}

          {pred.gateNote ? <p className="mt-2 text-xs leading-5 text-[var(--text-dim)]">{pred.gateNote}</p> : null}

          <div className="mt-3">
            <S>
              <p>
                方向概率 p = {(pred.probability * 100).toFixed(1)}%（{yes ? '成' : '败'}）；置信度（信号清晰度）= {pred.confidence}%
              </p>
              <p>
                加权结构分 S = {pred.weightedScore}；跨宫生克矢量 = {pred.vector >= 0 ? '+' : ''}
                {pred.vector}（{pred.vectorNote}）
              </p>
              {pred.shortBoard ? (
                <p className="text-[var(--warn)]">
                  木桶熔断 −{pred.shortBoard.penalty}：{pred.shortBoard.reason}
                </p>
              ) : null}
              {pred.patternLocked ? <p>范式{pred.patternLocked} 已锁定：p ≤ 0.32</p> : null}
              <ol className="mt-1 space-y-1 pl-4">
                {pred.rationale.map((r, i) => (
                  <li key={i} className="list-decimal">
                    {r}
                  </li>
                ))}
              </ol>
              <p className="pt-1 text-[var(--text-faint)]">
                概率 = 这件事成的可能性；置信度 = 信号清晰度（与概率解耦，50% 才是瞎猜）。三态门：p &gt; 62% 为 GO，p &lt; 38% 为
                NO-GO，中间为 CONDITIONAL HOLD。
              </p>
            </S>
          </div>
        </div>
      </Panel>

      {/* ---------------- 先说人话 ---------------- */}
      <Panel className="p-4">
        <SectionLabel right={<Chip tone="accent">大白话</Chip>}>几句话讲清楚</SectionLabel>
        <p className="mt-2 text-[15px] font-medium leading-6">{inference.narrative.oneLine}</p>
        <div className="mt-3 space-y-1.5">
          {inference.narrative.chain.map((c, i) => (
            <div key={i} className="flex gap-2 rounded-lg bg-[var(--bg-elev-2)] px-2.5 py-2">
              <span className="num mt-0.5 shrink-0 font-mono text-2xs text-[var(--text-faint)]">{i + 1}</span>
              <div className="min-w-0">
                <p className="text-2xs font-semibold text-[var(--text-dim)]">{c.label}</p>
                <p className="mt-0.5 text-xs leading-5">{c.text}</p>
              </div>
            </div>
          ))}
        </div>
        <p className="mt-2 text-2xs leading-5 text-[var(--text-faint)]">
          {inference.narrative.action} ｜ 上面的结论已封存，到期只录 True / False。
        </p>
      </Panel>

      {/* ---------------- 寻物专属：三维物理寻址雷达 ---------------- */}
      {inference.radar ? (
        <Panel className="p-4">
          <SectionLabel right={<Chip tone="accent">寻物专属</Chip>}>三维物理寻址雷达</SectionLabel>
          <div className="mt-2 flex items-start gap-2 rounded-lg border-l-2 border-l-[var(--accent)] bg-[var(--bg-elev-2)] p-3">
            <Compass size={15} className="mt-0.5 shrink-0 text-[var(--text-faint)]" />
            <div className="min-w-0 space-y-2">
              <p className="text-xs leading-5 font-medium">{inference.radar.displacementText}</p>
              <div className="grid gap-1.5 text-xs leading-5">
                <div>
                  <span className="text-[var(--text-faint)]">方位 · </span>
                  {inference.radar.direction}
                </div>
                <div>
                  <span className="text-[var(--text-faint)]">高低 · </span>
                  {inference.radar.heightText}
                </div>
                <div>
                  <span className="text-[var(--text-faint)]">容器 · </span>
                  {inference.radar.container}
                </div>
              </div>
              <p className="text-2xs leading-4 text-[var(--text-faint)]">{inference.radar.note}</p>
            </div>
          </div>
        </Panel>
      ) : null}

      {/* ---------------- ① 全局门控扫描 ---------------- */}
      <Panel className="p-4">
        <SectionLabel
          right={
            <div className="flex items-center gap-1">
              {inference.shortCircuit ? <Chip tone="neg">一票否决短路</Chip> : null}
              <Chip
                tone={
                  inference.gatesSummary.tone === 'ok' ? 'pos' : inference.gatesSummary.tone === 'warn' ? 'warn' : 'neg'
                }
              >
                ① 门控
              </Chip>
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
          {inference.gates
            .filter((g) => g.hit)
            .map((g) => (
              <div
                key={g.id}
                className={cx(
                  'rounded-lg border px-2.5 py-2',
                  g.severity === 'critical'
                    ? 'border-[var(--neg)] bg-[var(--neg-soft)]'
                    : g.severity === 'warn'
                      ? 'border-[var(--warn)] bg-[var(--warn-soft)]'
                      : 'border-[var(--border)] bg-[var(--bg-elev-2)]',
                )}
              >
                <div className="flex items-center gap-2">
                  <span
                    className={cx(
                      'h-1.5 w-1.5 shrink-0 rounded-full',
                      g.severity === 'critical' ? 'bg-[var(--neg)]' : g.severity === 'warn' ? 'bg-[var(--warn)]' : 'bg-[var(--accent)]',
                    )}
                  />
                  <span className="text-xs font-medium">{g.name}</span>
                </div>
                <p className="mt-1 pl-3.5 text-2xs leading-4 text-[var(--text-dim)]">{g.detail}</p>
                {g.hit ? <p className="mt-0.5 pl-3.5 text-2xs leading-4 text-[var(--text-faint)]">→ {g.semantic}</p> : null}
              </div>
            ))}
        </div>
      </Panel>

      {/* ---------------- ② 用神体检 ---------------- */}
      <Panel className="p-4">
        <SectionLabel right={<Chip tone="accent">② 用神</Chip>}>② 用神体检（谁在帮忙、谁在拖后腿）</SectionLabel>
        <div className="mt-2 space-y-1">
          {inference.anchors.map((a) => (
            <details key={a.id} className="rounded-lg border border-[var(--border)] bg-[var(--bg-elev-2)]">
              <summary className="flex cursor-pointer items-center gap-2 px-2.5 py-2">
                <span className="w-[5.5rem] shrink-0 truncate text-xs font-medium">{a.semantic}</span>
                <span className="w-16 shrink-0 text-2xs text-[var(--text-faint)]">{chart.palaces[a.gong].name}</span>
                <Chip tone={scoreTone(a.score)} className="shrink-0">
                  {stateOf(a.score)}
                </Chip>
                <span className="min-w-0 flex-1 truncate text-2xs text-[var(--text-dim)]">
                  {a.defects.length ? a.defects.map((d) => d.semantic).join('、') : '没有明显毛病'}
                </span>
                <ChevronDown size={13} className="shrink-0 text-[var(--text-faint)]" />
              </summary>
              <div className="border-t border-[var(--border)] px-2.5 py-2">
                <div className="mb-1.5 flex flex-wrap items-center gap-1.5">
                  <Chip tone="neutral">{chart.palaces[a.gong].star}</Chip>
                  <Chip tone="neutral">{chart.palaces[a.gong].door}</Chip>
                  <Chip tone="neutral">{chart.palaces[a.gong].shen}</Chip>
                  <span className="text-2xs text-[var(--text-faint)]">{a.basis}</span>
                </div>
                <div className="space-y-1">
                  {chart.palaces[a.gong].breakdown.map((it, i) => (
                    <div key={i} className="flex items-start gap-2 text-2xs leading-4">
                      <span
                        className={cx(
                          'num w-8 shrink-0 text-right font-mono',
                          it.points >= 0 ? 'text-[var(--pos)]' : 'text-[var(--neg)]',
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
                <div className="mt-2 flex items-center justify-between">
                  <span className="num font-mono text-2xs text-[var(--text-faint)]">
                    能量 {a.score} · 健康度 {a.health} · 权重 {a.weight.toFixed(2)}
                  </span>
                  <button
                    type="button"
                    onClick={() => onSelectGong(a.gong)}
                    className="text-2xs text-[var(--accent)] hover:underline"
                  >
                    在盘面定位该宫 →
                  </button>
                </div>
              </div>
            </details>
          ))}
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
          {inference.contradiction.evidence ? (
            <div className="mt-2">
              <S>
                <p>{inference.contradiction.evidence}</p>
              </S>
            </div>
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
                  <span className="ml-auto text-2xs text-[var(--text-faint)]">{m.gongName}</span>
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
        <SectionLabel right={<Chip tone="accent">④ 应期</Chip>}>④ 应期窗口 · 只钉这一局的关键日</SectionLabel>
        <p className="mt-1 text-2xs text-[var(--text-faint)]">
          只对本案真正带空 / 墓的核心用神算冲填、冲墓日；没有空墓则退到时干宫值日与马星动日，最多留两条。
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
                    <span
                      key={d}
                      className="num rounded bg-[var(--accent-soft)] px-1.5 py-0.5 font-mono text-2xs text-[var(--accent)]"
                    >
                      {d}
                    </span>
                  ))
                ) : (
                  <span className="text-2xs text-[var(--text-faint)]">75 天内未出现该日支</span>
                )}
              </div>
              <p className="mt-1.5 text-2xs leading-4 text-[var(--text-dim)]">{t.reason}</p>
              {t.action ? (
                <p className="mt-1 text-2xs leading-4 font-medium text-[var(--accent)]">→ {t.action}</p>
              ) : null}
            </div>
          ))}
        </div>
      </Panel>
    </div>
  );
}
