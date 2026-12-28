import test from 'node:test';
import assert from 'node:assert/strict';
import { runDailyImportantAlerts, type AlertCandidateUser } from '../src/services/alertJob.js';
import type { EmailPayload } from '../src/services/email.js';
import { formatDateOnlyUtc, parseDateOnlyUtc } from '../src/lib/utils.js';

test('non-Thursday 21:00 VN alert sends daily-only email, marks overdue, skips empty users', async () => {
  // 2026-12-27 21:00 VN (Sunday) == 2026-12-27T14:00:00Z
  const sundayNight = new Date('2026-12-27T14:00:00Z');
  const sentEmails: EmailPayload[] = [];
  const markedUserIds: Array<{ userId: number; dateStr: string }> = [];
  let capturedQuery: { todayUtc: Date; weekEndUtc: Date; includeWeekly: boolean } | null = null;

  const result = await runDailyImportantAlerts(sundayNight, {
    findCandidates: async (params) => {
      capturedQuery = params;
      return [
        {
          id: 1,
          email: 'alice@example.com',
          displayName: 'Alice <script>x</script>',
          tasks: [
            { title: 'Nộp báo cáo <b>gấp</b>', timeframe: 'daily', dueDate: parseDateOnlyUtc('2026-12-27') },
            { title: 'Trả lời khách hàng', timeframe: 'daily', dueDate: parseDateOnlyUtc('2026-12-25') },
          ],
        },
        {
          id: 2,
          email: 'bob@example.com',
          displayName: 'Bob',
          tasks: [], // Completed all important tasks -> must be skipped
        },
      ];
    },
    sendMail: async (payload) => {
      sentEmails.push(payload);
    },
    markSent: async (userId, todayUtc) => {
      markedUserIds.push({ userId, dateStr: formatDateOnlyUtc(todayUtc) });
    },
  });

  assert.equal(capturedQuery!.includeWeekly, false);
  assert.equal(formatDateOnlyUtc(capturedQuery!.todayUtc), '2026-12-27');
  assert.deepEqual(result, {
    dateVn: '2026-12-27',
    includeWeekly: false,
    candidates: 1,
    sent: 1,
    failed: 0,
  });
  assert.equal(sentEmails.length, 1);
  assert.equal(sentEmails[0].to, 'alice@example.com');
  assert.ok(!sentEmails[0].subject.includes('cuối tuần'));
  assert.ok(sentEmails[0].html.includes('Quá hạn: 2026-12-25'));
  assert.ok(!sentEmails[0].html.includes('<script>'));
  assert.ok(sentEmails[0].html.includes('&lt;b&gt;gấp&lt;/b&gt;'));
  assert.deepEqual(markedUserIds, [{ userId: 1, dateStr: '2026-12-27' }]);
});

test('Thursday 21:00 VN alert merges daily + weekly important tasks into ONE email', async () => {
  // 2026-12-24 21:00 VN (Thursday) == 2026-12-24T14:00:00Z
  const thursdayNight = new Date('2026-12-24T14:00:00Z');
  const sentEmails: EmailPayload[] = [];
  let capturedWeekEnd = '';

  const result = await runDailyImportantAlerts(thursdayNight, {
    findCandidates: async (params) => {
      assert.equal(params.includeWeekly, true);
      capturedWeekEnd = formatDateOnlyUtc(params.weekEndUtc);
      return [
        {
          id: 10,
          email: 'both@example.com',
          displayName: 'Minh',
          tasks: [
            { title: 'Review PR hôm nay', timeframe: 'daily', dueDate: parseDateOnlyUtc('2026-12-24') },
            { title: 'Hoàn thành Sprint tuần', timeframe: 'weekly', dueDate: parseDateOnlyUtc('2026-12-27') },
          ],
        },
        {
          id: 11,
          email: 'weeklyonly@example.com',
          displayName: 'Lan',
          tasks: [
            { title: 'Tổng kết KPI tuần', timeframe: 'weekly', dueDate: parseDateOnlyUtc('2026-12-27') },
          ],
        },
      ];
    },
    sendMail: async (payload) => {
      sentEmails.push(payload);
    },
    markSent: async () => {},
  });

  assert.equal(capturedWeekEnd, '2026-12-27');
  assert.equal(result.includeWeekly, true);
  assert.equal(result.sent, 2);
  assert.equal(sentEmails.length, 2); // 1 merged email per user (NOT 2 emails for user #10!)

  const bothMail = sentEmails[0];
  assert.ok(bothMail.subject.includes('cuối tuần'));
  assert.ok(bothMail.html.includes('Công việc quan trọng trong ngày (1)'));
  assert.ok(bothMail.html.includes('Công việc quan trọng trong tuần'));
  assert.ok(bothMail.text.includes('Review PR hôm nay'));
  assert.ok(bothMail.text.includes('Hoàn thành Sprint tuần'));

  const weeklyOnlyMail = sentEmails[1];
  assert.ok(!weeklyOnlyMail.html.includes('Công việc quan trọng trong ngày'));
  assert.ok(weeklyOnlyMail.html.includes('Công việc quan trọng trong tuần'));
});

