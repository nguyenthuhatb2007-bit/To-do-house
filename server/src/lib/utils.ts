import crypto from 'node:crypto';

export const VN_TIMEZONE = 'Asia/Ho_Chi_Minh';

export function escapeHtml(input: string): string {
  return input
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function sha256Hex(raw: string): string {
  return crypto.createHash('sha256').update(raw).digest('hex');
}

export function generateSecureToken(): { raw: string; hash: string } {
  const raw = crypto.randomBytes(32).toString('hex');
  return { raw, hash: sha256Hex(raw) };
}

export function timingSafeEqualStr(a: string, b: string): boolean {
  const bufA = Buffer.from(a);
  const bufB = Buffer.from(b);
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

/** Returns YYYY-MM-DD in Asia/Ho_Chi_Minh timezone */
export function getVnDateStr(date: Date = new Date()): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: VN_TIMEZONE,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(date);
}

/** Converts YYYY-MM-DD to UTC midnight Date (matching Prisma @db.Date) */
export function parseDateOnlyUtc(dateStr: string): Date {
  const [y, m, d] = dateStr.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d));
}

/** Formats Prisma @db.Date (UTC midnight) back to YYYY-MM-DD */
export function formatDateOnlyUtc(date: Date): string {
  const y = date.getUTCFullYear();
  const m = String(date.getUTCMonth() + 1).padStart(2, '0');
  const d = String(date.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

/** Returns day of week in VN timezone: 0 = Sunday, 1 = Monday, ..., 4 = Thursday, 6 = Saturday */
export function getVnDayOfWeek(date: Date = new Date()): number {
  const vnDate = parseDateOnlyUtc(getVnDateStr(date));
  return vnDate.getUTCDay();
}

/** Returns ISO week bounds (Monday..Sunday) as YYYY-MM-DD in VN timezone */
export function getVnWeekBounds(date: Date = new Date()): { startStr: string; endStr: string } {
  const todayUtc = parseDateOnlyUtc(getVnDateStr(date));
  const dow = todayUtc.getUTCDay(); // 0=Sun..6=Sat
  const offsetToMonday = dow === 0 ? -6 : 1 - dow;
  const monday = new Date(todayUtc.getTime() + offsetToMonday * 86_400_000);
  const sunday = new Date(monday.getTime() + 6 * 86_400_000);
  return {
    startStr: formatDateOnlyUtc(monday),
    endStr: formatDateOnlyUtc(sunday),
  };
}

export function getDefaultDueDateStr(timeframe: 'daily' | 'weekly', now: Date = new Date()): string {
  if (timeframe === 'daily') {
    return getVnDateStr(now);
  }
  return getVnWeekBounds(now).endStr;
}

export const TIME_STR_REGEX = /^([01]\d|2[0-3]):[0-5]\d$/;

/** Validates optional HH:MM start/end timeline pair; returns Vietnamese error message or null */
export function getTimeRangeError(
  startTime: string | null | undefined,
  endTime: string | null | undefined,
): string | null {
  if (startTime && !TIME_STR_REGEX.test(startTime)) {
    return 'Giờ bắt đầu phải có định dạng HH:MM.';
  }
  if (endTime && !TIME_STR_REGEX.test(endTime)) {
    return 'Giờ kết thúc phải có định dạng HH:MM.';
  }
  if (endTime && !startTime) {
    return 'Vui lòng chọn giờ bắt đầu trước khi chọn giờ kết thúc.';
  }
  if (startTime && endTime && endTime <= startTime) {
    return 'Giờ kết thúc phải sau giờ bắt đầu.';
  }
  return null;
}
