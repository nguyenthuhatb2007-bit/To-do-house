import cron from 'node-cron';
import { createApp } from './app.js';
import { env } from './lib/env.js';
import { prisma } from './lib/prisma.js';
import { VN_TIMEZONE } from './lib/utils.js';
import { runDailyImportantAlerts } from './services/alertJob.js';

const app = createApp();

if (env.enableLocalCron) {
  cron.schedule(
    '0 21 * * *',
    async () => {
      try {
        const result = await runDailyImportantAlerts();
        console.log('[LocalCron] Daily alerts completed:', result);
      } catch (err) {
        console.error('[LocalCron] Daily alerts failed:', err);
      }
    },
    { timezone: VN_TIMEZONE },
  );
  console.log(`[LocalCron] Scheduled daily alerts at 21:00 (${VN_TIMEZONE}).`);
}

const server = app.listen(env.port, () => {
  console.log(`[Server] Running on http://localhost:${env.port} (${env.nodeEnv})`);
});

async function shutdown() {
  console.log('[Server] Shutting down gracefully...');
  server.close(async () => {
    await prisma.$disconnect();
    process.exit(0);
  });
}

process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
