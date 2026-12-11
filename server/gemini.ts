import { GoogleGenAI, Type } from '@google/genai';

export interface ParsedCommand {
  intent:
    | 'open_app'
    | 'media_control'
    | 'window_control'
    | 'power_control'
    | 'mouse_keyboard'
    | 'network_info'
    | 'top_processes'
    | 'clipboard_read'
    | 'work_mode'
    | 'chat';
  params: Record<string, string>;
  reply: string;
  poweredBy: 'gemini' | 'parser';
  errorNotice?: string;
}

export function deterministicParseCommand(text: string): ParsedCommand {
  const low = text.trim().toLowerCase();

  if (low.includes("ovozni ko'tar") || low.includes('ovoz +') || low.includes('volume up')) {
    return { intent: 'media_control', params: { action: 'vol_up' }, reply: "Ovoz ko'tarilmoqda.", poweredBy: 'parser' };
  }
  if (low.includes('ovozni pasaytir') || low.includes('ovoz -') || low.includes('volume down')) {
    return { intent: 'media_control', params: { action: 'vol_down' }, reply: 'Ovoz pasaytirilmoqda.', poweredBy: 'parser' };
  }
  if (low.includes("ovozni o'chir") || low.includes('mute')) {
    return { intent: 'media_control', params: { action: 'mute' }, reply: "Ovoz o'chirildi / yoqildi.", poweredBy: 'parser' };
  }
  if (low.includes('keyingi') || low.includes('next track')) {
    return { intent: 'media_control', params: { action: 'next_track' }, reply: "Keyingi trekka o'tilmoqda.", poweredBy: 'parser' };
  }
  if (low.includes('oldingi') || low.includes('prev')) {
    return { intent: 'media_control', params: { action: 'prev_track' }, reply: "Oldingi trekka o'tilmoqda.", poweredBy: 'parser' };
  }
  if (low.includes('pauza') || low.includes('play') || low.includes('ijro')) {
    return { intent: 'media_control', params: { action: 'play_pause' }, reply: 'Media ijro / pauza almashtirildi.', poweredBy: 'parser' };
  }

  if (low.includes("oynalarni yig'") || low.includes('ish stoli') || low.includes('minimize')) {
    return { intent: 'window_control', params: { action: 'minimize_all' }, reply: "Barcha oynalar yig'ilmoqda.", poweredBy: 'parser' };
  }
  if (low.includes('almashtir') || low.includes('alt+tab')) {
    return { intent: 'window_control', params: { action: 'switch_window' }, reply: 'Keyingi oynaga almashtirilmoqda.', poweredBy: 'parser' };
  }
  if (low.includes('skrinshot') || low.includes('screenshot')) {
    return { intent: 'window_control', params: { action: 'screenshot_save' }, reply: 'Skrinshot olinmoqda.', poweredBy: 'parser' };
  }
  if (low.includes('qulfla') || low.includes('lock')) {
    return { intent: 'window_control', params: { action: 'lock_pc' }, reply: 'Kompyuter ekrani qulflanmoqda.', poweredBy: 'parser' };
  }

  if (low.includes('uyqu') || low.includes('sleep')) {
    return { intent: 'power_control', params: { action: 'sleep' }, reply: 'Kompyuter uyqu rejimiga o‘tkazilmoqda.', poweredBy: 'parser' };
  }
  if (low.includes('qayta yukla') || low.includes('restart')) {
    return { intent: 'power_control', params: { action: 'restart' }, reply: 'Kompyuterni qayta yuklash buyrug‘i yuborildi.', poweredBy: 'parser' };
  }

  if (low.includes('ip') || low.includes('tarmoq') || low.includes('network')) {
    return { intent: 'network_info', params: {}, reply: 'Tarmoq va IP maʼlumotlari tekshirilmoqda...', poweredBy: 'parser' };
  }
  if (low.includes('ram') || low.includes('jarayon') || low.includes('process')) {
    return { intent: 'top_processes', params: {}, reply: 'Eng faol RAM jarayonlari tekshirilmoqda...', poweredBy: 'parser' };
  }
  if (low.includes('bufer') || low.includes('clipboard')) {
    return { intent: 'clipboard_read', params: {}, reply: "Bufer tarkibi o'qilmoqda...", poweredBy: 'parser' };
  }
  if (low.includes('ish rejimi') || low.includes('work mode')) {
    return { intent: 'work_mode', params: {}, reply: 'Ish rejimi yoqilmoqda...', poweredBy: 'parser' };
  }

  const appKeywords: Array<[string[], string, string]> = [
    [['youtube'], 'youtube', 'YouTube ochilmoqda.'],
    [['telegram'], 'telegram', 'Telegram Desktop ishga tushirilmoqda.'],
    [['chrome', 'brauzer'], 'chrome', 'Google Chrome ochilmoqda.'],
    [['vs code', 'vscode', 'kod'], 'code', 'VS Code ishga tushirilmoqda.'],
    [['terminal', 'cmd', 'konsol'], 'terminal', 'Terminal ochilmoqda.'],
    [['explorer', 'fayl', 'papka'], 'explorer', 'Fayl ko‘ruvchi ochilmoqda.'],
    [['kalkulyator', 'calc'], 'calc', 'Kalkulyator ochilmoqda.'],
    [['notepad', 'bloknot'], 'notepad', 'Notepad ochilmoqda.'],
    [['spotify', 'musiqa'], 'spotify', 'Spotify ochilmoqda.'],
    [['discord'], 'discord', 'Discord ochilmoqda.'],
    [['obs'], 'obs', 'OBS Studio ochilmoqda.'],
    [['task manager', 'vazifa'], 'taskmgr', 'Task Manager ochilmoqda.'],
    [['sozlama', 'settings'], 'settings', 'Tizim sozlamalari ochilmoqda.'],
    [['github'], 'github', 'GitHub ochilmoqda.'],
  ];

  for (const [keys, app, reply] of appKeywords) {
    if (keys.some((k) => low.includes(k))) {
      return { intent: 'open_app', params: { app }, reply, poweredBy: 'parser' };
    }
  }

  if (low.startsWith('yoz ') || low.startsWith('type ')) {
    const payload = text.trim().replace(/^(yoz|type)\s+/i, '');
    return { intent: 'mouse_keyboard', params: { action: 'type_text', text: payload }, reply: `Matn kiritilmoqda: "${payload}"`, poweredBy: 'parser' };
  }

  return {
    intent: 'chat',
    params: {},
    reply: `Qabul qilindi: "${text}". Dastur ochish, ovoz/oyna boshqaruvi yoki tizim diagnostikasi bo‘yicha aniq buyruq yozing.`,
    poweredBy: 'parser',
  };
}

