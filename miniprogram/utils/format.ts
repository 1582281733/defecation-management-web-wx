import { RecordItem } from './api';

export interface RecordView {
  id: number;
  startClock: string;
  endClock: string;
  durationText: string;
  auto: boolean;
}

export interface DayGroup {
  day: string;
  title: string;
  items: RecordView[];
}

export function pad(value: number): string {
  return value < 10 ? '0' + value : String(value);
}

export function parseLocalTime(value?: string | null): number {
  if (!value) {
    return NaN;
  }
  const matched = /^(\d{4})-(\d{2})-(\d{2})[T ](\d{2}):(\d{2})(?::(\d{2}))?/.exec(value);
  if (!matched) {
    return NaN;
  }
  return new Date(
    Number(matched[1]),
    Number(matched[2]) - 1,
    Number(matched[3]),
    Number(matched[4]),
    Number(matched[5]),
    Number(matched[6] || 0)
  ).getTime();
}

export function clockText(value?: string | null): string {
  if (!value || value.length < 16) {
    return '--:--';
  }
  return value.slice(11, 19);
}

export function formatClock(ms: number): string {
  const total = Math.max(0, Math.floor(ms / 1000));
  return pad(Math.floor(total / 60)) + ':' + pad(total % 60);
}

export function durationText(seconds: number): string {
  const total = Math.max(0, Math.floor(Number(seconds) || 0));
  const minutes = Math.floor(total / 60);
  const remain = total % 60;
  if (minutes >= 60) {
    return '60 分钟';
  }
  if (minutes <= 0) {
    return remain + ' 秒';
  }
  if (remain === 0) {
    return minutes + ' 分钟';
  }
  return minutes + ' 分 ' + remain + ' 秒';
}

export function offsetLabel(minutes: number): string {
  if (minutes === 1440) {
    return '一天';
  }
  if (minutes === 2160) {
    return '一天半';
  }
  const hours = Math.floor(minutes / 60);
  const mins = minutes % 60;
  if (mins === 0) {
    return hours + '小时';
  }
  if (hours === 0) {
    return mins + '分钟';
  }
  return hours + '小时' + mins + '分钟';
}

export function greeting(): string {
  const hour = new Date().getHours();
  if (hour < 5) {
    return '夜深了';
  }
  if (hour < 11) {
    return '早上好';
  }
  if (hour < 14) {
    return '中午好';
  }
  if (hour < 18) {
    return '下午好';
  }
  return '晚上好';
}

export function dateLabel(): string {
  const now = new Date();
  const weeks = ['周日', '周一', '周二', '周三', '周四', '周五', '周六'];
  return (now.getMonth() + 1) + '月' + now.getDate() + '日 · ' + weeks[now.getDay()];
}

export function todayKey(): string {
  const now = new Date();
  return now.getFullYear() + '-' + pad(now.getMonth() + 1) + '-' + pad(now.getDate());
}

export function todaySummary(records: RecordItem[]): string {
  const key = todayKey();
  const items = records.filter((record) => String(record.endTime || '').slice(0, 10) === key);
  if (!items.length) {
    return '今天还没有记录';
  }
  const seconds = items.reduce((sum, record) => sum + Number(record.durationSeconds || 0), 0);
  return '今天 ' + items.length + ' 次 · ' + durationText(seconds);
}

export function dayTitle(isoDay: string): string {
  const parts = isoDay.split('-');
  if (parts.length !== 3) {
    return isoDay;
  }
  const target = new Date(Number(parts[0]), Number(parts[1]) - 1, Number(parts[2]));
  const now = new Date();
  const startToday = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const diff = Math.round((startToday.getTime() - target.getTime()) / 86400000);
  if (diff === 0) {
    return '今天';
  }
  if (diff === 1) {
    return '昨天';
  }
  const weeks = ['周日', '周一', '周二', '周三', '周四', '周五', '周六'];
  return (target.getMonth() + 1) + '月' + target.getDate() + '日 · ' + weeks[target.getDay()];
}

export function buildGroups(records: RecordItem[]): DayGroup[] {
  const groups: DayGroup[] = [];
  const index: Record<string, DayGroup> = {};
  records.forEach((record) => {
    const day = String(record.endTime || record.startTime || '').slice(0, 10);
    if (!index[day]) {
      index[day] = { day: day, title: dayTitle(day), items: [] };
      groups.push(index[day]);
    }
    index[day].items.push({
      id: record.id,
      startClock: clockText(record.startTime),
      endClock: clockText(record.endTime),
      durationText: durationText(record.durationSeconds),
      auto: record.status === 'AUTO_COMPLETED',
    });
  });
  return groups;
}

export function initialOf(name: string): string {
  const text = (name || '舒').trim();
  return text.slice(0, 1) || '舒';
}
