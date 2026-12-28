import { Router } from 'express';
import bcrypt from 'bcryptjs';
import { z } from 'zod';
import { prisma } from '../lib/prisma.js';
import { logActivity } from '../services/activity.js';
import { getUserRank } from '../services/reward.js';
import { HttpError, asyncHandler, requireAuth, validateBody } from '../middleware/http.js';

const router = Router();

const updateProfileSchema = z
  .object({
    displayName: z.string().trim().min(1, 'Tên hiển thị không được để trống.').max(100).optional(),
    emailAlertsEnabled: z.boolean().optional(),
  })
  .refine((data) => data.displayName !== undefined || data.emailAlertsEnabled !== undefined, {
    message: 'Không có thông tin nào để cập nhật.',
  });

const changePasswordSchema = z.object({
  currentPassword: z.string().min(1, 'Vui lòng nhập mật khẩu hiện tại.').max(72),
  newPassword: z
    .string()
    .min(8, 'Mật khẩu mới phải có ít nhất 8 ký tự.')
    .max(72, 'Mật khẩu mới tối đa 72 ký tự.'),
});

router.patch(
  '/me',
  requireAuth,
  validateBody(updateProfileSchema),
  asyncHandler(async (req, res) => {
    const { displayName, emailAlertsEnabled } = req.body as z.infer<typeof updateProfileSchema>;
    const updated = await prisma.user.update({
      where: { id: req.userId! },
      data: {
        ...(displayName !== undefined ? { displayName } : {}),
        ...(emailAlertsEnabled !== undefined ? { emailAlertsEnabled } : {}),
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

    logActivity(req.userId!, 'auth', 'update_profile', `Cập nhật hồ sơ (${updated.displayName})`);

    res.json({
      user: {
        ...updated,
        rank: getUserRank(updated.totalPoints),
      },
    });
  }),
);

router.post(
  '/me/change-password',
  requireAuth,
  validateBody(changePasswordSchema),
  asyncHandler(async (req, res) => {
    const { currentPassword, newPassword } = req.body as z.infer<typeof changePasswordSchema>;
    if (currentPassword === newPassword) {
      throw new HttpError(400, 'SAME_PASSWORD', 'Mật khẩu mới phải khác mật khẩu hiện tại.');
    }

    const user = await prisma.user.findUnique({
      where: { id: req.userId! },
      select: { passwordHash: true },
    });
    if (!user) {
      throw new HttpError(404, 'USER_NOT_FOUND', 'Không tìm thấy tài khoản.');
    }

    const matches = await bcrypt.compare(currentPassword, user.passwordHash);
    if (!matches) {
      throw new HttpError(400, 'WRONG_PASSWORD', 'Mật khẩu hiện tại không đúng.');
    }

    const passwordHash = await bcrypt.hash(newPassword, 10);
    await prisma.user.update({
      where: { id: req.userId! },
      data: { passwordHash },
    });

    logActivity(req.userId!, 'auth', 'change_password', 'Đổi mật khẩu tài khoản');
    res.json({ message: 'Đổi mật khẩu thành công!' });
  }),
);

export default router;
