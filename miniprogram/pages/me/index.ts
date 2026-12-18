import {
  api,
  AuthResponse,
  clearSession,
  errorMessage,
  getToken,
  getUsername,
  Preference,
  PreferencePayload,
  ReminderItem,
} from '../../utils/api';
import { initialOf, offsetLabel } from '../../utils/format';
import { checkDue, resetReminderSeen } from '../../utils/reminders';

let pollTimer: number | null = null;

interface OffsetState {
  firstHours: string;
  firstMins: string;
  secondHours: string;
  secondMins: string;
}

function toInt(value: unknown): number {
  const text = String(value === null || value === undefined ? '' : value).trim();
  if (!/^\d+$/.test(text)) {
    return NaN;
  }
  return Number(text);
}

function splitMinutes(total: number): { hours: number; mins: number } {
  const minutes = Math.max(0, Number(total) || 0);
  return { hours: Math.floor(minutes / 60), mins: minutes % 60 };
}

function validateOffsets(first: number, second: number): string {
  if (!Number.isInteger(first) || first < 1 || first > 10080) {
    return '第一次提醒需要在 1 分钟到 7 天之间';
  }
  if (!Number.isInteger(second) || second < 2 || second > 20160) {
    return '第二次提醒需要在 2 分钟到 14 天之间';
  }
  if (second <= first) {
    return '第二次提醒需要晚于第一次';
  }
  return '';
}

function previewText(first: number, second: number): string {
  const invalid = validateOffsets(first, second);
  if (invalid) {
    return invalid;
  }
  return '结束后 ' + offsetLabel(first) + '、' + offsetLabel(second) + ' 各提醒一次';
}

function stopPollTimer(): void {
  if (pollTimer !== null) {
    clearInterval(pollTimer);
    pollTimer = null;
  }
}

