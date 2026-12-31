import { useEffect, useMemo, useState } from 'react';
import { Lock, PlayCircle, RotateCcw, ShieldCheck } from 'lucide-react';
import { buildChart } from '../engine/qimenEngine';
import { interpret, SCENARIO_LIST, SCENARIOS } from '../engine/interpret';
import type { ScenarioKey } from '../engine/types';
import { addDaysDate, buildRecord, parseLocalInput, toLocalInput, type Draft } from '../lib/record';
import type { CaseRecord } from '../lib/storage';
import { Cascade } from './Cascade';
import { Inspector, type Selection } from './Inspector';
import { PalaceGrid } from './PalaceGrid';
import { Chip, Panel, SectionLabel, Switch, cx } from './ui';

interface Props {
  draft: Draft | null;
  onLock: (d: Draft) => void;
  onReset: () => void;
  onSeal: (rec: CaseRecord) => void;
  onGoLedger: () => void;
  sealed: CaseRecord | null;
  semantic: boolean;
  onSemanticChange: (v: boolean) => void;
  spotlight: boolean;
  onSpotlightChange: (v: boolean) => void;
}

/** V2.1：无法证伪的模糊词（命中即拦，不再要求问题里必须出现阿拉伯数字） */
const VAGUE_WORDS = ['运势', '顺利', '好不好', '怎么样'];

