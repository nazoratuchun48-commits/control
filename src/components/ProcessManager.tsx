import { useEffect, useState } from 'react';
import { RefreshCw, Search, Square } from 'lucide-react';
import type { Lang } from '../i18n/translations.ts';
import { TEXT } from '../i18n/translations.ts';
import type { ProcessItem, SystemStats } from '../types/nexus.ts';

interface ProcessManagerProps {
  lang: Lang;
  stats: SystemStats;
  sessionId: string;
  userName: string;
}

export function ProcessManager({ lang, stats, sessionId, userName }: ProcessManagerProps) {
  const t = TEXT[lang];
  const [processes, setProcesses] = useState<ProcessItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [query, setQuery] = useState('');
  const [notice, setNotice] = useState<string | null>(null);

  async function loadProcesses() {
    setLoading(true);
    try {
      const r = await fetch('/api/processes');
      if (r.ok) {
        const d = (await r.json()) as { items: ProcessItem[] };
        setProcesses(d.items || []);
      }
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void loadProcesses();
    const id = setInterval(() => void loadProcesses(), 5000);
    return () => clearInterval(id);
  }, []);

  async function handleKill(proc: ProcessItem) {
    const r = await fetch('/api/processes/kill', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ pid: proc.pid, name: proc.name, sessionId, userName }),
    });
    const d = (await r.json()) as { msg?: string; error?: string };
    setNotice(d.msg || d.error || 'Bajarildi');
    void loadProcesses();
  }

  const filtered = processes.filter((p) => {
    const q = query.trim().toLowerCase();
    return !q || p.name.toLowerCase().includes(q) || String(p.pid).includes(q);
  });

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div className="bg-[#111827] border border-white/10 rounded-xl p-4">
          <div className="text-xs text-slate-400">Kompyuter Nomi & Tizim</div>
          <div className="mt-1.5 text-sm font-semibold text-slate-100">{stats.hostname}</div>
          <div className="mt-1 text-xs text-slate-400 font-mono-num">{stats.platform}</div>
        </div>
        <div className="bg-[#111827] border border-white/10 rounded-xl p-4">
          <div className="text-xs text-slate-400">Tarmoq & IP Manzil</div>
          <div className="mt-1.5 text-sm font-semibold text-sky-400 font-mono-num">{stats.localIp}</div>
          <div className="mt-1 text-xs text-slate-400">
            {stats.networkOnline ? 'Internet faol' : 'Oflayn'}
          </div>
        </div>
        <div className="bg-[#111827] border border-white/10 rounded-xl p-4">
          <div className="text-xs text-slate-400">Ishlash Vaqti (Uptime)</div>
          <div className="mt-1.5 text-sm font-semibold text-slate-100 font-mono-num">
            {Math.floor(stats.uptimeSeconds / 3600)} soat {Math.floor((stats.uptimeSeconds % 3600) / 60)} daqiqa
          </div>
          <div className="mt-1 text-xs text-slate-400 font-mono-num">
            RAM: {stats.ramUsedGb} / {stats.ramTotalGb} GB
          </div>
        </div>
      </div>

      <div className="bg-[#111827] border border-white/10 rounded-xl p-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-white/10">
          <h2 className="text-base font-semibold text-slate-100">{t.processesTitle}</h2>
          <div className="flex items-center gap-2">
            <div className="relative">
              <Search className="w-4 h-4 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Jarayon yoki PID..."
                className="bg-[#090D16] border border-white/10 rounded-lg pl-9 pr-3 py-1.5 text-xs text-slate-100"
              />
            </div>
            <button
              type="button"
              onClick={() => void loadProcesses()}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#090D16] border border-white/10 hover:border-white/25 text-xs text-slate-200 cursor-pointer"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              <span>Yangilash</span>
            </button>
          </div>
        </div>

        {notice && (
          <div className="mt-3 px-3 py-2 rounded-lg bg-[#090D16] border border-sky-500/30 text-xs text-sky-300">
            {notice}
          </div>
        )}

        <div className="mt-3 overflow-x-auto">
          <table className="w-full text-left border-collapse text-sm">
            <thead>
              <tr className="border-b border-white/10 text-xs text-slate-400">
                <th className="py-2.5 px-3 font-medium">PID</th>
                <th className="py-2.5 px-3 font-medium">Jarayon Nomi</th>
                <th className="py-2.5 px-3 font-medium text-right">CPU %</th>
                <th className="py-2.5 px-3 font-medium text-right">RAM %</th>
                <th className="py-2.5 px-3 font-medium text-right">Amal</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/5">
              {loading && processes.length === 0 ? (
                <tr>
                  <td colSpan={5} className="py-8 text-center text-xs text-slate-400">
                    Jarayonlar yuklanmoqda...
                  </td>
                </tr>
              ) : filtered.length === 0 ? (
                <tr>
                  <td colSpan={5} className="py-8 text-center text-xs text-slate-400">
                    Mos jarayonlar topilmadi.
                  </td>
                </tr>
              ) : (
                filtered.map((proc) => (
                  <tr key={proc.pid} className="hover:bg-white/[0.02]">
                    <td className="py-2.5 px-3 font-mono-num text-xs text-slate-400">{proc.pid}</td>
                    <td className="py-2.5 px-3 font-medium text-slate-100">{proc.name}</td>
                    <td className="py-2.5 px-3 text-right font-mono-num text-xs text-sky-400">
                      {proc.cpu.toFixed(1)}%
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono-num text-xs text-emerald-400">
                      {proc.mem.toFixed(1)}%
                    </td>
                    <td className="py-2.5 px-3 text-right">
                      <button
                        type="button"
                        onClick={() => void handleKill(proc)}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-rose-500/10 hover:bg-rose-600 text-rose-300 hover:text-white text-xs transition-colors cursor-pointer"
                      >
                        <Square className="w-3 h-3" />
                        <span>To‘xtatish</span>
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
