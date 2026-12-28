import { Router } from 'express';
import { z } from 'zod';
import { prisma } from '../lib/prisma.js';
import { logActivity } from '../services/activity.js';
import {
  formatDateOnlyUtc,
  getDefaultDueDateStr,
  getVnDateStr,
  getVnWeekBounds,
  parseDateOnlyUtc,
} from '../lib/utils.js';
import {
  COINS_PER_POINT,
  DAILY_POINT_CAP,
  WEEKLY_POINT_CAP,
  computeCappedReward,
  getBasePoints,
  getRemainingLockSeconds,
  getUserRank,
  shouldResetEligibility,
} from '../services/reward.js';
import { HttpError, asyncHandler, requireAuth, validateBody } from '../middleware/http.js';

const router = Router();

const dateStrRegex = /^\d{4}-\d{2}-\d{2}$/;
const timeStrRegex = /^([01]\d|2[0-3]):[0-5]\d$/;

function validateTimeRange(
  startTime: string | null | undefined,
  endTime: string | null | undefined,
  ctx: z.RefinementCtx,
) {
  if (endTime && !startTime) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      path: ['startTime'],
      message: 'Vui lòng chọn giờ bắt đầu trước khi chọn giờ kết thúc.',
    });
    return;
  }
  if (startTime && endTime && endTime <= startTime) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      path: ['endTime'],
      message: 'Giờ kết thúc phải sau giờ bắt đầu.',
    });
  }
}

const createTaskSchema = z
  .object({
    title: z
      .string()
      .trim()
      .min(1, 'Vui lòng nhập tên công việc.')
      .max(255, 'Tên công việc tối đa 255 ký tự.'),
    priority: z.enum(['important', 'normal']),
    timeframe: z.enum(['daily', 'weekly']),
    dueDate: z.string().regex(dateStrRegex, 'Định dạng ngày phải là YYYY-MM-DD.').optional(),
    startTime: z
      .string()
      .regex(timeStrRegex, 'Giờ bắt đầu phải có định dạng HH:MM.')
      .nullable()
      .optional(),
    endTime: z
      .string()
      .regex(timeStrRegex, 'Giờ kết thúc phải có định dạng HH:MM.')
      .nullable()
      .optional(),
  })
  .superRefine((d, ctx) => validateTimeRange(d.startTime, d.endTime, ctx));

const updateTaskSchema = z
  .object({
    title: z.string().trim().min(1, 'Tên công việc không được để trống.').max(255).optional(),
    priority: z.enum(['important', 'normal']).optional(),
    timeframe: z.enum(['daily', 'weekly']).optional(),
    dueDate: z.string().regex(dateStrRegex, 'Định dạng ngày phải là YYYY-MM-DD.').optional(),
    startTime: z
      .string()
      .regex(timeStrRegex, 'Giờ bắt đầu phải có định dạng HH:MM.')
      .nullable()
      .optional(),
    endTime: z
      .string()
      .regex(timeStrRegex, 'Giờ kết thúc phải có định dạng HH:MM.')
      .nullable()
      .optional(),
  })
  .refine(
    (d) =>
      d.title !== undefined ||
      d.priority !== undefined ||
      d.timeframe !== undefined ||
      d.dueDate !== undefined ||
      d.startTime !== undefined ||
      d.endTime !== undefined,
    { message: 'Không có trường nào để cập nhật.' },
  );

function parseIdParam(raw: string | string[] | undefined): number {
  const str = Array.isArray(raw) ? raw[0] : raw;
  const id = Number(str);
  if (!Number.isInteger(id) || id <= 0) {
    throw new HttpError(400, 'INVALID_ID', 'ID công việc không hợp lệ.');
  }
  return id;
}

