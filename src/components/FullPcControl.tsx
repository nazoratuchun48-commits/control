import { useRef, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  Keyboard,
  Lock,
  Monitor,
  MousePointer,
  Power,
  RefreshCw,
  RotateCcw,
  Terminal,
  Volume2,
  VolumeX,
} from 'lucide-react';
import type { Lang } from '../i18n/translations.ts';
import { TEXT } from '../i18n/translations.ts';
import type { DesktopAppItem, PairedAgentInfo, RemoteInputPayload, SystemStats } from '../types/nexus.ts';

interface FullPcControlProps {
  lang: Lang;
  stats: SystemStats;
  agent: PairedAgentInfo;
  streaming: boolean;
  screenFrame: string | null;
  apps: DesktopAppItem[];
  onToggleStream: (on: boolean) => void;
  onRemoteInput: (payload: RemoteInputPayload) => Promise<void>;
  onLaunchApp: (app: DesktopAppItem) => Promise<{ ok: boolean; msg: string; openUrl?: string }>;
  onRotatePairCode: () => Promise<void>;
}

export function FullPcControl({
  lang,
  stats,
  agent,
  streaming,
  screenFrame,
  apps,
  onToggleStream,
  onRemoteInput,
  onLaunchApp,
  onRotatePairCode,
}: FullPcControlProps) {
  const t = TEXT[lang];
  const [clickMode, setClickMode] = useState<'mouse_click' | 'mouse_double_click' | 'mouse_right_click'>('mouse_click');
  const [typeText, setTypeText] = useState('');
  const [feedback, setFeedback] = useState<string | null>(null);
  const [virtualCursor, setVirtualCursor] = useState({ x: 50, y: 50 });
  const [activeDesktopWindow, setActiveDesktopWindow] = useState<string>('Tizim Monitori');
  const [powerConfirm, setPowerConfirm] = useState<string | null>(null);
  const trackpadStart = useRef<{ x: number; y: number } | null>(null);

  function notify(msg: string) {
    setFeedback(msg);
  }

  async function handleScreenClick(e: React.MouseEvent<HTMLDivElement>) {
    const rect = e.currentTarget.getBoundingClientRect();
    const nx = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
    const ny = Math.max(0, Math.min(1, (e.clientY - rect.top) / rect.height));
    setVirtualCursor({ x: nx * 100, y: ny * 100 });
    await onRemoteInput({ action: clickMode, x: nx, y: ny });
    notify(`Sichqoncha (${clickMode}) yuborildi: ${(nx * 100).toFixed(0)}%, ${(ny * 100).toFixed(0)}%`);
  }

  async function handleScreenContextMenu(e: React.MouseEvent<HTMLDivElement>) {
    e.preventDefault();
    const rect = e.currentTarget.getBoundingClientRect();
    const nx = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
    const ny = Math.max(0, Math.min(1, (e.clientY - rect.top) / rect.height));
    setVirtualCursor({ x: nx * 100, y: ny * 100 });
    await onRemoteInput({ action: 'mouse_right_click', x: nx, y: ny });
    notify("O'ng tugma bosildi");
  }

  function handleTrackpadPointerDown(e: React.PointerEvent<HTMLDivElement>) {
    e.currentTarget.setPointerCapture(e.pointerId);
    trackpadStart.current = { x: e.clientX, y: e.clientY };
  }

  async function handleTrackpadPointerMove(e: React.PointerEvent<HTMLDivElement>) {
    if (!trackpadStart.current) return;
    const dx = Math.round((e.clientX - trackpadStart.current.x) * 1.6);
    const dy = Math.round((e.clientY - trackpadStart.current.y) * 1.6);
    if (Math.abs(dx) < 3 && Math.abs(dy) < 3) return;
    trackpadStart.current = { x: e.clientX, y: e.clientY };
    setVirtualCursor((prev) => ({
      x: Math.max(2, Math.min(98, prev.x + dx * 0.12)),
      y: Math.max(2, Math.min(98, prev.y + dy * 0.12)),
    }));
    await onRemoteInput({ action: 'mouse_move', dx, dy });
  }

  function handleTrackpadPointerUp() {
    trackpadStart.current = null;
  }

  async function sendTypedText(e: React.FormEvent) {
    e.preventDefault();
    if (!typeText.trim()) return;
    await onRemoteInput({ action: 'type_text', text: typeText });
    notify(`Matn yuborildi: "${typeText}"`);
    setTypeText('');
  }

  async function sendHotkey(keys: string[], label: string) {
    await onRemoteInput({ action: 'hotkey', keys });
    notify(`Tugma yuborildi: ${label}`);
  }

  const hotkeys: Array<{ label: string; keys: string[] }> = [
    { label: 'Win + D', keys: ['win', 'd'] },
    { label: 'Alt + Tab', keys: ['alt', 'tab'] },
    { label: 'Ctrl + C', keys: ['ctrl', 'c'] },
    { label: 'Ctrl + V', keys: ['ctrl', 'v'] },
    { label: 'Ctrl + Shift + Esc', keys: ['ctrl', 'shift', 'esc'] },
    { label: 'Alt + F4', keys: ['alt', 'f4'] },
    { label: 'Enter', keys: ['enter'] },
    { label: 'Esc', keys: ['esc'] },
  ];

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6">
        {/* Interactive Screen Viewport */}
        <section className="xl:col-span-8 bg-[#111827] border border-white/10 rounded-xl p-5 flex flex-col">
          <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-white/10">
            <div>
              <h2 className="text-base font-semibold text-slate-100">{t.screenTitle}</h2>
              <p className="text-xs text-slate-400 mt-0.5">
                {agent.connected
                  ? `${agent.hostname || 'PC'} · ${agent.osName || ''} · Ekran ustiga bosib boshqaring`
                  : 'Virtual Ish Stoli sessiyasi · Haqiqiy ekran uchun PC Agentni ulang'}
              </p>
            </div>
            <div className="flex items-center gap-2 flex-wrap">
              <div className="flex items-center p-0.5 bg-[#090D16] border border-white/10 rounded-lg">
                {(
                  [
                    ['mouse_click', 'Chap'],
                    ['mouse_double_click', '2x'],
                    ['mouse_right_click', "O'ng"],
                  ] as const
                ).map(([mode, lbl]) => (
                  <button
                    key={mode}
                    type="button"
                    onClick={() => setClickMode(mode)}
                    className={`px-2.5 py-1 rounded-md text-xs font-medium cursor-pointer ${
                      clickMode === mode ? 'bg-sky-600 text-white' : 'text-slate-400 hover:text-white'
                    }`}
                  >
                    {lbl}
                  </button>
                ))}
              </div>

              {!streaming ? (
                <button
                  type="button"
                  onClick={() => onToggleStream(true)}
                  className="px-3.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-xs font-medium text-white cursor-pointer whitespace-nowrap"
                >
                  {t.streamOn}
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => onToggleStream(false)}
                  className="px-3.5 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-500 text-xs font-medium text-white cursor-pointer whitespace-nowrap"
                >
                  {t.streamOff}
                </button>
              )}
            </div>
          </div>

          {/* Screen Canvas */}
          <div
            onClick={handleScreenClick}
            onContextMenu={handleScreenContextMenu}
            className="mt-4 relative aspect-video w-full rounded-xl bg-[#060911] border border-white/10 overflow-hidden cursor-crosshair select-none"
          >
            {agent.connected && screenFrame ? (
              <img
                src={`data:image/jpeg;base64,${screenFrame}`}
                alt="Live Remote Desktop Screen"
                referrerPolicy="no-referrer"
                className="w-full h-full object-contain pointer-events-none"
              />
            ) : (
              <div className="w-full h-full p-5 flex flex-col justify-between bg-[radial-gradient(circle_at_top_right,#172554_0%,#070B14_65%)]">
                {/* Desktop Top Strip */}
                <div className="flex items-center justify-between text-xs text-slate-300">
                  <span>{stats.hostname} — Masofaviy Ish Stoli</span>
                  <span className="font-mono-num">
                    CPU {stats.cpu.toFixed(1)}% · RAM {stats.ram.toFixed(1)}%
                  </span>
                </div>

                {/* Desktop Icons & Active Virtual Window */}
                <div className="grid grid-cols-12 gap-4 items-center my-auto">
                  <div className="col-span-4 sm:col-span-3 space-y-2">
                    {apps.slice(0, 4).map((app) => (
                      <button
                        key={app.id}
                        type="button"
                        onClick={(ev) => {
                          ev.stopPropagation();
                          setActiveDesktopWindow(app.name);
                          void onLaunchApp(app).then((r) => notify(r.msg));
                        }}
                        className="w-full text-left px-2.5 py-2 rounded-lg bg-white/5 hover:bg-white/10 border border-white/10 text-xs text-slate-200 truncate cursor-pointer"
                      >
                        {app.name}
                      </button>
                    ))}
                  </div>

                  <div className="col-span-8 sm:col-span-9 bg-[#0F172A]/95 border border-white/15 rounded-lg p-4">
                    <div className="flex items-center justify-between pb-2 border-b border-white/10 text-xs">
                      <span className="font-medium text-slate-100">{activeDesktopWindow}</span>
                      <span className="text-slate-400 font-mono-num">
                        {streaming ? 'Jonli Kuzatuv Faol' : 'Kuzatuv Kutmoqda'}
                      </span>
                    </div>
                    <div className="mt-3 text-xs text-slate-300 space-y-1.5 font-mono-num">
                      <div>Host: {stats.hostname} ({stats.platform})</div>
                      <div>IP: {stats.localIp}</div>
                      <div>
                        Kursor koordinatasi: X={virtualCursor.x.toFixed(0)}% Y={virtualCursor.y.toFixed(0)}%
                      </div>
                      <div className="text-sky-400 pt-1">
                        {agent.connected
                          ? 'Real ekran tasvirini ko‘rish uchun "Jonli Ekranni Yoqish" tugmasini bosing.'
                          : 'Haqiqiy kompyuter ekraningizni uzatish uchun o‘ng tomondagi PC Agentni ulang.'}
                      </div>
                    </div>
                  </div>
                </div>

                {/* Virtual Taskbar */}
                <div className="flex items-center justify-between px-3 py-1.5 rounded-lg bg-[#090D16]/90 border border-white/10 text-xs text-slate-400">
                  <span>Start · {activeDesktopWindow}</span>
                  <span className="font-mono-num">
                    {new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                  </span>
                </div>
              </div>
            )}

            {/* Virtual Pointer Indicator */}
            <div
              className="pointer-events-none absolute w-3.5 h-3.5 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-sky-400 bg-sky-400/30 transition-all duration-75"
              style={{ left: `${virtualCursor.x}%`, top: `${virtualCursor.y}%` }}
            />
          </div>

          {feedback && (
            <div className="mt-3 text-xs text-sky-300 font-mono-num">{feedback}</div>
          )}
        </section>

        {/* Right Side: Trackpad + Keyboard + PC Agent */}
        <div className="xl:col-span-4 space-y-6">
          {/* Virtual Trackpad */}
          <section className="bg-[#111827] border border-white/10 rounded-xl p-5">
            <div className="flex items-center justify-between mb-3">
              <h3 className="text-sm font-semibold text-slate-100">{t.trackpadTitle}</h3>
              <MousePointer className="w-4 h-4 text-sky-400" />
            </div>

            <div
              onPointerDown={handleTrackpadPointerDown}
              onPointerMove={handleTrackpadPointerMove}
              onPointerUp={handleTrackpadPointerUp}
              onPointerCancel={handleTrackpadPointerUp}
              onClick={() => void onRemoteInput({ action: 'mouse_click' })}
              className="h-36 w-full rounded-xl bg-[#090D16] border border-white/10 flex flex-col items-center justify-center text-xs text-slate-500 touch-none select-none cursor-grab active:cursor-grabbing"
            >
              <span>Kursorni siljitish uchun suring</span>
              <span className="mt-1 text-[11px] text-slate-600">Bosish = Chap tugma</span>
            </div>

            <div className="mt-2.5 grid grid-cols-4 gap-2">
              <button
                type="button"
                onClick={() => void onRemoteInput({ action: 'mouse_click' })}
                className="py-2 rounded-lg bg-[#090D16] border border-white/10 hover:border-sky-500/40 text-xs text-slate-200 cursor-pointer"
              >
                Chap
              </button>
              <button
                type="button"
                onClick={() => void onRemoteInput({ action: 'mouse_right_click' })}
                className="py-2 rounded-lg bg-[#090D16] border border-white/10 hover:border-sky-500/40 text-xs text-slate-200 cursor-pointer"
              >
                O‘ng
              </button>
              <button
                type="button"
                onClick={() => void onRemoteInput({ action: 'scroll', deltaY: 220 })}
                aria-label="Scroll Up"
                className="py-2 rounded-lg bg-[#090D16] border border-white/10 hover:border-sky-500/40 flex items-center justify-center text-slate-200 cursor-pointer"
              >
                <ArrowUp className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => void onRemoteInput({ action: 'scroll', deltaY: -220 })}
                aria-label="Scroll Down"
                className="py-2 rounded-lg bg-[#090D16] border border-white/10 hover:border-sky-500/40 flex items-center justify-center text-slate-200 cursor-pointer"
              >
                <ArrowDown className="w-4 h-4" />
              </button>
            </div>

            {/* Remote Keyboard */}
            <form onSubmit={sendTypedText} className="mt-4 flex gap-2">
              <input
                type="text"
                value={typeText}
                onChange={(e) => setTypeText(e.target.value)}
                placeholder="PC ga matn yozish..."
                className="flex-1 bg-[#090D16] border border-white/10 rounded-lg px-3 py-2 text-xs text-slate-100 placeholder:text-slate-500"
              />
              <button
                type="submit"
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-sky-600 hover:bg-sky-500 text-xs font-medium text-white cursor-pointer"
              >
                <Keyboard className="w-3.5 h-3.5" />
                <span>Yozish</span>
              </button>
            </form>

            <div className="mt-3 grid grid-cols-2 sm:grid-cols-4 xl:grid-cols-2 gap-1.5">
              {hotkeys.map((hk) => (
                <button
                  key={hk.label}
                  type="button"
                  onClick={() => void sendHotkey(hk.keys, hk.label)}
                  className="px-2.5 py-1.5 rounded-md bg-[#090D16] border border-white/10 hover:border-white/25 text-[11px] font-mono-num text-slate-300 cursor-pointer"
                >
                  {hk.label}
                </button>
              ))}
            </div>
          </section>

          {/* Local PC Agent Pairing */}
          <section className="bg-[#111827] border border-white/10 rounded-xl p-5">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-semibold text-slate-100">{t.agentTitle}</h3>
              <Monitor className={`w-4 h-4 ${agent.connected ? 'text-emerald-400' : 'text-slate-400'}`} />
            </div>

            <div className="mt-3 p-3 rounded-lg bg-[#090D16] border border-white/10 text-xs space-y-1.5">
              <div className="flex items-center justify-between">
                <span className="text-slate-400">Holat</span>
                <span className={agent.connected ? 'text-emerald-400 font-medium' : 'text-amber-400 font-medium'}>
                  {agent.connected ? `Ulangan (${agent.hostname})` : 'Ulanmagan'}
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-slate-400">Juftlash kodi</span>
                <div className="flex items-center gap-2">
                  <span className="font-mono-num font-semibold text-sky-400">{agent.pairCode}</span>
                  <button
                    type="button"
                    onClick={() => void onRotatePairCode()}
                    title="Kodni yangilash"
                    className="text-slate-400 hover:text-white cursor-pointer"
                  >
                    <RefreshCw className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            </div>

            <p className="mt-3 text-xs text-slate-400 leading-relaxed">
              Mahalliy kompyuter ulanganda barcha dasturlar, ekran va sichqoncha amallari to‘g‘ridan-to‘g‘ri ishlaydi.
            </p>
          </section>
        </div>
      </div>

      {/* Audio & Power Controls Strip */}
      <section className="bg-[#111827] border border-white/10 rounded-xl p-5">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-xs font-medium text-slate-400 mr-2">Ovoz & Oyna:</span>
            <button
              type="button"
              onClick={() => void onRemoteInput({ action: 'media', subAction: 'vol_down' })}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-[#090D16] border border-white/10 hover:border-white/25 text-xs text-slate-200 cursor-pointer"
            >
              <Volume2 className="w-3.5 h-3.5" /> Ovoz -
            </button>
            <button
              type="button"
              onClick={() => void onRemoteInput({ action: 'media', subAction: 'vol_up' })}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-[#090D16] border border-white/10 hover:border-white/25 text-xs text-slate-200 cursor-pointer"
            >
              <Volume2 className="w-3.5 h-3.5" /> Ovoz +
            </button>
            <button
              type="button"
              onClick={() => void onRemoteInput({ action: 'media', subAction: 'mute' })}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-[#090D16] border border-white/10 hover:border-white/25 text-xs text-slate-200 cursor-pointer"
            >
              <VolumeX className="w-3.5 h-3.5" /> Mute
            </button>
            <button
              type="button"
              onClick={() => void onRemoteInput({ action: 'window', subAction: 'screenshot_save' })}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-[#090D16] border border-white/10 hover:border-white/25 text-xs text-slate-200 cursor-pointer"
            >
              <Terminal className="w-3.5 h-3.5" /> Skrinshot
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => void onRemoteInput({ action: 'window', subAction: 'lock_pc' })}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-[#090D16] border border-white/10 hover:border-amber-500/50 text-xs text-amber-300 cursor-pointer"
            >
              <Lock className="w-3.5 h-3.5" /> Qulflash
            </button>
            <button
              type="button"
              onClick={() => setPowerConfirm('sleep')}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-[#090D16] border border-white/10 hover:border-amber-500/50 text-xs text-slate-200 cursor-pointer"
            >
              Uyqu Rejimi
            </button>
            <button
              type="button"
              onClick={() => setPowerConfirm('restart')}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-[#090D16] border border-white/10 hover:border-amber-500/50 text-xs text-slate-200 cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" /> Qayta Yuklash
            </button>
            <button
              type="button"
              onClick={() => setPowerConfirm('shutdown')}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-rose-600/20 border border-rose-500/40 hover:bg-rose-600 text-xs text-rose-200 hover:text-white cursor-pointer"
            >
              <Power className="w-3.5 h-3.5" /> O‘chirish
            </button>
          </div>
        </div>

        {powerConfirm && (
          <div className="mt-4 p-3.5 rounded-lg bg-rose-950/30 border border-rose-500/30 flex flex-wrap items-center justify-between gap-3 text-xs">
            <span className="text-rose-200">
              Kompyuter quvvat buyrug‘ini ({powerConfirm}) tasdiqlaysizmi?
            </span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setPowerConfirm(null)}
                className="px-3 py-1.5 rounded-md border border-white/10 text-slate-300 cursor-pointer"
              >
                Bekor qilish
              </button>
              <button
                type="button"
                onClick={async () => {
                  await onRemoteInput({ action: 'power', subAction: powerConfirm });
                  notify(`Quvvat buyrug‘i yuborildi: ${powerConfirm}`);
                  setPowerConfirm(null);
                }}
                className="px-3 py-1.5 rounded-md bg-rose-600 text-white font-medium cursor-pointer"
              >
                Tasdiqlash
              </button>
            </div>
          </div>
        )}
      </section>
    </div>
  );
}
