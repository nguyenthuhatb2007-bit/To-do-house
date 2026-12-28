import express from 'express';
import cookieParser from 'cookie-parser';
import cors from 'cors';
import helmet from 'helmet';
import { env } from './lib/env.js';
import { prisma } from './lib/prisma.js';
import { errorHandler } from './middleware/http.js';
import authRoutes from './routes/auth.js';
import userRoutes from './routes/users.js';
import taskRoutes from './routes/tasks.js';
import houseRoutes from './routes/house.js';
import shopRoutes from './routes/shop.js';
import adminRoutes from './routes/admin.js';
import internalCronRoutes from './routes/internalCron.js';

export function createApp() {
  const app = express();

  // Trust Render/Railway/Vercel reverse proxy so rate-limit & secure cookies work accurately
  app.set('trust proxy', 1);

  app.use(helmet());
  app.use(
    cors({
      origin: env.clientUrl,
      credentials: true,
    }),
  );
  app.use(cookieParser());
  app.use(express.json({ limit: '64kb' }));

  app.get('/api/health', async (_req, res) => {
    try {
      await prisma.$queryRaw`SELECT 1`;
      res.json({ status: 'ok', db: 'connected', timestamp: new Date().toISOString() });
    } catch {
      res.status(503).json({ status: 'degraded', db: 'disconnected' });
    }
  });

  app.use('/api/auth', authRoutes);
  app.use('/api/users', userRoutes);
  app.use('/api/tasks', taskRoutes);
  app.use('/api/house', houseRoutes);
  app.use('/api/shop', shopRoutes);
  app.use('/api/admin', adminRoutes);
  app.use('/api/internal/cron', internalCronRoutes);

  app.use((_req, res) => {
    res.status(404).json({ code: 'NOT_FOUND', message: 'Endpoint không tồn tại.' });
  });

  app.use(errorHandler);
  return app;
}
