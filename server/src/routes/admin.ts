import { Router } from 'express';
import type { ActivityCategory, Prisma } from '@prisma/client';
import { prisma } from '../lib/prisma.js';
import { formatDateOnlyUtc } from '../lib/utils.js';
import { getUserRank } from '../services/reward.js';
import { HttpError, asyncHandler, requireAdmin, requireAuth } from '../middleware/http.js';

const router = Router();

router.use(requireAuth, requireAdmin);

const VALID_CATEGORIES = new Set<ActivityCategory>(['auth', 'task', 'shop', 'house']);

router.get(
  '/overview',
  asyncHandler(async (_req, res) => {
    const since24h = new Date(Date.now() - 24 * 60 * 60 * 1000);

    const [
      users,
      activeTaskCounts,
      completedTaskCounts,
      lastActivities,
      activitiesLast24h,
    ] = await Promise.all([
      prisma.user.findMany({
        orderBy: [{ role: 'desc' }, { createdAt: 'desc' }],
        select: {
          id: true,
          email: true,
          displayName: true,
          role: true,
          totalPoints: true,
          coins: true,
          emailAlertsEnabled: true,
          createdAt: true,
          activeHouse: {
            select: { id: true, level: true, code: true, name: true },
          },
          _count: {
            select: {
              ownedHouses: true,
              inventory: true,
              placements: true,
            },
          },
        },
      }),
      prisma.task.groupBy({
        by: ['userId'],
        where: { completedAt: null },
        _count: { id: true },
      }),
      prisma.task.groupBy({
        by: ['userId'],
        where: { completedAt: { not: null } },
        _count: { id: true },
      }),
      prisma.activityLog.groupBy({
        by: ['userId'],
        _max: { createdAt: true },
      }),
      prisma.activityLog.count({
        where: { createdAt: { gte: since24h } },
      }),
    ]);

    const activeByUser = new Map(activeTaskCounts.map((r) => [r.userId, r._count.id]));
    const completedByUser = new Map(completedTaskCounts.map((r) => [r.userId, r._count.id]));
    const lastActByUser = new Map(
      lastActivities.map((r) => [r.userId, r._max.createdAt?.toISOString() ?? null]),
    );

    const regularUsers = users.filter((u) => u.role === 'user');
    const totalActiveTasks = activeTaskCounts.reduce((sum, r) => sum + r._count.id, 0);
    const totalCompletedTasks = completedTaskCounts.reduce((sum, r) => sum + r._count.id, 0);
    const totalCoinsInCirculation = regularUsers.reduce((sum, u) => sum + u.coins, 0);
    const usersWithHouse = regularUsers.filter((u) => u.activeHouse !== null).length;

    res.json({
      stats: {
        totalUsers: regularUsers.length,
        totalAdmins: users.length - regularUsers.length,
        activeTasks: totalActiveTasks,
        completedTasks: totalCompletedTasks,
        totalCoinsInCirculation,
        usersWithHouse,
        activitiesLast24h,
      },
      users: users.map((u) => ({
        id: u.id,
        email: u.email,
        displayName: u.displayName,
        role: u.role,
        totalPoints: u.totalPoints,
        coins: u.coins,
        rank: getUserRank(u.totalPoints),
        emailAlertsEnabled: u.emailAlertsEnabled,
        createdAt: u.createdAt.toISOString(),
        activeHouse: u.activeHouse,
        activeTaskCount: activeByUser.get(u.id) ?? 0,
        completedTaskCount: completedByUser.get(u.id) ?? 0,
        ownedHouseCount: u._count.ownedHouses,
        inventoryItemTypes: u._count.inventory,
        placedItemCount: u._count.placements,
        lastActivityAt: lastActByUser.get(u.id) ?? null,
      })),
    });
  }),
);

