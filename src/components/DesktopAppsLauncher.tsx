import { useState } from 'react';
import {
  Activity,
  Box,
  Calculator,
  Code2,
  FileText,
  FolderOpen,
  GitBranch,
  Globe,
  MessageSquare,
  Music,
  Play,
  Plus,
  Search,
  Send,
  Sliders,
  Terminal,
  Trash2,
  Video,
  X,
  Zap,
} from 'lucide-react';
import type { Lang } from '../i18n/translations.ts';
import { TEXT } from '../i18n/translations.ts';
import type { AppCategory, AppLaunchType, DesktopAppItem } from '../types/nexus.ts';

interface DesktopAppsLauncherProps {
  lang: Lang;
  apps: DesktopAppItem[];
  agentConnected: boolean;
  onLaunchApp: (app: DesktopAppItem) => Promise<{ ok: boolean; msg: string; openUrl?: string }>;
  onAddApp: (payload: {
    name: string;
    category: AppCategory;
    launchType: AppLaunchType;
    target: string;
    webFallbackUrl?: string;
    hotkey?: string;
    description: string;
  }) => Promise<void>;
  onDeleteApp: (id: string) => Promise<void>;
  onRunMacro: (macroCommand: string) => Promise<void>;
}

function getAppIcon(key: string) {
  const map: Record<string, typeof Box> = {
    code: Code2,
    terminal: Terminal,
    folder: FolderOpen,
    globe: Globe,
    send: Send,
    play: Play,
    music: Music,
    'file-text': FileText,
    calculator: Calculator,
    activity: Activity,
    'message-square': MessageSquare,
    video: Video,
    sliders: Sliders,
    'git-branch': GitBranch,
  };
  return map[key] || Box;
}

const CATEGORIES: Array<{ id: 'all' | AppCategory; labelUz: string; labelEn: string }> = [
  { id: 'all', labelUz: 'Barchasi', labelEn: 'All' },
  { id: 'productivity', labelUz: 'Ish va Kod', labelEn: 'Productivity' },
  { id: 'browser', labelUz: 'Brauzer & Aloqa', labelEn: 'Browser & Chat' },
  { id: 'media', labelUz: 'Media', labelEn: 'Media' },
  { id: 'system', labelUz: 'Tizim', labelEn: 'System' },
  { id: 'custom', labelUz: 'Maxsus', labelEn: 'Custom' },
];