function serializeTask(
  t: {
    id: number;
    title: string;
    priority: 'important' | 'normal';
    timeframe: 'daily' | 'weekly';
    dueDate: Date;
    startTime: string | null;
    endTime: string | null;
    eligibleAt: Date;
    completedAt: Date | null;
    completedDateVn: Date | null;
    awardedPoints: number;
    awardedCoins: number;
    createdAt: Date;
  },
  todayStr: string,
  now: Date,
) {
  const dueDateStr = formatDateOnlyUtc(t.dueDate);
  const basePoints = getBasePoints(t.priority, t.timeframe);
  return {
    id: t.id,
    title: t.title,
    priority: t.priority,
    timeframe: t.timeframe,
    dueDate: dueDateStr,
    startTime: t.startTime,
    endTime: t.endTime,
    isOverdue: !t.completedAt && dueDateStr < todayStr,
    eligibleAt: t.eligibleAt.toISOString(),
    remainingLockSeconds: t.completedAt ? 0 : getRemainingLockSeconds(t.eligibleAt, now),
    basePoints,
    baseCoins: basePoints * COINS_PER_POINT,
    completedAt: t.completedAt ? t.completedAt.toISOString() : null,
    awardedPoints: t.awardedPoints,
    awardedCoins: t.awardedCoins,
    createdAt: t.createdAt.toISOString(),
  };
}

router.get(
  '/',
  requireAuth,
  asyncHandler(async (req, res) => {
    const userId = req.userId!;
    const status = req.query.status === 'completed' ? 'completed' : 'active';
    const now = new Date();
    const todayStr = getVnDateStr(now);
    const todayUtc = parseDateOnlyUtc(todayStr);
    const { startStr, endStr } = getVnWeekBounds(now);

    const [tasks, dailyAgg, weeklyAgg] = await Promise.all([
      prisma.task.findMany({
        where: {
          userId,
          completedAt: status === 'completed' ? { not: null } : null,
        },
        orderBy:
          status === 'completed'
            ? [{ completedAt: 'desc' }]
            : [{ priority: 'asc' }, { dueDate: 'asc' }, { createdAt: 'desc' }],
        take: status === 'completed' ? 50 : 200,
      }),
      prisma.task.aggregate({
        where: { userId, timeframe: 'daily', completedDateVn: todayUtc },
        _sum: { awardedPoints: true },
      }),
      prisma.task.aggregate({
        where: {
          userId,
          timeframe: 'weekly',
          completedDateVn: {
            gte: parseDateOnlyUtc(startStr),
            lte: parseDateOnlyUtc(endStr),
          },
        },
        _sum: { awardedPoints: true },
      }),
    ]);

    res.json({
      tasks: tasks.map((t) => serializeTask(t, todayStr, now)),
      caps: {
        dailyUsedPoints: dailyAgg._sum.awardedPoints ?? 0,
        dailyPointCap: DAILY_POINT_CAP,
        weeklyUsedPoints: weeklyAgg._sum.awardedPoints ?? 0,
        weeklyPointCap: WEEKLY_POINT_CAP,
      },
    });
  }),
);

router.post(
  '/',
  requireAuth,
  validateBody(createTaskSchema),
  asyncHandler(async (req, res) => {
    const userId = req.userId!;
    const { title, priority, timeframe, dueDate, startTime, endTime } = req.body as z.infer<
      typeof createTaskSchema
    >;
    const now = new Date();
    const todayStr = getVnDateStr(now);
    const resolvedDueStr = dueDate ?? getDefaultDueDateStr(timeframe, now);

    const task = await prisma.task.create({
      data: {
        userId,
        title,
        priority,
        timeframe,
        dueDate: parseDateOnlyUtc(resolvedDueStr),
        startTime: startTime ?? null,
        endTime: endTime ?? null,
        eligibleAt: now,
      },
    });

    logActivity(
      userId,
      'task',
      'task_create',
      `Tạo công việc "${title}" (${priority === 'important' ? 'Quan trọng' : 'Bình thường'})`,
      { taskId: task.id, priority, timeframe, dueDate: resolvedDueStr },
    );

    res.status(201).json({ task: serializeTask(task, todayStr, now) });
  }),
);

