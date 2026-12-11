import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import type {
  AutomationRule,
  DesktopAppItem,
  LiveEvent,
  PastSession,
} from '../src/types/nexus.ts';

export const DATA_DIR = path.resolve(process.cwd(), 'data');
export const STORE_PATH = path.join(DATA_DIR, 'nexus_store.json');
export const WORKSPACE_FILES_DIR = path.resolve(process.cwd(), 'workspace_files');

export interface AdminAuthRecord {
  salt: string;
  hash: string;
}

export interface StoreData {
  automations: AutomationRule[];
  customApps: DesktopAppItem[];
  events: LiveEvent[];
  pastSessions: PastSession[];
  adminAuth: AdminAuthRecord | null;
}

export const BUILTIN_APPS: DesktopAppItem[] = [
  {
    id: 'app-vscode',
    name: 'VS Code',
    category: 'productivity',
    launchType: 'desktop',
    target: 'code',
    webFallbackUrl: 'https://vscode.dev',
    iconKey: 'code',
    hotkey: 'Ctrl+Alt+C',
    description: 'Kod muharriri va loyiha muhiti',
    isBuiltin: true,
  },
  {
    id: 'app-terminal',
    name: 'Terminal / CMD',
    category: 'system',
    launchType: 'desktop',
    target: 'terminal',
    iconKey: 'terminal',
    hotkey: 'Win+R',
    description: 'Buyruqlar satri va PowerShell',
    isBuiltin: true,
  },
  {
    id: 'app-explorer',
    name: 'Fayl Ko‘ruvchi',
    category: 'system',
    launchType: 'desktop',
    target: 'explorer',
    iconKey: 'folder',
    hotkey: 'Win+E',
    description: 'Tizim papkalari va disklarni ochish',
    isBuiltin: true,
  },
  {
    id: 'app-chrome',
    name: 'Google Chrome',
    category: 'browser',
    launchType: 'desktop',
    target: 'chrome',
    webFallbackUrl: 'https://www.google.com',
    iconKey: 'globe',
    description: 'Veb brauzer va qidiruv',
    isBuiltin: true,
  },
  {
    id: 'app-telegram',
    name: 'Telegram Desktop',
    category: 'browser',
    launchType: 'desktop',
    target: 'telegram',
    webFallbackUrl: 'https://web.telegram.org',
    iconKey: 'send',
    description: 'Tezkor xabar almashish dasturi',
    isBuiltin: true,
  },
  {
    id: 'app-youtube',
    name: 'YouTube',
    category: 'media',
    launchType: 'web',
    target: 'https://www.youtube.com',
    webFallbackUrl: 'https://www.youtube.com',
    iconKey: 'play',
    description: 'Video platforma va striming',
    isBuiltin: true,
  },
  {
    id: 'app-spotify',
    name: 'Spotify',
    category: 'media',
    launchType: 'desktop',
    target: 'spotify',
    webFallbackUrl: 'https://open.spotify.com',
    iconKey: 'music',
    description: 'Musiqa va podkast pleyeri',
    isBuiltin: true,
  },
  {
    id: 'app-notepad',
    name: 'Notepad / Qaydlar',
    category: 'productivity',
    launchType: 'desktop',
    target: 'notepad',
    iconKey: 'file-text',
    description: 'Tezkor matn muharriri',
    isBuiltin: true,
  },
  {
    id: 'app-calc',
    name: 'Kalkulyator',
    category: 'productivity',
    launchType: 'desktop',
    target: 'calc',
    iconKey: 'calculator',
    description: 'Tizim kalkulyatori',
    isBuiltin: true,
  },
  {
    id: 'app-taskmgr',
    name: 'Task Manager',
    category: 'system',
    launchType: 'desktop',
    target: 'taskmgr',
    iconKey: 'activity',
    hotkey: 'Ctrl+Shift+Esc',
    description: 'Jarayonlar va resurslar nazorati',
    isBuiltin: true,
  },
  {
    id: 'app-discord',
    name: 'Discord',
    category: 'browser',
    launchType: 'desktop',
    target: 'discord',
    webFallbackUrl: 'https://discord.com/app',
    iconKey: 'message-square',
    description: 'Ovozli va matnli jamoa aloqasi',
    isBuiltin: true,
  },
  {
    id: 'app-obs',
    name: 'OBS Studio',
    category: 'media',
    launchType: 'desktop',
    target: 'obs',
    iconKey: 'video',
    description: 'Ekran yozish va jonli efir',
    isBuiltin: true,
  },
  {
    id: 'app-settings',
    name: 'Tizim Sozlamalari',
    category: 'system',
    launchType: 'desktop',
    target: 'settings',
    iconKey: 'sliders',
    hotkey: 'Win+I',
    description: 'Operatsion tizim boshqaruv paneli',
    isBuiltin: true,
  },
  {
    id: 'app-github',
    name: 'GitHub',
    category: 'productivity',
    launchType: 'web',
    target: 'https://github.com',
    webFallbackUrl: 'https://github.com',
    iconKey: 'git-branch',
    description: 'Kod repozitoriylari va loyihalar',
    isBuiltin: true,
  },
];

