import { useEffect, useRef, useState } from 'react';
import {
  Camera,
  Clipboard,
  Cpu,
  ExternalLink,
  HardDrive,
  Lock,
  Mic,
  MicOff,
  Minimize2,
  Network,
  Play,
  Send,
  Terminal,
  Volume2,
  VolumeX,
  Zap,
} from 'lucide-react';
import type { Lang } from '../i18n/translations.ts';
import { TEXT } from '../i18n/translations.ts';
import type { CommandResponse, SystemStats } from '../types/nexus.ts';

export interface VoiceLogItem {
  id: string;
  command: string;
  reply: string;
  openUrl?: string;
}

interface ChatItem {
  id: string;
  sender: 'user' | 'assistant';
  text: string;
  meta?: string;
  openUrl?: string;
}

interface CommandCenterProps {
  lang: Lang;
  stats: SystemStats;
  cpuHistory: number[];
  ramHistory: number[];
  voiceActive: boolean;
  speakBack: boolean;
  pipSupported: boolean;
  voiceError: string | null;
  externalVoiceLogs: VoiceLogItem[];
  onToggleVoice: () => void;
  onToggleSpeakBack: (val: boolean) => void;
  onOpenFloatingVoice: () => void;
  onSendCommand: (cmd: string) => Promise<CommandResponse>;
  onDirectInput: (payload: Record<string, unknown>) => Promise<void>;
}

function Sparkline({ values, color }: { values: number[]; color: string }) {
  const safe = values.length > 1 ? values : [0, 0];
  const points = safe
    .map((v, i) => {
      const x = (i / Math.max(1, safe.length - 1)) * 100;
      const y = 26 - (Math.min(100, Math.max(0, v)) / 100) * 22;
      return `${x.toFixed(1)},${y.toFixed(1)}`;
    })
    .join(' ');
  return (
    <svg viewBox="0 0 100 28" className="w-full h-7 overflow-visible" aria-hidden="true">
      <polyline
        fill="none"
        stroke={color}
        strokeWidth="1.75"
        strokeLinecap="round"
        strokeLinejoin="round"
        points={points}
      />
    </svg>
  );
}

