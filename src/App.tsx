import { useEffect, useRef, useState } from 'react';
import { Download, Moon, Sun, Upload } from 'lucide-react';
import { Ledger } from './components/Ledger';
import { Sandbox } from './components/Sandbox';
import { Workbench } from './components/Workbench';
import { cx } from './components/ui';
import { SANDBOX_CASES, type SandboxCase } from './data/sandbox';
import { interpret } from './engine/interpret';
import { buildChart } from './engine/qimenEngine';
import { buildRecord, parseLocalInput, type Draft } from './lib/record';
import {
  buildBackup,
  loadCases,
  loadPrefs,
  parseBackup,
  saveCases,
  savePrefs,
  type CaseRecord,
  type Prefs,
} from './lib/storage';

type TabKey = 'workbench' | 'ledger' | 'sandbox';

const TABS: { key: TabKey; label: string }[] = [
  { key: 'workbench', label: '新建推演' },
  { key: 'ledger', label: '待核验与历史回测账本' },
  { key: 'sandbox', label: '沙盒学习题库' },
];

/** 把沙盒案例变成一条「已结案示例样本」记录 */
function sandboxRecord(c: SandboxCase): CaseRecord {
  const chart = buildChart(parseLocalInput(c.chartTime));
  const inf = interpret(chart, c.scenario);
  return buildRecord(
    { chartTime: c.chartTime, scenario: c.scenario, question: c.question, deadline: c.deadline, lockedAt: new Date().toISOString() },
    chart,
    inf,
    { id: c.id, result: c.historyResult, reviewNote: c.historyNote, source: 'sandbox' },
  );
}