test('fault isolation & idempotency: failed SMTP for user A does not block user B and leaves user A retryable', async () => {
  const day = new Date('2026-12-27T14:00:00Z');
  const sentTo: string[] = [];
  const lastSentByUser = new Map<number, string>();

  const dbUsers: AlertCandidateUser[] = [
    {
      id: 100,
      email: 'broken@example.com',
      displayName: 'Broken SMTP',
      tasks: [{ title: 'Task A', timeframe: 'daily', dueDate: parseDateOnlyUtc('2026-12-27') }],
    },
    {
      id: 101,
      email: 'healthy@example.com',
      displayName: 'Healthy User',
      tasks: [{ title: 'Task B', timeframe: 'daily', dueDate: parseDateOnlyUtc('2026-12-27') }],
    },
  ];

  let failFirstUser = true;
  const mockFind = async ({ todayUtc }: { todayUtc: Date }) => {
    const todayStr = formatDateOnlyUtc(todayUtc);
    return dbUsers.filter((u) => {
      const prev = lastSentByUser.get(u.id);
      return !prev || prev < todayStr;
    });
  };
  const mockMarkSent = async (userId: number, todayUtc: Date) => {
    lastSentByUser.set(userId, formatDateOnlyUtc(todayUtc));
  };
  const mockSend = async (payload: EmailPayload) => {
    if (failFirstUser && payload.to === 'broken@example.com') {
      throw new Error('SMTP connection reset');
    }
    sentTo.push(payload.to);
  };

  // Run 1: user 100 fails, user 101 succeeds
  const run1 = await runDailyImportantAlerts(day, {
    findCandidates: mockFind,
    markSent: mockMarkSent,
    sendMail: mockSend,
  });
  assert.deepEqual(run1, {
    dateVn: '2026-12-27',
    includeWeekly: false,
    candidates: 2,
    sent: 1,
    failed: 1,
  });
  assert.deepEqual(sentTo, ['healthy@example.com']);
  assert.equal(lastSentByUser.get(100), undefined); // Not stamped -> retryable
  assert.equal(lastSentByUser.get(101), '2026-12-27');

  // Run 2 (retry same day after SMTP recovers): ONLY user 100 gets sent; user 101 is NOT spammed again!
  failFirstUser = false;
  const run2 = await runDailyImportantAlerts(day, {
    findCandidates: mockFind,
    markSent: mockMarkSent,
    sendMail: mockSend,
  });
  assert.deepEqual(run2, {
    dateVn: '2026-12-27',
    includeWeekly: false,
    candidates: 1,
    sent: 1,
    failed: 0,
  });
  assert.deepEqual(sentTo, ['healthy@example.com', 'broken@example.com']);

  // Run 3 (duplicate trigger same day): 0 sent!
  const run3 = await runDailyImportantAlerts(day, {
    findCandidates: mockFind,
    markSent: mockMarkSent,
    sendMail: mockSend,
  });
  assert.deepEqual(run3, {
    dateVn: '2026-12-27',
    includeWeekly: false,
    candidates: 0,
    sent: 0,
    failed: 0,
  });
});
