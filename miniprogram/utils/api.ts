import { API_BASE, REQUEST_TIMEOUT } from '../config';

const TOKEN_KEY = 'shulv_token';
const USERNAME_KEY = 'shulv_username';

export interface AuthResponse {
  token: string;
  username: string;
}

export interface RecordItem {
  id: number;
  startTime: string;
  endTime: string | null;
  autoEndAt: string;
  status: 'ONGOING' | 'COMPLETED' | 'AUTO_COMPLETED';
  durationSeconds: number;
}

export interface CurrentSession {
  ongoing: boolean;
  record?: RecordItem;
}

export interface Preference {
  firstOffsetMinutes: number;
  secondOffsetMinutes: number;
  scheduleEnabled: boolean;
  scheduleTime: string;
}

export interface PreferencePayload {
  firstOffsetMinutes: number;
  secondOffsetMinutes: number;
  scheduleEnabled: boolean;
  scheduleTime: string;
}

export interface ReminderItem {
  id: number;
  type: string;
  title: string;
  body: string;
  dueAt: string;
}

export interface RequestOptions {
  method?: 'GET' | 'POST' | 'PUT' | 'DELETE';
  body?: Record<string, unknown>;
}

export function getToken(): string {
  const value = wx.getStorageSync(TOKEN_KEY);
  return typeof value === 'string' ? value : '';
}

export function getUsername(): string {
  const value = wx.getStorageSync(USERNAME_KEY);
  return typeof value === 'string' ? value : '';
}

export function saveSession(token: string, username: string): void {
  wx.setStorageSync(TOKEN_KEY, token);
  wx.setStorageSync(USERNAME_KEY, username);
}

export function clearSession(): void {
  wx.removeStorageSync(TOKEN_KEY);
  wx.removeStorageSync(USERNAME_KEY);
}

export function errorMessage(error: unknown, fallback?: string): string {
  if (error instanceof Error && error.message) {
    return error.message;
  }
  return fallback || '请稍后再试';
}

export function api<T>(path: string, options?: RequestOptions): Promise<T> {
  const requestOptions = options || {};
  return new Promise<T>((resolve, reject) => {
    const header: Record<string, string> = { Accept: 'application/json' };
    if (requestOptions.body !== undefined) {
      header['Content-Type'] = 'application/json';
    }
    const token = getToken();
    if (token) {
      header.Authorization = 'Bearer ' + token;
    }
    wx.request({
      url: API_BASE + path,
      method: requestOptions.method || 'GET',
      data: requestOptions.body,
      header: header,
      timeout: REQUEST_TIMEOUT,
      success: (response) => {
        const data = response.data as unknown;
        if (response.statusCode === 401 && !isPublicAuth(path)) {
          clearSession();
          redirectToAuth();
          reject(new Error(messageOf(data) || '请先登录'));
          return;
        }
        if (response.statusCode >= 200 && response.statusCode < 300) {
          resolve(data as T);
          return;
        }
        reject(new Error(messageOf(data) || '请求失败'));
      },
      fail: () => {
        reject(new Error('连接不上服务，请确认后端已启动'));
      },
    });
  });
}

function isPublicAuth(path: string): boolean {
  return path === '/api/auth/login' || path === '/api/auth/register';
}

function messageOf(data: unknown): string {
  if (data && typeof data === 'object') {
    const message = (data as { message?: unknown }).message;
    if (typeof message === 'string') {
      return message;
    }
  }
  return '';
}

function redirectToAuth(): void {
  const pages = getCurrentPages();
  const current = pages.length ? pages[pages.length - 1] : null;
  const route = current ? ((current as unknown) as { route?: string }).route : '';
  if (route === 'pages/auth/index') {
    return;
  }
  wx.reLaunch({ url: '/pages/auth/index' });
}