export default function App() {
  const [tab, setTab] = useState<TabKey>('workbench');
  const [prefs, setPrefs] = useState<Prefs>(() => loadPrefs());
  const [cases, setCases] = useState<CaseRecord[]>(() => loadCases());
  const [draft, setDraft] = useState<Draft | null>(null);
  const [sealed, setSealed] = useState<CaseRecord | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const toastTimer = useRef<number | null>(null);

  useEffect(() => {
    const root = document.documentElement;
    root.classList.toggle('light', prefs.theme === 'light');
    root.classList.toggle('dark', prefs.theme === 'dark');
    savePrefs(prefs);
  }, [prefs]);

  useEffect(() => {
    saveCases(cases);
  }, [cases]);

  useEffect(
    () => () => {
      if (toastTimer.current) window.clearTimeout(toastTimer.current);
    },
    [],
  );

  const pushToast = (msg: string) => {
    setToast(msg);
    if (toastTimer.current) window.clearTimeout(toastTimer.current);
    toastTimer.current = window.setTimeout(() => setToast(null), 4200);
  };

  /* ---------------- 契约锁定 / 封存 ---------------- */
  const handleLock = (d: Draft) => {
    setDraft(d);
    setSealed(null);
  };

  const handleReset = () => {
    setDraft(null);
    setSealed(null);
  };

  const handleSeal = (rec: CaseRecord) => {
    setCases((prev) => [rec, ...prev]);
    setSealed(rec);
    pushToast('已封存：预测方向与置信度写入本地账本，到期后录入真实结果。');
  };

  const handleUpdate = (rec: CaseRecord) => {
    setCases((prev) => prev.map((c) => (c.id === rec.id ? rec : c)));
    pushToast('已更新结案记录，胜率仪表盘已重算。');
  };

  const handleDelete = (id: string) => {
    setCases((prev) => prev.filter((c) => c.id !== id));
    pushToast('已删除该案例。');
  };

  /* ---------------- 导入 / 导出 ---------------- */
  const exportJson = () => {
    const backup = buildBackup(cases);
    const blob = new Blob([JSON.stringify(backup, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `qimen-cases-${new Date().toISOString().slice(0, 10)}.json`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    window.setTimeout(() => URL.revokeObjectURL(url), 1500);
    pushToast(`已导出 ${cases.length} 条案例为 JSON。`);
  };

  const onFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0];
    if (!f) return;
    try {
      const text = await f.text();
      const incoming = parseBackup(text);
      const map = new Map(cases.map((c) => [c.id, c] as const));
      let added = 0;
      for (const c of incoming) {
        if (!map.has(c.id)) added += 1;
        map.set(c.id, c);
      }
      const merged = Array.from(map.values()).sort((a, b) => (a.createdAt < b.createdAt ? 1 : -1));
      setCases(merged);
      pushToast(`导入成功：解析 ${incoming.length} 条，新增 ${added} 条，合并后共 ${merged.length} 条。`);
    } catch (err) {
      pushToast(`导入失败：${err instanceof Error ? err.message : '未知错误'}`);
    } finally {
      e.target.value = '';
    }
  };

  /* ---------------- 沙盒 ---------------- */
  const handleSandboxLoad = (c: SandboxCase) => {
    setDraft({ chartTime: c.chartTime, scenario: c.scenario, question: c.question, deadline: c.deadline, lockedAt: new Date().toISOString() });
    setSealed(null);
    setTab('workbench');
    pushToast(`已载入沙盒案例「${c.title}」：参数已按契约锁死，可直接查看推论。`);
  };

  const handleSandboxImport = (c: SandboxCase) => {
    if (cases.some((x) => x.id === c.id)) {
      pushToast('该沙盒示例已在账本中。');
      return;
    }
    setCases((prev) => (prev.some((x) => x.id === c.id) ? prev : [sandboxRecord(c), ...prev]));
    pushToast('已写入账本（标记为沙盒示例样本）。');
  };

  // 深链：?case=<沙盒id> 自动载入推演；?demo=1 写入两个示例样本并打开账本；?tab=ledger|sandbox
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const caseId = params.get('case');
    if (caseId) {
      const c = SANDBOX_CASES.find((x) => x.id === caseId);
      if (c) handleSandboxLoad(c);
    }
    if (params.get('demo') === '1') {
      setCases((prev) => [...SANDBOX_CASES.filter((c) => !prev.some((x) => x.id === c.id)).map(sandboxRecord), ...prev]);
      setTab('ledger');
    }
    const t = params.get('tab');
    if (t === 'ledger' || t === 'sandbox' || t === 'workbench') setTab(t);
    const th = params.get('theme');
    if (th === 'light' || th === 'dark') setPrefs((p) => ({ ...p, theme: th }));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const importedIds = cases.map((c) => c.id);

  return (
    <div className="min-h-screen">
      <header className="sticky top-0 z-30 border-b border-[var(--border)] bg-[var(--bg)]">
        <div className="mx-auto flex max-w-[1680px] flex-wrap items-center gap-x-4 gap-y-2 px-4 py-2.5">
          <div className="flex items-center gap-2.5">
            <div className="grid h-8 w-8 place-items-center rounded-lg border border-[var(--border-strong)] bg-[var(--bg-elev-2)] font-mono text-sm font-semibold">
              奇
            </div>
            <div className="leading-tight">
              <div className="text-sm font-semibold">奇门遁甲 · 离散状态机决策与回测工作台</div>
              <div className="text-2xs text-[var(--text-faint)]">时家 · 拆补 · 转盘 · 寄坤二宫 ｜ 零后端 · localStorage 账本</div>
            </div>
          </div>

          <nav className="flex items-center gap-1 rounded-lg border border-[var(--border)] bg-[var(--bg-elev-2)] p-1">
            {TABS.map((t) => (
              <button
                key={t.key}
                type="button"
                onClick={() => setTab(t.key)}
                className={cx(
                  'rounded-md px-2.5 py-1.5 text-xs font-medium transition-colors',
                  tab === t.key ? 'bg-[var(--bg-elev-3)] text-[var(--text)]' : 'text-[var(--text-dim)] hover:text-[var(--text)]',
                )}
              >
                {t.label}
                {t.key === 'ledger' && cases.length > 0 ? (
                  <span className="num ml-1.5 rounded bg-[var(--accent-soft)] px-1 font-mono text-[10px] text-[var(--accent)]">{cases.length}</span>
                ) : null}
              </button>
            ))}
          </nav>

          <div className="ml-auto flex items-center gap-2">
            <button type="button" className="btn" onClick={exportJson} title="导出全部案例为 JSON">
              <Download size={14} /> 导出 JSON
            </button>
            <button type="button" className="btn" onClick={() => fileRef.current?.click()} title="导入 JSON 备份（按 id 合并）">
              <Upload size={14} /> 导入备份
            </button>
            <button
              type="button"
              className="btn"
              onClick={() => setPrefs((p) => ({ ...p, theme: p.theme === 'dark' ? 'light' : 'dark' }))}
              title="切换深色 / 浅色"
            >
              {prefs.theme === 'dark' ? <Sun size={14} /> : <Moon size={14} />}
            </button>
            <input ref={fileRef} type="file" accept="application/json,.json" className="hidden" onChange={onFile} />
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-[1680px] px-4 py-5">
        {tab === 'workbench' ? (
          <Workbench
            draft={draft}
            onLock={handleLock}
            onReset={handleReset}
            onSeal={handleSeal}
            onGoLedger={() => setTab('ledger')}
            sealed={sealed}
            semantic={prefs.semantic}
            onSemanticChange={(v) => setPrefs((p) => ({ ...p, semantic: v }))}
            spotlight={prefs.spotlight}
            onSpotlightChange={(v) => setPrefs((p) => ({ ...p, spotlight: v }))}
          />
        ) : null}

        {tab === 'ledger' ? <Ledger cases={cases} onUpdate={handleUpdate} onDelete={handleDelete} /> : null}

        {tab === 'sandbox' ? <Sandbox onLoad={handleSandboxLoad} onImportResult={handleSandboxImport} importedIds={importedIds} /> : null}
      </main>

      <footer className="mx-auto max-w-[1680px] px-4 pb-8 pt-2">
        <p className="text-2xs leading-5 text-[var(--text-faint)]">
          方法说明：本工具把奇门盘当作一个确定性的离散状态机来用——盘面结构由 lunar-javascript 的历法数据 + 排盘规则算出，推论、健康度、概率全部是可复核的算式；预测封存后不可修改，只能到期录入真实结果。它是一套可被证伪的决策记录工具，不是命运说明书。
        </p>
      </footer>

      {toast ? (
        <div className="fixed bottom-5 right-5 z-50 max-w-sm animate-fade-up rounded-lg border border-[var(--border-strong)] bg-[var(--bg-elev-3)] px-4 py-3 text-xs leading-5 shadow-xl">
          {toast}
        </div>
      ) : null}
    </div>
  );
}
