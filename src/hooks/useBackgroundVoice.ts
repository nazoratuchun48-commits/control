import { useCallback, useEffect, useRef, useState } from 'react';
import type { Lang } from '../i18n/translations.ts';
import type { CommandResponse } from '../types/nexus.ts';

interface SpeechRecInstance {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  onresult: (e: {
    resultIndex: number;
    results: ArrayLike<{ isFinal?: boolean } & ArrayLike<{ transcript: string }>>;
  }) => void;
  onend: () => void;
  onerror: (e: { error?: string }) => void;
  start: () => void;
  stop: () => void;
}

interface UseBackgroundVoiceOptions {
  lang: Lang;
  onExecuteCommand: (cmd: string) => Promise<CommandResponse>;
  onVoiceLog?: (entry: { command: string; reply: string; openUrl?: string }) => void;
}

export function useBackgroundVoice({
  lang,
  onExecuteCommand,
  onVoiceLog,
}: UseBackgroundVoiceOptions) {
  const [voiceActive, setVoiceActive] = useState(false);
  const [speakBack, setSpeakBack] = useState(true);
  const [lastHeard, setLastHeard] = useState<string>('');
  const [lastReply, setLastReply] = useState<string>('');
  const [voiceError, setVoiceError] = useState<string | null>(null);
  const [pipSupported, setPipSupported] = useState(false);

  const activeRef = useRef(false);
  const recRef = useRef<SpeechRecInstance | null>(null);
  const restartTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const wakeLockRef = useRef<{ release: () => Promise<void> } | null>(null);
  const execRef = useRef(onExecuteCommand);
  const logRef = useRef(onVoiceLog);
  const speakRef = useRef(speakBack);

  execRef.current = onExecuteCommand;
  logRef.current = onVoiceLog;
  speakRef.current = speakBack;

  useEffect(() => {
    setPipSupported(
      typeof window !== 'undefined' &&
        'documentPictureInPicture' in window,
    );
  }, []);

  const speakResponse = useCallback((text: string) => {
    if (!speakRef.current || typeof window === 'undefined' || !('speechSynthesis' in window)) {
      return;
    }
    try {
      window.speechSynthesis.cancel();
      const utter = new SpeechSynthesisUtterance(text.slice(0, 140));
      utter.lang = lang === 'uz' ? 'uz-UZ' : 'en-US';
      utter.rate = 1.05;
      window.speechSynthesis.speak(utter);
    } catch {
      // ignore synthesis errors
    }
  }, [lang]);

  const stopKeepAlive = useCallback(() => {
    if (audioCtxRef.current) {
      void audioCtxRef.current.close().catch(() => {});
      audioCtxRef.current = null;
    }
    if (wakeLockRef.current) {
      void wakeLockRef.current.release().catch(() => {});
      wakeLockRef.current = null;
    }
  }, []);

  const startKeepAlive = useCallback(async () => {
    try {
      if (!audioCtxRef.current) {
        const Ctx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
        if (Ctx) {
          const ctx = new Ctx();
          const osc = ctx.createOscillator();
          const gain = ctx.createGain();
          gain.gain.value = 0.00001;
          osc.connect(gain);
          gain.connect(ctx.destination);
          osc.start();
          audioCtxRef.current = ctx;
        }
      }
      if ('mediaSession' in navigator) {
        navigator.mediaSession.metadata = new MediaMetadata({
          title: 'NEXUS CONTROL AI — Fon Ovozli Boshqaruv',
          artist: 'Doimiy Tinglash Rejimi',
        });
      }
      if ('wakeLock' in navigator && !wakeLockRef.current) {
        const wl = await (
          navigator as unknown as {
            wakeLock: { request: (type: 'screen') => Promise<{ release: () => Promise<void> }> };
          }
        ).wakeLock.request('screen');
        wakeLockRef.current = wl;
      }
    } catch {
      // ignore browser restrictions on wakeLock/audio
    }
  }, []);

  const stopVoice = useCallback(() => {
    activeRef.current = false;
    setVoiceActive(false);
    if (restartTimerRef.current) {
      clearTimeout(restartTimerRef.current);
      restartTimerRef.current = null;
    }
    if (recRef.current) {
      try {
        recRef.current.stop();
      } catch {
        // ignore
      }
      recRef.current = null;
    }
    stopKeepAlive();
  }, [stopKeepAlive]);

  const startVoiceLoop = useCallback(() => {
    const win = window as unknown as {
      SpeechRecognition?: new () => SpeechRecInstance;
      webkitSpeechRecognition?: new () => SpeechRecInstance;
    };
    const SR = win.SpeechRecognition || win.webkitSpeechRecognition;
    if (!SR) {
      setVoiceError('Ushbu brauzer ovozli boshqaruvni qo‘llab-quvvatlamaydi.');
      activeRef.current = false;
      setVoiceActive(false);
      return;
    }

    if (recRef.current) {
      try {
        recRef.current.stop();
      } catch {
        // ignore
      }
    }

    const rec = new SR();
    rec.lang = lang === 'uz' ? 'uz-UZ' : 'en-US';
    rec.continuous = true;
    rec.interimResults = false;

    rec.onresult = async (e) => {
      for (let i = e.resultIndex; i < e.results.length; i++) {
        const resItem = e.results[i];
        if (resItem.isFinal === false) continue;
        const transcript = (resItem[0]?.transcript || '').trim();
        if (!transcript) continue;
        setLastHeard(transcript);
        try {
          const out = await execRef.current(transcript);
          setLastReply(out.reply);
          logRef.current?.({
            command: transcript,
            reply: out.reply,
            openUrl: out.openUrl,
          });
          speakResponse(out.reply);
          if (out.openUrl) {
            window.open(out.openUrl, '_blank', 'noopener,noreferrer');
          }
        } catch {
          setLastReply('Buyruqni bajarishda xatolik.');
        }
      }
    };

    rec.onerror = (ev) => {
      const err = ev.error || '';
      if (err === 'not-allowed' || err === 'service-not-allowed') {
        setVoiceError('Mikrofonga ruxsat berilmadi.');
        stopVoice();
      }
    };

    rec.onend = () => {
      if (activeRef.current) {
        restartTimerRef.current = setTimeout(() => {
          if (activeRef.current) startVoiceLoop();
        }, 350);
      }
    };

    recRef.current = rec;
    try {
      rec.start();
      setVoiceError(null);
    } catch {
      if (activeRef.current) {
        restartTimerRef.current = setTimeout(() => {
          if (activeRef.current) startVoiceLoop();
        }, 600);
      }
    }
  }, [lang, speakResponse, stopVoice]);

  const toggleVoice = useCallback(async () => {
    if (activeRef.current) {
      stopVoice();
      void fetch('/api/agent/voice-mode', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ on: false }),
      }).catch(() => {});
      return;
    }
    activeRef.current = true;
    setVoiceActive(true);
    setVoiceError(null);
    await startKeepAlive();
    startVoiceLoop();
    void fetch('/api/agent/voice-mode', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ on: true }),
    }).catch(() => {});
  }, [startKeepAlive, startVoiceLoop, stopVoice]);

  // Keep active across visibility changes (switching to YouTube or other tabs)
  useEffect(() => {
    const onVisibility = () => {
      if (activeRef.current && audioCtxRef.current?.state === 'suspended') {
        void audioCtxRef.current.resume().catch(() => {});
      }
    };
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      document.removeEventListener('visibilitychange', onVisibility);
      stopVoice();
    };
  }, [stopVoice]);

  // Floating Always-On-Top Mini Voice Window (Document Picture-in-Picture)
  const openFloatingVoiceWindow = useCallback(async () => {
    const dpi = (
      window as unknown as {
        documentPictureInPicture?: {
          requestWindow: (opts: { width: number; height: number }) => Promise<Window>;
        };
      }
    ).documentPictureInPicture;

    if (!dpi) return;

    try {
      const pipWin = await dpi.requestWindow({ width: 340, height: 170 });
      const doc = pipWin.document;
      doc.body.style.margin = '0';
      doc.body.style.background = '#090D16';
      doc.body.style.color = '#F8FAFC';
      doc.body.style.fontFamily = 'system-ui, -apple-system, sans-serif';
      doc.body.style.padding = '14px';

      const container = doc.createElement('div');
      container.style.display = 'flex';
      container.style.flexDirection = 'column';
      container.style.gap = '10px';

      const title = doc.createElement('div');
      title.textContent = 'NEXUS OVOZLI BOSHQRUV (FON)';
      title.style.fontSize = '12px';
      title.style.fontWeight = '700';
      title.style.color = '#38BDF8';

      const statusEl = doc.createElement('div');
      statusEl.textContent = activeRef.current
        ? 'Faol tinglanmoqda — YouTube, Chrome yoki istalgan buyruqni ayting.'
        : 'Ovozli boshqaruv o‘chiq.';
      statusEl.style.fontSize = '12px';
      statusEl.style.color = '#CBD5E1';

      const btnRow = doc.createElement('div');
      btnRow.style.display = 'flex';
      btnRow.style.gap = '8px';

      const toggleBtn = doc.createElement('button');
      toggleBtn.textContent = activeRef.current ? 'To‘xtatish' : 'Mikrofonni Yoqish';
      toggleBtn.style.flex = '1';
      toggleBtn.style.padding = '8px 12px';
      toggleBtn.style.borderRadius = '8px';
      toggleBtn.style.border = 'none';
      toggleBtn.style.background = activeRef.current ? '#E11D48' : '#0284C7';
      toggleBtn.style.color = '#fff';
      toggleBtn.style.fontWeight = '600';
      toggleBtn.style.cursor = 'pointer';
      toggleBtn.onclick = async () => {
        await toggleVoice();
        toggleBtn.textContent = activeRef.current ? 'To‘xtatish' : 'Mikrofonni Yoqish';
        toggleBtn.style.background = activeRef.current ? '#E11D48' : '#0284C7';
        statusEl.textContent = activeRef.current
          ? 'Faol tinglanmoqda — buyruq bering.'
          : 'Ovozli boshqaruv o‘chiq.';
      };

      const ytBtn = doc.createElement('button');
      ytBtn.textContent = 'YouTube';
      ytBtn.style.padding = '8px 12px';
      ytBtn.style.borderRadius = '8px';
      ytBtn.style.border = '1px solid rgba(255,255,255,0.15)';
      ytBtn.style.background = '#111827';
      ytBtn.style.color = '#F8FAFC';
      ytBtn.style.cursor = 'pointer';
      ytBtn.onclick = () => {
        void execRef.current('YouTube och').then((res) => {
          if (res.openUrl) window.open(res.openUrl, '_blank', 'noopener,noreferrer');
        });
      };

      btnRow.appendChild(toggleBtn);
      btnRow.appendChild(ytBtn);
      container.appendChild(title);
      container.appendChild(statusEl);
      container.appendChild(btnRow);
      doc.body.appendChild(container);
    } catch {
      // ignore PiP rejection
    }
  }, [toggleVoice]);

  return {
    voiceActive,
    speakBack,
    setSpeakBack,
    lastHeard,
    lastReply,
    voiceError,
    pipSupported,
    toggleVoice,
    stopVoice,
    openFloatingVoiceWindow,
  };
}