export async function parseCommandWithGemini(
  commandText: string,
  availableApps: string[],
): Promise<ParsedCommand> {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    return deterministicParseCommand(commandText);
  }

  try {
    const ai = new GoogleGenAI({
      apiKey,
      httpOptions: {
        headers: {
          'User-Agent': 'aistudio-build',
        },
      },
    });

    const response = await ai.models.generateContent({
      model: 'gemini-4-hydrogen',
      contents: `User command: "${commandText}"\nAvailable apps: ${availableApps.join(', ')}`,
      config: {
        systemInstruction:
          'You are the command router for NEXUS CONTROL AI, a PC control web dashboard. ' +
          'Translate the user request (Uzbek, English, or Russian) into a structured PC control intent and a concise natural Uzbek reply (unless user wrote clearly in English). ' +
          'Valid intents: open_app (targetApp: chrome|youtube|telegram|code|terminal|explorer|calc|notepad|spotify|discord|obs|taskmgr|settings|github or custom name), ' +
          'media_control (action: vol_up|vol_down|mute|play_pause|next_track|prev_track), ' +
          'window_control (action: minimize_all|switch_window|screenshot_save|lock_pc), ' +
          'power_control (action: sleep|restart), ' +
          'mouse_keyboard (action: type_text, text: string), ' +
          'network_info, top_processes, clipboard_read, work_mode, or chat (for general questions/help).',
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            intent: { type: Type.STRING },
            targetApp: { type: Type.STRING },
            action: { type: Type.STRING },
            text: { type: Type.STRING },
            reply: { type: Type.STRING },
          },
          required: ['intent', 'reply'],
        },
      },
    });

    const raw = (response.text ?? '').trim();
    if (!raw) return deterministicParseCommand(commandText);
    const data = JSON.parse(raw) as {
      intent?: string;
      targetApp?: string;
      action?: string;
      text?: string;
      reply?: string;
    };

    const allowedIntents = new Set([
      'open_app',
      'media_control',
      'window_control',
      'power_control',
      'mouse_keyboard',
      'network_info',
      'top_processes',
      'clipboard_read',
      'work_mode',
      'chat',
    ]);
    const intent = (allowedIntents.has(data.intent || '') ? data.intent : 'chat') as ParsedCommand['intent'];
    const params: Record<string, string> = {};
    if (data.targetApp) params.app = data.targetApp.toLowerCase();
    if (data.action) params.action = data.action;
    if (data.text) params.text = data.text;

    return {
      intent,
      params,
      reply: data.reply || 'Buyruq bajarilmoqda.',
      poweredBy: 'gemini',
    };
  } catch (err) {
    const fallback = deterministicParseCommand(commandText);
    const message = err instanceof Error ? err.message : String(err);
    return {
      ...fallback,
      errorNotice: `AI ulanishida xato (${message.slice(0, 80)}). Standart tahlilchi ishlatildi.`,
    };
  }
}
