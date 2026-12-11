import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Activity,
  AppWindow,
  Clock,
  FolderOpen,
  Mic,
  MicOff,
  Monitor,
  Smartphone,
  Terminal,
} from 'lucide-react';
import { AdminConsoleView } from './components/AdminConsoleView.tsx';
import { AutomationView } from './components/AutomationView.tsx';
import { CommandCenter, type VoiceLogItem } from './components/CommandCenter.tsx';
import { DesktopAppsLauncher } from './components/DesktopAppsLauncher.tsx';
import { FileManager } from './components/FileManager.tsx';
import { FullPcControl } from './components/FullPcControl.tsx';
import { MobileRemoteView } from './components/MobileRemoteView.tsx';
import { ProcessManager } from './components/ProcessManager.tsx';
import { useBackgroundVoice } from './hooks/useBackgroundVoice.ts';
import { useOnlineStatus } from './hooks/usePWAInstall.ts';
import { TEXT, type Lang } from './i18n/translations.ts';
import type {
  AppCategory,
  AppLaunchType,
  CommandResponse,
  DesktopAppItem,
  PairedAgentInfo,
  RemoteInputPayload,
  SystemStats,
} from './types/nexus.ts';

type PageId = 'dashboard' | 'apps' | 'control' | 'processes' | 'files' | 'auto';
type RouteView = 'desktop' | 'phone' | 'admin';

const INITIAL_STATS: SystemStats = {
  cpu: 0,
  ram: 0,
  ramUsedGb: 0,
  ramTotalGb: 0,
  disk: 0,
  bat: 100,
  uptimeSeconds: 0,
  hostname: 'NEXUS-HOST',
  platform: 'Linux',
  arch: 'x64',
  localIp: '127.0.0.1',
  networkOnline: true,
  source: 'host',
};

function detectInitialRoute(): RouteView {
  const path = window.location.pathname;
  if (path === '/admin') return 'admin';
  if (path === '/phone' || window.location.search.includes('force_phone=1')) return 'phone';
  const isTouchMobile =
    typeof navigator !== 'undefined' &&
    /android|iphone|ipad|mobile/i.test(navigator.userAgent) &&
    window.innerWidth < 768;
  return isTouchMobile ? 'phone' : 'desktop';
}

