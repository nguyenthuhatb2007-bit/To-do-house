import type { ActivityCategory, Prisma } from '@prisma/client';
import { prisma } from '../lib/prisma.js';

export function logActivity(
  userId: number,
  category: ActivityCategory,
  action: string,
  summary: string,
  metadata?: Prisma.InputJsonValue,
): void {
  // ponytail: fire-and-forget DB insert; if traffic ever scales past single-node MySQL, switch to batched queue
  prisma.activityLog
    .create({
      data: {
        userId,
        category,
        action: action.slice(0, 50),
        summary: summary.slice(0, 255),
        ...(metadata !== undefined ? { metadata } : {}),
      },
    })
    .catch((err) => {
      console.error('[ActivityLogError]', err);
    });
}
