export function pad2(n: number): string {
  return String(n).padStart(2, '0');
}

export function toDateKey(date: Date = new Date()): string {
  return `${date.getFullYear()}-${pad2(date.getMonth() + 1)}-${pad2(date.getDate())}`;
}

export function toMonthKey(date: Date = new Date()): string {
  return `${date.getFullYear()}-${pad2(date.getMonth() + 1)}`;
}

export function getPrevMonthKey(monthKey: string): string {
  const [yStr, mStr] = monthKey.split('-');
  const y = Number(yStr);
  const m = Number(mStr);
  if (m <= 1) {
    return `${y - 1}-12`;
  }
  return `${y}-${pad2(m - 1)}`;
}

export function getNextMonthKey(monthKey: string): string {
  const [yStr, mStr] = monthKey.split('-');
  const y = Number(yStr);
  const m = Number(mStr);
  if (m >= 12) {
    return `${y + 1}-01`;
  }
  return `${y}-${pad2(m + 1)}`;
}

export function getDaysInMonth(monthKey: string): number {
  const [yStr, mStr] = monthKey.split('-');
  const y = Number(yStr);
  const m = Number(mStr);
  return new Date(y, m, 0).getDate();
}

export function formatMonthJa(monthKey: string): string {
  const [yStr, mStr] = monthKey.split('-');
  return `${Number(yStr)}年${Number(mStr)}月`;
}

export function formatDateJa(dateKey: string): string {
  const parts = dateKey.split('-');
  if (parts.length !== 3) return dateKey;
  const y = Number(parts[0]);
  const m = Number(parts[1]);
  const d = Number(parts[2]);
  const dt = new Date(y, m - 1, d);
  const weekdays = ['日', '月', '火', '水', '木', '金', '土'];
  const wd = weekdays[dt.getDay()] ?? '';
  return `${y}年${m}月${d}日（${wd}）`;
}

export function formatShortDateJa(dateKey: string): string {
  const parts = dateKey.split('-');
  if (parts.length !== 3) return dateKey;
  return `${Number(parts[1])}月${Number(parts[2])}日`;
}

export function formatTimeJa(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  return `${pad2(d.getHours())}:${pad2(d.getMinutes())}`;
}

export function formatDateTimeJa(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return `${d.getFullYear()}年${d.getMonth() + 1}月${d.getDate()}日 ${pad2(d.getHours())}:${pad2(d.getMinutes())}`;
}

export function daysBetweenDateKeys(olderKey: string, newerKey: string): number {
  const [oy, om, od] = olderKey.split('-').map(Number);
  const [ny, nm, nd] = newerKey.split('-').map(Number);
  const older = Date.UTC(oy, om - 1, od);
  const newer = Date.UTC(ny, nm - 1, nd);
  return Math.round((newer - older) / (24 * 60 * 60 * 1000));
}

export function offsetDate(base: Date, daysDelta: number, hour = 19, minute = 30): Date {
  const d = new Date(base.getFullYear(), base.getMonth(), base.getDate() + daysDelta, hour, minute, 0, 0);
  return d;
}

export function makeMonthDate(monthKey: string, day: number, hour = 19, minute = 30): Date {
  const [y, m] = monthKey.split('-').map(Number);
  const maxDay = getDaysInMonth(monthKey);
  const clampedDay = Math.min(Math.max(1, day), maxDay);
  return new Date(y, m - 1, clampedDay, hour, minute, 0, 0);
}
