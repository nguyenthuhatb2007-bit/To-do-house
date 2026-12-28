import { prisma } from '../lib/prisma.js';
import { env } from '../lib/env.js';
import {
  formatDateOnlyUtc,
  getVnDateStr,
  getVnDayOfWeek,
  getVnWeekBounds,
  parseDateOnlyUtc,
} from '../lib/utils.js';
import {
  buildImportantTasksAlertEmail,
  sendEmail,
  type AlertTaskItem,
  type EmailPayload,
} from './email.js';

export interface AlertJobResult {
  dateVn: string;
  includeWeekly: boolean;
  candidates: number;
  sent: number;
  failed: number;
}

export interface AlertCandidateUser {
  id: number;
  email: string;
  displayName: string;
  tasks: Array<{
    title: string;
    timeframe: 'daily' | 'weekly';
    dueDate: Date;
  }>;
}

export interface AlertJobDeps {
  findCandidates?: (params: {
    todayUtc: Date;
    weekEndUtc: Date;
    includeWeekly: boolean;
  }) => Promise<AlertCandidateUser[]>;
  markSent?: (userId: number, todayUtc: Date) => Promise<void>;
  sendMail?: (payload: EmailPayload) => Promise<void>;
}

async function defaultFindCandidates(params: {
  todayUtc: Date;
  weekEndUtc: Date;
  includeWeekly: boolean;
}): Promise<AlertCandidateUser[]> {
  const timeframeConditions = params.includeWeekly
    ? [
        { timeframe: 'daily' as const, dueDate: { lte: params.todayUtc } },
        { timeframe: 'weekly' as const, dueDate: { lte: params.weekEndUtc } },
      ]
    : [{ timeframe: 'daily' as const, dueDate: { lte: params.todayUtc } }];

  return prisma.user.findMany({
    where: {
      emailAlertsEnabled: true,
      OR: [{ lastAlertSentDate: null }, { lastAlertSentDate: { lt: params.todayUtc } }],
    },
    select: {
      id: true,
      email: true,
      displayName: true,
      tasks: {
        where: {
          priority: 'important',
          completedAt: null,
          OR: timeframeConditions,
        },
        select: {
          title: true,
          timeframe: true,
          dueDate: true,
        },
        orderBy: [{ dueDate: 'asc' }, { createdAt: 'asc' }],
      },
    },
  });
}

export async function runDailyImportantAlerts(
  now: Date = new Date(),
  deps: AlertJobDeps = {},
): Promise<AlertJobResult> {
  const todayStr = getVnDateStr(now);
  const todayUtc = parseDateOnlyUtc(todayStr);
  const weekEndUtc = parseDateOnlyUtc(getVnWeekBounds(now).endStr);
  const includeWeekly = getVnDayOfWeek(now) === 4; // Thursday (2 days before weekend)

  const findCandidates = deps.findCandidates ?? defaultFindCandidates;
  const markSent =
    deps.markSent ??
    (async (userId: number, dateUtc: Date) => {
      await prisma.user.update({
        where: { id: userId },
        data: { lastAlertSentDate: dateUtc },
      });
    });
  const sendMail = deps.sendMail ?? sendEmail;

  const eligibleUsers = await findCandidates({ todayUtc, weekEndUtc, includeWeekly });
  const usersWithPending = eligibleUsers.filter((u) => u.tasks.length > 0);
  let sent = 0;
  let failed = 0;

  for (const user of usersWithPending) {
    const dailyTasks: AlertTaskItem[] = [];
    const weeklyTasks: AlertTaskItem[] = [];

    for (const task of user.tasks) {
      const dueDateStr = formatDateOnlyUtc(task.dueDate);
      const item: AlertTaskItem = {
        title: task.title,
        dueDateStr,
        isOverdue: dueDateStr < todayStr,
      };
      if (task.timeframe === 'weekly') weeklyTasks.push(item);
      else dailyTasks.push(item);
    }

    try {
      const content = buildImportantTasksAlertEmail({
        displayName: user.displayName,
        dailyTasks,
        weeklyTasks,
        appUrl: env.clientUrl,
      });
      await sendMail({ to: user.email, ...content });
      await markSent(user.id, todayUtc);
      sent++;
    } catch (err) {
      failed++;
      console.error(`[AlertJob] Failed to send alert email to user #${user.id}:`, err);
    }
  }

  return {
    dateVn: todayStr,
    includeWeekly,
    candidates: usersWithPending.length,
    sent,
    failed,
  };
}
