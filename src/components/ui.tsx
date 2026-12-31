import type { ReactNode } from 'react';

export function cx(...parts: (string | false | null | undefined)[]): string {
  return parts.filter(Boolean).join(' ');
}

export function Panel({ children, className }: { children: ReactNode; className?: string }) {
  return <section className={cx('rounded-xl border border-[var(--border)] bg-[var(--bg-elev)]', className)}>{children}</section>;
}

export type Tone = 'neutral' | 'accent' | 'pos' | 'neg' | 'warn';

const TONE_CLASS: Record<Tone, string> = {
  neutral: 'bg-[var(--bg-elev-2)] text-[var(--text-dim)]',
  accent: 'bg-[var(--accent-soft)] text-[var(--accent)]',
  pos: 'bg-[var(--pos-soft)] text-[var(--pos)]',
  neg: 'bg-[var(--neg-soft)] text-[var(--neg)]',
  warn: 'bg-[var(--warn-soft)] text-[var(--warn)]',
};

export function Chip({
  children,
  tone = 'neutral',
  onClick,
  active,
  className,
  title,
}: {
  children: ReactNode;
  tone?: Tone;
  onClick?: () => void;
  active?: boolean;
  className?: string;
  title?: string;
}) {
  const base = 'inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-2xs font-medium leading-4';
  if (onClick) {
    return (
      <button
        type="button"
        title={title}
        onClick={onClick}
        className={cx(base, TONE_CLASS[tone], active ? 'ring-1 ring-[var(--accent)]' : '', 'transition-transform active:scale-[0.97]', className)}
      >
        {children}
      </button>
    );
  }
  return (
    <span title={title} className={cx(base, TONE_CLASS[tone], className)}>
      {children}
    </span>
  );
}

export function scoreTone(score: number): Tone {
  if (score >= 25) return 'pos';
  if (score >= 8) return 'accent';
  if (score <= -25) return 'neg';
  if (score <= -8) return 'warn';
  return 'neutral';
}

export function ScorePill({ score, className }: { score: number; className?: string }) {
  const tone = scoreTone(score);
  return (
    <span
      className={cx(
        'num inline-flex min-w-[2.6rem] items-center justify-center rounded-md px-1.5 py-0.5 font-mono text-2xs font-semibold',
        TONE_CLASS[tone],
        className,
      )}
    >
      {score > 0 ? '+' : ''}
      {score}
    </span>
  );
}

export function Bar({ value, tone = 'accent', height = 'h-1.5' }: { value: number; tone?: Tone; height?: string }) {
  const fill: Record<Tone, string> = {
    neutral: 'bg-[var(--text-faint)]',
    accent: 'bg-[var(--accent)]',
    pos: 'bg-[var(--pos)]',
    neg: 'bg-[var(--neg)]',
    warn: 'bg-[var(--warn)]',
  };
  return (
    <div className={cx('w-full overflow-hidden rounded-full bg-[var(--bg-elev-3)]', height)}>
      <div className={cx('h-full rounded-full transition-all duration-500', fill[tone])} style={{ width: `${Math.max(2, Math.min(100, value))}%` }} />
    </div>
  );
}

export function SectionLabel({ children, right }: { children: ReactNode; right?: ReactNode }) {
  return (
    <div className="flex items-center justify-between gap-2">
      <h3 className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[var(--text-faint)]">{children}</h3>
      {right}
    </div>
  );
}

export function Stat({ label, value, sub, tone }: { label: string; value: ReactNode; sub?: ReactNode; tone?: Tone }) {
  return (
    <div className="rounded-xl border border-[var(--border)] bg-[var(--bg-elev)] p-4">
      <div className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[var(--text-faint)]">{label}</div>
      <div className={cx('num mt-2 font-mono text-2xl font-semibold', tone ? TONE_CLASS[tone] : '')}>{value}</div>
      {sub ? <div className="mt-1 text-xs text-[var(--text-dim)]">{sub}</div> : null}
    </div>
  );
}

/** 开关 */
export function Switch({
  checked,
  onChange,
  label,
  hint,
}: {
  checked: boolean;
  onChange: (v: boolean) => void;
  label: string;
  hint?: string;
}) {
  return (
    <button
      type="button"
      onClick={() => onChange(!checked)}
      className="group flex items-center gap-2 rounded-lg border border-[var(--border)] bg-[var(--bg-elev-2)] px-2.5 py-1.5 text-left"
      title={hint}
    >
      <span
        className={cx(
          'relative inline-flex h-4 w-7 shrink-0 items-center rounded-full transition-colors',
          checked ? 'bg-[var(--accent)]' : 'bg-[var(--bg-elev-3)]',
        )}
      >
        <span
          className={cx(
            'absolute h-3 w-3 rounded-full bg-white shadow-sm transition-transform',
            checked ? 'translate-x-[0.9rem]' : 'translate-x-[0.15rem]',
          )}
        />
      </span>
      <span className="text-xs font-medium text-[var(--text-dim)] group-hover:text-[var(--text)]">{label}</span>
    </button>
  );
}
