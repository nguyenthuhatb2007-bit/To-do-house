import { Router } from 'express';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { z } from 'zod';
import { prisma } from '../lib/prisma.js';
import { env } from '../lib/env.js';
import {
  generateSecureToken,
  getVnDateStr,
  getVnWeekBounds,
  parseDateOnlyUtc,
  sha256Hex,
} from '../lib/utils.js';
import { buildResetPasswordEmail, sendEmail } from '../services/email.js';
import { logActivity } from '../services/activity.js';
import {
  DAILY_POINT_CAP,
  WEEKLY_POINT_CAP,
  getUserRank,
} from '../services/reward.js';
import {
  AUTH_COOKIE_NAME,
  HttpError,
  asyncHandler,
  authRateLimiter,
  clearAuthCookie,
  emailActionRateLimiter,
  requireAuth,
  signAuthCookie,
  validateBody,
} from '../middleware/http.js';

const router = Router();

const emailSchema = z
  .string()
  .trim()
  .toLowerCase()
  .email('Địa chỉ email không hợp lệ.')
  .max(255, 'Email quá dài.');

const passwordSchema = z
  .string()
  .min(8, 'Mật khẩu phải có ít nhất 8 ký tự.')
  .max(72, 'Mật khẩu tối đa 72 ký tự.');

const registerSchema = z.object({
  email: emailSchema,
  password: passwordSchema,
  displayName: z.string().trim().min(1).max(100).optional(),
});

const loginSchema = z.object({
  email: emailSchema,
  password: z.string().min(1, 'Vui lòng nhập mật khẩu.').max(72),
});

const emailOnlySchema = z.object({
  email: emailSchema,
});

const resetPasswordSchema = z.object({
  token: z.string().trim().min(16, 'Token không hợp lệ.').max(200),
  newPassword: passwordSchema,
});

router.post(
  '/register',
  authRateLimiter,
  validateBody(registerSchema),
  asyncHandler(async (req, res) => {
    const { email, password, displayName } = req.body as z.infer<typeof registerSchema>;
    const existing = await prisma.user.findUnique({ where: { email }, select: { id: true } });
    if (existing) {
      throw new HttpError(409, 'EMAIL_EXISTS', 'Email này đã được đăng ký.');
    }

    const finalDisplayName = displayName || email.split('@')[0].slice(0, 100);
    const passwordHash = await bcrypt.hash(password, 10);

    const user = await prisma.user.create({
      data: {
        email,
        displayName: finalDisplayName,
        passwordHash,
        emailVerifiedAt: new Date(),
      },
      select: {
        id: true,
        email: true,
        displayName: true,
        role: true,
        totalPoints: true,
        coins: true,
        activeHouseId: true,
        emailAlertsEnabled: true,
      },
    });

    signAuthCookie(res, user.id);
    logActivity(user.id, 'auth', 'register', `Đăng ký tài khoản mới (${user.email})`);

    res.status(201).json({
      user: {
        ...user,
        rank: getUserRank(user.totalPoints),
      },
    });
  }),
);

router.post(
  '/login',
  authRateLimiter,
  validateBody(loginSchema),
  asyncHandler(async (req, res) => {
    const { email, password } = req.body as z.infer<typeof loginSchema>;
    const user = await prisma.user.findUnique({
      where: { email },
      select: {
        id: true,
        email: true,
        displayName: true,
        role: true,
        passwordHash: true,
        totalPoints: true,
        coins: true,
        activeHouseId: true,
        emailAlertsEnabled: true,
      },
    });

    if (!user) {
      throw new HttpError(401, 'INVALID_CREDENTIALS', 'Email hoặc mật khẩu không chính xác.');
    }

    const ok = await bcrypt.compare(password, user.passwordHash);
    if (!ok) {
      throw new HttpError(401, 'INVALID_CREDENTIALS', 'Email hoặc mật khẩu không chính xác.');
    }

    signAuthCookie(res, user.id);
    logActivity(user.id, 'auth', 'login', `Đăng nhập vào hệ thống`);

    res.json({
      user: {
        id: user.id,
        email: user.email,
        displayName: user.displayName,
        role: user.role,
        totalPoints: user.totalPoints,
        coins: user.coins,
        rank: getUserRank(user.totalPoints),
        activeHouseId: user.activeHouseId,
        emailAlertsEnabled: user.emailAlertsEnabled,
      },
    });
  }),
);

