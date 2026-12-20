import {
  api,
  CurrentSession,
  errorMessage,
  getToken,
  getUsername,
  RecordItem,
  ReminderItem,
} from '../../utils/api';
import {
  buildGroups,
  dateLabel,
  DayGroup,
  formatClock,
  greeting,
  parseLocalTime,
  todaySummary,
} from '../../utils/format';
import { checkDue } from '../../utils/reminders';

let clockTimer: number | null = null;
let pollTimer: number | null = null;
let startMs = 0;
let limitMs = 0;
let autoRefreshAt = 0;
let acting = false;

function recordIdOf(event: WechatMiniprogram.TouchEvent): number {
  const id = Number(event.currentTarget.dataset.id);
  if (!isFinite(id) || id <= 0) {
    return 0;
  }
  return id;
}

function confirmDelete(): Promise<boolean> {
  return new Promise((resolve) => {
    wx.showModal({
      title: '删除这条记录',
      content: '删除后无法恢复，相关便后提醒也会一起去掉。',
      confirmText: '删除',
      confirmColor: '#c4472a',
      success: (result) => {
        resolve(result.confirm);
      },
      fail: () => {
        resolve(false);
      },
    });
  });
}

Page({
  data: {
    username: '朋友',
    dateLabel: '',
    greeting: '',
    summary: '',
    current: { ongoing: false } as CurrentSession,
    timerText: '00:00',
    progress: 0,
    groups: [] as DayGroup[],
    ready: false,
    loading: true,
    loadError: '',
  },

  onLoad() {
    this.refreshHeader();
  },

  onShow() {
    if (!getToken()) {
      wx.reLaunch({ url: '/pages/auth/index' });
      return;
    }
    const username = getUsername();
    this.setData({ username: username || '朋友' });
    this.refreshHeader();
    void this.load(true);
    this.startPolling();
  },

  onHide() {
    this.stopTimers();
  },

  onUnload() {
    this.stopTimers();
  },

  onPullDownRefresh() {
    void this.load(false).then(() => {
      wx.stopPullDownRefresh();
    });
  },

  refreshHeader() {
    this.setData({
      dateLabel: dateLabel(),
      greeting: greeting(),
    });
  },

  async load(showLoading: boolean) {
    if (showLoading) {
      this.setData({ loading: true, loadError: '' });
    }
    try {
      const current = await api<CurrentSession>('/api/records/current');
      const records = await api<RecordItem[]>('/api/records');
      if (!getToken()) {
        return;
      }
      this.apply(current, records || []);
      this.setData({ ready: true, loading: false, loadError: '' });
    } catch (error) {
      if (!getToken()) {
        return;
      }
      const message = errorMessage(error, '请稍后再试');
      if (showLoading || !this.data.ready) {
        this.setData({ ready: false, loading: false, loadError: message });
      } else {
        wx.showToast({ title: message, icon: 'none' });
      }
    }
  },

  apply(current: CurrentSession, records: RecordItem[]) {
    this.stopClock();
    this.setData({
      current: current,
      groups: buildGroups(records),
      summary: todaySummary(records),
      timerText: '00:00',
      progress: 0,
    });
    if (current.ongoing && current.record) {
      this.startClock(current.record);
    }
  },

  startClock(record: RecordItem) {
    this.stopClock();
    startMs = parseLocalTime(record.startTime);
    limitMs = parseLocalTime(record.autoEndAt);
    if (!isFinite(startMs) || !isFinite(limitMs)) {
      return;
    }
    this.paintClock();
    if (Date.now() < limitMs) {
      const page = this;
      clockTimer = setInterval(() => {
        page.paintClock();
      }, 1000);
    }
  },

  paintClock() {
    const now = Date.now();
    const span = Math.max(1, limitMs - startMs);
    const elapsed = Math.min(Math.max(0, now - startMs), span);
    this.setData({
      timerText: formatClock(elapsed),
      progress: Math.round(Math.min(100, (elapsed / span) * 100)),
    });
    if (now < limitMs) {
      return;
    }
    this.stopClock();
    if (Date.now() - autoRefreshAt < 2000) {
      return;
    }
    autoRefreshAt = Date.now();
    void this.load(false);
  },

  stopClock() {
    if (clockTimer !== null) {
      clearInterval(clockTimer);
      clockTimer = null;
    }
  },

  async onStart() {
    if (acting) {
      return;
    }
    acting = true;
    try {
      await api<RecordItem>('/api/records/start', { method: 'POST' });
      await this.load(false);
    } catch (error) {
      wx.showToast({ title: errorMessage(error), icon: 'none' });
    } finally {
      acting = false;
    }
  },

  async onEnd() {
    if (acting) {
      return;
    }
    acting = true;
    try {
      await api<RecordItem>('/api/records/end', { method: 'POST' });
      await this.load(false);
      wx.showToast({ title: '已记下这次排便', icon: 'success' });
    } catch (error) {
      wx.showToast({ title: errorMessage(error), icon: 'none' });
    } finally {
      acting = false;
    }
  },

  async onDelete(event: WechatMiniprogram.TouchEvent) {
    const id = recordIdOf(event);
    if (!id || acting) {
      return;
    }
    const confirmed = await confirmDelete();
    if (!confirmed) {
      return;
    }
    await this.deleteRecord(id);
  },

  async deleteRecord(id: number) {
    if (acting) {
      return;
    }
    acting = true;
    try {
      await api<void>('/api/records/' + id, { method: 'DELETE' });
      await this.load(false);
      wx.showToast({ title: '已删除这条记录', icon: 'success' });
    } catch (error) {
      wx.showToast({ title: errorMessage(error), icon: 'none' });
    } finally {
      acting = false;
    }
  },

  reload() {
    void this.load(true);
  },

  startPolling() {
    this.stopPolling();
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

  stopPolling() {
    if (pollTimer !== null) {
      clearInterval(pollTimer);
      pollTimer = null;
    }
  },

  stopTimers() {
    this.stopPolling();
    this.stopClock();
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
