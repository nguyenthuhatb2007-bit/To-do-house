import test from 'node:test';
import assert from 'node:assert/strict';
import {
  computeCappedReward,
  getBasePoints,
  getRemainingLockSeconds,
  getUserRank,
  shouldResetEligibility,
} from '../src/services/reward.js';
import {
  escapeHtml,
  getDefaultDueDateStr,
  getTimeRangeError,
  getVnDateStr,
  getVnDayOfWeek,
  getVnWeekBounds,
  sha256Hex,
  timingSafeEqualStr,
} from '../src/lib/utils.js';
import { buildImportantTasksAlertEmail } from '../src/services/email.js';

test('base points follow spec reward table (1 pt = 100 coins)', () => {
  assert.equal(getBasePoints('important', 'daily'), 2);
  assert.equal(getBasePoints('important', 'weekly'), 14);
  assert.equal(getBasePoints('normal', 'daily'), 1);
  assert.equal(getBasePoints('normal', 'weekly'), 7);
});

test('daily and weekly anti-farming caps clamp rewards accurately', () => {
  const r1 = computeCappedReward('important', 'daily', 0);
  assert.equal(r1.awardedPoints, 2);
  assert.equal(r1.awardedCoins, 200);
  assert.equal(r1.capReached, false);

  // 9/10 daily points already used -> 2pt task gets clamped to 1pt (100 coins)
  const r2 = computeCappedReward('important', 'daily', 9);
  assert.equal(r2.awardedPoints, 1);
  assert.equal(r2.awardedCoins, 100);
  assert.equal(r2.capReached, true);

  // 10/10 daily points used -> 0 reward
  const r3 = computeCappedReward('normal', 'daily', 10);
  assert.equal(r3.awardedPoints, 0);
  assert.equal(r3.awardedCoins, 0);
  assert.equal(r3.capReached, true);

  // Weekly cap 28 pts -> 21/28 used -> 14pt task clamped to 7pt (700 coins)
  const r4 = computeCappedReward('important', 'weekly', 21);
  assert.equal(r4.awardedPoints, 7);
  assert.equal(r4.awardedCoins, 700);
  assert.equal(r4.capReached, true);
});

test('5-minute lock and upgrade reset anti-farming rules', () => {
  const created = new Date('2026-12-25T10:00:00Z');
  assert.equal(getRemainingLockSeconds(created, new Date('2026-12-25T10:00:00Z')), 300);
  assert.equal(getRemainingLockSeconds(created, new Date('2026-12-25T10:04:30Z')), 30);
  assert.equal(getRemainingLockSeconds(created, new Date('2026-12-25T10:05:00Z')), 0);
  assert.equal(getRemainingLockSeconds(created, new Date('2026-12-25T10:10:00Z')), 0);

  // Upgrading resets lock; keeping or downgrading does NOT reset lock
  assert.equal(shouldResetEligibility('normal', 'important', 'daily', 'daily'), true);
  assert.equal(shouldResetEligibility('normal', 'normal', 'daily', 'weekly'), true);
  assert.equal(shouldResetEligibility('important', 'normal', 'weekly', 'daily'), false);
  assert.equal(shouldResetEligibility('important', 'important', 'daily', 'daily'), false);
});

test('VN timezone date & ISO week bounds handle 00:30 AM VN without UTC drift', () => {
  // 2026-12-24T17:30:00Z is 2026-12-25 00:30:00 Asia/Ho_Chi_Minh (Friday)
  const vnEarlyMorning = new Date('2026-12-24T17:30:00Z');
  assert.equal(getVnDateStr(vnEarlyMorning), '2026-12-25');
  assert.equal(getVnDayOfWeek(vnEarlyMorning), 5); // Friday
  assert.deepEqual(getVnWeekBounds(vnEarlyMorning), {
    startStr: '2026-12-21', // Monday
    endStr: '2026-12-27', // Sunday
  });
  assert.equal(getDefaultDueDateStr('daily', vnEarlyMorning), '2026-12-25');
  assert.equal(getDefaultDueDateStr('weekly', vnEarlyMorning), '2026-12-27');

  // Thursday 21:00 VN = 14:00 UTC -> day of week is 4
  const vnThursdayNight = new Date('2026-12-24T14:00:00Z');
  assert.equal(getVnDayOfWeek(vnThursdayNight), 4);
});

test('HTML escaping prevents injection in email alerts', () => {
  assert.equal(escapeHtml('<img src=x onerror="alert(1)">'), '&lt;img src=x onerror=&quot;alert(1)&quot;&gt;');
  const mail = buildImportantTasksAlertEmail({
    displayName: '<b>An</b>',
    dailyTasks: [{ title: '<script>xss()</script>', dueDateStr: '2026-12-25', isOverdue: false }],
    weeklyTasks: [{ title: 'Finish "Q4" & deploy', dueDateStr: '2026-12-27', isOverdue: false }],
    appUrl: 'https://todo-house.example.com',
  });
  assert.ok(!mail.html.includes('<script>'));
  assert.ok(mail.html.includes('&lt;script&gt;xss()&lt;/script&gt;'));
  assert.ok(mail.html.includes('&lt;b&gt;An&lt;/b&gt;'));
  assert.ok(mail.subject.includes('cuối tuần'));
});

test('security helpers and rank thresholds', () => {
  assert.equal(sha256Hex('abc').length, 64);
  assert.equal(timingSafeEqualStr('secret-123', 'secret-123'), true);
  assert.equal(timingSafeEqualStr('secret-123', 'secret-124'), false);
  assert.equal(timingSafeEqualStr('short', 'longer'), false);
  assert.equal(getUserRank(0), 'Tân Thủ');
  assert.equal(getUserRank(10), 'Người Chăm Chỉ');
  assert.equal(getUserRank(60), 'Kiến Trúc Sư');
  assert.equal(getUserRank(150), 'Chủ Biệt Thự');
});

test('task timeline validation checks HH:MM bounds and start < end', () => {
  assert.equal(getTimeRangeError(null, null), null);
  assert.equal(getTimeRangeError('09:00', null), null);
  assert.equal(getTimeRangeError('09:00', '10:30'), null);
  assert.ok(getTimeRangeError(null, '10:00') !== null);
  assert.ok(getTimeRangeError('10:00', '10:00') !== null);
  assert.ok(getTimeRangeError('11:00', '09:30') !== null);
  assert.ok(getTimeRangeError('25:00', null) !== null);
});
