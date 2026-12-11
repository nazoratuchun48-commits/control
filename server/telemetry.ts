import { execFile } from 'node:child_process';
import os from 'node:os';
import { promisify } from 'node:util';
import type { ProcessItem, SystemStats } from '../src/types/nexus.ts';

const execFileAsync = promisify(execFile);

let prevCpuSnapshot = getCpuTimes();

function getCpuTimes() {
  const cpus = os.cpus();
  let idle = 0;
  let total = 0;
  for (const cpu of cpus) {
    idle += cpu.times.idle;
    total +=
      cpu.times.user +
      cpu.times.nice +
      cpu.times.sys +
      cpu.times.idle +
      cpu.times.irq;
  }
  return { idle, total };
}

function getCpuPercent(): number {
  const current = getCpuTimes();
  const idleDiff = current.idle - prevCpuSnapshot.idle;
  const totalDiff = current.total - prevCpuSnapshot.total;
  prevCpuSnapshot = current;
  if (totalDiff <= 0) {
    const load = os.loadavg()[0] || 0;
    const cores = os.cpus().length || 1;
    return Math.min(100, Math.round((load / cores) * 1000) / 10);
  }
  const usage = 100 - (idleDiff / totalDiff) * 100;
  return Math.max(0, Math.min(100, Math.round(usage * 10) / 10));
}

async function getDiskPercent(): Promise<number> {
  try {
    const { stdout } = await execFileAsync('df', ['-k', '/'], { timeout: 1500 });
    const lines = stdout.trim().split('\n');
    if (lines.length >= 2) {
      const parts = lines[1].trim().split(/\s+/);
      const pctField = parts.find((p) => p.endsWith('%'));
      if (pctField) {
        const val = parseFloat(pctField.replace('%', ''));
        if (!Number.isNaN(val)) return val;
      }
    }
  } catch {
    // ignore if df unavailable
  }
  return 0;
}

function getLocalIpAddress(): string {
  const interfaces = os.networkInterfaces();
  for (const name of Object.keys(interfaces)) {
    const group = interfaces[name];
    if (!group) continue;
    for (const iface of group) {
      if (iface.family === 'IPv4' && !iface.internal) {
        return iface.address;
      }
    }
  }
  return '127.0.0.1';
}

export async function getHostSystemStats(): Promise<SystemStats> {
  const totalBytes = os.totalmem();
  const freeBytes = os.freemem();
  const usedBytes = totalBytes - freeBytes;
  const ramPct = totalBytes > 0 ? Math.round((usedBytes / totalBytes) * 1000) / 10 : 0;
  const disk = await getDiskPercent();

  return {
    cpu: getCpuPercent(),
    ram: ramPct,
    ramUsedGb: Math.round((usedBytes / 1024 ** 3) * 10) / 10,
    ramTotalGb: Math.round((totalBytes / 1024 ** 3) * 10) / 10,
    disk,
    bat: 100,
    uptimeSeconds: Math.round(os.uptime()),
    hostname: os.hostname(),
    platform: `${os.type()} ${os.release()}`,
    arch: os.arch(),
    localIp: getLocalIpAddress(),
    networkOnline: true,
    source: 'host',
  };
}

export async function getHostProcesses(): Promise<ProcessItem[]> {
  try {
    const { stdout } = await execFileAsync(
      'ps',
      ['-eo', 'pid,comm,%cpu,%mem', '--sort=-%mem'],
      { timeout: 2000 },
    );
    const lines = stdout.trim().split('\n').slice(1, 35);
    const list: ProcessItem[] = [];
    for (const line of lines) {
      const m = line.trim().match(/^(\d+)\s+(.+?)\s+([\d.]+)\s+([\d.]+)$/);
      if (m) {
        list.push({
          pid: Number(m[1]),
          name: m[2].trim(),
          cpu: Number(m[3]),
          mem: Number(m[4]),
        });
      }
    }
    return list;
  } catch {
    return [
      { pid: process.pid, name: 'node (nexus-server)', cpu: 1.2, mem: 2.1 },
    ];
  }
}
