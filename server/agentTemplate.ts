export function buildPythonAgentScript(wsUrl: string, httpUrl: string, pairCode: string): string {
  return `#!/usr/bin/env python3
"""
NEXUS CONTROL AI — Mahalliy Kompyuter Agenti & Doimiy Ovozli Yordamchi
O'rnatish: pip install websockets mss pyautogui psutil pillow SpeechRecognition pyaudio
Ishga tushirish: python nexus_agent.py
"""
import asyncio
import base64
import io
import json
import os
import platform
import socket
import subprocess
import threading
import time
import urllib.request
import webbrowser
from pathlib import Path

import mss
import psutil
import pyautogui
import websockets
from PIL import Image

try:
    import speech_recognition as sr
    HAS_SR = True
except Exception:
    HAS_SR = False

pyautogui.FAILSAFE = True

WS_URL = "${wsUrl}"
HTTP_URL = "${httpUrl}"
PAIR_CODE = "${pairCode}"
SCREEN_STREAMING = False
VOICE_BG_ENABLED = True
VOICE_LANG = "uz-UZ"


def get_stats():
    bat = psutil.sensors_battery()
    disk_path = "C:\\\\" if platform.system() == "Windows" else "/"
    mem = psutil.virtual_memory()
    return {
        "cpu": round(psutil.cpu_percent(interval=0.1), 1),
        "ram": round(mem.percent, 1),
        "ramUsedGb": round(mem.used / (1024 ** 3), 1),
        "ramTotalGb": round(mem.total / (1024 ** 3), 1),
        "disk": round(psutil.disk_usage(disk_path).percent, 1),
        "bat": round(bat.percent) if bat else 100,
        "uptimeSeconds": 0,
        "hostname": socket.gethostname(),
        "platform": f"{platform.system()} {platform.release()}",
        "arch": platform.machine(),
        "localIp": socket.gethostbyname(socket.gethostname()),
        "networkOnline": True,
        "source": "agent",
    }


def capture_screen():
    with mss.mss() as sct:
        mon = sct.monitors[1]
        shot = sct.grab(mon)
        img = Image.frombytes("RGB", shot.size, shot.bgra, "raw", "BGRX")
        img = img.resize((int(img.width * 0.65), int(img.height * 0.65)), Image.Resampling.LANCZOS)
        buf = io.BytesIO()
        img.save(buf, format="JPEG", quality=60)
        return base64.b64encode(buf.getvalue()).decode("utf-8"), mon["width"], mon["height"]


def open_desktop_app(target: str):
    t = target.strip()
    low = t.lower()
    sys_name = platform.system()

    urls = {
        "youtube": "https://www.youtube.com",
        "github": "https://github.com",
    }
    if low in urls or low.startswith("http://") or low.startswith("https://"):
        webbrowser.open(urls.get(low, t))
        return True, f"Veb ilova ochildi: {t}"

    win_map = {
        "chrome": ["chrome.exe", "start chrome"],
        "telegram": [os.path.expandvars(r"%APPDATA%\\Telegram Desktop\\Telegram.exe"), "start tg://"],
        "code": ["code"],
        "terminal": ["cmd.exe"],
        "explorer": ["explorer.exe"],
        "notepad": ["notepad.exe"],
        "calc": ["calc.exe"],
        "taskmgr": ["taskmgr.exe"],
        "spotify": ["spotify.exe"],
        "discord": [os.path.expandvars(r"%LOCALAPPDATA%\\Discord\\Update.exe --processStart Discord.exe")],
        "obs": ["obs64.exe"],
        "settings": ["start ms-settings:"],
    }
    mac_map = {
        "chrome": ["open", "-a", "Google Chrome"],
        "telegram": ["open", "-a", "Telegram"],
        "code": ["open", "-a", "Visual Studio Code"],
        "terminal": ["open", "-a", "Terminal"],
        "explorer": ["open", "."],
        "notepad": ["open", "-a", "TextEdit"],
        "calc": ["open", "-a", "Calculator"],
        "spotify": ["open", "-a", "Spotify"],
        "discord": ["open", "-a", "Discord"],
        "obs": ["open", "-a", "OBS"],
        "settings": ["open", "-a", "System Settings"],
    }

    try:
        if sys_name == "Windows":
            if low in win_map:
                cmd = win_map[low][0]
                subprocess.Popen(cmd, shell=cmd.startswith("start "))
                return True, f"Dastur ishga tushirildi: {t}"
            subprocess.Popen(t, shell=True)
            return True, f"Ishga tushirildi: {t}"
        elif sys_name == "Darwin":
            cmd = mac_map.get(low, ["open", "-a", t])
            subprocess.Popen(cmd)
            return True, f"Dastur ochildi: {t}"
        else:
            subprocess.Popen([t])
            return True, f"Ishga tushirildi: {t}"
    except Exception as e:
        return False, f"Ochishda xato: {e}"


def handle_remote_input(payload: dict):
    act = payload.get("action")
    w, h = pyautogui.size()

    if act == "mouse_move":
        if "x" in payload and "y" in payload:
            pyautogui.moveTo(int(payload["x"] * w), int(payload["y"] * h))
        elif "dx" in payload and "dy" in payload:
            pyautogui.moveRel(int(payload["dx"]), int(payload["dy"]))
        return "Kursor siljitildi"
    if act == "mouse_click":
        if "x" in payload and "y" in payload:
            pyautogui.click(int(payload["x"] * w), int(payload["y"] * h))
        else:
            pyautogui.click()
        return "Chap tugma bosildi"
    if act == "mouse_right_click":
        if "x" in payload and "y" in payload:
            pyautogui.rightClick(int(payload["x"] * w), int(payload["y"] * h))
        else:
            pyautogui.rightClick()
        return "O'ng tugma bosildi"
    if act == "mouse_double_click":
        if "x" in payload and "y" in payload:
            pyautogui.doubleClick(int(payload["x"] * w), int(payload["y"] * h))
        else:
            pyautogui.doubleClick()
        return "Ikki marta bosildi"
    if act == "scroll":
        pyautogui.scroll(int(payload.get("deltaY", -200)))
        return "Sahifa aylantirildi"
    if act == "type_text":
        pyautogui.write(payload.get("text", ""), interval=0.02)
        return "Matn kiritildi"
    if act == "hotkey":
        keys = payload.get("keys", [])
        if keys:
            pyautogui.hotkey(*keys)
        return f"Tugmalar bosildi: {'+'.join(keys)}"
    if act == "media":
        sub = payload.get("subAction", "")
        mapping = {
            "vol_up": "volumeup",
            "vol_down": "volumedown",
            "mute": "volumemute",
            "play_pause": "playpause",
            "next_track": "nexttrack",
            "prev_track": "prevtrack",
        }
        if sub in mapping:
            for _ in range(3 if "vol_" in sub else 1):
                pyautogui.press(mapping[sub])
        return f"Media bajarildi: {sub}"
    if act == "window":
        sub = payload.get("subAction", "")
        if sub == "minimize_all":
            pyautogui.hotkey("win", "d")
        elif sub == "switch_window":
            pyautogui.hotkey("alt", "tab")
        elif sub == "close_window":
            pyautogui.hotkey("alt", "f4")
        elif sub == "screenshot_save":
            p = Path.home() / "Desktop" / "nexus_screenshot.png"
            pyautogui.screenshot(str(p))
            return f"Skrinshot saqlandi: {p}"
        elif sub == "lock_pc" and platform.system() == "Windows":
            subprocess.run(["rundll32.exe", "user32.dll,LockWorkStation"])
        return f"Oyna amali: {sub}"
    if act == "power":
        sub = payload.get("subAction", "")
        if platform.system() == "Windows":
            if sub == "sleep":
                subprocess.run(["rundll32.exe", "powrprof.dll,SetSuspendState", "0,1,0"])
            elif sub == "restart":
                subprocess.run(["shutdown", "/r", "/t", "5"])
            elif sub == "shutdown":
                subprocess.run(["shutdown", "/s", "/t", "5"])
        return f"Quvvat amali: {sub}"
    return "Bajarildi"


def send_voice_command_to_server(spoken_text: str):
    try:
        data = json.dumps({
            "sessionId": f"agent-{PAIR_CODE}",
            "userName": f"Ovoz ({socket.gethostname()})",
            "deviceMode": "desktop_agent_voice",
            "command": spoken_text,
        }).encode("utf-8")
        req = urllib.request.Request(
            f"{HTTP_URL}/api/command",
            data=data,
            headers={"Content-Type": "application/json"},
            method="POST",
        )
        with urllib.request.urlopen(req, timeout=8) as resp:
            res = json.loads(resp.read().decode("utf-8"))
            print(f"[OVOZ] '{spoken_text}' -> {res.get('reply', '')}")
            open_url = res.get("openUrl")
            if open_url:
                webbrowser.open(open_url)
    except Exception as e:
        print(f"[OVOZ XATO] {e}")


def background_voice_loop():
    if not HAS_SR:
        print("[NEXUS OVOZ] Ovozli rejim uchun: pip install SpeechRecognition pyaudio")
        return
    recognizer = sr.Recognizer()
    recognizer.dynamic_energy_threshold = True
    while True:
        if not VOICE_BG_ENABLED:
            time.sleep(1.0)
            continue
        try:
            with sr.Microphone() as source:
                recognizer.adjust_for_ambient_noise(source, duration=0.4)
                print("[NEXUS OVOZ] Fon rejimida tinglanmoqda (brauzer yig'ilgan bo'lsa ham ishlaydi)...")
                while VOICE_BG_ENABLED:
                    try:
                        audio = recognizer.listen(source, timeout=4, phrase_time_limit=7)
                        text = recognizer.recognize_google(audio, language=VOICE_LANG)
                        if text and text.strip():
                            send_voice_command_to_server(text.strip())
                    except sr.WaitTimeoutError:
                        continue
                    except sr.UnknownValueError:
                        continue
        except Exception as e:
            print(f"[NEXUS OVOZ] Mikrofon xatosi ({e}), qayta urinilmoqda...")
            time.sleep(3)


async def run_agent():
    global SCREEN_STREAMING, VOICE_BG_ENABLED
    threading.Thread(target=background_voice_loop, daemon=True).start()
    uri = f"{WS_URL}?role=agent&pairCode={PAIR_CODE}"
    print(f"[NEXUS AGENT] Ulanmoqda: {uri}")
    while True:
        try:
            async with websockets.connect(uri, max_size=10 * 1024 * 1024) as ws:
                w, h = pyautogui.size()
                await ws.send(json.dumps({
                    "type": "agent_hello",
                    "hostname": socket.gethostname(),
                    "osName": f"{platform.system()} {platform.release()}",
                    "screenWidth": w,
                    "screenHeight": h,
                }))
                print("[NEXUS AGENT] Muvaffaqiyatli ulandi! Veb sayt va fon ovozli boshqaruv faol.")

                async def sender():
                    while True:
                        await ws.send(json.dumps({"type": "agent_stats", "stats": get_stats()}))
                        if SCREEN_STREAMING:
                            b64, sw, sh = capture_screen()
                            await ws.send(json.dumps({
                                "type": "agent_screen",
                                "image": b64,
                                "width": sw,
                                "height": sh,
                            }))
                        await asyncio.sleep(0.45 if SCREEN_STREAMING else 2.0)

                send_task = asyncio.create_task(sender())
                try:
                    async for raw in ws:
                        msg = json.loads(raw)
                        mtype = msg.get("type")
                        if mtype == "stream_toggle":
                            SCREEN_STREAMING = bool(msg.get("on", False))
                        elif mtype == "voice_bg_toggle":
                            VOICE_BG_ENABLED = bool(msg.get("on", True))
                        elif mtype == "open_app":
                            ok, out = open_desktop_app(msg.get("target", ""))
                            await ws.send(json.dumps({"type": "agent_ack", "requestId": msg.get("requestId"), "ok": ok, "msg": out}))
                        elif mtype == "remote_input":
                            out = handle_remote_input(msg.get("payload", {}))
                            await ws.send(json.dumps({"type": "agent_ack", "requestId": msg.get("requestId"), "ok": True, "msg": out}))
                finally:
                    send_task.cancel()
        except Exception as e:
            print(f"[NEXUS AGENT] Qayta ulanilmoqda ({e})...")
            await asyncio.sleep(3)


if __name__ == "__main__":
    asyncio.run(run_agent())
`;
}

