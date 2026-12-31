import { useMemo } from 'react';
import { GRID_ORDER } from '../engine/constants';
import { DOOR_SEM, STAR_SEM } from '../engine/interpret';
import { relation } from '../engine/qimenEngine';
import type { AnchorSpec, QimenChart } from '../engine/types';
import { ScorePill, cx } from './ui';

interface Props {
  chart: QimenChart;
  anchors: AnchorSpec[];
  selectedGong: number;
  onSelect: (g: number) => void;
  spotlight: boolean;
  semantic: boolean;
}

const DEFECT_SHORT: Record<string, string> = {
  空亡: '缺口',
  门迫: '过载',
  击刑: '摩擦',
  入墓: '锁定',
};

type EdgeKind = 'sheng' | 'ke' | 'same';
interface Edge {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  kind: EdgeKind;
}

/** 宫位在 3×3 网格中的中心坐标（viewBox 300×300，每格 100） */
function posOf(gong: number): { x: number; y: number } {
  const i = GRID_ORDER.indexOf(gong);
  return { x: (i % 3) * 100 + 50, y: Math.floor(i / 3) * 100 + 50 };
}

/** 用神宫位之间的生克有向边：方向 = 能量流向（生者 → 被生者、克者 → 被克者） */
function buildEdges(anchors: AnchorSpec[], chart: QimenChart): Edge[] {
  const gongs: number[] = [];
  for (const a of anchors) {
    if (a.gong >= 1 && a.gong <= 9 && !gongs.includes(a.gong)) gongs.push(a.gong);
  }
  const edges: Edge[] = [];
  for (let i = 0; i < gongs.length; i++) {
    for (let j = i + 1; j < gongs.length; j++) {
      const p1 = posOf(gongs[i]);
      const p2 = posOf(gongs[j]);
      const rel = relation(chart.palaces[gongs[i]].wuxing, chart.palaces[gongs[j]].wuxing);
      let from = p1;
      let to = p2;
      let kind: EdgeKind = 'same';
      if (rel === 'aGeneratesB') kind = 'sheng';
      else if (rel === 'bGeneratesA') {
        kind = 'sheng';
        from = p2;
        to = p1;
      } else if (rel === 'aOvercomesB') kind = 'ke';
      else if (rel === 'bOvercomesA') {
        kind = 'ke';
        from = p2;
        to = p1;
      }
      const dx = to.x - from.x;
      const dy = to.y - from.y;
      const len = Math.hypot(dx, dy) || 1;
      const ux = dx / len;
      const uy = dy / len;
      const tail = 30;
      const head = 36;
      edges.push({ x1: from.x + ux * tail, y1: from.y + uy * tail, x2: to.x - ux * head, y2: to.y - uy * head, kind });
    }
  }
  return edges;
}

function edgePath(e: Edge): string {
  if (e.kind !== 'ke') return `M ${e.x1} ${e.y1} L ${e.x2} ${e.y2}`;
  // 克：锯齿折线
  const dx = e.x2 - e.x1;
  const dy = e.y2 - e.y1;
  const len = Math.hypot(dx, dy) || 1;
  const px = -dy / len;
  const py = dx / len;
  const at = (t: number, off: number) => `${(e.x1 + dx * t + px * off).toFixed(1)} ${(e.y1 + dy * t + py * off).toFixed(1)}`;
  return `M ${e.x1} ${e.y1} L ${at(0.32, 0)} L ${at(0.4, 8)} L ${at(0.48, -8)} L ${at(0.56, 8)} L ${at(0.64, -8)} L ${at(0.72, 0)} L ${e.x2} ${e.y2}`;
}