export default function App() {
  const [route, setRoute] = useState<RouteView>(detectInitialRoute);
  const [page, setPage] = useState<PageId>('dashboard');
  const [lang, setLang] = useState<Lang>('uz');
  const [userName, setUserName] = useState('Foydalanuvchi');
  const [stats, setStats] = useState<SystemStats>(INITIAL_STATS);
  const [cpuHistory, setCpuHistory] = useState<number[]>([0, 0, 0, 0, 0, 0]);
  const [ramHistory, setRamHistory] = useState<number[]>([0, 0, 0, 0, 0, 0]);
  const [apps, setApps] = useState<DesktopAppItem[]>([]);
  const [agent, setAgent] = useState<PairedAgentInfo>({ connected: false, pairCode: '------' });
  const [streaming, setStreaming] = useState(false);
  const [screenFrame, setScreenFrame] = useState<string | null>(null);
  const [externalVoiceLogs, setExternalVoiceLogs] = useState<VoiceLogItem[]>([]);

  const isOnline = useOnlineStatus();

  const sessionId = useMemo(
    () => `web-${Math.random().toString(36).slice(2, 8)}`,
    [],
  );
  const wsRef = useRef<WebSocket | null>(null);
  const tapsRef = useRef(0);

  const t = TEXT[lang];

  const handleSendCommand = useCallback(
    async (command: string): Promise<CommandResponse> => {
      const r = await fetch('/api/command', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          sessionId,
          userName,
          deviceMode: route === 'phone' ? 'phone_only' : 'desktop_web',
          command,
        }),
      });
      return (await r.json()) as CommandResponse;
    },
    [sessionId, userName, route],
  );

  const {
    voiceActive,
    speakBack,
    setSpeakBack,
    lastHeard,
    lastReply,
    voiceError,
    pipSupported,
    toggleVoice,
    openFloatingVoiceWindow,
  } = useBackgroundVoice({
    lang,
    onExecuteCommand: handleSendCommand,
    onVoiceLog: (entry) => {
      setExternalVoiceLogs((prev) => [
        ...prev.slice(-20),
        { id: `${Date.now()}-${Math.random()}`, ...entry },
      ]);
    },
  });

  const navigateRoute = useCallback((next: RouteView) => {
    setRoute(next);
    const targetUrl = next === 'admin' ? '/admin' : next === 'phone' ? '/phone' : '/';
    if (window.location.pathname !== targetUrl) {
      window.history.pushState({}, '', targetUrl);
    }
  }, []);

  useEffect(() => {
    const onPop = () => setRoute(detectInitialRoute());
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.ctrlKey && e.shiftKey && e.key.toLowerCase() === 'a') {
        e.preventDefault();
        navigateRoute('admin');
      }
    };
    window.addEventListener('popstate', onPop);
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.removeEventListener('popstate', onPop);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [navigateRoute]);

  const loadApps = useCallback(async () => {
    const r = await fetch('/api/apps');
    if (r.ok) {
      const d = (await r.json()) as { apps: DesktopAppItem[] };
      setApps(d.apps || []);
    }
  }, []);

  const loadInitialData = useCallback(async () => {
    const [statsRes, agentRes] = await Promise.all([
      fetch('/api/stats'),
      fetch('/api/agent/status'),
    ]);
    if (statsRes.ok) {
      const s = (await statsRes.json()) as SystemStats;
      setStats(s);
    }
    if (agentRes.ok) {
      setAgent((await agentRes.json()) as PairedAgentInfo);
    }
  }, []);

  useEffect(() => {
    void loadApps();
    void loadInitialData();
  }, [loadApps, loadInitialData]);

  const pushStats = useCallback((nextStats: SystemStats) => {
    setStats(nextStats);
    setCpuHistory((prev) => [...prev.slice(-15), nextStats.cpu]);
    setRamHistory((prev) => [...prev.slice(-15), nextStats.ram]);
  }, []);

  useEffect(() => {
    if (route === 'admin') return;
    let disposed = false;
    let reconnectTimer: ReturnType<typeof setTimeout> | null = null;

    function connect() {
      if (disposed) return;
      const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
      const mode = route === 'phone' ? 'phone_only' : 'desktop_web';
      const ws = new WebSocket(
        `${proto}//${window.location.host}/ws?role=client&sid=${encodeURIComponent(sessionId)}&name=${encodeURIComponent(userName)}&mode=${mode}`,
      );
      wsRef.current = ws;

      ws.onmessage = (ev) => {
        try {
          const d = JSON.parse(ev.data as string) as {
            type: string;
            stats?: SystemStats;
            agent?: PairedAgentInfo;
            streaming?: boolean;
            image?: string;
            command?: string;
            reply?: string;
            openUrl?: string;
          };
          if (d.type === 'init') {
            if (d.stats) pushStats(d.stats);
            if (d.agent) setAgent(d.agent);
            if (typeof d.streaming === 'boolean') setStreaming(d.streaming);
          } else if (d.type === 'stats' && d.stats) {
            pushStats(d.stats);
          } else if (d.type === 'agent_status' && d.agent) {
            setAgent(d.agent);
          } else if (d.type === 'stream_state' && typeof d.streaming === 'boolean') {
            setStreaming(d.streaming);
          } else if (d.type === 'screen_frame' && d.image) {
            setScreenFrame(d.image);
          } else if (d.type === 'voice_command_log' && d.command && d.reply) {
            setExternalVoiceLogs((prev) => [
              ...prev.slice(-20),
              {
                id: `srv-${Date.now()}-${Math.random()}`,
                command: d.command!,
                reply: d.reply!,
                openUrl: d.openUrl,
              },
            ]);
          }
        } catch {
          // ignore malformed frames
        }
      };

      ws.onclose = () => {
        if (!disposed) {
          reconnectTimer = setTimeout(connect, 2500);
        }
      };
    }

    connect();
    return () => {
      disposed = true;
      if (reconnectTimer) clearTimeout(reconnectTimer);
      wsRef.current?.close();
    };
  }, [route, sessionId, pushStats]);

  function sendActivity(eventType: string, detail: string, pageLabel?: string) {
    const ws = wsRef.current;
    if (ws && ws.readyState === WebSocket.OPEN) {
      ws.send(
        JSON.stringify({
          type: 'activity',
          userName,
          deviceMode: route === 'phone' ? 'phone_only' : 'desktop_web',
          page: pageLabel,
          eventType,
          detail,
        }),
      );
    }
  }

  function handleSecretBrandTap() {
    tapsRef.current += 1;
    if (tapsRef.current >= 5) {
      tapsRef.current = 0;
      navigateRoute('admin');
    }
  }

  async function handleRemoteInput(payload: RemoteInputPayload) {
    if (wsRef.current && wsRef.current.readyState === WebSocket.OPEN && payload.action === 'mouse_move') {
      wsRef.current.send(JSON.stringify({ type: 'remote_input', payload }));
      return;
    }
    await fetch('/api/pc/input', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        sessionId,
        userName,
        deviceMode: route === 'phone' ? 'phone_only' : 'desktop_web',
        payload,
      }),
    });
  }

  async function handleLaunchApp(app: DesktopAppItem) {
    const r = await fetch('/api/apps/launch', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        appId: app.id,
        sessionId,
        userName,
        deviceMode: route === 'phone' ? 'phone_only' : 'desktop_web',
      }),
    });
    return (await r.json()) as { ok: boolean; msg: string; openUrl?: string };
  }

  async function handleAddApp(payload: {
    name: string;
    category: AppCategory;
    launchType: AppLaunchType;
    target: string;
    webFallbackUrl?: string;
    hotkey?: string;
    description: string;
  }) {
    await fetch('/api/apps', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ...payload, sessionId, userName }),
    });
    await loadApps();
  }

  async function handleDeleteApp(id: string) {
    await fetch(`/api/apps/${encodeURIComponent(id)}`, { method: 'DELETE' });
    await loadApps();
  }

  function handleToggleStream(on: boolean) {
    setStreaming(on);
    if (!on) setScreenFrame(null);
    sendActivity('JONLI_EKRAN', on ? 'Yoqildi' : 'To‘xtatildi');
    if (wsRef.current && wsRef.current.readyState === WebSocket.OPEN) {
      wsRef.current.send(JSON.stringify({ type: 'stream_toggle', on }));
    }
  }

  async function handleRotatePairCode() {
    const r = await fetch('/api/agent/rotate-code', { method: 'POST' });
    if (r.ok) {
      setAgent((await r.json()) as PairedAgentInfo);
    }
  }

  if (route === 'admin') {
    return <AdminConsoleView onExitAdmin={() => navigateRoute('desktop')} />;
  }

  if (route === 'phone') {
    return (
      <MobileRemoteView
        stats={stats}
        userName={userName}
        onChangeName={(name) => {
          setUserName(name);
          sendActivity('ISM_OZGARDI', `Ism: ${name}`);
        }}
        apps={apps}
        onSendCommand={handleSendCommand}
        onRemoteInput={handleRemoteInput}
        onLaunchApp={handleLaunchApp}
        onExitPhoneMode={() => navigateRoute('desktop')}
      />
    );
  }

  const navItems: Array<{ id: PageId; label: string; icon: typeof Terminal }> = [
    { id: 'dashboard', label: t.navDashboard, icon: Terminal },
    { id: 'apps', label: t.navApps, icon: AppWindow },
    { id: 'control', label: t.navControl, icon: Monitor },
    { id: 'processes', label: t.navProcesses, icon: Activity },
    { id: 'files', label: t.navFiles, icon: FolderOpen },
    { id: 'auto', label: t.navAuto, icon: Clock },
  ];

  const activeNav = navItems.find((n) => n.id === page) || navItems[0];

  return (
    <div className="min-h-screen bg-[#090D16] text-slate-100 flex flex-col lg:flex-row">
      {/* Sidebar */}
      <aside className="w-full lg:w-64 bg-[#0D1322] border-b lg:border-b-0 lg:border-r border-white/10 p-4 flex flex-col justify-between shrink-0">
        <div>
          <button
            type="button"
            onClick={handleSecretBrandTap}
            className="w-full text-left pb-4 mb-4 border-b border-white/10 cursor-pointer select-none"
          >
            <span className="block font-display text-base font-bold tracking-tight text-slate-50 whitespace-nowrap">
              {t.brand}
            </span>
          </button>

          <nav className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-1 gap-1.5">
            {navItems.map((item) => {
              const Icon = item.icon;
              const isActive = page === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    setPage(item.id);
                    sendActivity('SAHIFA_OCHDI', item.label, item.label);
                  }}
                  className={`flex items-center gap-2.5 px-3 py-2.5 rounded-lg text-sm font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    isActive
                      ? 'bg-sky-600/20 border border-sky-500/40 text-white'
                      : 'border border-transparent text-slate-400 hover:text-slate-100 hover:bg-white/[0.04]'
                  }`}
                >
                  <Icon className="w-4 h-4 shrink-0" />
                  <span className="truncate">{item.label}</span>
                </button>
              );
            })}
          </nav>
        </div>

        <div className="hidden lg:block pt-4 mt-6 border-t border-white/10 space-y-2 text-xs text-slate-400">
          <div className="flex items-center justify-between">
            <span>Rejim</span>
            <span className={agent.connected ? 'text-emerald-400 font-medium' : 'text-slate-300'}>
              {agent.connected ? 'PC Agent Ulangan' : 'Host Sessiya'}
            </span>
          </div>
          <div className="flex items-center justify-between font-mono-num">
            <span>Host</span>
            <span className="truncate max-w-[130px]">{stats.hostname}</span>
          </div>
        </div>
      </aside>

      {/* Main Content */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Clean Top Header Bar */}
        <header className="px-6 py-4 border-b border-white/10 flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-2 text-sm">
            <span className="text-slate-400">Workspace</span>
            <span className="text-slate-600">/</span>
            <h1 className="font-semibold text-slate-100 whitespace-nowrap">{activeNav.label}</h1>
          </div>

          <div className="flex items-center gap-2.5 flex-wrap">
            <button
              type="button"
              onClick={toggleVoice}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border text-xs font-medium whitespace-nowrap shrink-0 cursor-pointer ${
                voiceActive
                  ? 'bg-emerald-600/20 border-emerald-500/50 text-emerald-300'
                  : 'bg-[#111827] border-white/10 hover:border-white/25 text-slate-200'
              }`}
            >
              {voiceActive ? <Mic className="w-3.5 h-3.5" /> : <MicOff className="w-3.5 h-3.5" />}
              <span>{voiceActive ? 'Fon Ovoz Faol' : 'Fon Ovoz'}</span>
            </button>

            <div className="flex items-center gap-2">
              <label htmlFor="workspace-username" className="text-xs text-slate-400 whitespace-nowrap">
                {t.yourName}:
              </label>
              <input
                id="workspace-username"
                type="text"
                value={userName}
                onChange={(e) => {
                  setUserName(e.target.value);
                  sendActivity('ISM_OZGARDI', `Ism: ${e.target.value}`);
                }}
                className="w-32 bg-[#111827] border border-white/10 rounded-lg px-2.5 py-1.5 text-xs text-slate-100 focus:outline-none focus:border-sky-500"
              />
            </div>

            <div className="flex items-center p-0.5 bg-[#111827] border border-white/10 rounded-lg">
              {(['uz', 'en'] as const).map((code) => (
                <button
                  key={code}
                  type="button"
                  onClick={() => setLang(code)}
                  className={`px-2 py-1 rounded-md text-xs font-medium uppercase cursor-pointer ${
                    lang === code ? 'bg-sky-600 text-white' : 'text-slate-400 hover:text-white'
                  }`}
                >
                  {code}
                </button>
              ))}
            </div>

            <button
              type="button"
              onClick={() => navigateRoute('phone')}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#111827] border border-white/10 hover:border-sky-500/40 text-xs font-medium text-slate-200 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Smartphone className="w-3.5 h-3.5 text-sky-400" />
              <span>{t.phoneMode}</span>
            </button>
          </div>
        </header>

        {/* Active Background Voice Status Banner */}
        {voiceActive && (
          <div className="px-6 py-2.5 bg-emerald-950/30 border-b border-emerald-500/20 flex flex-wrap items-center justify-between gap-3 text-xs">
            <div className="flex items-center gap-2 text-emerald-300">
              <Mic className="w-3.5 h-3.5 shrink-0" />
              <span>
                Fon ovozli tinglash faol — boshqa saytga o‘tsangiz ham buyruqlarni bajaradi
                {lastHeard ? ` · Oxirgi: "${lastHeard}"` : ''}
                {lastReply ? ` -> ${lastReply}` : ''}
              </span>
            </div>
            <div className="flex items-center gap-2">
              {pipSupported && (
                <button
                  type="button"
                  onClick={openFloatingVoiceWindow}
                  className="px-2.5 py-1 rounded-md bg-emerald-600/20 border border-emerald-500/30 text-emerald-200 hover:bg-emerald-600/30 cursor-pointer"
                >
                  Mini Oyna
                </button>
              )}
              <button
                type="button"
                onClick={toggleVoice}
                className="px-2.5 py-1 rounded-md bg-rose-600/20 border border-rose-500/30 text-rose-200 cursor-pointer"
              >
                O‘chirish
              </button>
            </div>
          </div>
        )}

        {/* Active Page Viewport */}
        <main className="flex-1 p-6 overflow-y-auto max-w-[1400px] w-full mx-auto">
          {page === 'dashboard' && (
            <CommandCenter
              lang={lang}
              stats={stats}
              cpuHistory={cpuHistory}
              ramHistory={ramHistory}
              voiceActive={voiceActive}
              speakBack={speakBack}
              pipSupported={pipSupported}
              voiceError={voiceError}
              externalVoiceLogs={externalVoiceLogs}
              onToggleVoice={toggleVoice}
              onToggleSpeakBack={setSpeakBack}
              onOpenFloatingVoice={openFloatingVoiceWindow}
              onSendCommand={handleSendCommand}
              onDirectInput={(payload) =>
                handleRemoteInput(payload as unknown as RemoteInputPayload)
              }
            />
          )}

          {page === 'apps' && (
            <DesktopAppsLauncher
              lang={lang}
              apps={apps}
              agentConnected={agent.connected}
              onLaunchApp={handleLaunchApp}
              onAddApp={handleAddApp}
              onDeleteApp={handleDeleteApp}
              onRunMacro={async (cmd) => {
                const res = await handleSendCommand(cmd);
                if (res.openUrl) window.open(res.openUrl, '_blank', 'noopener,noreferrer');
              }}
            />
          )}

          {page === 'control' && (
            <FullPcControl
              lang={lang}
              stats={stats}
              agent={agent}
              streaming={streaming}
              screenFrame={screenFrame}
              apps={apps}
              onToggleStream={handleToggleStream}
              onRemoteInput={handleRemoteInput}
              onLaunchApp={handleLaunchApp}
              onRotatePairCode={handleRotatePairCode}
            />
          )}

          {page === 'processes' && (
            <ProcessManager
              lang={lang}
              stats={stats}
              sessionId={sessionId}
              userName={userName}
            />
          )}

          {page === 'files' && (
            <FileManager lang={lang} sessionId={sessionId} userName={userName} />
          )}

          {page === 'auto' && (
            <AutomationView lang={lang} sessionId={sessionId} userName={userName} />
          )}
        </main>
      </div>

      {/* Offline Indicator */}
      {!isOnline && (
        <div className="fixed bottom-4 left-4 z-50 px-3.5 py-2 rounded-lg bg-amber-600 text-xs font-medium text-white shadow-lg">
          Oflayn rejim — keshlangan interfeys ishlamoqda
        </div>
      )}
    </div>
  );
}
