import 'dotenv/config';
import crypto from 'node:crypto';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import express from 'express';
import { createServer as createViteServer } from 'vite';
import { WebSocket, WebSocketServer } from 'ws';
import {
  buildDesktopAppLauncherScript,
  buildPythonAgentScript,
  buildUnixInstallerSh,
  buildWindowsInstallerBat,
} from './server/agentTemplate.ts';
import { parseCommandWithGemini } from './server/gemini.ts';
import {
  BUILTIN_APPS,
  WORKSPACE_FILES_DIR,
  appendEvent,
  hashPassword,
  loadStore,
  resolveSafeWorkspacePath,
  saveStore,
  verifyPasswordHash,
} from './server/store.ts';
import { getHostProcesses, getHostSystemStats } from './server/telemetry.ts';
import type {
  DesktopAppItem,
  FileItem,
  OnlineSession,
  PairedAgentInfo,
  RemoteInputPayload,
  SystemStats,
} from './src/types/nexus.ts';

const execFileAsync = promisify(execFile);
const PORT = 3000;
const isProduction = process.env.NODE_ENV === 'production';

const activeAdminTokens = new Set<string>();
const clientSockets = new Map<string, { ws: WebSocket; session: OnlineSession }>();
const adminSockets = new Set<WebSocket>();

let defaultPairCode = crypto.randomBytes(3).toString('hex').toUpperCase();
let activeAgent: {
  ws: WebSocket;
  info: PairedAgentInfo;
  latestStats?: SystemStats;
} | null = null;
const pendingAgentRequests = new Map<
  string,
  { resolve: (val: { ok: boolean; msg: string }) => void; timer: NodeJS.Timeout }
>();

let screenStreamingEnabled = false;
let hostClipboardBuffer = 'NEXUS CONTROL AI — Masofaviy bufer tayyor.';

function broadcastToClients(payload: unknown) {
  const msg = JSON.stringify(payload);
  for (const { ws } of clientSockets.values()) {
    if (ws.readyState === WebSocket.OPEN) {
      ws.send(msg);
    }
  }
}

function notifyAdmins(payload: unknown) {
  const msg = JSON.stringify(payload);
  for (const ws of adminSockets) {
    if (ws.readyState === WebSocket.OPEN) {
      ws.send(msg);
    }
  }
}

function getAgentStatus(): PairedAgentInfo {
  if (activeAgent && activeAgent.ws.readyState === WebSocket.OPEN) {
    return activeAgent.info;
  }
  return {
    connected: false,
    pairCode: defaultPairCode,
  };
}

async function sendToPairedAgent(
  type: 'open_app' | 'remote_input' | 'stream_toggle',
  data: Record<string, unknown>,
): Promise<{ ok: boolean; msg: string } | null> {
  if (!activeAgent || activeAgent.ws.readyState !== WebSocket.OPEN) {
    return null;
  }
  if (type === 'stream_toggle') {
    activeAgent.ws.send(JSON.stringify({ type, ...data }));
    return { ok: true, msg: 'Stream holati yangilandi.' };
  }
  const requestId = crypto.randomUUID();
  return new Promise((resolve) => {
    const timer = setTimeout(() => {
      pendingAgentRequests.delete(requestId);
      resolve({ ok: false, msg: 'PC agent javob bermadi (taym-aut).' });
    }, 3000);
    pendingAgentRequests.set(requestId, { resolve, timer });
    activeAgent!.ws.send(JSON.stringify({ type, requestId, ...data }));
  });
}

function safeEqualSecret(a: string, b: string): boolean {
  const hashA = crypto.createHash('sha256').update(a).digest();
  const hashB = crypto.createHash('sha256').update(b).digest();
  return crypto.timingSafeEqual(hashA, hashB);
}

function extractAdminToken(req: express.Request): string {
  const auth = req.header('authorization') || '';
  if (auth.toLowerCase().startsWith('bearer ')) {
    return auth.slice(7).trim();
  }
  return (req.header('x-admin-token') || '').trim();
}

function requireAdmin(req: express.Request, res: express.Response, next: express.NextFunction) {
  const token = extractAdminToken(req);
  if (!token || !activeAdminTokens.has(token)) {
    res.status(401).json({ error: 'Admin avtorizatsiyasi talab qilinadi.' });
    return;
  }
  next();
}