export function buildDesktopAppLauncherScript(httpUrl: string, pairCode: string): string {
  return `#!/usr/bin/env python3
"""
NEXUS CONTROL AI — Mustaqil Desktop Ilovasi (GUI + Fon Ovozli Boshqaruv)
"""
import subprocess
import sys
import threading
import tkinter as tk
import urllib.request
import webbrowser
from pathlib import Path

APP_URL = "${httpUrl}"
PAIR_CODE = "${pairCode}"
AGENT_FILE = Path(__file__).parent / "nexus_agent.py"

agent_proc = None


def ensure_agent_downloaded():
    if not AGENT_FILE.exists():
        urllib.request.urlretrieve(f"{APP_URL}/api/agent/download", str(AGENT_FILE))


def start_agent():
    global agent_proc
    ensure_agent_downloaded()
    if agent_proc is None or agent_proc.poll() is not None:
        agent_proc = subprocess.Popen([sys.executable, str(AGENT_FILE)])


def stop_agent():
    global agent_proc
    if agent_proc and agent_proc.poll() is None:
        agent_proc.terminate()
        agent_proc = None


def open_web_app():
    webbrowser.open(APP_URL)


def main():
    threading.Thread(target=start_agent, daemon=True).start()
    root = tk.Tk()
    root.title("NEXUS CONTROL AI")
    root.geometry("420x300")
    root.configure(bg="#090D16")

    tk.Label(root, text="NEXUS CONTROL AI", font=("Segoe UI", 16, "bold"), fg="#F8FAFC", bg="#090D16").pack(pady=(22, 4))
    tk.Label(root, text=f"Juftlash kodi: {PAIR_CODE}", font=("Consolas", 11), fg="#38BDF8", bg="#090D16").pack(pady=(0, 12))
    tk.Label(
        root,
        text="Fon ovozli boshqaruvi va PC agenti faol.\\nBrauzerni yig'ib qo'ysangiz ham ovozli buyruqlar ishlayveradi.",
        font=("Segoe UI", 9),
        fg="#94A3B8",
        bg="#090D16",
        justify="center",
    ).pack(pady=(0, 18))

    tk.Button(
        root,
        text="Veb Boshqaruv Panelini Ochish",
        command=open_web_app,
        bg="#0284C7",
        fg="white",
        relief="flat",
        font=("Segoe UI", 10, "bold"),
        padx=18,
        pady=10,
        cursor="hand2",
    ).pack(pady=6)

    tk.Button(
        root,
        text="Fon Agentini Qayta Ishga Tushirish",
        command=start_agent,
        bg="#1E293B",
        fg="#E2E8F0",
        relief="flat",
        font=("Segoe UI", 9),
        padx=14,
        pady=7,
        cursor="hand2",
    ).pack(pady=6)

    def on_close():
        stop_agent()
        root.destroy()

    root.protocol("WM_DELETE_WINDOW", on_close)
    root.mainloop()


if __name__ == "__main__":
    main()
`;
}

