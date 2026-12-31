import { useMemo, useState } from 'react';
import { CheckCircle2, Clock, Trash2, XCircle } from 'lucide-react';
import type { CaseRecord } from '../lib/storage';
import { isHit, summarize } from '../lib/stats';
import { Bar, Chip, Panel, SectionLabel, Stat, Switch, cx } from './ui';

interface Props {
  cases: CaseRecord[];
  onUpdate: (rec: CaseRecord) => void;
  onDelete: (id: string) => void;
}

function fmtTime(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  const p = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}`;
}

function RecordCard({ rec, onUpdate, onDelete }: { rec: CaseRecord; onUpdate: (r: CaseRecord) => void; onDelete: (id: string) => void }) {
  const [note, setNote] = useState(rec.reviewNote);
  const [choice, setChoice] = useState<boolean | null>(rec.result);
  const closed = rec.result !== null;
  const hit = closed ? isHit(rec) : false;
  const predYes = rec.prediction === 'yes';

  return (
    <div className="rounded-xl border border-[var(--border)] bg-[var(--bg-elev)] p-4">
      <div className="flex flex-wrap items-start gap-2">
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-1.5">
            <Chip tone="accent">{rec.scenarioLabel}</Chip>
            {closed ? (
              <Chip tone={hit ? 'pos' : 'neg'}>
                {hit ? '命中' : '未命中'} · 实际{rec.result ? 'True' : 'False'}
              </Chip>
            ) : (
              <Chip tone="warn">
                <Clock size={10} /> 待核验
              </Chip>
            )}
            {rec.source === 'sandbox' ? <Chip tone="neutral">沙盒示例</Chip> : null}
            {rec.flags.map((f) => (
              <Chip key={f} tone="warn">
                {f}
              </Chip>
            ))}
          </div>
          <p className="mt-2 text-sm font-medium leading-6">{rec.question}</p>
          <div className="num mt-1.5 flex flex-wrap gap-x-3 gap-y-1 font-mono text-2xs text-[var(--text-faint)]">
            <span>起局 {rec.chartText || rec.chartTime.replace('T', ' ')}</span>
            <span>{rec.juText}</span>
            <span>{rec.pillars}</span>
            <span>{rec.zhiFu}</span>
            <span>{rec.zhiShi}</span>
            <span>旬空 {rec.xunKong}</span>
            <span>截止 {rec.deadline || '—'}</span>
          </div>
        </div>

        <div className="flex shrink-0 flex-col items-end gap-1">
          <div className="flex items-center gap-1.5">
            <span className={cx('text-sm font-bold', predYes ? 'text-[var(--pos)]' : 'text-[var(--neg)]')}>预测 {predYes ? '成' : '败'}</span>
            <span className="num font-mono text-xs text-[var(--text-dim)]">{(rec.probability * 100).toFixed(1)}%</span>
          </div>
          <span className="num font-mono text-2xs text-[var(--text-faint)]">置信度 {rec.confidence}% · S={rec.weightedScore}</span>
          <button
            type="button"
            className="mt-1 text-[var(--text-faint)] hover:text-[var(--neg)]"
            title="删除该案例"
            onClick={() => {
              if (window.confirm('删除这条案例？该操作不可撤销。')) onDelete(rec.id);
            }}
          >
            <Trash2 size={14} />
          </button>
        </div>
      </div>

      {rec.headline ? (
        <p className="mt-3 rounded-lg border-l-2 border-l-[var(--border-strong)] bg-[var(--bg-elev-2)] px-3 py-2 text-2xs leading-5 text-[var(--text-dim)]">
          {rec.headline}
        </p>
      ) : null}

      <div className="mt-2 flex flex-wrap gap-1.5">
        {rec.anchors.map((a) => (
          <span key={a.label} className="rounded-md border border-[var(--border)] bg-[var(--bg-elev-2)] px-1.5 py-0.5 text-2xs">
            {a.semantic} <span className="text-[var(--text-faint)]">{a.gongName}</span>{' '}
            <span className={cx('num font-mono', a.score > 0 ? 'text-[var(--pos)]' : a.score < 0 ? 'text-[var(--neg)]' : 'text-[var(--text-faint)]')}>
              {a.score > 0 ? '+' : ''}
              {a.score}
            </span>
          </span>
        ))}
      </div>

      <details className="mt-2 rounded-lg border border-[var(--border)] bg-[var(--bg-elev-2)]">
        <summary className="px-3 py-2 text-2xs text-[var(--text-dim)]">展开：门控 / 策略 / 应期 / 快照</summary>
        <div className="space-y-2 border-t border-[var(--border)] px-3 py-2 text-2xs leading-5 text-[var(--text-dim)]">
          <div>
            <span className="text-[var(--text-faint)]">门控命中：</span>
            {rec.gates.length ? rec.gates.join('、') : '无'}
          </div>
          <div>
            <span className="text-[var(--text-faint)]">破局策略：</span>
            <ul className="mt-1 space-y-0.5 pl-3">
              {rec.strategies.map((s, i) => (
                <li key={i} className="list-disc">
                  {s}
                </li>
              ))}
            </ul>
          </div>
          <div>
            <span className="text-[var(--text-faint)]">应期窗口：</span>
            <ul className="mt-1 space-y-0.5 pl-3">
              {rec.timing.map((t, i) => (
                <li key={i} className="list-disc">
                  {t}
                </li>
              ))}
            </ul>
          </div>
          <div className="num font-mono text-[var(--text-faint)]">
            封存 {fmtTime(rec.createdAt)} · 引擎 {rec.engineVersion} · {rec.xunShou} · 驿马 {rec.maXing}
          </div>
        </div>
      </details>

      {/* 录入真实结果 */}
      <div className="mt-3 border-t border-[var(--border)] pt-3">
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-2xs font-semibold uppercase tracking-wider text-[var(--text-faint)]">录入真实结果</span>
          <div className="flex gap-1.5">
            <button
              type="button"
              onClick={() => setChoice(true)}
              className={cx(
                'inline-flex items-center gap-1 rounded-md border px-2 py-1 text-2xs font-medium',
                choice === true ? 'border-[var(--pos)] bg-[var(--pos-soft)] text-[var(--pos)]' : 'border-[var(--border)] text-[var(--text-dim)]',
              )}
            >
              <CheckCircle2 size={12} /> True（达成）
            </button>
            <button
              type="button"
              onClick={() => setChoice(false)}
              className={cx(
                'inline-flex items-center gap-1 rounded-md border px-2 py-1 text-2xs font-medium',
                choice === false ? 'border-[var(--neg)] bg-[var(--neg-soft)] text-[var(--neg)]' : 'border-[var(--border)] text-[var(--text-dim)]',
              )}
            >
              <XCircle size={12} /> False（未达成）
            </button>
          </div>
          {closed ? <span className="text-2xs text-[var(--text-faint)]">已结案于 {rec.closedAt ? fmtTime(rec.closedAt) : '—'}</span> : null}
        </div>
        <textarea
          className="field mt-2 min-h-[56px] resize-y text-2xs"
          placeholder="复盘笔记：为什么命中 / 为什么失手？哪条结构读错了？"
          value={note}
          onChange={(e) => setNote(e.target.value)}
        />
        <button
          type="button"
          className="btn btn-primary mt-2"
          disabled={choice === null || (closed && choice === rec.result && note === rec.reviewNote)}
          onClick={() =>
            onUpdate({
              ...rec,
              result: choice,
              reviewNote: note,
              closedAt: closed ? rec.closedAt ?? new Date().toISOString() : new Date().toISOString(),
            })
          }
        >
          {closed ? '更新结案记录' : '保存结案记录'}
        </button>
      </div>
    </div>
  );
}

export function Ledger({ cases, onUpdate, onDelete }: Props) {
  // V2.1：默认只看个人真实案例，避免预置沙盒示例污染胜率仪表盘
  const [onlyReal, setOnlyReal] = useState(true);
  const sandboxTotal = useMemo(() => cases.filter((c) => c.source === 'sandbox').length, [cases]);
  const scoped = useMemo(() => (onlyReal ? cases.filter((c) => c.source !== 'sandbox') : cases), [cases, onlyReal]);
  const s = useMemo(() => summarize(scoped), [scoped]);
  const [filter, setFilter] = useState<'all' | 'pending' | 'closed' | 'wrong'>('all');

  const list = useMemo(() => {
    const sorted = [...scoped].sort((a, b) => (a.createdAt < b.createdAt ? 1 : -1));
    if (filter === 'pending') return sorted.filter((c) => c.result === null);
    if (filter === 'closed') return sorted.filter((c) => c.result !== null);
    if (filter === 'wrong') return sorted.filter((c) => c.result !== null && !isHit(c));
    return sorted;
  }, [scoped, filter]);

  return (
    <div className="space-y-3">
      {/* 仪表盘 */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <Stat label="累计有效样本数 N" value={s.judged} sub={`待核验 ${s.pending} 条 · 总记录 ${s.total} 条`} />
        <Stat
          label="模型综合预测胜率"
          value={s.winRate === null ? '—' : `${(s.winRate * 100).toFixed(1)}%`}
          sub={
            s.winRate === null
              ? '尚无结案样本'
              : `命中 ${s.hits} / ${s.judged} · Wilson 95% CI ${(s.ciLow * 100).toFixed(1)}%–${(s.ciHigh * 100).toFixed(1)}%`
          }
          tone={s.winRate === null ? undefined : s.winRate > 0.5 ? 'pos' : 'neg'}
        />
        <Stat
          label="相对 50% 随机概率"
          value={`${s.liftPp >= 0 ? '+' : ''}${s.liftPp.toFixed(1)} pp`}
          sub={
            s.judged === 0
              ? '需要至少 1 条结案样本'
              : `z = ${s.zScore.toFixed(2)} · ${s.significant ? '达到 95% 显著性' : '未达 95% 显著性（|z| ≤ 1.96）'}`
          }
          tone={s.liftPp > 0 ? 'pos' : s.liftPp < 0 ? 'neg' : undefined}
        />
        <Stat
          label="平均置信度 / Brier"
          value={s.avgConfidence === null ? '—' : `${s.avgConfidence.toFixed(1)}%`}
          sub={
            s.brier === null
              ? 'Brier 越小越好，0.25 = 抛硬币'
              : `Brier ${s.brier.toFixed(3)} · 低于 0.25 才算真有信息量`
          }
        />
      </div>

      {/* 统计口径开关 */}
      <Panel className="flex flex-wrap items-center justify-between gap-2 p-3">
        <Switch
          checked={onlyReal}
          onChange={setOnlyReal}
          label="仅统计个人真实案例（排除沙盒示例）"
          hint="关掉后把预置的沙盒测试题一起算进胜率"
        />
        <span className="text-2xs text-[var(--text-faint)]">
          {sandboxTotal === 0
            ? '账本里没有沙盒示例样本'
            : onlyReal
              ? `已排除 ${sandboxTotal} 条沙盒示例，当前样本 ${s.judged} 条已结案`
              : `当前含 ${sandboxTotal} 条沙盒示例样本`}
        </span>
      </Panel>

      {/* 按场景胜率 */}
      <Panel className="p-4">
        <SectionLabel right={s.sandboxCount > 0 ? <Chip tone="neutral">含 {s.sandboxCount} 条沙盒示例样本</Chip> : undefined}>
          按场景分类的胜率对比
        </SectionLabel>
        {s.scenes.length === 0 ? (
          <p className="mt-2 text-2xs leading-5 text-[var(--text-faint)]">
            还没有结案样本。去「新建推演」封存一次预测，或到「沙盒学习题库」把两个标准案例写入账本，这里就会开始统计。
          </p>
        ) : (
          <div className="mt-3 space-y-2.5">
            {s.scenes.map((sc) => (
              <div key={sc.label} className="flex items-center gap-3">
                <span className="w-28 shrink-0 truncate text-xs">{sc.label}</span>
                <div className="relative h-2 flex-1 overflow-hidden rounded-full bg-[var(--bg-elev-3)]">
                  <div className="absolute inset-y-0 left-1/2 w-px bg-[var(--border-strong)]" />
                  <Bar value={sc.rate * 100} tone={sc.rate > 0.5 ? 'pos' : sc.rate < 0.5 ? 'neg' : 'neutral'} height="h-2" />
                </div>
                <span className="num w-24 shrink-0 text-right font-mono text-2xs text-[var(--text-dim)]">
                  {sc.hits}/{sc.n} · {(sc.rate * 100).toFixed(0)}%
                </span>
              </div>
            ))}
            <p className="text-2xs leading-4 text-[var(--text-faint)]">竖线 = 50% 随机基线。样本量小的时候，单条结果就能让胜率大幅跳动——先看置信区间，再看胜率。</p>
          </div>
        )}
      </Panel>

      {/* 列表 */}
      <div className="flex items-center gap-2">
        {(
          [
            ['all', `全部 ${scoped.length}`],
            ['pending', `待核验 ${s.pending}`],
            ['closed', `已结案 ${s.closed}`],
            ['wrong', `错题本 ${s.closed - (s.hits ?? 0)}`],
          ] as const
        ).map(([k, label]) => (
          <button
            key={k}
            type="button"
            onClick={() => setFilter(k)}
            className={cx(
              'rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors',
              filter === k
                ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)]'
                : 'border-[var(--border)] bg-[var(--bg-elev)] text-[var(--text-dim)]',
            )}
          >
            {label}
          </button>
        ))}
      </div>

      {list.length === 0 ? (
        <Panel className="p-8 text-center">
          <p className="text-sm text-[var(--text-dim)]">账本为空</p>
          <p className="mt-1 text-2xs text-[var(--text-faint)]">
            在「新建推演」里封存一次预测，或在「沙盒学习题库」里把标准案例写入账本。
          </p>
        </Panel>
      ) : (
        <div className="space-y-3">
          {list.map((rec) => (
            <RecordCard key={rec.id} rec={rec} onUpdate={onUpdate} onDelete={onDelete} />
          ))}
        </div>
      )}
    </div>
  );
}
