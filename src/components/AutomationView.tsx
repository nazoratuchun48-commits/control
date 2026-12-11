import { useEffect, useState } from 'react';
import { Clock, Play, Plus, Trash2 } from 'lucide-react';
import type { Lang } from '../i18n/translations.ts';
import { TEXT } from '../i18n/translations.ts';
import type { AutomationRule } from '../types/nexus.ts';

interface AutomationViewProps {
  lang: Lang;
  sessionId: string;
  userName: string;
}

export function AutomationView({ lang, sessionId, userName }: AutomationViewProps) {
  const t = TEXT[lang];
  const [rules, setRules] = useState<AutomationRule[]>([]);
  const [name, setName] = useState('');
  const [runTime, setRunTime] = useState('08:30');
  const [commandText, setCommandText] = useState('');
  const [notice, setNotice] = useState<string | null>(null);

  async function loadRules() {
    const r = await fetch('/api/automations');
    if (r.ok) {
      const d = (await r.json()) as { rules: AutomationRule[] };
      setRules(d.rules || []);
    }
  }

  useEffect(() => {
    void loadRules();
  }, []);

  async function handleAdd(e: React.FormEvent) {
    e.preventDefault();
    if (!commandText.trim()) return;
    await fetch('/api/automations', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: name.trim() || 'Yangi Qoida',
        runTime,
        commandText: commandText.trim(),
        sessionId,
        userName,
      }),
    });
    setName('');
    setCommandText('');
    void loadRules();
  }

  async function toggleActive(rule: AutomationRule) {
    await fetch(`/api/automations/${encodeURIComponent(rule.id)}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ isActive: !rule.isActive }),
    });
    void loadRules();
  }

  async function runNow(rule: AutomationRule) {
    const r = await fetch(`/api/automations/${encodeURIComponent(rule.id)}/run`, {
      method: 'POST',
    });
    const d = (await r.json()) as { msg?: string; openUrl?: string };
    setNotice(`${rule.name}: ${d.msg || 'Bajarildi'}`);
    if (d.openUrl) window.open(d.openUrl, '_blank', 'noopener,noreferrer');
  }

  async function deleteRule(id: string) {
    await fetch(`/api/automations/${encodeURIComponent(id)}`, { method: 'DELETE' });
    void loadRules();
  }

  return (
    <div className="space-y-6">
      <div className="bg-[#111827] border border-white/10 rounded-xl p-5">
        <h2 className="text-base font-semibold text-slate-100">{t.autoTitle}</h2>
        <p className="mt-1 text-xs text-slate-400">
          Belgilangan vaqtda kompyuter dasturlarini ochish yoki tizim buyruqlarini avtomatik ishga tushirish.
        </p>

        <form onSubmit={handleAdd} className="mt-4 grid grid-cols-1 md:grid-cols-12 gap-3">
          <input
            type="text"
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Qoida nomi (masalan: Ertalabki Ish)"
            className="md:col-span-3 bg-[#090D16] border border-white/10 rounded-lg px-3 py-2 text-sm text-slate-100 placeholder:text-slate-500"
          />
          <input
            type="time"
            value={runTime}
            onChange={(e) => setRunTime(e.target.value)}
            className="md:col-span-2 bg-[#090D16] border border-white/10 rounded-lg px-3 py-2 text-sm text-slate-100 font-mono-num"
          />
          <input
            type="text"
            value={commandText}
            onChange={(e) => setCommandText(e.target.value)}
            placeholder="Buyruq (masalan: Ish rejimi, VS Code och)"
            className="md:col-span-5 bg-[#090D16] border border-white/10 rounded-lg px-3 py-2 text-sm text-slate-100 placeholder:text-slate-500"
          />
          <button
            type="submit"
            className="md:col-span-2 inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-lg bg-sky-600 hover:bg-sky-500 text-sm font-medium text-white cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>Qo‘shish</span>
          </button>
        </form>

        {notice && (
          <div className="mt-4 px-3.5 py-2.5 rounded-lg bg-[#090D16] border border-sky-500/30 text-xs text-sky-300">
            {notice}
          </div>
        )}
      </div>

      <div className="bg-[#111827] border border-white/10 rounded-xl p-5 overflow-x-auto">
        <table className="w-full text-left border-collapse text-sm">
          <thead>
            <tr className="border-b border-white/10 text-xs text-slate-400">
              <th className="py-2.5 px-3 font-medium">Nomi</th>
              <th className="py-2.5 px-3 font-medium">Vaqt</th>
              <th className="py-2.5 px-3 font-medium">Buyruq</th>
              <th className="py-2.5 px-3 font-medium">Holat</th>
              <th className="py-2.5 px-3 font-medium text-right">Amallar</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-white/5">
            {rules.length === 0 ? (
              <tr>
                <td colSpan={5} className="py-8 text-center text-xs text-slate-400">
                  Avtomatlashtirish qoidalari yo‘q.
                </td>
              </tr>
            ) : (
              rules.map((r) => (
                <tr key={r.id} className="hover:bg-white/[0.02]">
                  <td className="py-3 px-3 font-medium text-slate-100">{r.name}</td>
                  <td className="py-3 px-3 font-mono-num text-xs text-sky-400">
                    <span className="inline-flex items-center gap-1.5">
                      <Clock className="w-3.5 h-3.5" />
                      {r.runTime}
                    </span>
                  </td>
                  <td className="py-3 px-3 text-xs text-slate-300">{r.commandText}</td>
                  <td className="py-3 px-3">
                    <button
                      type="button"
                      onClick={() => void toggleActive(r)}
                      className={`px-2.5 py-1 rounded-md text-xs font-medium cursor-pointer ${
                        r.isActive
                          ? 'bg-emerald-500/15 text-emerald-400'
                          : 'bg-slate-800 text-slate-400'
                      }`}
                    >
                      {r.isActive ? 'Faol' : 'To‘xtatilgan'}
                    </button>
                  </td>
                  <td className="py-3 px-3 text-right">
                    <div className="inline-flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => void runNow(r)}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-[#090D16] border border-white/10 hover:border-sky-500/40 text-xs text-slate-200 cursor-pointer"
                      >
                        <Play className="w-3 h-3" />
                        <span>Sinash</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => void deleteRule(r.id)}
                        className="p-1.5 rounded-md text-slate-400 hover:text-rose-400 hover:bg-rose-500/10 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