Page({
  data: {
    username: '朋友',
    initial: '舒',
    ready: false,
    loading: true,
    loadError: '',
    firstHours: '24',
    firstMins: '0',
    secondHours: '36',
    secondMins: '0',
    scheduleEnabled: false,
    scheduleTime: '07:30',
    preview: '',
    error: '',
    saving: false,
  },

  onLoad() {
    const username = getUsername();
    this.setData({
      username: username || '朋友',
      initial: initialOf(username),
    });
  },

  onShow() {
    if (!getToken()) {
      wx.reLaunch({ url: '/pages/auth/index' });
      return;
    }
    const username = getUsername();
    if (username) {
      this.setData({ username: username, initial: initialOf(username) });
    } else {
      void this.ensureUsername();
    }
    void this.load();
    this.startPolling();
  },

  onHide() {
    stopPollTimer();
  },

  onUnload() {
    stopPollTimer();
  },

  async ensureUsername() {
    try {
      const me = await api<AuthResponse>('/api/auth/me');
      if (me && me.username) {
        this.setData({ username: me.username, initial: initialOf(me.username) });
      }
    } catch (error) {
      // 401 时 api 会统一跳回登录页，这里保持安静
    }
  },

  async load() {
    this.setData({ loading: true, loadError: '' });
    try {
      const pref = await api<Preference>('/api/preferences');
      if (!getToken()) {
        return;
      }
      this.applyPreference(pref);
      this.setData({ ready: true, loading: false, loadError: '' });
    } catch (error) {
      if (!getToken()) {
        return;
      }
      this.setData({ ready: false, loading: false, loadError: errorMessage(error) });
    }
  },

  applyPreference(pref: Preference) {
    const first = splitMinutes(pref.firstOffsetMinutes);
    const second = splitMinutes(pref.secondOffsetMinutes);
    const firstMinutes = first.hours * 60 + first.mins;
    const secondMinutes = second.hours * 60 + second.mins;
    const state: OffsetState & {
      scheduleEnabled: boolean;
      scheduleTime: string;
      preview: string;
      error: string;
    } = {
      firstHours: String(first.hours),
      firstMins: String(first.mins),
      secondHours: String(second.hours),
      secondMins: String(second.mins),
      scheduleEnabled: !!pref.scheduleEnabled,
      scheduleTime: pref.scheduleTime || '07:30',
      preview: previewText(firstMinutes, secondMinutes),
      error: '',
    };
    this.setData(state);
  },

  readOffset(prefix: string): number {
    const data = this.data as unknown as Record<string, unknown>;
    return toInt(data[prefix + 'Hours']) * 60 + toInt(data[prefix + 'Mins']);
  },

  updatePreview() {
    this.setData({
      preview: previewText(this.readOffset('first'), this.readOffset('second')),
    });
  },

  onStep(event: WechatMiniprogram.TouchEvent) {
    const key = String(event.currentTarget.dataset.key || '');
    const delta = Number(event.currentTarget.dataset.delta);
    const limits: Record<string, [number, number]> = {
      firstHours: [0, 168],
      firstMins: [0, 59],
      secondHours: [0, 336],
      secondMins: [0, 59],
    };
    const range = limits[key];
    if (!range || !isFinite(delta)) {
      return;
    }
    const data = this.data as unknown as Record<string, unknown>;
    const parsed = toInt(data[key]);
    const base = isFinite(parsed) ? parsed : range[0];
    const value = Math.min(range[1], Math.max(range[0], base + delta));
    const patch: Record<string, string> = {};
    patch[key] = String(value);
    this.setData(patch as unknown as Record<string, unknown>, () => {
      this.updatePreview();
    });
  },

  onNumberInput(event: WechatMiniprogram.Input) {
    const key = String(event.currentTarget.dataset.key || '');
    if (!key) {
      return;
    }
    const patch: Record<string, string> = {};
    patch[key] = event.detail.value;
    this.setData(patch as unknown as Record<string, unknown>, () => {
      this.updatePreview();
    });
  },

  onToggleSchedule() {
    this.setData({ scheduleEnabled: !this.data.scheduleEnabled });
  },

  onTimeChange(event: WechatMiniprogram.CustomEvent<{ value: string }>) {
    this.setData({ scheduleTime: event.detail.value });
  },

  async onSave() {
    if (this.data.saving) {
      return;
    }
    const first = this.readOffset('first');
    const second = this.readOffset('second');
    const invalid = validateOffsets(first, second);
    if (invalid) {
      this.setData({ error: invalid });
      return;
    }
    const time = this.data.scheduleTime || '';
    if (!time) {
      this.setData({ error: '请设置定时排便时间' });
      return;
    }
    this.setData({ saving: true, error: '' });
    try {
      const payload: PreferencePayload = {
        firstOffsetMinutes: first,
        secondOffsetMinutes: second,
        scheduleEnabled: this.data.scheduleEnabled,
        scheduleTime: time,
      };
      const pref = await api<Preference>('/api/preferences', {
        method: 'PUT',
        body: payload as unknown as Record<string, unknown>,
      });
      this.applyPreference(pref);
      wx.showToast({ title: '已保存', icon: 'success' });
    } catch (error) {
      this.setData({ error: errorMessage(error) });
    } finally {
      this.setData({ saving: false });
    }
  },

  async onCheckReminders() {
    const count = await checkDue((item) => this.showReminder(item));
    if (count === 0) {
      wx.showToast({ title: '暂时没有到点的提醒', icon: 'none' });
    }
  },

  onLogout() {
    wx.showModal({
      title: '退出登录',
      content: '退出后需要重新登录才能查看记录。',
      confirmText: '退出',
      success: (result) => {
        if (!result.confirm) {
          return;
        }
        clearSession();
        resetReminderSeen();
        stopPollTimer();
        wx.reLaunch({ url: '/pages/auth/index' });
      },
    });
  },

  reload() {
    void this.load();
  },

  startPolling() {
    stopPollTimer();
    if (!getToken()) {
      return;
    }
    const page = this;
    const poll = () => {
      void checkDue((item) => page.showReminder(item));
    };
    poll();
    pollTimer = setInterval(poll, 8000);
  },

  showReminder(item: ReminderItem) {
    const notice = (this as unknown as { selectComponent?: (selector: string) => unknown }).selectComponent;
    if (typeof notice === 'function') {
      const component = notice.call(this, '#notice') as { push?: (title: string, body: string) => void } | null;
      if (component && typeof component.push === 'function') {
        component.push(item.title, item.body);
      }
    }
    wx.vibrateShort({ type: 'medium', fail: () => undefined });
  },
});
