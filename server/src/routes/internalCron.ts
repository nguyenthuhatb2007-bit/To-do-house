import { Router } from 'express';
import { env } from '../lib/env.js';
import { timingSafeEqualStr } from '../lib/utils.js';
import { runDailyImportantAlerts } from '../services/alertJob.js';
import { HttpError, asyncHandler } from '../middleware/http.js';

const router = Router();

router.post(
  '/daily-alerts',
  asyncHandler(async (req, res) => {
    const authHeader = req.headers.authorization || '';
    const prefix = 'Bearer ';
    if (!authHeader.startsWith(prefix)) {
      throw new HttpError(401, 'UNAUTHORIZED', 'Missing cron authorization.');
    }
    const secret = authHeader.slice(prefix.length).trim();
    if (!timingSafeEqualStr(secret, env.cronSecret)) {
      throw new HttpError(401, 'UNAUTHORIZED', 'Invalid cron secret.');
    }

    const summary = await runDailyImportantAlerts();
    res.json({ ok: true, summary });
  }),
);

export default router;