router.get(
  '/users/:id',
  asyncHandler(async (req, res) => {
    const targetId = Number(req.params.id);
    if (!Number.isInteger(targetId) || targetId <= 0) {
      throw new HttpError(400, 'INVALID_ID', 'ID người dùng không hợp lệ.');
    }

    const user = await prisma.user.findUnique({
      where: { id: targetId },
      select: {
        id: true,
        email: true,
        displayName: true,
        role: true,
        totalPoints: true,
        coins: true,
        emailAlertsEnabled: true,
        createdAt: true,
        activeHouse: {
          select: { id: true, level: true, code: true, name: true },
        },
        ownedHouses: {
          orderBy: { purchasedAt: 'desc' },
          include: {
            houseTier: { select: { id: true, level: true, code: true, name: true, priceCoins: true } },
          },
        },
        inventory: {
          orderBy: { updatedAt: 'desc' },
          include: {
            item: { select: { id: true, code: true, name: true, zone: true, category: true, priceCoins: true } },
          },
        },
        placements: {
          orderBy: { placedAt: 'desc' },
          include: {
            item: { select: { id: true, code: true, name: true, zone: true } },
          },
        },
        tasks: {
          orderBy: [{ completedAt: 'asc' }, { createdAt: 'desc' }],
          take: 50,
          select: {
            id: true,
            title: true,
            priority: true,
            timeframe: true,
            dueDate: true,
            startTime: true,
            endTime: true,
            completedAt: true,
            awardedPoints: true,
            awardedCoins: true,
            createdAt: true,
          },
        },
        activities: {
          orderBy: { id: 'desc' },
          take: 50,
          select: {
            id: true,
            category: true,
            action: true,
            summary: true,
            metadata: true,
            createdAt: true,
          },
        },
      },
    });

    if (!user) {
      throw new HttpError(404, 'USER_NOT_FOUND', 'Không tìm thấy người dùng.');
    }

    res.json({
      user: {
        id: user.id,
        email: user.email,
        displayName: user.displayName,
        role: user.role,
        totalPoints: user.totalPoints,
        coins: user.coins,
        rank: getUserRank(user.totalPoints),
        emailAlertsEnabled: user.emailAlertsEnabled,
        createdAt: user.createdAt.toISOString(),
        activeHouse: user.activeHouse,
      },
      ownedHouses: user.ownedHouses.map((h) => ({
        ...h.houseTier,
        purchasedAt: h.purchasedAt.toISOString(),
      })),
      inventory: user.inventory.map((inv) => ({
        ...inv.item,
        quantity: inv.quantity,
        updatedAt: inv.updatedAt.toISOString(),
      })),
      placements: user.placements.map((p) => ({
        zone: p.zone,
        slotKey: p.slotKey,
        itemName: p.item.name,
        placedAt: p.placedAt.toISOString(),
      })),
      tasks: user.tasks.map((t) => ({
        id: t.id,
        title: t.title,
        priority: t.priority,
        timeframe: t.timeframe,
        dueDate: formatDateOnlyUtc(t.dueDate),
        startTime: t.startTime,
        endTime: t.endTime,
        completedAt: t.completedAt ? t.completedAt.toISOString() : null,
        awardedPoints: t.awardedPoints,
        awardedCoins: t.awardedCoins,
        createdAt: t.createdAt.toISOString(),
      })),
      activities: user.activities.map((a) => ({
        id: a.id,
        category: a.category,
        action: a.action,
        summary: a.summary,
        metadata: a.metadata,
        createdAt: a.createdAt.toISOString(),
      })),
    });
  }),
);

router.get(
  '/activities',
  asyncHandler(async (req, res) => {
    const rawLimit = Number(req.query.limit ?? 50);
    const limit = Number.isInteger(rawLimit) && rawLimit >= 1 ? Math.min(rawLimit, 100) : 50;

    const rawCursor = req.query.cursor !== undefined ? Number(req.query.cursor) : undefined;
    const cursor =
      rawCursor !== undefined && Number.isInteger(rawCursor) && rawCursor > 0
        ? rawCursor
        : undefined;

    const rawUserId = req.query.userId !== undefined && req.query.userId !== '' ? Number(req.query.userId) : undefined;
    const userId =
      rawUserId !== undefined && Number.isInteger(rawUserId) && rawUserId > 0
        ? rawUserId
        : undefined;

    const rawCategory = typeof req.query.category === 'string' ? req.query.category : undefined;
    const category =
      rawCategory && VALID_CATEGORIES.has(rawCategory as ActivityCategory)
        ? (rawCategory as ActivityCategory)
        : undefined;

    const q = typeof req.query.q === 'string' ? req.query.q.trim() : '';

    const where: Prisma.ActivityLogWhereInput = {
      ...(userId ? { userId } : {}),
      ...(category ? { category } : {}),
      ...(cursor ? { id: { lt: cursor } } : {}),
      ...(q
        ? {
            OR: [
              { summary: { contains: q } },
              { action: { contains: q } },
              { user: { email: { contains: q } } },
              { user: { displayName: { contains: q } } },
            ],
          }
        : {}),
    };

    const rows = await prisma.activityLog.findMany({
      where,
      orderBy: { id: 'desc' },
      take: limit + 1,
      include: {
        user: {
          select: { id: true, email: true, displayName: true, role: true },
        },
      },
    });

    const hasMore = rows.length > limit;
    const pageRows = hasMore ? rows.slice(0, limit) : rows;
    const nextCursor = hasMore ? pageRows[pageRows.length - 1].id : null;

    res.json({
      items: pageRows.map((a) => ({
        id: a.id,
        category: a.category,
        action: a.action,
        summary: a.summary,
        metadata: a.metadata,
        createdAt: a.createdAt.toISOString(),
        user: a.user,
      })),
      hasMore,
      nextCursor,
    });
  }),
);

export default router;
