import { useRef, useState } from 'react';
import {
  ArrowLeft,
  Camera,
  Lock,
  MousePointer,
  Play,
  Send,
  Volume2,
  VolumeX,
} from 'lucide-react';
import type { CommandResponse, DesktopAppItem, RemoteInputPayload, SystemStats } from '../types/nexus.ts';

interface MobileRemoteViewProps {
  stats: SystemStats;
  userName: string;
  onChangeName: (name: string) => void;
  apps: DesktopAppItem[];
  onSendCommand: (cmd: string) => Promise<CommandResponse>;
  onRemoteInput: (payload: RemoteInputPayload) => Promise<void>;
  onLaunchApp: (app: DesktopAppItem) => Promise<{ ok: boolean; msg: string; openUrl?: string }>;
  onExitPhoneMode: () => void;
}

export function MobileRemoteView({
  stats,
  userName,
  onChangeName,
  apps,
  onSendCommand,
  onRemoteInput,
  onLaunchApp,
  onExitPhoneMode,
}: MobileRemoteViewProps) {
  const [cmd, setCmd] = useState('');
  const [status, setStatus] = useState<string>('Boshqaruv tayyor');
  const padRef = useRef<{ x: number; y: number } | null>(null);

  async function runCmd(text: string) {
    if (!text.trim()) return;
    setStatus('Bajarilmoqda...');
    const res = await onSendCommand(text);
    setStatus(res.reply);
    if (res.openUrl) window.open(res.openUrl, '_blank', 'noopener,noreferrer');
  }

  return (
    <div className="min-h-screen bg-[#090D16] text-slate-100 px-4 py-5 max-w-md mx-auto space-y-4">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-base font-bold">NEXUS MOBIL</h1>
          <p className="text-xs text-slate-400">Masofaviy pult rejimi</p>
        </div>
        <button
          type="button"
          onClick={onExitPhoneMode}
          className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-[#111827] border border-white/10 text-xs text-slate-200 cursor-pointer"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          <span>Kompyuter ko‘rinishi</span>
        </button>
      </div>

      {/* Identity & Compact Telemetry */}
      <div className="bg-[#111827] border border-white/10 rounded-xl p-4 space-y-3">
        <input
          type="text"
          value={userName}
          onChange={(e) => onChangeName(e.target.value)}
          placeholder="Ismingiz"
          className="w-full bg-[#090D16] border border-white/10 rounded-lg px-3 py-2.5 text-sm text-slate-100"
        />
        <div className="grid grid-cols-3 gap-2 text-center pt-1">
          <div className="p-2 rounded-lg bg-[#090D16] border border-white/10">
            <div className="text-[11px] text-slate-400">CPU</div>
            <div className="text-base font-semibold text-sky-400 font-mono-num">
              {stats.cpu.toFixed(0)}%
            </div>
          </div>
          <div className="p-2 rounded-lg bg-[#090D16] border border-white/10">
            <div className="text-[11px] text-slate-400">RAM</div>
            <div className="text-base font-semibold text-emerald-400 font-mono-num">
              {stats.ram.toFixed(0)}%
            </div>
          </div>
          <div className="p-2 rounded-lg bg-[#090D16] border border-white/10">
            <div className="text-[11px] text-slate-400">BAT</div>
            <div className="text-base font-semibold text-amber-400 font-mono-num">
              {stats.bat}%
            </div>
          </div>
        </div>
      </div>

      {/* Touchpad */}
      <div className="bg-[#111827] border border-white/10 rounded-xl p-4 space-y-3">
        <div className="flex items-center justify-between text-xs text-slate-400">
          <span>Sensorli Sichqoncha</span>
          <MousePointer className="w-3.5 h-3.5 text-sky-400" />
        </div>
        <div
          onPointerDown={(e) => {
            e.currentTarget.setPointerCapture(e.pointerId);
            padRef.current = { x: e.clientX, y: e.clientY };
          }}
          onPointerMove={(e) => {
            if (!padRef.current) return;
            const dx = Math.round((e.clientX - padRef.current.x) * 1.8);
            const dy = Math.round((e.clientY - padRef.current.y) * 1.8);
            if (Math.abs(dx) < 3 && Math.abs(dy) < 3) return;
            padRef.current = { x: e.clientX, y: e.clientY };
            void onRemoteInput({ action: 'mouse_move', dx, dy });
          }}
          onPointerUp={() => {
            padRef.current = null;
          }}
          onClick={() => void onRemoteInput({ action: 'mouse_click' })}
          className="h-36 rounded-xl bg-[#090D16] border border-white/10 flex items-center justify-center text-xs text-slate-500 touch-none select-none"
        >
          Kursorni boshqarish uchun barmoqni suring
        </div>
        <div className="grid grid-cols-2 gap-2">
          <button
            type="button"
            onClick={() => void onRemoteInput({ action: 'mouse_click' })}
            className="py-3 rounded-lg bg-[#090D16] border border-white/10 text-xs font-medium cursor-pointer"
          >
            Chap Tugma
          </button>
          <button
            type="button"
            onClick={() => void onRemoteInput({ action: 'mouse_right_click' })}
            className="py-3 rounded-lg bg-[#090D16] border border-white/10 text-xs font-medium cursor-pointer"
          >
            O‘ng Tugma
          </button>
        </div>
      </div>

      {/* Command Input & Media Buttons */}
      <div className="bg-[#111827] border border-white/10 rounded-xl p-4 space-y-3">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            const q = cmd;
            setCmd('');
            void runCmd(q);
          }}
          className="flex gap-2"
        >
          <input
            type="text"
            value={cmd}
            onChange={(e) => setCmd(e.target.value)}
            placeholder="Buyruq yozing..."
            className="flex-1 bg-[#090D16] border border-white/10 rounded-lg px-3 py-2.5 text-sm text-slate-100"
          />
          <button
            type="submit"
            className="px-4 py-2.5 rounded-lg bg-sky-600 text-white cursor-pointer"
          >
            <Send className="w-4 h-4" />
          </button>
        </form>

        <div className="grid grid-cols-2 gap-2">
          <button
            type="button"
            onClick={() => void runCmd("Ovozni ko'tar")}
            className="flex items-center justify-center gap-2 py-3 rounded-lg bg-[#090D16] border border-white/10 text-xs font-medium cursor-pointer"
          >
            <Volume2 className="w-4 h-4 text-sky-400" /> Ovoz +
          </button>
          <button
            type="button"
            onClick={() => void runCmd('Ovozni pasaytir')}
            className="flex items-center justify-center gap-2 py-3 rounded-lg bg-[#090D16] border border-white/10 text-xs font-medium cursor-pointer"
          >
            <VolumeX className="w-4 h-4 text-slate-400" /> Ovoz -
          </button>
          <button
            type="button"
            onClick={() => void runCmd('Pauza')}
            className="flex items-center justify-center gap-2 py-3 rounded-lg bg-[#090D16] border border-white/10 text-xs font-medium cursor-pointer"
          >
            <Play className="w-4 h-4 text-emerald-400" /> Play / Pause
          </button>
          <button
            type="button"
            onClick={() => void runCmd('Skrinshot ol')}
            className="flex items-center justify-center gap-2 py-3 rounded-lg bg-[#090D16] border border-white/10 text-xs font-medium cursor-pointer"
          >
            <Camera className="w-4 h-4 text-sky-400" /> Skrinshot
          </button>
          <button
            type="button"
            onClick={() => void runCmd('Ekranni qulfla')}
            className="col-span-2 flex items-center justify-center gap-2 py-3 rounded-lg bg-rose-600/20 border border-rose-500/40 text-xs font-medium text-rose-200 cursor-pointer"
          >
            <Lock className="w-4 h-4" /> Kompyuterni Qulflash
          </button>
        </div>

        <div className="pt-2 border-t border-white/10">
          <div className="text-xs text-slate-400 mb-2">Tezkor Desktop Dasturlar</div>
          <div className="grid grid-cols-2 gap-2">
            {apps.slice(0, 6).map((app) => (
              <button
                key={app.id}
                type="button"
                onClick={async () => {
                  const res = await onLaunchApp(app);
                  setStatus(res.msg);
                  if (res.openUrl) window.open(res.openUrl, '_blank', 'noopener,noreferrer');
                }}
                className="py-2.5 px-3 rounded-lg bg-[#090D16] border border-white/10 text-xs text-left truncate cursor-pointer"
              >
                {app.name}
              </button>
            ))}
          </div>
        </div>

        <p className="text-xs text-sky-300 pt-1">{status}</p>
      </div>
    </div>
  );
}