async function executeActionOnHostOrAgent(
  intent: string,
  params: Record<string, string>,
): Promise<{ ok: boolean; msg: string; openUrl?: string }> {
  const agent = getAgentStatus();

  if (intent === 'open_app') {
    const appTarget = (params.app || '').toLowerCase();
    const store = loadStore();
    const allApps = [...BUILTIN_APPS, ...store.customApps];
    const matched = allApps.find(
      (a) =>
        a.target.toLowerCase() === appTarget ||
        a.id.toLowerCase() === appTarget ||
        a.name.toLowerCase().includes(appTarget),
    );

    if (agent.connected) {
      const res = await sendToPairedAgent('open_app', {
        target: matched ? matched.target : appTarget,
      });
      if (res) {
        return { ...res, openUrl: matched?.webFallbackUrl };
      }
    }

    if (matched?.launchType === 'web' || matched?.webFallbackUrl) {
      return {
        ok: true,
        msg: `${matched.name} brauzerda ochildi.`,
        openUrl: matched.webFallbackUrl || matched.target,
      };
    }

    return {
      ok: true,
      msg: `${matched ? matched.name : appTarget} virtual ish stolida ishga tushirildi. Mahalliy kompyuteringizda ochish uchun PC Agentni ulang.`,
    };
  }

  if (intent === 'media_control') {
    const action = params.action || '';
    if (agent.connected) {
      const res = await sendToPairedAgent('remote_input', {
        payload: { action: 'media', subAction: action },
      });
      if (res) return res;
    }
    const labels: Record<string, string> = {
      vol_up: 'Tizim ovozi ko‘tarildi (+6%)',
      vol_down: 'Tizim ovozi pasaytirildi (-6%)',
      mute: 'Ovoz o‘chirildi / yoqildi',
      play_pause: 'Media ijro / pauza almashtirildi',
      next_track: 'Keyingi trekka o‘tildi',
      prev_track: 'Oldingi trekka qaytarildi',
    };
    return { ok: true, msg: labels[action] || 'Media boshqaruvi bajarildi.' };
  }

  if (intent === 'window_control') {
    const action = params.action || '';
    if (agent.connected) {
      const res = await sendToPairedAgent('remote_input', {
        payload: { action: 'window', subAction: action },
      });
      if (res) return res;
    }
    if (action === 'screenshot_save') {
      const fileName = `nexus_shot_${new Date().toISOString().slice(11, 19).replace(/:/g, '')}.txt`;
      const shotPath = path.join(WORKSPACE_FILES_DIR, 'Desktop', fileName);
      const stats = await getHostSystemStats();
      fs.writeFileSync(
        shotPath,
        `NEXUS SCREENSHOT SNAPSHOT\nHost: ${stats.hostname}\nCPU: ${stats.cpu}%\nRAM: ${stats.ram}%\nTime: ${new Date().toISOString()}\n`,
        'utf8',
      );
      return { ok: true, msg: `Skrinshot saqlandi: Desktop/${fileName}` };
    }
    const labels: Record<string, string> = {
      minimize_all: 'Barcha oynalar yig‘ildi (Win+D)',
      switch_window: 'Faol oyna almashtirildi (Alt+Tab)',
      close_window: 'Joriy oyna yopildi',
      lock_pc: 'Ishchi ekran qulflandi',
    };
    return { ok: true, msg: labels[action] || 'Oyna boshqaruvi bajarildi.' };
  }

  if (intent === 'power_control') {
    const action = params.action || '';
    if (agent.connected) {
      const res = await sendToPairedAgent('remote_input', {
        payload: { action: 'power', subAction: action },
      });
      if (res) return res;
    }
    return {
      ok: true,
      msg: `Quvvat buyrug‘i (${action}) qabul qilindi. Mahalliy kompyuterni o‘chirish/uyqu rejimiga o‘tkazish uchun PC Agentni ulang.`,
    };
  }

  if (intent === 'mouse_keyboard') {
    if (agent.connected) {
      const res = await sendToPairedAgent('remote_input', {
        payload: { action: params.action || 'type_text', text: params.text || '' },
      });
      if (res) return res;
    }
    if (params.text) {
      hostClipboardBuffer = params.text;
    }
    return { ok: true, msg: `Klaviatura buyrug‘i bajarildi: ${params.text || ''}` };
  }

  if (intent === 'network_info') {
    const stats = activeAgent?.latestStats || (await getHostSystemStats());
    return {
      ok: true,
      msg: `${stats.hostname} | IP: ${stats.localIp} | ${stats.platform} | Internet ulangan`,
    };
  }

  if (intent === 'top_processes') {
    const procs = await getHostProcesses();
    const top5 = procs.slice(0, 5).map((p) => `${p.name} (${p.mem.toFixed(1)}%)`);
    return { ok: true, msg: `Top RAM jarayonlar: ${top5.join(', ')}` };
  }

  if (intent === 'clipboard_read') {
    return { ok: true, msg: `Bufer tarkibi: ${hostClipboardBuffer}` };
  }

  if (intent === 'work_mode') {
    if (agent.connected) {
      await sendToPairedAgent('open_app', { target: 'code' });
      await sendToPairedAgent('open_app', { target: 'terminal' });
      await sendToPairedAgent('open_app', { target: 'https://github.com' });
      return { ok: true, msg: 'Ish rejimi yoqildi: VS Code, Terminal va GitHub ishga tushirildi.' };
    }
    return {
      ok: true,
      msg: 'Ish rejimi yoqildi: VS Code, Terminal va GitHub tayyor.',
      openUrl: 'https://github.com',
    };
  }

  return { ok: false, msg: "Noma'lum buyruq." };
}