export function PalaceGrid({ chart, anchors, selectedGong, onSelect, spotlight, semantic }: Props) {
  const edges = useMemo(() => buildEdges(anchors, chart), [anchors, chart]);

  return (
    <div className="relative">
      <div className="grid grid-cols-3 gap-1.5">
        {GRID_ORDER.map((g) => {
          const p = chart.palaces[g];
          const anchorList = anchors.filter((a) => a.gong === g);
          const isAnchor = anchorList.length > 0;
          const dim = spotlight && !isAnchor;
          const selected = selectedGong === g;

          return (
            <button
              key={g}
              type="button"
              onClick={() => onSelect(g)}
              title={`${p.name} · ${p.direction} · 能量 ${p.score}${p.starState !== '—' ? ` · 星${p.starState} · 门${p.doorState}` : ''}`}
              className={cx(
                'relative flex aspect-square flex-col justify-between gap-1 overflow-hidden rounded-lg border p-2 text-left transition-all duration-200',
                'border-[var(--border)] bg-[var(--bg-elev-2)] hover:border-[var(--border-strong)]',
                isAnchor && !dim && 'bg-[var(--bg-elev-3)]',
                dim && 'opacity-30 hover:opacity-80',
                selected && 'border-[var(--accent)] ring-1 ring-[var(--accent)]',
              )}
            >
              <div className="flex items-center justify-between gap-1">
                <span className="truncate text-[11px] font-semibold text-[var(--text-dim)]">
                  {p.name.slice(0, 2)}
                  <span className="font-normal text-[var(--text-faint)]"> {p.shen !== '—' ? p.shen : '寄坤二'}</span>
                </span>
                {p.isCenter ? null : <ScorePill score={p.score} />}
              </div>

              {p.isCenter ? (
                <div className="flex flex-1 flex-col items-center justify-center gap-0.5">
                  <span className="font-mono text-2xl font-semibold leading-none">{p.diPanGan}</span>
                  <span className="text-2xs text-[var(--text-faint)]">天禽 · 寄坤二宫</span>
                </div>
              ) : (
                <div className="space-y-0.5">
                  <div className="flex items-baseline gap-1">
                    <span className="font-mono text-2xl font-semibold leading-none tracking-tight">{p.tianPanGan}</span>
                    {p.tianPanJiGan ? <span className="font-mono text-2xs text-[var(--text-faint)]">+{p.tianPanJiGan}</span> : null}
                    <span className="num ml-auto font-mono text-2xs text-[var(--text-faint)]">
                      地{p.diPanGan}
                      {p.jiGan ? '+' + p.jiGan : ''}
                    </span>
                  </div>
                  <div className="truncate text-[11px] leading-4 text-[var(--text-dim)]">
                    {p.star}
                    <span className="text-[var(--text-faint)]">
                      {' '}
                      · {semantic ? STAR_SEM[p.star] : `月令${p.starState}`}
                    </span>
                    {semantic ? <span className="text-[var(--text-faint)]"> [{p.starState}]</span> : null}
                  </div>
                  <div className="truncate text-[11px] leading-4 text-[var(--text)]">
                    {p.door}
                    <span className="text-[var(--text-faint)]">
                      {' '}
                      · {semantic ? DOOR_SEM[p.door] : `月令${p.doorState}`}
                    </span>
                  </div>
                </div>
              )}

              <div className="flex flex-wrap items-center gap-1">
                {p.defects.map((d, i) => (
                  <span
                    key={`${d.kind}-${i}`}
                    title={`${d.kind}·${d.detail}`}
                    className="rounded bg-[var(--neg-soft)] px-1 text-[10px] font-medium leading-4 text-[var(--neg)]"
                  >
                    {semantic ? DEFECT_SHORT[d.kind] : d.kind}
                  </span>
                ))}
                {anchorList.map((a) => (
                  <span key={a.id} className="rounded bg-[var(--accent-soft)] px-1 text-[10px] font-medium leading-4 text-[var(--accent)]">
                    {a.semantic}
                  </span>
                ))}
              </div>
            </button>
          );
        })}
      </div>

      {/* 生克有向边：只画在锁定的用神宫位之间 */}
      <svg
        className="pointer-events-none absolute inset-0 h-full w-full overflow-visible"
        viewBox="0 0 300 300"
        preserveAspectRatio="none"
        aria-hidden="true"
      >
        <defs>
          <marker id="qm-arrow-sheng" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="4.5" markerHeight="4.5" orient="auto-start-reverse">
            <path d="M 0 0 L 10 5 L 0 10 z" fill="var(--pos)" />
          </marker>
          <marker id="qm-arrow-ke" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="4.5" markerHeight="4.5" orient="auto-start-reverse">
            <path d="M 0 0 L 10 5 L 0 10 z" fill="var(--neg)" />
          </marker>
        </defs>
        {edges.map((e, i) => (
          <path
            key={i}
            d={edgePath(e)}
            fill="none"
            opacity={0.7}
            stroke={e.kind === 'sheng' ? 'var(--pos)' : e.kind === 'ke' ? 'var(--neg)' : 'var(--text-faint)'}
            strokeWidth={e.kind === 'same' ? 0.9 : 1.5}
            strokeDasharray={e.kind === 'same' ? '3 4' : undefined}
            strokeLinecap="round"
            markerEnd={e.kind === 'sheng' ? 'url(#qm-arrow-sheng)' : e.kind === 'ke' ? 'url(#qm-arrow-ke)' : undefined}
          />
        ))}
      </svg>
    </div>
  );
}