function ensureWorkspaceFiles(): void {
  if (!fs.existsSync(WORKSPACE_FILES_DIR)) {
    fs.mkdirSync(WORKSPACE_FILES_DIR, { recursive: true });
    const dirs = ['Desktop', 'Documents', 'Downloads', 'Projects'];
    for (const dir of dirs) {
      fs.mkdirSync(path.join(WORKSPACE_FILES_DIR, dir), { recursive: true });
    }
    fs.writeFileSync(
      path.join(WORKSPACE_FILES_DIR, 'Desktop', 'README.txt'),
      'NEXUS CONTROL AI — Ish stoli ishchi maydoni.\nMasofaviy kompyuter bilan bog‘lash uchun "PC Agent" bo‘limidan foydalaning.\n',
      'utf8',
    );
    fs.writeFileSync(
      path.join(WORKSPACE_FILES_DIR, 'Documents', 'tizim_qollanma.md'),
      '# NEXUS CONTROL AI Qo‘llanma\n\n- Boshqaruv va AI buyruqlar\n- Desktop dasturlarni ishga tushirish\n- Jonli ekran va sichqoncha/klaviatura boshqaruvi\n',
      'utf8',
    );
    fs.writeFileSync(
      path.join(WORKSPACE_FILES_DIR, 'Projects', 'startup_config.json'),
      JSON.stringify({ workModeApps: ['VS Code', 'GitHub', 'Terminal'], volumePreset: 45 }, null, 2),
      'utf8',
    );
  }
}

const DEFAULT_STORE: StoreData = {
  automations: [
    {
      id: 'auto-morning-work',
      name: 'Ertalabki Ish Rejimi',
      runTime: '09:00',
      commandText: 'Ish rejimi',
      isActive: true,
      lastRunDate: '',
    },
    {
      id: 'auto-evening-lock',
      name: 'Kechki Xavfsizlik Qulfi',
      runTime: '22:30',
      commandText: 'Ekranni qulfla',
      isActive: false,
      lastRunDate: '',
    },
  ],
  customApps: [],
  events: [],
  pastSessions: [],
  adminAuth: null,
};

let cachedStore: StoreData | null = null;

export function loadStore(): StoreData {
  ensureWorkspaceFiles();
  if (cachedStore) return cachedStore;
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
  if (!fs.existsSync(STORE_PATH)) {
    cachedStore = structuredClone(DEFAULT_STORE);
    saveStore(cachedStore);
    return cachedStore;
  }
  try {
    const raw = fs.readFileSync(STORE_PATH, 'utf8');
    const parsed = JSON.parse(raw) as Partial<StoreData>;
    cachedStore = {
      automations: Array.isArray(parsed.automations) ? parsed.automations : [],
      customApps: Array.isArray(parsed.customApps) ? parsed.customApps : [],
      events: Array.isArray(parsed.events) ? parsed.events : [],
      pastSessions: Array.isArray(parsed.pastSessions) ? parsed.pastSessions : [],
      adminAuth: parsed.adminAuth ?? null,
    };
    return cachedStore;
  } catch {
    cachedStore = structuredClone(DEFAULT_STORE);
    return cachedStore;
  }
}

export function saveStore(data: StoreData): void {
  cachedStore = data;
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
  fs.writeFileSync(STORE_PATH, JSON.stringify(data, null, 2), 'utf8');
}

export function appendEvent(event: Omit<LiveEvent, 'id' | 'timestamp'>): LiveEvent {
  const store = loadStore();
  const entry: LiveEvent = {
    id: crypto.randomUUID(),
    timestamp: new Date().toISOString(),
    ...event,
  };
  store.events.unshift(entry);
  if (store.events.length > 200) {
    store.events = store.events.slice(0, 200);
  }
  saveStore(store);
  return entry;
}

export function hashPassword(password: string, salt?: string): AdminAuthRecord {
  const usedSalt = salt || crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, usedSalt, 64).toString('hex');
  return { salt: usedSalt, hash: derived };
}

export function verifyPasswordHash(password: string, record: AdminAuthRecord): boolean {
  const derived = crypto.scryptSync(password, record.salt, 64);
  const storedBuf = Buffer.from(record.hash, 'hex');
  if (derived.length !== storedBuf.length) return false;
  return crypto.timingSafeEqual(derived, storedBuf);
}

export function resolveSafeWorkspacePath(targetPath?: string): string {
  const clean = (targetPath || '').trim();
  if (!clean) return WORKSPACE_FILES_DIR;
  const resolved = path.isAbsolute(clean)
    ? path.resolve(clean)
    : path.resolve(WORKSPACE_FILES_DIR, clean);
  if (
    resolved === WORKSPACE_FILES_DIR ||
    resolved.startsWith(WORKSPACE_FILES_DIR + path.sep)
  ) {
    return resolved;
  }
  throw new Error('Ruxsat etilmagan fayl yo‘li.');
}