export function DesktopAppsLauncher({
  lang,
  apps,
  agentConnected,
  onLaunchApp,
  onAddApp,
  onDeleteApp,
  onRunMacro,
}: DesktopAppsLauncherProps) {
  const t = TEXT[lang];
  const [filter, setFilter] = useState<'all' | AppCategory>('all');
  const [query, setQuery] = useState('');
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [launchingId, setLaunchingId] = useState<string | null>(null);
  const [modalOpen, setModalOpen] = useState(false);

  const [name, setName] = useState('');
  const [category, setCategory] = useState<AppCategory>('custom');
  const [launchType, setLaunchType] = useState<AppLaunchType>('desktop');
  const [target, setTarget] = useState('');
  const [webFallbackUrl, setWebFallbackUrl] = useState('');
  const [hotkey, setHotkey] = useState('');
  const [description, setDescription] = useState('');

  const filtered = apps.filter((app) => {
    const matchCat = filter === 'all' || app.category === filter;
    const q = query.trim().toLowerCase();
    const matchSearch =
      !q ||
      app.name.toLowerCase().includes(q) ||
      app.description.toLowerCase().includes(q) ||
      app.target.toLowerCase().includes(q);
    return matchCat && matchSearch;
  });

  async function handleLaunch(app: DesktopAppItem) {
    setLaunchingId(app.id);
    try {
      const res = await onLaunchApp(app);
      setStatusMsg(res.msg);
      if (res.openUrl && (!agentConnected || app.launchType === 'web')) {
        window.open(res.openUrl, '_blank', 'noopener,noreferrer');
      }
    } finally {
      setLaunchingId(null);
    }
  }

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    if (!name.trim() || !target.trim()) return;
    await onAddApp({
      name: name.trim(),
      category,
      launchType,
      target: target.trim(),
      webFallbackUrl: webFallbackUrl.trim() || undefined,
      hotkey: hotkey.trim() || undefined,
      description: description.trim() || 'Foydalanuvchi tomonidan qo‘shilgan dastur',
    });
    setName('');
    setTarget('');
    setWebFallbackUrl('');
    setHotkey('');
    setDescription('');
    setModalOpen(false);
  }

  return (
    <div className="space-y-6">
      {/* Header & Controls */}
      <div className="bg-[#111827] border border-white/10 rounded-xl p-5">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div>
            <h2 className="text-lg font-semibold text-slate-100">{t.appsTitle}</h2>
            <p className="mt-1 text-xs text-slate-400">
              {agentConnected
                ? 'PC Agent ulangan — dasturlar to‘g‘ridan-to‘g‘ri kompyuteringizda ochiladi'
                : 'Host rejimi — veb ilovalar brauzerda, mahalliy dasturlar esa PC Agent ulanganda kompyuteringizda ochiladi'}
            </p>
          </div>
          <button
            type="button"
            onClick={() => setModalOpen(true)}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-sky-600 hover:bg-sky-500 text-sm font-medium text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>{t.addApp}</span>
          </button>
        </div>

        <div className="mt-5 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div className="flex items-center gap-1 p-1 bg-[#090D16] border border-white/10 rounded-lg overflow-x-auto">
            {CATEGORIES.map((c) => (
              <button
                key={c.id}
                type="button"
                onClick={() => setFilter(c.id)}
                className={`px-3 py-1.5 rounded-md text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  filter === c.id
                    ? 'bg-sky-600 text-white'
                    : 'text-slate-400 hover:text-slate-100'
                }`}
              >
                {lang === 'uz' ? c.labelUz : c.labelEn}
              </button>
            ))}
          </div>

          <div className="relative w-full lg:w-72">
            <Search className="w-4 h-4 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={t.searchApps}
              className="w-full bg-[#090D16] border border-white/10 rounded-lg pl-9 pr-3 py-2 text-sm text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-sky-500"
            />
          </div>
        </div>

        {statusMsg && (
          <div className="mt-4 px-3.5 py-2.5 rounded-lg bg-[#090D16] border border-sky-500/30 flex items-center justify-between gap-3 text-xs text-sky-300">
            <span>{statusMsg}</span>
            <button
              type="button"
              onClick={() => setStatusMsg(null)}
              className="text-slate-400 hover:text-white cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        )}
      </div>

      {/* Workflow Macros */}
      <div className="bg-[#111827] border border-white/10 rounded-xl p-5">
        <div className="flex items-center justify-between mb-3">
          <h3 className="text-sm font-semibold text-slate-100">{t.macrosTitle}</h3>
          <span className="text-xs text-slate-400">Kompleks ssenariylar</span>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
          <button
            type="button"
            onClick={() => void onRunMacro('Ish rejimi')}
            className="flex items-start gap-3 p-3.5 rounded-lg bg-[#0B111E] border border-white/10 hover:border-sky-500/40 text-left transition-colors cursor-pointer"
          >
            <Zap className="w-4 h-4 text-sky-400 mt-0.5 shrink-0" />
            <div>
              <div className="text-sm font-medium text-slate-100">Dasturchi Ish Rejimi</div>
              <div className="mt-0.5 text-xs text-slate-400">
                VS Code · Terminal · GitHub birga ochiladi
              </div>
            </div>
          </button>

          <button
            type="button"
            onClick={() => void onRunMacro("Oynalarni yig'")}
            className="flex items-start gap-3 p-3.5 rounded-lg bg-[#0B111E] border border-white/10 hover:border-sky-500/40 text-left transition-colors cursor-pointer"
          >
            <Zap className="w-4 h-4 text-emerald-400 mt-0.5 shrink-0" />
            <div>
              <div className="text-sm font-medium text-slate-100">Toza Ish Stoli</div>
              <div className="mt-0.5 text-xs text-slate-400">
                Barcha oynalarni yig‘ish va skrinshot olish
              </div>
            </div>
          </button>

          <button
            type="button"
            onClick={() => void onRunMacro('YouTube och')}
            className="flex items-start gap-3 p-3.5 rounded-lg bg-[#0B111E] border border-white/10 hover:border-sky-500/40 text-left transition-colors cursor-pointer"
          >
            <Zap className="w-4 h-4 text-amber-400 mt-0.5 shrink-0" />
            <div>
              <div className="text-sm font-medium text-slate-100">Media & Dam Rejimi</div>
              <div className="mt-0.5 text-xs text-slate-400">
                YouTube va audio boshqaruvini ishga tushirish
              </div>
            </div>
          </button>
        </div>
      </div>

      {/* App Cards Grid */}
      {filtered.length === 0 ? (
        <div className="bg-[#111827] border border-white/10 rounded-xl p-10 text-center">
          <p className="text-sm text-slate-400">Qidiruv bo‘yicha dastur topilmadi.</p>
          <button
            type="button"
            onClick={() => {
              setFilter('all');
              setQuery('');
            }}
            className="mt-3 px-4 py-2 rounded-lg bg-sky-600 text-xs font-medium text-white cursor-pointer"
          >
            Filtrni tozalash
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
          {filtered.map((app) => {
            const Icon = getAppIcon(app.iconKey);
            const busy = launchingId === app.id;
            return (
              <div
                key={app.id}
                className="bg-[#111827] border border-white/10 rounded-xl p-4 flex flex-col justify-between gap-4 hover:border-white/20 transition-colors"
              >
                <div>
                  <div className="flex items-start justify-between gap-3">
                    <div className="w-10 h-10 rounded-lg bg-[#090D16] border border-white/10 flex items-center justify-center shrink-0">
                      <Icon className="w-5 h-5 text-sky-400" />
                    </div>
                    {!app.isBuiltin && (
                      <button
                        type="button"
                        onClick={() => void onDeleteApp(app.id)}
                        title="O‘chirish"
                        className="p-1.5 rounded-md text-slate-500 hover:text-rose-400 hover:bg-rose-500/10 cursor-pointer"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    )}
                  </div>
                  <h4 className="mt-3 text-sm font-semibold text-slate-100 truncate">
                    {app.name}
                  </h4>
                  <p className="mt-1 text-xs text-slate-400 line-clamp-2">{app.description}</p>
                  <div className="mt-2.5 text-[11px] text-slate-500 font-mono-num truncate">
                    {app.launchType === 'web' ? 'Veb ilova' : 'Desktop'}
                    {app.hotkey ? ` · ${app.hotkey}` : ''}
                  </div>
                </div>

                <button
                  type="button"
                  disabled={busy}
                  onClick={() => void handleLaunch(app)}
                  className="w-full py-2 px-3 rounded-lg bg-[#090D16] border border-white/10 hover:bg-sky-600 hover:border-sky-600 text-xs font-medium text-slate-200 hover:text-white transition-colors cursor-pointer"
                >
                  {busy ? 'Ishga tushmoqda...' : t.launch}
                </button>
              </div>
            );
          })}
        </div>
      )}

      {/* Add Custom App Modal */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 bg-black/70 flex items-center justify-center p-4">
          <div className="w-full max-w-md bg-[#111827] border border-white/15 rounded-xl p-6">
            <div className="flex items-center justify-between pb-3 border-b border-white/10">
              <h3 className="text-base font-semibold text-slate-100">Yangi Desktop Dastur Qo‘shish</h3>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="text-slate-400 hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleCreate} className="mt-4 space-y-3.5">
              <div>
                <label className="block text-xs text-slate-400 mb-1">Dastur nomi</label>
                <input
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Masalan: Photoshop yoki Notion"
                  className="w-full bg-[#090D16] border border-white/10 rounded-lg px-3 py-2 text-sm text-slate-100"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs text-slate-400 mb-1">Turkum</label>
                  <select
                    value={category}
                    onChange={(e) => setCategory(e.target.value as AppCategory)}
                    className="w-full bg-[#090D16] border border-white/10 rounded-lg px-3 py-2 text-sm text-slate-100"
                  >
                    <option value="productivity">Ish va Kod</option>
                    <option value="browser">Brauzer & Aloqa</option>
                    <option value="media">Media</option>
                    <option value="system">Tizim</option>
                    <option value="custom">Maxsus</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs text-slate-400 mb-1">Ochish turi</label>
                  <select
                    value={launchType}
                    onChange={(e) => setLaunchType(e.target.value as AppLaunchType)}
                    className="w-full bg-[#090D16] border border-white/10 rounded-lg px-3 py-2 text-sm text-slate-100"
                  >
                    <option value="desktop">Desktop (.exe / app)</option>
                    <option value="web">Veb URL</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs text-slate-400 mb-1">
                  Buyruq / Fayl yo‘li / URL
                </label>
                <input
                  required
                  value={target}
                  onChange={(e) => setTarget(e.target.value)}
                  placeholder={
                    launchType === 'web'
                      ? 'https://notion.so'
                      : 'C:\\Program Files\\...\\app.exe yoki steam'
                  }
                  className="w-full bg-[#090D16] border border-white/10 rounded-lg px-3 py-2 text-sm text-slate-100 font-mono-num"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs text-slate-400 mb-1">Veb muqobil (ixtiyoriy)</label>
                  <input
                    value={webFallbackUrl}
                    onChange={(e) => setWebFallbackUrl(e.target.value)}
                    placeholder="https://..."
                    className="w-full bg-[#090D16] border border-white/10 rounded-lg px-3 py-2 text-sm text-slate-100"
                  />
                </div>
                <div>
                  <label className="block text-xs text-slate-400 mb-1">Tezkor tugma</label>
                  <input
                    value={hotkey}
                    onChange={(e) => setHotkey(e.target.value)}
                    placeholder="Ctrl+Alt+N"
                    className="w-full bg-[#090D16] border border-white/10 rounded-lg px-3 py-2 text-sm text-slate-100"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs text-slate-400 mb-1">Qisqa tavsif</label>
                <input
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="Dastur vazifasi"
                  className="w-full bg-[#090D16] border border-white/10 rounded-lg px-3 py-2 text-sm text-slate-100"
                />
              </div>

              <div className="pt-2 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="px-4 py-2 rounded-lg border border-white/10 text-xs font-medium text-slate-300 cursor-pointer"
                >
                  Bekor qilish
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 rounded-lg bg-sky-600 hover:bg-sky-500 text-xs font-medium text-white cursor-pointer"
                >
                  Saqlash
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
