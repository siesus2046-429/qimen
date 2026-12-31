import type { ReactNode } from 'react';
import { GAN } from '../engine/constants';
import { dissectGan, dissectGanPair, dissectPalace, GAN_SEM } from '../engine/interpret';
import type { QimenChart } from '../engine/types';
import { Chip, Panel, ScorePill, SectionLabel, cx } from './ui';

export type Selection = { kind: 'palace'; gong: number } | { kind: 'gan'; gan: string };

interface Props {
  chart: QimenChart;
  selection: Selection;
  onSelect: (s: Selection) => void;
  semantic: boolean;
  children?: ReactNode;
}

export function Inspector({ chart, selection, onSelect, semantic, children }: Props) {
  const d = selection.kind === 'palace' ? dissectPalace(chart, selection.gong) : dissectGan(chart, selection.gan);
  const pair = selection.kind === 'palace' && !chart.palaces[selection.gong].isCenter ? dissectGanPair(chart, selection.gong) : null;

  return (
    <div className="space-y-3">
      <Panel className="p-4">
        <SectionLabel right={<Chip tone="accent">学习镜</Chip>}>算子解剖学习镜</SectionLabel>
        <p className="mt-1 text-2xs leading-4 text-[var(--text-faint)]">
          不背口诀：每个格子都是「分子(动态输入) ÷ 分母(底层现实)」。点左侧盘面任意宫位，或点下方十干。
        </p>

        <div className="mt-3 rounded-lg border border-[var(--border)] bg-[var(--bg-elev-2)] p-3">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-semibold">{d.title}</span>
            {typeof d.score === 'number' ? <ScorePill score={d.score} /> : null}
          </div>
          <div className="mt-1 font-mono text-2xs text-[var(--accent)]">{d.formula}</div>

          <div className="mt-2 overflow-hidden rounded-md border border-[var(--border)]">
            <div className="border-b border-[var(--border)] bg-[var(--bg-elev-3)] px-2.5 py-2">
              <div className="text-[10px] font-semibold uppercase tracking-wider text-[var(--text-faint)]">分子 · 动态输入</div>
              <p className="mt-0.5 text-2xs leading-5 text-[var(--text-dim)]">{d.numerator}</p>
            </div>
            <div className="bg-[var(--bg-elev)] px-2.5 py-2">
              <div className="text-[10px] font-semibold uppercase tracking-wider text-[var(--text-faint)]">分母 · 底层现实</div>
              <p className="mt-0.5 text-2xs leading-5 text-[var(--text-dim)]">{d.denominator}</p>
            </div>
          </div>

          <p className="mt-2.5 text-2xs leading-5 text-[var(--text-dim)]">{d.reading}</p>
        </div>

        {pair ? (
          <div className="mt-3 rounded-lg border border-[var(--border)] bg-[var(--bg-elev-2)] p-3">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-semibold">干组合 · {pair.title}</span>
              <Chip tone="neutral">分子 ÷ 分母</Chip>
            </div>
            <div className="mt-1 font-mono text-2xs text-[var(--accent)]">{pair.formula}</div>
            <div className="mt-2 space-y-1 text-2xs leading-5">
              <p className="text-[var(--text-dim)]">
                <span className="text-[var(--text-faint)]">分子</span> {pair.numerator}
              </p>
              <p className="text-[var(--text-dim)]">
                <span className="text-[var(--text-faint)]">分母</span> {pair.denominator}
              </p>
              <p className="text-[var(--text-faint)]">{pair.reading}</p>
            </div>
          </div>
        ) : null}

        <div className="mt-3">
          <div className="text-[10px] font-semibold uppercase tracking-wider text-[var(--text-faint)]">十干（天盘落宫）</div>
          <div className="mt-1.5 flex flex-wrap gap-1">
            {GAN.map((g) => {
              const active = selection.kind === 'gan' && selection.gan === g;
              return (
                <button
                  key={g}
                  type="button"
                  onClick={() => onSelect({ kind: 'gan', gan: g })}
                  title={`${g} · ${GAN_SEM[g]}`}
                  className={cx(
                    'h-7 w-7 rounded-md border font-mono text-xs transition-colors',
                    active
                      ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)]'
                      : 'border-[var(--border)] bg-[var(--bg-elev-2)] text-[var(--text-dim)] hover:border-[var(--border-strong)]',
                  )}
                >
                  {g}
                </button>
              );
            })}
          </div>
          {semantic ? (
            <p className="mt-1.5 text-2xs leading-4 text-[var(--text-faint)]">
              通俗语义：{selection.kind === 'gan' ? `${GAN_SEM[selection.gan]}` : '按宫位查看上方说明'}
            </p>
          ) : null}
        </div>
      </Panel>

      {children}
    </div>
  );
}
