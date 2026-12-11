import { useEffect, useState } from 'react';
import { ArrowLeft, RefreshCw, Shield, UserX } from 'lucide-react';
import type { LiveEvent, OnlineSession, PastSession } from '../types/nexus.ts';

interface AdminConsoleViewProps {
  onExitAdmin: () => void;
}

export function AdminConsoleView({ onExitAdmin }: AdminConsoleViewProps) {
  const [token, setToken] = useState<string | null>(null);
  const [configured, setConfigured] = useState<boolean | null>(null);
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [online, setOnline] = useState<OnlineSession[]>([]);
  const [left, setLeft] = useState<PastSession[]>([]);
  const [events, setEvents] = useState<LiveEvent[]>([]);

  useEffect(() => {
    fetch('/api/admin/status')
      .then((r) => r.json())
      .then((d: { configured: boolean }) => setConfigured(d.configured))
      .catch(() => setConfigured(true));
  }, []);

  async function loadOverview(activeToken = token) {
    if (!activeToken) return;
    const r = await fetch('/api/admin/overview', {
      headers: { Authorization: `Bearer ${activeToken}` },
    });
    if (r.status === 401) {
      setToken(null);
      return;
    }
    if (r.ok) {
      const d = (await r.json()) as {
        online: OnlineSession[];
        left: PastSession[];
        events: LiveEvent[];
      };
      setOnline(d.online || []);
      setLeft(d.left || []);
      setEvents(d.events || []);
    }
  }

  useEffect(() => {
    if (!token) return;
    void loadOverview(token);
    const id = setInterval(() => void loadOverview(token), 3000);
    return () => clearInterval(id);
  }, [token]);

  async function handleClaim(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    if (password.length < 4) {
      setError('Parol kamida 4 ta belgidan iborat bo‘lishi kerak.');
      return;
    }
    if (password !== confirmPassword) {
      setError('Parollar mos kelmadi.');
      return;
    }
    const r = await fetch('/api/admin/claim', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ password }),
    });
    const d = (await r.json()) as { token?: string; error?: string };
    if (!r.ok || !d.token) {
      setError(d.error || 'Parol o‘rnatishda xato.');
      return;
    }
    setConfigured(true);
    setToken(d.token);
  }

  async function handleLogin(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    const r = await fetch('/api/admin/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ password }),
    });
    const d = (await r.json()) as { token?: string; error?: string };
    if (!r.ok || !d.token) {
      setError(d.error || 'Parol noto‘g‘ri.');
      return;
    }
    setToken(d.token);
  }

  async function handleKick(sid: string) {
    if (!token) return;
    await fetch(`/api/admin/kick/${encodeURIComponent(sid)}`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}` },
    });
    void loadOverview(token);
  }

  if (!token) {
    return (
      <div className="min-h-screen bg-[#090D16] text-slate-100 flex items-center justify-center p-4">
        <div className="w-full max-w-md bg-[#111827] border border-white/10 rounded-xl p-6 space-y-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Shield className="w-5 h-5 text-sky-400" />
              <h1 className="text-lg font-semibold">
                {configured === false ? 'Admin Parolini O‘rnatish' : 'Admin Nazorat Paneli'}
              </h1>
            </div>
            <button
              type="button"
              onClick={onExitAdmin}
              className="text-xs text-slate-400 hover:text-white cursor-pointer"
            >
              Saytga qaytish
            </button>
          </div>

          {configured === null ? (
            <p className="text-xs text-slate-400">Tekshirilmoqda...</p>
          ) : configured === false ? (
            <form onSubmit={handleClaim} className="space-y-3">
              <p className="text-xs text-slate-400">
                Birinchi ishga tushirish: admin paneli uchun parol belgilang.
              </p>
              <input
                type="password"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Yangi admin paroli..."
                className="w-full bg-[#090D16] border border-white/10 rounded-lg px-3.5 py-2.5 text-sm text-slate-100"
              />
              <input
                type="password"
                required
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                placeholder="Parolni tasdiqlang..."
                className="w-full bg-[#090D16] border border-white/10 rounded-lg px-3.5 py-2.5 text-sm text-slate-100"
              />
              {error && <p className="text-xs text-rose-400">{error}</p>}
              <button
                type="submit"
                className="w-full py-2.5 rounded-lg bg-sky-600 hover:bg-sky-500 text-sm font-medium text-white cursor-pointer"
              >
                Saqlash va Kirish
              </button>
            </form>
          ) : (
            <form onSubmit={handleLogin} className="space-y-3">
              <p className="text-xs text-slate-400">
                Davom etish uchun admin parolini kiriting.
              </p>
              <input
                type="password"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Admin paroli..."
                className="w-full bg-[#090D16] border border-white/10 rounded-lg px-3.5 py-2.5 text-sm text-slate-100"
              />
              {error && <p className="text-xs text-rose-400">{error}</p>}
              <button
                type="submit"
                className="w-full py-2.5 rounded-lg bg-sky-600 hover:bg-sky-500 text-sm font-medium text-white cursor-pointer"
              >
                Kirish
              </button>
            </form>
          )}
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#090D16] text-slate-100 p-6 max-w-7xl mx-auto space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <Shield className="w-5 h-5 text-sky-400" />
          <h1 className="text-xl font-semibold">Admin Nazorat Paneli</h1>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => void loadOverview()}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-[#111827] border border-white/10 text-xs cursor-pointer"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            <span>Yangilash</span>
          </button>
          <button
            type="button"
            onClick={onExitAdmin}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-[#111827] border border-white/10 text-xs cursor-pointer"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Asosiy Sayt</span>
          </button>
        </div>
      </div>

      {/* Online Users */}
      <section className="bg-[#111827] border border-white/10 rounded-xl p-5 overflow-x-auto">
        <h2 className="text-sm font-semibold text-slate-100 mb-3">
          Hozir Foydalanayotganlar ({online.length})
        </h2>
        <table className="w-full text-left border-collapse text-xs">
          <thead>
            <tr className="border-b border-white/10 text-slate-400">
              <th className="py-2 px-3">Foydalanuvchi</th>
              <th className="py-2 px-3">Rejim</th>
              <th className="py-2 px-3">IP</th>
              <th className="py-2 px-3">Kirdi</th>
              <th className="py-2 px-3">Sahifa</th>
              <th className="py-2 px-3">Oxirgi Harakat</th>
              <th className="py-2 px-3 text-right">Amal</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-white/5">
            {online.length === 0 ? (
              <tr>
                <td colSpan={7} className="py-6 text-center text-slate-400">
                  Hozir onlayn foydalanuvchi yo‘q.
                </td>
              </tr>
            ) : (
              online.map((u) => (
                <tr key={u.sessionId}>
                  <td className="py-2.5 px-3 font-medium text-slate-100">{u.userName}</td>
                  <td className="py-2.5 px-3 text-slate-400">{u.deviceMode}</td>
                  <td className="py-2.5 px-3 font-mono-num text-slate-400">{u.ipAddress || '—'}</td>
                  <td className="py-2.5 px-3 font-mono-num text-slate-400">
                    {new Date(u.startedAt).toLocaleTimeString()}
                  </td>
                  <td className="py-2.5 px-3 text-slate-200">{u.currentPage}</td>
                  <td className="py-2.5 px-3 text-sky-400">{u.lastActivity}</td>
                  <td className="py-2.5 px-3 text-right">
                    <button
                      type="button"
                      onClick={() => void handleKick(u.sessionId)}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-rose-600/20 text-rose-300 hover:bg-rose-600 hover:text-white cursor-pointer"
                    >
                      <UserX className="w-3 h-3" />
                      <span>Chiqarish</span>
                    </button>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </section>

      {/* Past Sessions */}
      <section className="bg-[#111827] border border-white/10 rounded-xl p-5 overflow-x-auto">
        <h2 className="text-sm font-semibold text-slate-100 mb-3">Foydalanib Bo‘lganlar</h2>
        <table className="w-full text-left border-collapse text-xs">
          <thead>
            <tr className="border-b border-white/10 text-slate-400">
              <th className="py-2 px-3">Foydalanuvchi</th>
              <th className="py-2 px-3">Rejim</th>
              <th className="py-2 px-3">Kirdi</th>
              <th className="py-2 px-3">Chiqdi</th>
              <th className="py-2 px-3">Sabab</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-white/5">
            {left.length === 0 ? (
              <tr>
                <td colSpan={5} className="py-6 text-center text-slate-400">
                  Chiqib ketgan sessiyalar yo‘q.
                </td>
              </tr>
            ) : (
              left.map((u, idx) => (
                <tr key={`${u.sessionId}-${idx}`}>
                  <td className="py-2.5 px-3 text-slate-200">{u.userName}</td>
                  <td className="py-2.5 px-3 text-slate-400">{u.deviceMode}</td>
                  <td className="py-2.5 px-3 font-mono-num text-slate-400">
                    {new Date(u.startedAt).toLocaleTimeString()}
                  </td>
                  <td className="py-2.5 px-3 font-mono-num text-slate-400">
                    {new Date(u.endedAt).toLocaleTimeString()}
                  </td>
                  <td className="py-2.5 px-3 text-slate-300">{u.exitReason}</td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </section>

      {/* Live Events */}
      <section className="bg-[#111827] border border-white/10 rounded-xl p-5 overflow-x-auto">
        <h2 className="text-sm font-semibold text-slate-100 mb-3">Jonli Harakatlar Tarixi</h2>
        <table className="w-full text-left border-collapse text-xs">
          <thead>
            <tr className="border-b border-white/10 text-slate-400">
              <th className="py-2 px-3">Vaqt</th>
              <th className="py-2 px-3">Kim</th>
              <th className="py-2 px-3">Rejim</th>
              <th className="py-2 px-3">Harakat</th>
              <th className="py-2 px-3">Tafsilot</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-white/5">
            {events.map((e) => (
              <tr key={e.id}>
                <td className="py-2 px-3 font-mono-num text-slate-400">
                  {new Date(e.timestamp).toLocaleTimeString()}
                </td>
                <td className="py-2 px-3 font-medium text-slate-100">{e.userName}</td>
                <td className="py-2 px-3 text-slate-400">{e.deviceMode}</td>
                <td className="py-2 px-3 text-sky-400">{e.eventType}</td>
                <td className="py-2 px-3 text-slate-300">{e.detail}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>
    </div>
  );
}