export function CommandCenter({
  lang,
  stats,
  cpuHistory,
  ramHistory,
  voiceActive,
  speakBack,
  pipSupported,
  voiceError,
  externalVoiceLogs,
  onToggleVoice,
  onToggleSpeakBack,
  onOpenFloatingVoice,
  onSendCommand,
  onDirectInput,
}: CommandCenterProps) {
  const t = TEXT[lang];
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [messages, setMessages] = useState<ChatItem[]>([
    {
      id: 'welcome',
      sender: 'assistant',
      text:
        lang === 'uz'
          ? 'Salom! Kompyuterni boshqarish uchun buyruq yozing yoki Fon Ovozli rejimni yoqing — boshqa saytga (YouTube va h.k.) o‘tsangiz ham ovozingizni tinglaydi.'
          : 'Ready. Enter any command or enable Background Voice mode to keep controlling across tabs.',
      meta: 'NEXUS AI',
    },
  ]);
  const chatEndRef = useRef<HTMLDivElement>(null);
  const seenVoiceIdsRef = useRef<Set<string>>(new Set());

  useEffect(() => {
    const fresh: ChatItem[] = [];
    for (const log of externalVoiceLogs) {
      if (seenVoiceIdsRef.current.has(log.id)) continue;
      seenVoiceIdsRef.current.add(log.id);
      fresh.push(
        { id: `vu-${log.id}`, sender: 'user', text: log.command, meta: 'Ovozli buyruq' },
        {
          id: `va-${log.id}`,
          sender: 'assistant',
          text: log.reply,
          meta: 'Fon Ovoz Rejimi',
          openUrl: log.openUrl,
        },
      );
    }
    if (fresh.length > 0) {
      setMessages((prev) => [...prev, ...fresh]);
      setTimeout(() => chatEndRef.current?.scrollIntoView({ behavior: 'smooth' }), 50);
    }
  }, [externalVoiceLogs]);

  async function handleRun(cmdText: string) {
    const clean = cmdText.trim();
    if (!clean || loading) return;
    setInput('');
    const userMsg: ChatItem = {
      id: 'u-' + Date.now(),
      sender: 'user',
      text: clean,
    };
    setMessages((prev) => [...prev, userMsg]);
    setLoading(true);
    try {
      const res = await onSendCommand(clean);
      setMessages((prev) => [
        ...prev,
        {
          id: 'a-' + Date.now(),
          sender: 'assistant',
          text: res.reply,
          meta: res.poweredBy === 'gemini' ? 'Gemini AI' : 'Buyruq tahlilchisi',
          openUrl: res.openUrl,
        },
      ]);
      if (res.openUrl) {
        window.open(res.openUrl, '_blank', 'noopener,noreferrer');
      }
    } catch {
      setMessages((prev) => [
        ...prev,
        {
          id: 'e-' + Date.now(),
          sender: 'assistant',
          text: 'Server bilan bog‘lanishda xatolik yuz berdi.',
        },
      ]);
    } finally {
      setLoading(false);
      setTimeout(() => chatEndRef.current?.scrollIntoView({ behavior: 'smooth' }), 50);
    }
  }

  const quickPresets = [
    { label: 'Ovoz +', cmd: "Ovozni ko'tar", icon: Volume2 },
    { label: 'Ovoz -', cmd: 'Ovozni pasaytir', icon: Volume2 },
    { label: 'Mute', cmd: "Ovozni o'chir", icon: VolumeX },
    { label: 'Play / Pause', cmd: 'Pauza', icon: Play },
    { label: 'IP & Tarmoq', cmd: "IP manzilimni ko'rsat", icon: Network },
    { label: 'Top RAM', cmd: "Eng ko'p RAM yeyotgan dasturlar", icon: Cpu },
    { label: 'Skrinshot', cmd: 'Skrinshot ol', icon: Camera },
    { label: 'Ish Stoli (Win+D)', cmd: "Oynalarni yig'", icon: Minimize2 },
    { label: 'Buferni O‘qish', cmd: "Buferdagi matnni o'qi", icon: Clipboard },
    { label: 'Ish Rejimi', cmd: 'Ish rejimi', icon: Zap },
    { label: 'VS Code Ochish', cmd: 'VS Code och', icon: Terminal },
    { label: 'Ekranni Qulflash', cmd: 'Ekranni qulfla', icon: Lock },
  ];

  return (
    <div className="space-y-6">
      {/* 4-Column Telemetry Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <div className="bg-[#111827] border border-white/10 rounded-xl p-4">
          <div className="flex items-center justify-between text-xs text-slate-400">
            <span>{t.cpuLoad}</span>
            <Cpu className="w-4 h-4 text-sky-400" />
          </div>
          <div className="mt-2 flex items-baseline justify-between gap-3">
            <span className="text-2xl font-semibold text-slate-50 font-mono-num">
              {stats.cpu.toFixed(1)}%
            </span>
            <span className="text-xs text-slate-400 truncate max-w-[140px]">
              {stats.arch} · {stats.source === 'agent' ? 'PC Agent' : 'Host'}
            </span>
          </div>
          <div className="mt-2">
            <Sparkline values={cpuHistory} color="#38BDF8" />
          </div>
        </div>

        <div className="bg-[#111827] border border-white/10 rounded-xl p-4">
          <div className="flex items-center justify-between text-xs text-slate-400">
            <span>{t.ramMemory}</span>
            <Zap className="w-4 h-4 text-emerald-400" />
          </div>
          <div className="mt-2 flex items-baseline justify-between gap-3">
            <span className="text-2xl font-semibold text-slate-50 font-mono-num">
              {stats.ram.toFixed(1)}%
            </span>
            <span className="text-xs text-slate-400 font-mono-num">
              {stats.ramUsedGb} / {stats.ramTotalGb} GB
            </span>
          </div>
          <div className="mt-2">
            <Sparkline values={ramHistory} color="#10B981" />
          </div>
        </div>

        <div className="bg-[#111827] border border-white/10 rounded-xl p-4">
          <div className="flex items-center justify-between text-xs text-slate-400">
            <span>{t.diskUsage}</span>
            <HardDrive className="w-4 h-4 text-amber-400" />
          </div>
          <div className="mt-2 flex items-baseline justify-between gap-3">
            <span className="text-2xl font-semibold text-slate-50 font-mono-num">
              {stats.disk.toFixed(1)}%
            </span>
            <span className="text-xs text-slate-400 truncate max-w-[140px]">{stats.hostname}</span>
          </div>
          <div className="mt-4 h-1.5 w-full bg-slate-800 rounded-full overflow-hidden">
            <div
              className="h-full bg-amber-400 transition-all duration-300"
              style={{ width: `${Math.min(100, stats.disk)}%` }}
            />
          </div>
        </div>

        <div className="bg-[#111827] border border-white/10 rounded-xl p-4">
          <div className="flex items-center justify-between text-xs text-slate-400">
            <span>{t.batteryUptime}</span>
            <Network className="w-4 h-4 text-sky-400" />
          </div>
          <div className="mt-2 flex items-baseline justify-between gap-3">
            <span className="text-2xl font-semibold text-slate-50 font-mono-num">
              {stats.bat}%
            </span>
            <span className="text-xs text-emerald-400 font-mono-num">{stats.localIp}</span>
          </div>
          <p className="mt-3 text-xs text-slate-400 truncate">{stats.platform}</p>
        </div>
      </div>

      {/* Main Split: AI Assistant + Quick Controls */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
        <section className="lg:col-span-7 bg-[#111827] border border-white/10 rounded-xl p-5 flex flex-col">
          <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-white/10">
            <div>
              <h3 className="text-base font-semibold text-slate-100">{t.aiTitle}</h3>
              <span className="text-xs text-slate-400">
                UZ / EN · Gemini AI · Fon rejimida ham tinglaydi
              </span>
            </div>

            <div className="flex items-center gap-2 flex-wrap">
              <button
                type="button"
                onClick={() => onToggleSpeakBack(!speakBack)}
                className={`px-2.5 py-1.5 rounded-lg border text-xs cursor-pointer ${
                  speakBack
                    ? 'bg-[#090D16] border-sky-500/40 text-sky-300'
                    : 'bg-[#090D16] border-white/10 text-slate-400'
                }`}
              >
                {speakBack ? 'Ovozli javob: Yoqiq' : 'Ovozli javob: O‘chiq'}
              </button>

              {pipSupported && (
                <button
                  type="button"
                  onClick={onOpenFloatingVoice}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-[#090D16] border border-white/10 hover:border-sky-500/40 text-xs text-slate-200 cursor-pointer"
                >
                  <ExternalLink className="w-3.5 h-3.5 text-sky-400" />
                  <span>Mini Oyna</span>
                </button>
              )}
            </div>
          </div>

          {voiceError && (
            <div className="mt-3 px-3 py-2 rounded-lg bg-rose-950/30 border border-rose-500/30 text-xs text-rose-300">
              {voiceError}
            </div>
          )}

          <div className="flex-1 min-h-[260px] max-h-[340px] overflow-y-auto py-4 space-y-3">
            {messages.map((m) => (
              <div
                key={m.id}
                className={`flex flex-col ${m.sender === 'user' ? 'items-end' : 'items-start'}`}
              >
                <div
                  className={`max-w-[85%] rounded-xl px-4 py-2.5 text-sm leading-relaxed ${
                    m.sender === 'user'
                      ? 'bg-sky-600 text-white'
                      : 'bg-[#0B111E] border border-white/10 text-slate-200'
                  }`}
                >
                  <p>{m.text}</p>
                  {m.openUrl && (
                    <a
                      href={m.openUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-block mt-2 text-xs text-sky-400 hover:underline"
                    >
                      Brauzerda ochish: {m.openUrl}
                    </a>
                  )}
                </div>
                {m.meta && <span className="mt-1 text-[11px] text-slate-500">{m.meta}</span>}
              </div>
            ))}
            <div ref={chatEndRef} />
          </div>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              void handleRun(input);
            }}
            className="pt-3 border-t border-white/10 flex flex-wrap sm:flex-nowrap gap-2"
          >
            <input
              type="text"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder={t.aiPlaceholder}
              className="flex-1 min-w-[200px] bg-[#090D16] border border-white/10 rounded-lg px-3.5 py-2.5 text-sm text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-sky-500"
            />
            <button
              type="submit"
              disabled={loading || !input.trim()}
              className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg bg-sky-600 hover:bg-sky-500 disabled:opacity-50 text-sm font-medium text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Send className="w-4 h-4" />
              <span>{loading ? '...' : t.send}</span>
            </button>
            <button
              type="button"
              onClick={onToggleVoice}
              className={`inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg border text-sm font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                voiceActive
                  ? 'bg-emerald-600/20 border-emerald-500/50 text-emerald-300'
                  : 'bg-[#090D16] border-white/10 hover:border-white/25 text-slate-200'
              }`}
            >
              {voiceActive ? <Mic className="w-4 h-4" /> : <MicOff className="w-4 h-4" />}
              <span>{voiceActive ? 'Fon Ovoz: Yoqiq' : 'Fon Ovozni Yoqish'}</span>
            </button>
          </form>
        </section>

        <section className="lg:col-span-5 bg-[#111827] border border-white/10 rounded-xl p-5 flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between gap-4 pb-3 border-b border-white/10">
              <h3 className="text-base font-semibold text-slate-100">{t.quickControls}</h3>
              <span className="text-xs text-slate-400">1-bosish</span>
            </div>

            <div className="mt-4 grid grid-cols-2 gap-2.5">
              {quickPresets.map((item) => {
                const Icon = item.icon;
                return (
                  <button
                    key={item.label}
                    type="button"
                    onClick={() => void handleRun(item.cmd)}
                    className="flex items-center gap-2.5 px-3 py-2.5 rounded-lg bg-[#0B111E] border border-white/10 hover:border-sky-500/40 hover:bg-[#141E33] text-left text-xs font-medium text-slate-200 transition-colors cursor-pointer"
                  >
                    <Icon className="w-4 h-4 text-sky-400 shrink-0" />
                    <span className="truncate">{item.label}</span>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="mt-5 pt-4 border-t border-white/10 flex items-center justify-between gap-3">
            <span className="text-xs text-slate-400">Media Tezkor Boshqaruv</span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => void onDirectInput({ action: 'media', subAction: 'prev_track' })}
                className="px-3 py-1.5 rounded-md bg-[#0B111E] border border-white/10 hover:border-white/25 text-xs text-slate-200 cursor-pointer"
              >
                Oldingi
              </button>
              <button
                type="button"
                onClick={() => void onDirectInput({ action: 'media', subAction: 'next_track' })}
                className="px-3 py-1.5 rounded-md bg-[#0B111E] border border-white/10 hover:border-white/25 text-xs text-slate-200 cursor-pointer"
              >
                Keyingi
              </button>
            </div>
          </div>
        </section>
      </div>
    </div>
  );
}