router.post(
  '/logout',
  asyncHandler(async (req, res) => {
    const token = req.cookies?.[AUTH_COOKIE_NAME];
    if (token && typeof token === 'string') {
      try {
        const decoded = jwt.verify(token, env.jwtSecret) as { sub?: number | string };
        const uid = Number(decoded.sub);
        if (Number.isInteger(uid) && uid > 0) {
          logActivity(uid, 'auth', 'logout', 'Đăng xuất khỏi hệ thống');
        }
      } catch {
        // Ignore expired/invalid token on logout
      }
    }
    clearAuthCookie(res);
    res.json({ message: 'Đã đăng xuất.' });
  }),
);

router.post(
  '/forgot-password',
  emailActionRateLimiter,
  validateBody(emailOnlySchema),
  asyncHandler(async (req, res) => {
    const { email } = req.body as z.infer<typeof emailOnlySchema>;
    const user = await prisma.user.findUnique({
      where: { email },
      select: { id: true, email: true, displayName: true },
    });

    if (user) {
      const { raw, hash } = generateSecureToken();
      const expiresAt = new Date(Date.now() + 30 * 60 * 1000);
      await prisma.$transaction([
        prisma.authToken.updateMany({
          where: { userId: user.id, type: 'reset_password', usedAt: null },
          data: { usedAt: new Date() },
        }),
        prisma.authToken.create({
          data: { userId: user.id, type: 'reset_password', tokenHash: hash, expiresAt },
        }),
      ]);
      const resetUrl = `${env.clientUrl}/reset-password?token=${encodeURIComponent(raw)}`;
      const content = buildResetPasswordEmail(user.displayName, resetUrl);
      await sendEmail({ to: user.email, ...content });
    }

    res.json({
      message: 'Nếu email tồn tại trong hệ thống, liên kết đặt lại mật khẩu đã được gửi.',
    });
  }),
);

router.post(
  '/reset-password',
  authRateLimiter,
  validateBody(resetPasswordSchema),
  asyncHandler(async (req, res) => {
    const { token, newPassword } = req.body as z.infer<typeof resetPasswordSchema>;
    const tokenHash = sha256Hex(token);
    const now = new Date();

    const record = await prisma.authToken.findUnique({ where: { tokenHash } });
    if (!record || record.type !== 'reset_password' || record.usedAt || record.expiresAt < now) {
      throw new HttpError(400, 'INVALID_OR_EXPIRED_TOKEN', 'Liên kết đặt lại mật khẩu không hợp lệ hoặc đã hết hạn.');
    }

    const passwordHash = await bcrypt.hash(newPassword, 10);
    await prisma.$transaction([
      prisma.authToken.update({ where: { id: record.id }, data: { usedAt: now } }),
      prisma.user.update({ where: { id: record.userId }, data: { passwordHash } }),
    ]);

    clearAuthCookie(res);
    logActivity(record.userId, 'auth', 'reset_password', 'Đặt lại mật khẩu qua liên kết khôi phục');
    res.json({ message: 'Đặt lại mật khẩu thành công! Vui lòng đăng nhập lại.' });
  }),
);

router.get(
  '/me',
  requireAuth,
  asyncHandler(async (req, res) => {
    const userId = req.userId!;
    const todayStr = getVnDateStr();
    const todayUtc = parseDateOnlyUtc(todayStr);
    const { startStr, endStr } = getVnWeekBounds();

    const [user, dailyAgg, weeklyAgg] = await Promise.all([
      prisma.user.findUnique({
        where: { id: userId },
        select: {
          id: true,
          email: true,
          displayName: true,
          role: true,
          totalPoints: true,
          coins: true,
          activeHouseId: true,
          emailAlertsEnabled: true,
          activeHouse: {
            select: { id: true, level: true, code: true, name: true },
          },
        },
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

    if (!user) {
      throw new HttpError(401, 'UNAUTHORIZED', 'Tài khoản không tồn tại.');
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
        activeHouseId: user.activeHouseId,
        activeHouse: user.activeHouse,
        emailAlertsEnabled: user.emailAlertsEnabled,
      },
      caps: {
        dailyUsedPoints: dailyAgg._sum.awardedPoints ?? 0,
        dailyPointCap: DAILY_POINT_CAP,
        weeklyUsedPoints: weeklyAgg._sum.awardedPoints ?? 0,
        weeklyPointCap: WEEKLY_POINT_CAP,
      },
    });
  }),
);

export default router;