export function Workbench({
  draft,
  onLock,
  onReset,
  onSeal,
  onGoLedger,
  sealed,
  semantic,
  onSemanticChange,
  spotlight,
  onSpotlightChange,
}: Props) {
  const [chartTime, setChartTime] = useState<string>(draft?.chartTime ?? toLocalInput(new Date()));
  const [scenario, setScenario] = useState<ScenarioKey>(draft?.scenario ?? 'business');
  const [question, setQuestion] = useState<string>(draft?.question ?? '');
  const [deadline, setDeadline] = useState<string>(draft?.deadline ?? addDaysDate(new Date(), 30));
  const [selection, setSelection] = useState<Selection>({ kind: 'palace', gong: 1 });
  const [armed, setArmed] = useState(false);

  useEffect(() => {
    if (draft) {
      setChartTime(draft.chartTime);
      setScenario(draft.scenario);
      setQuestion(draft.question);
      setDeadline(draft.deadline);
      setArmed(false);
    }
  }, [draft]);

  const chart = useMemo(() => (draft ? buildChart(parseLocalInput(draft.chartTime)) : null), [draft]);
  const inference = useMemo(() => (chart && draft ? interpret(chart, draft.scenario) : null), [chart, draft]);

  useEffect(() => {
    if (inference) {
      setSelection({ kind: 'palace', gong: inference.anchors[0].gong });
      setArmed(false);
    }
  }, [inference]);

  /* ------------------------- 事前契约网关（未锁定） ------------------------- */
  if (!draft || !chart || !inference) {
    const errors: string[] = [];
    const qt = question.trim();
    if (!chartTime) errors.push('缺少起局时间');
    if (!qt) errors.push('缺少问题描述：必须先写下可被证伪的二元问句');
    else {
      if (qt.replace(/\s+/g, '').length < 6) errors.push('问题太短：至少写满 6 个字，把结论收成一句能被证伪的是非问句');
      if (!/[？?]$/.test(qt)) errors.push('问题需以问号收尾（写成「能否 / 是否 ……？」）');
      const vague = VAGUE_WORDS.find((w) => qt.includes(w));
      if (vague) errors.push(`别用「${vague}」这类无法证伪的模糊词——换成具体对象 + 时间节点 + 能 / 不能的结论`);
    }
    if (!deadline) errors.push('缺少预期核验截止日期');
    if (deadline && chartTime && deadline < chartTime.slice(0, 10)) errors.push('截止日期早于起局日期');

    const scen = SCENARIOS[scenario];

    return (
      <div className="mx-auto max-w-3xl space-y-3">
        <Panel className="p-5">
          <div className="flex items-start justify-between gap-3">
            <div>
              <h2 className="text-base font-semibold">事前契约网关</h2>
              <p className="mt-0.5 text-xs leading-5 text-[var(--text-dim)]">
                先写死问题、场景、截止日，再让机器出结论 —— 顺序反了就是马后炮。
              </p>
            </div>
            <Chip tone="accent">步骤 1 / 2</Chip>
          </div>

          <div className="mt-4 grid gap-3 md:grid-cols-2">
            <label className="block">
              <span className="mb-1 block text-2xs font-semibold uppercase tracking-wider text-[var(--text-faint)]">
                ① 起局时间（默认当前正时 · 支持手动选时间复盘）
              </span>
              <input type="datetime-local" className="field num" value={chartTime} onChange={(e) => setChartTime(e.target.value)} />
              <span className="mt-1 block text-2xs text-[var(--text-faint)]">按北京时间（东八区标准时）排盘，不做真太阳时换算。</span>
            </label>

            <label className="block">
              <span className="mb-1 block text-2xs font-semibold uppercase tracking-wider text-[var(--text-faint)]">② 决策场景分类</span>
              <select className="field" value={scenario} onChange={(e) => setScenario(e.target.value as ScenarioKey)}>
                {SCENARIO_LIST.map((s) => (
                  <option key={s.key} value={s.key}>
                    {s.label} — {s.desc}
                  </option>
                ))}
              </select>
              <span className="mt-1 block text-2xs text-[var(--text-faint)]">选定即锁死用神宫位指针，起局后不可改。</span>
            </label>
          </div>

          <label className="mt-3 block">
            <span className="mb-1 block text-2xs font-semibold uppercase tracking-wider text-[var(--text-faint)]">
              ③ 可二元证伪的问题描述（必填）
            </span>
            <textarea
              className="field min-h-[84px] resize-y"
              value={question}
              onChange={(e) => setQuestion(e.target.value)}
              placeholder={`例：${scen.questionExample}`}
            />
            <span className="mt-1 block text-2xs text-[var(--text-faint)]">
              合格写法 = 时间节点 + 能 / 不能的结论 + 问号收尾（截止日已单独锁定，问题里不必写数字）。像“下周五前能把耳机找回来吗？”就算合格。
            </span>
          </label>

          <label className="mt-3 block md:w-1/2">
            <span className="mb-1 block text-2xs font-semibold uppercase tracking-wider text-[var(--text-faint)]">④ 预期核验截止日期</span>
            <input type="date" className="field num" value={deadline} onChange={(e) => setDeadline(e.target.value)} />
          </label>

          <div className="mt-4 rounded-lg border border-[var(--border)] bg-[var(--bg-elev-2)] p-3">
            <div className="text-2xs font-semibold uppercase tracking-wider text-[var(--text-faint)]">
              选定「{scen.label}」后自动锁死的用神宫位
            </div>
            <div className="mt-2 flex flex-wrap gap-1.5">
              {scen.anchors.map((a) => (
                <span key={a.id} className="rounded-md border border-[var(--border)] bg-[var(--bg-elev)] px-2 py-1 text-2xs">
                  <span className="font-medium">{a.label}</span>
                  <span className="text-[var(--text-faint)]"> ← {a.rule}（权重 {a.weight.toFixed(2)}）</span>
                </span>
              ))}
            </div>
          </div>

          {errors.length > 0 ? (
            <ul className="mt-3 space-y-1">
              {errors.map((e) => (
                <li key={e} className="flex items-start gap-1.5 text-2xs leading-4 text-[var(--neg)]">
                  <span className="mt-[3px] h-1 w-1 shrink-0 rounded-full bg-[var(--neg)]" />
                  {e}
                </li>
              ))}
            </ul>
          ) : null}

          <div className="mt-4 flex flex-wrap items-center gap-2">
            <button
              type="button"
              className="btn btn-primary"
              disabled={errors.length > 0}
              onClick={() =>
                onLock({ chartTime, scenario, question: qt, deadline, lockedAt: new Date().toISOString() })
              }
            >
              <PlayCircle size={15} /> 锁定参数并启动状态机
            </button>
            <button
              type="button"
              className="btn"
              onClick={() => {
                const now = new Date();
                setChartTime(toLocalInput(now));
                setQuestion('');
                setDeadline(addDaysDate(now, 30));
              }}
            >
              填入当前正时
            </button>
          </div>
        </Panel>

        <Panel className="p-4">
          <SectionLabel>工作流 · 为什么必须“先锁后算”</SectionLabel>
          <ol className="mt-2 space-y-1.5 text-2xs leading-5 text-[var(--text-dim)]">
            <li>① 先写死问题 + 场景 + 截止日 → ② 起局，用神宫位由场景自动锁定（不给你挑宫位的机会）</li>
            <li>③ 机器输出方向与置信度 → ④ 封存进账本（方向、置信度写入后不可改）</li>
            <li>⑤ 到期录入 True / False 与复盘笔记 → ⑥ 账本实时算胜率、置信区间、相对随机概率的提升</li>
          </ol>
        </Panel>
      </div>
    );
  }

  /* ------------------------------ 已锁定：三栏推演台 ------------------------------ */
  const verdictLabel = inference.prediction.verdict === 'yes' ? '成（True）' : '败（False）';

  const doSeal = () => {
    const rec = buildRecord(draft, chart, inference, { source: 'manual' });
    onSeal(rec);
    setArmed(false);
  };

  return (
    <div className="space-y-3">
      {/* 顶部摘要条 */}
      <Panel className="p-3">
        <div className="flex flex-wrap items-center gap-2">
          <Chip tone="accent">已锁定</Chip>
          <span className="font-mono text-xs text-[var(--text-dim)]">{chart.solarText}</span>
          <Chip tone="neutral">{chart.juText}</Chip>
          <Chip tone="neutral">{chart.pillars.time.gz}时</Chip>
          <Chip tone="neutral">值符 {chart.zhiFu.star}→{chart.palaces[chart.zhiFu.gong].name}</Chip>
          <Chip tone="neutral">值使 {chart.zhiShi.door}→{chart.palaces[chart.zhiShi.gong].name}</Chip>
          <Chip tone="neutral">旬空 {chart.xunKong.text}</Chip>
          <Chip tone="neutral">驿马 {chart.maXing.zhi}</Chip>
          {chart.flags.fuYin ? <Chip tone="neg">全局伏吟</Chip> : null}
          {chart.flags.fanYin ? <Chip tone="neg">全局反吟</Chip> : null}

          <div className="ml-auto flex flex-wrap items-center gap-2">
            <Switch checked={semantic} onChange={onSemanticChange} label={semantic ? '通俗工程语义' : '传统奇门符号'} hint="一键切换：符号 vs 工程语义" />
            <Switch checked={spotlight} onChange={onSpotlightChange} label="聚光灯降噪" hint="仅高亮本案锁定的用神宫位" />
            <button type="button" className="btn" onClick={onReset}>
              <RotateCcw size={14} /> 重新起局
            </button>
          </div>
        </div>
        <div className="mt-2 rounded-lg border border-[var(--border)] bg-[var(--bg-elev-2)] px-3 py-2">
          <div className="flex flex-wrap items-baseline gap-x-2 gap-y-1">
            <span className="text-2xs font-semibold uppercase tracking-wider text-[var(--text-faint)]">事前契约</span>
            <span className="text-xs font-medium">{draft.question}</span>
            <span className="text-2xs text-[var(--text-faint)]">· 截止 {draft.deadline} · {inference.scenarioLabel}</span>
          </div>
        </div>
      </Panel>

      <div className="grid grid-cols-1 gap-3 xl:grid-cols-12">
        {/* 左栏 */}
        <div className="space-y-3 xl:sticky xl:top-16 xl:col-span-4 xl:self-start">
          <Panel className="p-3">
            <SectionLabel right={<span className="text-2xs text-[var(--text-faint)]">离南在上 · 点击宫位解剖</span>}>九宫盘面 · 转盘</SectionLabel>
            <div className="mt-2">
              <PalaceGrid
                chart={chart}
                anchors={inference.anchors}
                selectedGong={selection.kind === 'palace' ? selection.gong : -1}
                onSelect={(g) => setSelection({ kind: 'palace', gong: g })}
                spotlight={spotlight}
                semantic={semantic}
              />
            </div>

            <div className="mt-2.5 flex flex-wrap gap-1.5">
              {inference.anchors.map((a) => (
                <Chip
                  key={a.id}
                  tone="accent"
                  active={selection.kind === 'palace' && selection.gong === a.gong}
                  onClick={() => setSelection({ kind: 'palace', gong: a.gong })}
                >
                  {a.semantic} · {chart.palaces[a.gong].name}
                </Chip>
              ))}
            </div>

            <div className="mt-3 space-y-1 border-t border-[var(--border)] pt-2">
              {chart.notes.map((n, i) => (
                <p key={i} className="text-2xs leading-4 text-[var(--text-faint)]">
                  {n}
                </p>
              ))}
              <p className="text-2xs leading-4 text-[var(--text-faint)]">
                图例：能量分 = 门宫关系 + 星宫关系 + 干宫关系 + 月令旺衰 − 四害扣分，截断到 [-100, +100]。
              </p>
            </div>
          </Panel>
        </div>

        {/* 中栏 */}
        <div className="xl:col-span-5">
          <Cascade chart={chart} inference={inference} semantic={semantic} onSelectGong={(g) => setSelection({ kind: 'palace', gong: g })} />
        </div>

        {/* 右栏 */}
        <div className="xl:sticky xl:top-16 xl:col-span-3 xl:self-start">
          <Inspector chart={chart} selection={selection} onSelect={setSelection} semantic={semantic}>
            <Panel className="p-4">
              <SectionLabel right={<Chip tone="accent">封存</Chip>}>预测封存</SectionLabel>

              {sealed ? (
                <div className="mt-2 rounded-lg border border-[var(--border-strong)] bg-[var(--pos-soft)] p-3">
                  <div className="flex items-center gap-2 text-xs font-semibold text-[var(--pos)]">
                    <ShieldCheck size={14} /> 已写入本地账本
                  </div>
                  <p className="mt-1 text-2xs leading-4 text-[var(--text-dim)]">
                    方向 {sealed.prediction === 'yes' ? '成' : '败'} · 置信度 {sealed.confidence}% · 概率 {(sealed.probability * 100).toFixed(1)}% · 截止 {sealed.deadline || '未填'}
                  </p>
                  <button type="button" className="btn mt-2 w-full" onClick={onGoLedger}>
                    去回测账本录入真实结果 →
                  </button>
                </div>
              ) : (
                <>
                  <div className="mt-2 rounded-lg border border-[var(--border)] bg-[var(--bg-elev-2)] p-3">
                    <div className="text-2xs text-[var(--text-faint)]">即将封存</div>
                    <div className="mt-1 flex items-baseline gap-2">
                      <span className={cx('text-lg font-bold', inference.prediction.verdict === 'yes' ? 'text-[var(--pos)]' : 'text-[var(--neg)]')}>
                        {verdictLabel}
                      </span>
                      <span className="num font-mono text-xs text-[var(--text-dim)]">置信度 {inference.prediction.confidence}%</span>
                    </div>
                    <p className="mt-1 text-2xs leading-4 text-[var(--text-faint)]">
                      封存后方向与置信度不可修改，到期只能补录 True / False 与复盘笔记。
                    </p>
                  </div>

                  {!armed ? (
                    <button type="button" className="btn btn-primary mt-2 w-full" onClick={() => setArmed(true)}>
                      <Lock size={14} /> 封存本次预测
                    </button>
                  ) : (
                    <div className="mt-2 flex gap-2">
                      <button type="button" className="btn flex-1" onClick={() => setArmed(false)}>
                        再想想
                      </button>
                      <button type="button" className="btn btn-primary flex-1" onClick={doSeal}>
                        确认封存
                      </button>
                    </div>
                  )}
                </>
              )}
            </Panel>
          </Inspector>
        </div>
      </div>
    </div>
  );
}