router.patch(
  '/:id',
  requireAuth,
  validateBody(updateTaskSchema),
  asyncHandler(async (req, res) => {
    const userId = req.userId!;
    const id = parseIdParam(req.params.id);
    const body = req.body as z.infer<typeof updateTaskSchema>;
    const now = new Date();
    const todayStr = getVnDateStr(now);

    const existing = await prisma.task.findFirst({
      where: { id, userId, completedAt: null },
    });
    if (!existing) {
      throw new HttpError(404, 'TASK_NOT_FOUND', 'Không tìm thấy công việc chưa hoàn thành.');
    }

    const nextPriority = body.priority ?? existing.priority;
    const nextTimeframe = body.timeframe ?? existing.timeframe;
    const resetLock = shouldResetEligibility(
      existing.priority,
      nextPriority,
      existing.timeframe,
      nextTimeframe,
    );

    const nextDueDate =
      body.dueDate !== undefined
        ? parseDateOnlyUtc(body.dueDate)
        : body.timeframe && body.timeframe !== existing.timeframe
          ? parseDateOnlyUtc(getDefaultDueDateStr(nextTimeframe, now))
          : existing.dueDate;

    const nextStartTime = body.startTime !== undefined ? body.startTime : existing.startTime;
    const nextEndTime =
      body.endTime !== undefined
        ? body.endTime
        : body.startTime === null
          ? null
          : existing.endTime;

    if (nextEndTime && !nextStartTime) {
      throw new HttpError(400, 'VALIDATION_ERROR', 'Vui lòng chọn giờ bắt đầu trước khi chọn giờ kết thúc.');
    }
    if (nextStartTime && nextEndTime && nextEndTime <= nextStartTime) {
      throw new HttpError(400, 'VALIDATION_ERROR', 'Giờ kết thúc phải sau giờ bắt đầu.');
    }

    const updated = await prisma.task.update({
      where: { id: existing.id },
      data: {
        title: body.title ?? existing.title,
        priority: nextPriority,
        timeframe: nextTimeframe,
        dueDate: nextDueDate,
        startTime: nextStartTime,
        endTime: nextEndTime,
        ...(resetLock ? { eligibleAt: now } : {}),
      },
    });

    logActivity(userId, 'task', 'task_update', `Cập nhật công việc "${updated.title}"`, {
      taskId: updated.id,
      priority: updated.priority,
      timeframe: updated.timeframe,
    });

    res.json({
      task: serializeTask(updated, todayStr, now),
      lockReset: resetLock,
    });
  }),
);

router.delete(
  '/:id',
  requireAuth,
  asyncHandler(async (req, res) => {
    const userId = req.userId!;
    const id = parseIdParam(req.params.id);

    const existing = await prisma.task.findFirst({
      where: { id, userId, completedAt: null },
      select: { id: true, title: true },
    });
    if (!existing) {
      throw new HttpError(404, 'TASK_NOT_FOUND', 'Không tìm thấy công việc chưa hoàn thành để xóa.');
    }

    await prisma.task.delete({ where: { id: existing.id } });
    logActivity(userId, 'task', 'task_delete', `Xóa công việc "${existing.title}"`, {
      taskId: existing.id,
    });

    res.json({ message: 'Đã xóa công việc.' });
  }),
);