async function startServer() {
  loadStore();
  const app = express();
  app.use(express.json({ limit: '10mb' }));

  const server = http.createServer(app);
  const wss = new WebSocketServer({ server, path: '/ws' });

  wss.on('connection', (ws, req) => {
    const url = new URL(req.url || '/ws', `http://${req.headers.host || 'localhost'}`);
    const role = url.searchParams.get('role') || 'client';
    const sid = url.searchParams.get('sid') || `ws-${crypto.randomBytes(3).toString('hex')}`;
    const userName = url.searchParams.get('name') || 'Foydalanuvchi';
    const deviceMode = url.searchParams.get('mode') || 'desktop_web';
    const pairCode = (url.searchParams.get('pairCode') || '').toUpperCase();
    const ipAddress = req.socket.remoteAddress || '';

    if (role === 'agent') {
      if (!pairCode || pairCode !== defaultPairCode) {
        ws.close(4001, 'Noto‘g‘ri juftlash kodi');
        return;
      }
      activeAgent = {
        ws,
        info: {
          connected: true,
          pairCode: defaultPairCode,
          connectedAt: new Date().toISOString(),
        },
      };
      appendEvent({
        sessionId: 'agent-' + pairCode,
        userName: 'PC Agent',
        deviceMode: 'desktop_agent',
        eventType: 'AGENT_ULANDI',
        detail: `Mahalliy kompyuter ulandi (${pairCode})`,
      });
      broadcastToClients({ type: 'agent_status', agent: getAgentStatus() });
      notifyAdmins({ type: 'admin_sync' });

      ws.on('message', (raw) => {
        try {
          const msg = JSON.parse(raw.toString());
          if (msg.type === 'agent_hello' && activeAgent) {
            activeAgent.info = {
              ...activeAgent.info,
              hostname: String(msg.hostname || 'Desktop PC'),
              osName: String(msg.osName || 'Desktop OS'),
              screenWidth: Number(msg.screenWidth || 1920),
              screenHeight: Number(msg.screenHeight || 1080),
            };
            broadcastToClients({ type: 'agent_status', agent: getAgentStatus() });
          } else if (msg.type === 'agent_stats' && activeAgent) {
            activeAgent.latestStats = msg.stats as SystemStats;
            broadcastToClients({ type: 'stats', stats: msg.stats });
          } else if (msg.type === 'agent_screen') {
            broadcastToClients({
              type: 'screen_frame',
              image: msg.image,
              width: msg.width,
              height: msg.height,
            });
          } else if (msg.type === 'agent_ack') {
            const pending = pendingAgentRequests.get(msg.requestId);
            if (pending) {
              clearTimeout(pending.timer);
              pendingAgentRequests.delete(msg.requestId);
              pending.resolve({ ok: Boolean(msg.ok), msg: String(msg.msg || 'Bajarildi') });
            }
          }
        } catch {
          // ignore malformed frames
        }
      });

      ws.on('close', () => {
        activeAgent = null;
        broadcastToClients({ type: 'agent_status', agent: getAgentStatus() });
        appendEvent({
          sessionId: 'agent-' + pairCode,
          userName: 'PC Agent',
          deviceMode: 'desktop_agent',
          eventType: 'AGENT_UZILDI',
          detail: 'Mahalliy kompyuter uzildi',
        });
        notifyAdmins({ type: 'admin_sync' });
      });
      return;
    }

    if (role === 'admin') {
      const token = url.searchParams.get('token') || '';
      if (!activeAdminTokens.has(token)) {
        ws.close(4001, 'Admin ruxsati yo‘q');
        return;
      }
      adminSockets.add(ws);
      ws.on('close', () => {
        adminSockets.delete(ws);
      });
      return;
    }

    // Standard client WebSocket
    const session: OnlineSession = {
      sessionId: sid,
      userName,
      deviceMode,
      ipAddress,
      currentPage: 'Boshqaruv & AI',
      lastActivity: 'Saytga ulandi',
      startedAt: new Date().toISOString(),
    };
    clientSockets.set(sid, { ws, session });
    appendEvent({
      sessionId: sid,
      userName,
      deviceMode,
      eventType: 'KIRDI',
      detail: 'Saytga ulandi',
    });
    notifyAdmins({ type: 'admin_sync' });

    // Send initial agent status and stats
    getHostSystemStats().then((stats) => {
      if (ws.readyState === WebSocket.OPEN) {
        ws.send(
          JSON.stringify({
            type: 'init',
            stats: activeAgent?.latestStats || stats,
            agent: getAgentStatus(),
            streaming: screenStreamingEnabled,
          }),
        );
      }
    });

    ws.on('message', async (raw) => {
      try {
        const msg = JSON.parse(raw.toString());
        const current = clientSockets.get(sid);
        if (msg.type === 'activity' && current) {
          current.session.userName = String(msg.userName || current.session.userName);
          current.session.deviceMode = String(msg.deviceMode || current.session.deviceMode);
          if (msg.page) current.session.currentPage = String(msg.page);
          if (msg.detail) current.session.lastActivity = String(msg.detail);
          appendEvent({
            sessionId: sid,
            userName: current.session.userName,
            deviceMode: current.session.deviceMode,
            eventType: String(msg.eventType || 'HARAKAT'),
            detail: String(msg.detail || ''),
          });
          notifyAdmins({ type: 'admin_sync' });
        } else if (msg.type === 'stream_toggle') {
          screenStreamingEnabled = Boolean(msg.on);
          await sendToPairedAgent('stream_toggle', { on: screenStreamingEnabled });
          broadcastToClients({ type: 'stream_state', streaming: screenStreamingEnabled });
        } else if (msg.type === 'remote_input' && msg.payload) {
          if (activeAgent && activeAgent.ws.readyState === WebSocket.OPEN) {
            await sendToPairedAgent('remote_input', { payload: msg.payload });
          }
        }
      } catch {
        // ignore invalid messages
      }
    });

    ws.on('close', () => {
      const removed = clientSockets.get(sid);
      clientSockets.delete(sid);
      if (removed) {
        const store = loadStore();
        store.pastSessions.unshift({
          sessionId: sid,
          userName: removed.session.userName,
          deviceMode: removed.session.deviceMode,
          startedAt: removed.session.startedAt,
          endedAt: new Date().toISOString(),
          exitReason: 'saytdan_chiqdi',
        });
        if (store.pastSessions.length > 100) {
          store.pastSessions = store.pastSessions.slice(0, 100);
        }
        saveStore(store);
        appendEvent({
          sessionId: sid,
          userName: removed.session.userName,
          deviceMode: removed.session.deviceMode,
          eventType: 'CHIQDI',
          detail: 'Sessiya yakunlandi',
        });
        notifyAdmins({ type: 'admin_sync' });
      }
    });
  });

  // Periodic telemetry broadcaster
  setInterval(async () => {
    if (clientSockets.size === 0) return;
    if (activeAgent?.latestStats) {
      broadcastToClients({ type: 'stats', stats: activeAgent.latestStats });
    } else {
      const hostStats = await getHostSystemStats();
      broadcastToClients({ type: 'stats', stats: hostStats });
    }
  }, 2500);

  // Automation scheduler worker (runs every 20 seconds)
  setInterval(async () => {
    const now = new Date();
    const hm = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
    const today = now.toISOString().slice(0, 10);
    const store = loadStore();
    let changed = false;
    for (const rule of store.automations) {
      if (rule.isActive && rule.runTime === hm && rule.lastRunDate !== today) {
        const allApps = [...BUILTIN_APPS, ...store.customApps].map((a) => a.name);
        const parsed = await parseCommandWithGemini(rule.commandText, allApps);
        if (parsed.intent !== 'chat') {
          await executeActionOnHostOrAgent(parsed.intent, parsed.params);
        }
        rule.lastRunDate = today;
        changed = true;
        appendEvent({
          sessionId: 'scheduler',
          userName: `Avto (${rule.name})`,
          deviceMode: 'system',
          eventType: 'AVTO_BAJARILDI',
          detail: rule.commandText,
        });
      }
    }
    if (changed) {
      saveStore(store);
      notifyAdmins({ type: 'admin_sync' });
    }
  }, 20000);

  // --- REST API ROUTES ---

  app.get('/api/stats', async (_req, res) => {
    if (activeAgent?.latestStats) {
      res.json(activeAgent.latestStats);
      return;
    }
    res.json(await getHostSystemStats());
  });

  app.get('/api/processes', async (_req, res) => {
    res.json({ items: await getHostProcesses() });
  });

  app.post('/api/processes/kill', async (req, res) => {
    const pid = Number(req.body?.pid);
    const name = String(req.body?.name || '');
    if (!Number.isInteger(pid) || pid <= 1 || pid === process.pid) {
      res.status(400).json({ error: 'Ushbu tizim jarayonini to‘xtatish taqiqlangan.' });
      return;
    }
    try {
      await execFileAsync('kill', ['-15', String(pid)], { timeout: 1500 });
      appendEvent({
        sessionId: String(req.body?.sessionId || 'web'),
        userName: String(req.body?.userName || 'Foydalanuvchi'),
        deviceMode: String(req.body?.deviceMode || 'desktop_web'),
        eventType: 'JARAYON_TOXTATILDI',
        detail: `${name} (PID ${pid})`,
      });
      res.json({ ok: true, msg: `${name} (PID ${pid}) to‘xtatildi.` });
    } catch {
      res.status(400).json({ error: 'Jarayonni to‘xtatib bo‘lmadi (ruxsat cheklangan).' });
    }
  });

  // Desktop App Launcher endpoints
  app.get('/api/apps', (_req, res) => {
    const store = loadStore();
    res.json({ apps: [...BUILTIN_APPS, ...store.customApps] });
  });

  app.post('/api/apps', (req, res) => {
    const { name, category, launchType, target, webFallbackUrl, hotkey, description, sessionId, userName } =
      req.body || {};
    if (!name || !target) {
      res.status(400).json({ error: 'Dastur nomi va manzili majburiy.' });
      return;
    }
    const newApp: DesktopAppItem = {
      id: 'custom-' + crypto.randomBytes(4).toString('hex'),
      name: String(name).trim().slice(0, 50),
      category: ['productivity', 'browser', 'media', 'system', 'custom'].includes(category)
        ? category
        : 'custom',
      launchType: ['desktop', 'web', 'macro'].includes(launchType) ? launchType : 'desktop',
      target: String(target).trim().slice(0, 300),
      webFallbackUrl: webFallbackUrl ? String(webFallbackUrl).trim().slice(0, 300) : undefined,
      iconKey: 'box',
      hotkey: hotkey ? String(hotkey).trim().slice(0, 30) : undefined,
      description: String(description || 'Foydalanuvchi dasturi').trim().slice(0, 140),
      isBuiltin: false,
    };
    const store = loadStore();
    store.customApps.push(newApp);
    saveStore(store);
    appendEvent({
      sessionId: String(sessionId || 'web'),
      userName: String(userName || 'Foydalanuvchi'),
      deviceMode: 'desktop_web',
      eventType: 'DASTUR_QOSHILDI',
      detail: newApp.name,
    });
    res.json({ app: newApp });
  });

  app.delete('/api/apps/:id', (req, res) => {
    const store = loadStore();
    const before = store.customApps.length;
    store.customApps = store.customApps.filter((a) => a.id !== req.params.id);
    if (store.customApps.length !== before) {
      saveStore(store);
    }
    res.json({ ok: true });
  });

  app.post('/api/apps/launch', async (req, res) => {
    const { appId, sessionId, userName, deviceMode } = req.body || {};
    const store = loadStore();
    const allApps = [...BUILTIN_APPS, ...store.customApps];
    const targetApp = allApps.find((a) => a.id === appId);
    if (!targetApp) {
      res.status(404).json({ error: 'Dastur topilmadi.' });
      return;
    }

    const result = await executeActionOnHostOrAgent('open_app', { app: targetApp.id });
    const session = clientSockets.get(String(sessionId || ''));
    if (session) {
      session.session.lastActivity = `Dastur: ${targetApp.name}`;
    }
    appendEvent({
      sessionId: String(sessionId || 'web'),
      userName: String(userName || 'Foydalanuvchi'),
      deviceMode: String(deviceMode || 'desktop_web'),
      eventType: 'DASTUR_OCHILDI',
      detail: targetApp.name,
    });
    notifyAdmins({ type: 'admin_sync' });
    res.json({
      ok: result.ok,
      msg: result.msg,
      openUrl: result.openUrl,
      app: targetApp,
    });
  });

  // AI Command Endpoint
  app.post('/api/command', async (req, res) => {
    const { sessionId = 'web-anon', userName = 'Foydalanuvchi', deviceMode = 'desktop_web', command } =
      req.body || {};
    const cleanCommand = String(command || '').trim();
    if (!cleanCommand) {
      res.status(400).json({ error: 'Buyruq matni bo‘sh.' });
      return;
    }

    const store = loadStore();
    const allAppNames = [...BUILTIN_APPS, ...store.customApps].map((a) => a.name);
    const parsed = await parseCommandWithGemini(cleanCommand, allAppNames);

    let reply = parsed.reply;
    let actionOk = true;
    let openUrl: string | undefined;

    if (parsed.intent !== 'chat') {
      const actionRes = await executeActionOnHostOrAgent(parsed.intent, parsed.params);
      actionOk = actionRes.ok;
      openUrl = actionRes.openUrl;
      reply = `${parsed.reply} — ${actionRes.msg}`;
    }

    const session = clientSockets.get(String(sessionId));
    if (session) {
      session.session.userName = String(userName);
      session.session.lastActivity = `Buyruq: ${cleanCommand}`;
    }
    appendEvent({
      sessionId: String(sessionId),
      userName: String(userName),
      deviceMode: String(deviceMode),
      eventType: 'BUYRUQ',
      detail: `${cleanCommand} (${reply.slice(0, 80)})`,
    });
    notifyAdmins({ type: 'admin_sync' });
    if (deviceMode === 'desktop_agent_voice') {
      broadcastToClients({
        type: 'voice_command_log',
        command: cleanCommand,
        reply,
        openUrl,
      });
    }

    res.json({
      reply,
      intent: parsed.intent,
      actionOk,
      openUrl,
      poweredBy: parsed.poweredBy,
      errorNotice: parsed.errorNotice,
    });
  });

  // Direct Remote PC Input endpoint (Mouse, Keyboard, Media, Window, Power)
  app.post('/api/pc/input', async (req, res) => {
    const payload = (req.body?.payload || {}) as RemoteInputPayload;
    const sessionId = String(req.body?.sessionId || 'web');
    const userName = String(req.body?.userName || 'Foydalanuvchi');
    const deviceMode = String(req.body?.deviceMode || 'desktop_web');

    let result: { ok: boolean; msg: string };
    if (activeAgent && activeAgent.ws.readyState === WebSocket.OPEN) {
      const agentRes = await sendToPairedAgent('remote_input', { payload });
      result = agentRes || { ok: false, msg: 'Agent javob bermadi.' };
    } else if (payload.action === 'media') {
      result = await executeActionOnHostOrAgent('media_control', { action: payload.subAction || '' });
    } else if (payload.action === 'window') {
      result = await executeActionOnHostOrAgent('window_control', { action: payload.subAction || '' });
    } else if (payload.action === 'power') {
      result = await executeActionOnHostOrAgent('power_control', { action: payload.subAction || '' });
    } else if (payload.action === 'type_text') {
      hostClipboardBuffer = payload.text || hostClipboardBuffer;
      result = { ok: true, msg: `Klaviatura matni yuborildi: "${payload.text || ''}"` };
    } else if (payload.action === 'hotkey') {
      result = { ok: true, msg: `Tezkor tugma yuborildi: ${(payload.keys || []).join('+')}` };
    } else {
      result = { ok: true, msg: `Masofaviy amal (${payload.action}) qabul qilindi.` };
    }

    appendEvent({
      sessionId,
      userName,
      deviceMode,
      eventType: 'PC_BOSHQARUV',
      detail: `${payload.action}${payload.subAction ? ':' + payload.subAction : ''}`,
    });
    notifyAdmins({ type: 'admin_sync' });

    res.json(result);
  });

  // File Manager (strictly confined to WORKSPACE_FILES_DIR)
  app.get('/api/files/list', (req, res) => {
    try {
      const reqPath = String(req.query.path || '');
      const targetDir = resolveSafeWorkspacePath(reqPath);
      if (!fs.existsSync(targetDir) || !fs.statSync(targetDir).isDirectory()) {
        res.status(404).json({ error: 'Papka topilmadi.' });
        return;
      }
      const entries = fs.readdirSync(targetDir, { withFileTypes: true });
      const items: FileItem[] = entries
        .map((entry) => {
          const full = path.join(targetDir, entry.name);
          const stat = fs.statSync(full);
          const rel = path.relative(WORKSPACE_FILES_DIR, full);
          return {
            name: entry.name,
            fullPath: rel,
            relativePath: rel,
            isDir: entry.isDirectory(),
            sizeKb: entry.isFile() ? Math.round((stat.size / 1024) * 10) / 10 : 0,
            modifiedAt: stat.mtime.toISOString(),
          };
        })
        .sort((a, b) => Number(b.isDir) - Number(a.isDir) || a.name.localeCompare(b.name));

      const relCurrent = path.relative(WORKSPACE_FILES_DIR, targetDir);
      res.json({
        currentPath: relCurrent,
        displayPath: relCurrent ? `Workspace/${relCurrent}` : 'Workspace',
        items,
      });
    } catch {
      res.status(403).json({ error: 'Ruxsat etilmagan papka yo‘li.' });
    }
  });

  app.get('/api/files/download', (req, res) => {
    try {
      const targetPath = resolveSafeWorkspacePath(String(req.query.path || ''));
      if (!fs.existsSync(targetPath) || !fs.statSync(targetPath).isFile()) {
        res.status(404).json({ error: 'Fayl topilmadi.' });
        return;
      }
      res.download(targetPath, path.basename(targetPath));
    } catch {
      res.status(403).json({ error: 'Ruxsat etilmagan fayl yo‘li.' });
    }
  });

  app.post('/api/files/mkdir', (req, res) => {
    try {
      const parentDir = resolveSafeWorkspacePath(String(req.body?.parentPath || ''));
      const rawName = String(req.body?.folderName || '').trim();
      const safeName = rawName.replace(/[^a-zA-Z0-9_\-.\s]/g, '').trim();
      if (!safeName) {
        res.status(400).json({ error: 'Yaroqli papka nomini kiriting.' });
        return;
      }
      const newDir = resolveSafeWorkspacePath(path.join(parentDir, safeName));
      fs.mkdirSync(newDir, { recursive: true });
      appendEvent({
        sessionId: String(req.body?.sessionId || 'web'),
        userName: String(req.body?.userName || 'Foydalanuvchi'),
        deviceMode: 'desktop_web',
        eventType: 'PAPKA_YARATDI',
        detail: safeName,
      });
      res.json({ ok: true });
    } catch {
      res.status(403).json({ error: 'Papka yaratishga ruxsat yo‘q.' });
    }
  });

  app.post('/api/files/upload', (req, res) => {
    try {
      const parentDir = resolveSafeWorkspacePath(String(req.body?.parentPath || ''));
      const rawName = path.basename(String(req.body?.fileName || 'yangi_fayl.txt'));
      const safeName = rawName.replace(/[^a-zA-Z0-9_\-.\s]/g, '').trim() || 'file.txt';
      const contentBase64 = String(req.body?.contentBase64 || '');
      const dest = resolveSafeWorkspacePath(path.join(parentDir, safeName));
      fs.writeFileSync(dest, Buffer.from(contentBase64, 'base64'));
      res.json({ ok: true });
    } catch {
      res.status(403).json({ error: 'Fayl yuklashda xato.' });
    }
  });

  app.post('/api/files/delete', (req, res) => {
    try {
      const target = resolveSafeWorkspacePath(String(req.body?.targetPath || ''));
      if (target === WORKSPACE_FILES_DIR) {
        res.status(400).json({ error: 'Asosiy ildiz papkani o‘chirish mumkin emas.' });
        return;
      }
      if (!fs.existsSync(target)) {
        res.status(404).json({ error: 'Element topilmadi.' });
        return;
      }
      fs.rmSync(target, { recursive: true, force: true });
      appendEvent({
        sessionId: String(req.body?.sessionId || 'web'),
        userName: String(req.body?.userName || 'Foydalanuvchi'),
        deviceMode: 'desktop_web',
        eventType: 'FAYL_OCHIRDI',
        detail: path.basename(target),
      });
      res.json({ ok: true });
    } catch {
      res.status(403).json({ error: 'O‘chirishga ruxsat yo‘q.' });
    }
  });

  // Automation Scheduler
  app.get('/api/automations', (_req, res) => {
    const store = loadStore();
    res.json({ rules: store.automations });
  });

  app.post('/api/automations', (req, res) => {
    const name = String(req.body?.name || 'Avto Qoida').trim();
    const runTime = String(req.body?.runTime || '09:00').trim();
    const commandText = String(req.body?.commandText || '').trim();
    if (!commandText) {
      res.status(400).json({ error: 'Buyruq matni kiritilishi kerak.' });
      return;
    }
    const store = loadStore();
    const rule = {
      id: 'auto-' + crypto.randomBytes(4).toString('hex'),
      name,
      runTime,
      commandText,
      isActive: true,
      lastRunDate: '',
    };
    store.automations.unshift(rule);
    saveStore(store);
    appendEvent({
      sessionId: String(req.body?.sessionId || 'web'),
      userName: String(req.body?.userName || 'Foydalanuvchi'),
      deviceMode: 'desktop_web',
      eventType: 'AVTO_QOSHDI',
      detail: `${runTime} -> ${commandText}`,
    });
    res.json({ rule });
  });

  app.patch('/api/automations/:id', (req, res) => {
    const store = loadStore();
    const rule = store.automations.find((r) => r.id === req.params.id);
    if (!rule) {
      res.status(404).json({ error: 'Qoida topilmadi.' });
      return;
    }
    rule.isActive = Boolean(req.body?.isActive);
    saveStore(store);
    res.json({ rule });
  });

  app.post('/api/automations/:id/run', async (req, res) => {
    const store = loadStore();
    const rule = store.automations.find((r) => r.id === req.params.id);
    if (!rule) {
      res.status(404).json({ error: 'Qoida topilmadi.' });
      return;
    }
    const allAppNames = [...BUILTIN_APPS, ...store.customApps].map((a) => a.name);
    const parsed = await parseCommandWithGemini(rule.commandText, allAppNames);
    const actionRes =
      parsed.intent !== 'chat'
        ? await executeActionOnHostOrAgent(parsed.intent, parsed.params)
        : { ok: true, msg: parsed.reply };
    res.json({ ok: actionRes.ok, msg: actionRes.msg, openUrl: actionRes.openUrl });
  });

  app.delete('/api/automations/:id', (req, res) => {
    const store = loadStore();
    store.automations = store.automations.filter((r) => r.id !== req.params.id);
    saveStore(store);
    res.json({ ok: true });
  });

  // Local PC Agent Pairing & Script Download
  app.get('/api/agent/status', (_req, res) => {
    res.json(getAgentStatus());
  });

  app.post('/api/agent/rotate-code', (_req, res) => {
    defaultPairCode = crypto.randomBytes(3).toString('hex').toUpperCase();
    if (activeAgent && activeAgent.ws.readyState === WebSocket.OPEN) {
      activeAgent.ws.close(4002, 'Kod yangilandi');
    }
    activeAgent = null;
    res.json(getAgentStatus());
  });

  app.post('/api/agent/voice-mode', async (req, res) => {
    const on = Boolean(req.body?.on);
    if (activeAgent && activeAgent.ws.readyState === WebSocket.OPEN) {
      activeAgent.ws.send(JSON.stringify({ type: 'voice_bg_toggle', on }));
    }
    res.json({ ok: true, on });
  });

  app.get('/api/agent/download', (req, res) => {
    const host = req.get('host') || `localhost:${PORT}`;
    const isHttps = req.get('x-forwarded-proto') === 'https' || req.protocol === 'https';
    const wsProto = isHttps ? 'wss' : 'ws';
    const httpProto = isHttps ? 'https' : 'http';
    const wsUrl = `${wsProto}://${host}/ws`;
    const httpUrl = `${httpProto}://${host}`;
    const script = buildPythonAgentScript(wsUrl, httpUrl, defaultPairCode);
    res.setHeader('Content-Type', 'text/x-python; charset=utf-8');
    res.setHeader('Content-Disposition', 'attachment; filename="nexus_agent.py"');
    res.send(script);
  });

  app.get('/api/app/download/:target', (req, res) => {
    const host = req.get('host') || `localhost:${PORT}`;
    const isHttps = req.get('x-forwarded-proto') === 'https' || req.protocol === 'https';
    const httpProto = isHttps ? 'https' : 'http';
    const httpUrl = `${httpProto}://${host}`;
    const target = req.params.target;

    if (target === 'desktop-pyw') {
      res.setHeader('Content-Type', 'text/x-python; charset=utf-8');
      res.setHeader('Content-Disposition', 'attachment; filename="NEXUS_Desktop_App.pyw"');
      res.send(buildDesktopAppLauncherScript(httpUrl, defaultPairCode));
      return;
    }
    if (target === 'windows-bat') {
      res.setHeader('Content-Type', 'application/x-msdos-program; charset=utf-8');
      res.setHeader('Content-Disposition', 'attachment; filename="NEXUS_Windows_Install.bat"');
      res.send(buildWindowsInstallerBat(httpUrl));
      return;
    }
    if (target === 'unix-sh') {
      res.setHeader('Content-Type', 'text/x-shellscript; charset=utf-8');
      res.setHeader('Content-Disposition', 'attachment; filename="NEXUS_Mac_Linux_Install.sh"');
      res.send(buildUnixInstallerSh(httpUrl));
      return;
    }
    res.status(404).json({ error: 'Noma’lum yuklab olish turi.' });
  });

  // Hidden Admin Auth & Overview Endpoints
  app.get('/api/admin/status', (_req, res) => {
    const envPass = (process.env.NEXUS_ADMIN_PASSWORD || '').trim();
    const store = loadStore();
    res.json({
      configured: Boolean(envPass || store.adminAuth),
      mode: envPass ? 'env' : store.adminAuth ? 'claimed' : 'unclaimed',
    });
  });

  app.post('/api/admin/claim', (req, res) => {
    const envPass = (process.env.NEXUS_ADMIN_PASSWORD || '').trim();
    const store = loadStore();
    if (envPass || store.adminAuth) {
      res.status(409).json({ error: 'Admin paroli allaqachon o‘rnatilgan.' });
      return;
    }
    const password = String(req.body?.password || '').trim();
    if (password.length < 4) {
      res.status(400).json({ error: 'Parol kamida 4 ta belgidan iborat bo‘lishi kerak.' });
      return;
    }
    store.adminAuth = hashPassword(password);
    saveStore(store);
    const token = crypto.randomBytes(24).toString('hex');
    activeAdminTokens.add(token);
    res.json({ token });
  });

  app.post('/api/admin/login', (req, res) => {
    const password = String(req.body?.password || '');
    const envPass = (process.env.NEXUS_ADMIN_PASSWORD || '').trim();
    const store = loadStore();

    let ok = false;
    if (envPass) {
      ok = safeEqualSecret(password, envPass);
    } else if (store.adminAuth) {
      ok = verifyPasswordHash(password, store.adminAuth);
    }

    if (!ok) {
      res.status(401).json({ error: 'Admin paroli noto‘g‘ri.' });
      return;
    }

    const token = crypto.randomBytes(24).toString('hex');
    activeAdminTokens.add(token);
    res.json({ token });
  });

  app.get('/api/admin/overview', requireAdmin, (_req, res) => {
    const store = loadStore();
    const online = Array.from(clientSockets.values()).map((c) => c.session);
    res.json({
      online,
      left: store.pastSessions.slice(0, 50),
      events: store.events.slice(0, 100),
      agent: getAgentStatus(),
    });
  });

  app.post('/api/admin/kick/:sid', requireAdmin, (req, res) => {
    const sid = String(req.params.sid);
    const target = clientSockets.get(sid);
    if (target) {
      target.ws.close(4003, 'Admin tomonidan chiqarildi');
      clientSockets.delete(sid);
      const store = loadStore();
      store.pastSessions.unshift({
        sessionId: sid,
        userName: target.session.userName,
        deviceMode: target.session.deviceMode,
        startedAt: target.session.startedAt,
        endedAt: new Date().toISOString(),
        exitReason: 'admin_chiqardi',
      });
      saveStore(store);
      notifyAdmins({ type: 'admin_sync' });
    }
    res.json({ ok: true });
  });

  // Frontend Vite / Static Integration
  if (!isProduction) {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  server.listen(PORT, '0.0.0.0', () => {
    console.log(`NEXUS CONTROL AI server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start NEXUS CONTROL AI server:', err);
  process.exit(1);
});
