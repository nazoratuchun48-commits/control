import { useEffect, useRef, useState } from 'react';
import {
  ArrowUp,
  Download,
  File,
  Folder,
  FolderPlus,
  Trash2,
  Upload,
} from 'lucide-react';
import type { Lang } from '../i18n/translations.ts';
import { TEXT } from '../i18n/translations.ts';
import type { FileItem } from '../types/nexus.ts';

interface FileManagerProps {
  lang: Lang;
  sessionId: string;
  userName: string;
}

export function FileManager({ lang, sessionId, userName }: FileManagerProps) {
  const t = TEXT[lang];
  const [currentPath, setCurrentPath] = useState('');
  const [displayPath, setDisplayPath] = useState('Workspace');
  const [items, setItems] = useState<FileItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [newFolderName, setNewFolderName] = useState('');
  const [pendingDelete, setPendingDelete] = useState<FileItem | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  async function loadFiles(targetPath = currentPath) {
    setLoading(true);
    setErrorMsg(null);
    try {
      const r = await fetch(`/api/files/list?path=${encodeURIComponent(targetPath)}`);
      const d = (await r.json()) as {
        currentPath?: string;
        displayPath?: string;
        items?: FileItem[];
        error?: string;
      };
      if (!r.ok) {
        setErrorMsg(d.error || 'Papkani o‘qishda xato.');
        return;
      }
      setCurrentPath(d.currentPath || '');
      setDisplayPath(d.displayPath || 'Workspace');
      setItems(d.items || []);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void loadFiles('');
  }, []);

  function goUp() {
    if (!currentPath) return;
    const parts = currentPath.split(/[\\/]/).filter(Boolean);
    parts.pop();
    void loadFiles(parts.join('/'));
  }

  async function handleCreateFolder(e: React.FormEvent) {
    e.preventDefault();
    if (!newFolderName.trim()) return;
    const r = await fetch('/api/files/mkdir', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        parentPath: currentPath,
        folderName: newFolderName.trim(),
        sessionId,
        userName,
      }),
    });
    if (r.ok) {
      setNewFolderName('');
      void loadFiles(currentPath);
    } else {
      const d = (await r.json()) as { error?: string };
      setErrorMsg(d.error || 'Papka yaratib bo‘lmadi.');
    }
  }

  async function handleUploadFile(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = async () => {
      const result = String(reader.result || '');
      const base64 = result.includes(',') ? result.split(',')[1] : '';
      await fetch('/api/files/upload', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          parentPath: currentPath,
          fileName: file.name,
          contentBase64: base64,
        }),
      });
      if (fileInputRef.current) fileInputRef.current.value = '';
      void loadFiles(currentPath);
    };
    reader.readAsDataURL(file);
  }

  async function confirmDelete(item: FileItem) {
    await fetch('/api/files/delete', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        targetPath: item.relativePath,
        sessionId,
        userName,
      }),
    });
    setPendingDelete(null);
    void loadFiles(currentPath);
  }

  return (
    <div className="bg-[#111827] border border-white/10 rounded-xl p-5 space-y-4">
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 pb-4 border-b border-white/10">
        <div>
          <h2 className="text-base font-semibold text-slate-100">{t.filesTitle}</h2>
          <div className="mt-1 text-xs text-sky-400 font-mono-num">{displayPath}</div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={goUp}
            disabled={!currentPath}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-[#090D16] border border-white/10 hover:border-white/25 disabled:opacity-40 text-xs text-slate-200 cursor-pointer"
          >
            <ArrowUp className="w-3.5 h-3.5" />
            <span>Yuqoriga</span>
          </button>

          <form onSubmit={handleCreateFolder} className="flex items-center gap-2">
            <input
              type="text"
              value={newFolderName}
              onChange={(e) => setNewFolderName(e.target.value)}
              placeholder="Yangi papka nomi..."
              className="w-40 bg-[#090D16] border border-white/10 rounded-lg px-3 py-2 text-xs text-slate-100 placeholder:text-slate-500"
            />
            <button
              type="submit"
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-sky-600 hover:bg-sky-500 text-xs font-medium text-white cursor-pointer"
            >
              <FolderPlus className="w-3.5 h-3.5" />
              <span>Yaratish</span>
            </button>
          </form>

          <input
            ref={fileInputRef}
            type="file"
            onChange={handleUploadFile}
            className="hidden"
          />
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-[#090D16] border border-white/10 hover:border-sky-500/40 text-xs text-slate-200 cursor-pointer"
          >
            <Upload className="w-3.5 h-3.5" />
            <span>Fayl Yuklash</span>
          </button>
        </div>
      </div>

      {errorMsg && (
        <div className="px-3 py-2 rounded-lg bg-rose-950/30 border border-rose-500/30 text-xs text-rose-300">
          {errorMsg}
        </div>
      )}

      {pendingDelete && (
        <div className="px-4 py-3 rounded-lg bg-rose-950/30 border border-rose-500/30 flex flex-wrap items-center justify-between gap-3 text-xs">
          <span className="text-rose-200">
            <strong>{pendingDelete.name}</strong> elementini o‘chirishni tasdiqlaysizmi?
          </span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setPendingDelete(null)}
              className="px-3 py-1 rounded-md border border-white/10 text-slate-300 cursor-pointer"
            >
              Bekor qilish
            </button>
            <button
              type="button"
              onClick={() => void confirmDelete(pendingDelete)}
              className="px-3 py-1 rounded-md bg-rose-600 text-white font-medium cursor-pointer"
            >
              O‘chirish
            </button>
          </div>
        </div>
      )}

      <div className="overflow-x-auto">
        <table className="w-full text-left border-collapse text-sm">
          <thead>
            <tr className="border-b border-white/10 text-xs text-slate-400">
              <th className="py-2.5 px-3 font-medium">Nomi</th>
              <th className="py-2.5 px-3 font-medium">Turi</th>
              <th className="py-2.5 px-3 font-medium text-right">Hajmi</th>
              <th className="py-2.5 px-3 font-medium text-right">Amallar</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-white/5">
            {loading ? (
              <tr>
                <td colSpan={4} className="py-8 text-center text-xs text-slate-400">
                  Yuklanmoqda...
                </td>
              </tr>
            ) : items.length === 0 ? (
              <tr>
                <td colSpan={4} className="py-8 text-center text-xs text-slate-400">
                  Bu papka hozircha bo‘sh.
                </td>
              </tr>
            ) : (
              items.map((item) => (
                <tr key={item.relativePath} className="hover:bg-white/[0.02]">
                  <td className="py-2.5 px-3">
                    <div className="flex items-center gap-2.5">
                      {item.isDir ? (
                        <Folder className="w-4 h-4 text-amber-400 shrink-0" />
                      ) : (
                        <File className="w-4 h-4 text-sky-400 shrink-0" />
                      )}
                      <span className="font-medium text-slate-100">{item.name}</span>
                    </div>
                  </td>
                  <td className="py-2.5 px-3 text-xs text-slate-400">
                    {item.isDir ? 'Papka' : 'Fayl'}
                  </td>
                  <td className="py-2.5 px-3 text-right text-xs font-mono-num text-slate-400">
                    {item.isDir ? '—' : `${item.sizeKb.toFixed(1)} KB`}
                  </td>
                  <td className="py-2.5 px-3 text-right">
                    <div className="inline-flex items-center gap-2">
                      {item.isDir ? (
                        <button
                          type="button"
                          onClick={() => void loadFiles(item.relativePath)}
                          className="px-2.5 py-1 rounded-md bg-[#090D16] border border-white/10 hover:border-sky-500/40 text-xs text-slate-200 cursor-pointer"
                        >
                          Ochish
                        </button>
                      ) : (
                        <a
                          href={`/api/files/download?path=${encodeURIComponent(item.relativePath)}`}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-[#090D16] border border-white/10 hover:border-sky-500/40 text-xs text-slate-200"
                        >
                          <Download className="w-3 h-3" />
                          <span>Yuklab olish</span>
                        </a>
                      )}
                      <button
                        type="button"
                        onClick={() => setPendingDelete(item)}
                        className="p-1.5 rounded-md text-slate-400 hover:text-rose-400 hover:bg-rose-500/10 cursor-pointer"
                        title="O‘chirish"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