router.post(
  '/:id/complete',
  requireAuth,
  asyncHandler(async (req, res) => {
    const userId = req.userId!;
    const id = parseIdParam(req.params.id);
    const now = new Date();
    const todayStr = getVnDateStr(now);
    const todayUtc = parseDateOnlyUtc(todayStr);
    const { startStr, endStr } = getVnWeekBounds(now);

    const result = await prisma.$transaction(async (tx) => {
      // Lock the user's row to serialize concurrent complete requests and cap checks
      const lockedUsers = await tx.$queryRaw<Array<{ id: number; total_points: number; coins: number }>>`
        SELECT id, total_points, coins FROM users WHERE id = ${userId} FOR UPDATE
      `;
      const lockedUser = lockedUsers[0];
      if (!lockedUser) {
        throw new HttpError(401, 'UNAUTHORIZED', 'Tài khoản không tồn tại.');
      }

      const task = await tx.task.findFirst({
        where: { id, userId },
      });
      if (!task) {
        throw new HttpError(404, 'TASK_NOT_FOUND', 'Không tìm thấy công việc.');
      }
      if (task.completedAt) {
        throw new HttpError(409, 'ALREADY_COMPLETED', 'Công việc này đã được hoàn thành trước đó.');
      }

      const remainingSeconds = getRemainingLockSeconds(task.eligibleAt, now);
      if (remainingSeconds > 0) {
        throw new HttpError(
          422,
          'TASK_TOO_NEW',
          `Vui lòng đợi thêm ${remainingSeconds} giây để hoàn thành công việc này.`,
          { remainingSeconds },
        );
      }

      const usedAgg = await tx.task.aggregate({
        where:
          task.timeframe === 'daily'
            ? { userId, timeframe: 'daily', completedDateVn: todayUtc }
            : {
              userId,
              timeframe: 'weekly',
              completedDateVn: {
                gte: parseDateOnlyUtc(startStr),
                lte: parseDateOnlyUtc(endStr),
              },
            },
        _sum: { awardedPoints: true },
      });

      const usedPoints = usedAgg._sum.awardedPoints ?? 0;
      const reward = computeCappedReward(task.priority, task.timeframe, usedPoints);

      const updatedTask = await tx.task.update({
        where: { id: task.id },
        data: {
          completedAt: now,
          completedDateVn: todayUtc,
          awardedPoints: reward.awardedPoints,
          awardedCoins: reward.awardedCoins,
        },
      });

      const updatedUser =
        reward.awardedPoints > 0
          ? await tx.user.update({
            where: { id: userId },
            data: {
              totalPoints: { increment: reward.awardedPoints },
              coins: { increment: reward.awardedCoins },
            },
            select: { totalPoints: true, coins: true },
          })
          : { totalPoints: lockedUser.total_points, coins: lockedUser.coins };

      return {
        task: serializeTask(updatedTask, todayStr, now),
        reward,
        totalPoints: updatedUser.totalPoints,
        coins: updatedUser.coins,
        rank: getUserRank(updatedUser.totalPoints),
        usedPointsAfter: usedPoints + reward.awardedPoints,
      };
    });

    logActivity(
      userId,
      'task',
      'task_complete',
      `Hoàn thành "${result.task.title}" (+${result.reward.awardedPoints}đ, +${result.reward.awardedCoins} coin)`,
      {
        taskId: result.task.id,
        awardedPoints: result.reward.awardedPoints,
        awardedCoins: result.reward.awardedCoins,
      },
    );

    res.json(result);
  }),
);

router.post(
  '/:id/uncomplete',
  requireAuth,
  asyncHandler(async (req, res) => {
    const userId = req.userId!;
    const id = parseIdParam(req.params.id);
    const now = new Date();
    const todayStr = getVnDateStr(now);

    const result = await prisma.$transaction(async (tx) => {
      const lockedUsers = await tx.$queryRaw<Array<{ id: number; total_points: number; coins: number }>>`
        SELECT id, total_points, coins FROM users WHERE id = ${userId} FOR UPDATE
      `;
      const lockedUser = lockedUsers[0];
      if (!lockedUser) {
        throw new HttpError(401, 'UNAUTHORIZED', 'Tài khoản không tồn tại.');
      }

      const task = await tx.task.findFirst({ where: { id, userId } });
      if (!task || !task.completedAt) {
        throw new HttpError(404, 'TASK_NOT_COMPLETED', 'Không tìm thấy công việc đã hoàn thành để hoàn tác.');
      }

      if (lockedUser.coins < task.awardedCoins) {
        throw new HttpError(
          409,
          'INSUFFICIENT_COINS_TO_UNDO',
          'Không thể hoàn tác vì bạn đã sử dụng số coin thưởng của công việc này.',
        );
      }

      const updatedTask = await tx.task.update({
        where: { id: task.id },
        data: {
          completedAt: null,
          completedDateVn: null,
          awardedPoints: 0,
          awardedCoins: 0,
        },
      });

      const updatedUser =
        task.awardedPoints > 0 || task.awardedCoins > 0
          ? await tx.user.update({
            where: { id: userId },
            data: {
              totalPoints: { decrement: task.awardedPoints },
              coins: { decrement: task.awardedCoins },
            },
            select: { totalPoints: true, coins: true },
          })
          : { totalPoints: lockedUser.total_points, coins: lockedUser.coins };

      return {
        task: serializeTask(updatedTask, todayStr, now),
        refundedPoints: task.awardedPoints,
        refundedCoins: task.awardedCoins,
        totalPoints: updatedUser.totalPoints,
        coins: updatedUser.coins,
        rank: getUserRank(updatedUser.totalPoints),
      };
    });

    logActivity(userId, 'task', 'task_uncomplete', `Hoàn tác hoàn thành "${result.task.title}"`, {
      taskId: result.task.id,
      refundedPoints: result.refundedPoints,
      refundedCoins: result.refundedCoins,
    });

    res.json(result);
  }),
);

export default router;
