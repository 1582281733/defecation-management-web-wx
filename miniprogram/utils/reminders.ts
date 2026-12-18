import { api, ReminderItem } from './api';

let seen: Record<number, boolean> = {};
let inFlight = false;

export function resetReminderSeen(): void {
  seen = {};
  inFlight = false;
}

export async function checkDue(onNotice: (item: ReminderItem) => void): Promise<number> {
  if (inFlight) {
    return 0;
  }
  inFlight = true;
  try {
    const items = await api<ReminderItem[]>('/api/notifications/due');
    const fresh: ReminderItem[] = [];
    (items || []).forEach((item) => {
      if (seen[item.id]) {
        return;
      }
      seen[item.id] = true;
      fresh.push(item);
    });
    fresh.forEach(onNotice);
    if (fresh.length) {
      await api<unknown>('/api/notifications/ack', {
        method: 'POST',
        body: { ids: fresh.map((item) => item.id) },
      });
    }
    return fresh.length;
  } catch (error) {
    // 离线或未登录时保持安静，下次轮询会再试
    return 0;
  } finally {
    inFlight = false;
  }
}