export function buildWindowsInstallerBat(httpUrl: string): string {
  return `@echo off
title NEXUS CONTROL AI - Windows O'rnatuvchi
echo ============================================
echo   NEXUS CONTROL AI Desktop Ilova O'rnatish
echo ============================================
echo.
set INSTALL_DIR=%USERPROFILE%\\NEXUS_CONTROL_AI
if not exist "%INSTALL_DIR%" mkdir "%INSTALL_DIR%"

echo [1/4] Kerakli kutubxonalar o'rnatilmoqda...
python -m pip install --upgrade pip >nul 2>&1
python -m pip install websockets mss pyautogui psutil pillow SpeechRecognition pyaudio

echo [2/4] Ilova fayllari yuklab olinmoqda...
powershell -Command "Invoke-WebRequest -Uri '${httpUrl}/api/agent/download' -OutFile '%INSTALL_DIR%\\nexus_agent.py'"
powershell -Command "Invoke-WebRequest -Uri '${httpUrl}/api/app/download/desktop-pyw' -OutFile '%INSTALL_DIR%\\NEXUS_Desktop_App.pyw'"

echo [3/4] Ish stoliga yorliq yaratilmoqda...
powershell -Command "$s=(New-Object -COM WScript.Shell).CreateShortcut('%USERPROFILE%\\Desktop\\NEXUS CONTROL AI.lnk');$s.TargetPath='pythonw.exe';$s.Arguments='\"%INSTALL_DIR%\\NEXUS_Desktop_App.pyw\"';$s.WorkingDirectory='%INSTALL_DIR%';$s.Save()"

echo [4/4] NEXUS CONTROL AI ishga tushirilmoqda...
start "" pythonw "%INSTALL_DIR%\\NEXUS_Desktop_App.pyw"
echo Tayyor! Ish stolida "NEXUS CONTROL AI" yorlig'i yaratildi.
pause
`;
}

export function buildUnixInstallerSh(httpUrl: string): string {
  return `#!/usr/bin/env bash
set -e
INSTALL_DIR="$HOME/NEXUS_CONTROL_AI"
mkdir -p "$INSTALL_DIR"

echo "[1/3] Kutubxonalar o'rnatilmoqda..."
python3 -m pip install --user websockets mss pyautogui psutil pillow SpeechRecognition || true

echo "[2/3] NEXUS CONTROL AI yuklab olinmoqda..."
curl -fsSL "${httpUrl}/api/agent/download" -o "$INSTALL_DIR/nexus_agent.py"
curl -fsSL "${httpUrl}/api/app/download/desktop-pyw" -o "$INSTALL_DIR/NEXUS_Desktop_App.pyw"

echo "[3/3] Ilova ishga tushirilmoqda..."
python3 "$INSTALL_DIR/NEXUS_Desktop_App.pyw" &
echo "Tayyor! NEXUS CONTROL AI fon rejimida ishlamoqda."
`;
}
