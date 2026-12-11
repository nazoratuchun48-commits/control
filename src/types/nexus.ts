export interface SystemStats {
  cpu: number;
  ram: number;
  ramUsedGb: number;
  ramTotalGb: number;
  disk: number;
  bat: number;
  uptimeSeconds: number;
  hostname: string;
  platform: string;
  arch: string;
  localIp: string;
  networkOnline: boolean;
  source: 'agent' | 'host';
}

export interface ProcessItem {
  pid: number;
  name: string;
  cpu: number;
  mem: number;
}

export type AppCategory = 'productivity' | 'browser' | 'media' | 'system' | 'custom';
export type AppLaunchType = 'desktop' | 'web' | 'macro';

export interface DesktopAppItem {
  id: string;
  name: string;
  category: AppCategory;
  launchType: AppLaunchType;
  target: string;
  webFallbackUrl?: string;
  iconKey: string;
  hotkey?: string;
  description: string;
  isBuiltin?: boolean;
}

export interface FileItem {
  name: string;
  fullPath: string;
  relativePath: string;
  isDir: boolean;
  sizeKb: number;
  modifiedAt: string;
}

export interface AutomationRule {
  id: string;
  name: string;
  runTime: string;
  commandText: string;
  isActive: boolean;
  lastRunDate: string;
}

export interface OnlineSession {
  sessionId: string;
  userName: string;
  deviceMode: string;
  ipAddress: string;
  currentPage: string;
  lastActivity: string;
  startedAt: string;
}

export interface PastSession {
  sessionId: string;
  userName: string;
  deviceMode: string;
  startedAt: string;
  endedAt: string;
  exitReason: string;
}

export interface LiveEvent {
  id: string;
  timestamp: string;
  sessionId: string;
  userName: string;
  deviceMode: string;
  eventType: string;
  detail: string;
}

export interface PairedAgentInfo {
  connected: boolean;
  pairCode: string;
  hostname?: string;
  osName?: string;
  screenWidth?: number;
  screenHeight?: number;
  connectedAt?: string;
}

export interface CommandResponse {
  reply: string;
  intent: string;
  actionOk: boolean;
  openUrl?: string;
  poweredBy?: 'gemini' | 'parser';
  errorNotice?: string;
}

export interface RemoteInputPayload {
  action:
    | 'mouse_move'
    | 'mouse_click'
    | 'mouse_right_click'
    | 'mouse_double_click'
    | 'scroll'
    | 'type_text'
    | 'hotkey'
    | 'media'
    | 'window'
    | 'power';
  x?: number;
  y?: number;
  dx?: number;
  dy?: number;
  deltaY?: number;
  text?: string;
  keys?: string[];
  subAction?: string;
}
