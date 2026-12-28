import type { NextFunction, Request, Response } from 'express';
import rateLimit from 'express-rate-limit';
import jwt from 'jsonwebtoken';
import { ZodError, type ZodTypeAny } from 'zod';
import { env } from '../lib/env.js';
import { prisma } from '../lib/prisma.js';

export const AUTH_COOKIE_NAME = 'todo_house_token';
const AUTH_COOKIE_MAX_AGE_MS = 7 * 24 * 60 * 60 * 1000;

export class HttpError extends Error {
  status: number;
  code: string;
  details?: Record<string, unknown>;

  constructor(status: number, code: string, message: string, details?: Record<string, unknown>) {
    super(message);
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

export interface AuthedRequest extends Request {
  userId?: number;
  userRole?: 'user' | 'admin';
}

export function asyncHandler(
  fn: (req: AuthedRequest, res: Response, next: NextFunction) => Promise<void>,
) {
  return (req: AuthedRequest, res: Response, next: NextFunction) => {
    fn(req, res, next).catch(next);
  };
}

export function validateBody<T extends ZodTypeAny>(schema: T) {
  return (req: Request, _res: Response, next: NextFunction) => {
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      return next(parsed.error);
    }
    req.body = parsed.data;
    next();
  };
}

export function signAuthCookie(res: Response, userId: number): void {
  const token = jwt.sign({ sub: userId }, env.jwtSecret, { expiresIn: '7d' });
  res.cookie(AUTH_COOKIE_NAME, token, {
    httpOnly: true,
    sameSite: 'lax',
    secure: env.isProd,
    path: '/',
    maxAge: AUTH_COOKIE_MAX_AGE_MS,
  });
}

export function clearAuthCookie(res: Response): void {
  res.clearCookie(AUTH_COOKIE_NAME, {
    httpOnly: true,
    sameSite: 'lax',
    secure: env.isProd,
    path: '/',
  });
}

export const requireAuth = asyncHandler(async (req, _res, next) => {
  const token = req.cookies?.[AUTH_COOKIE_NAME];
  if (!token || typeof token !== 'string') {
    throw new HttpError(401, 'UNAUTHORIZED', 'Vui lòng đăng nhập để tiếp tục.');
  }

  let userId: number;
  try {
    const decoded = jwt.verify(token, env.jwtSecret) as { sub?: number | string };
    userId = Number(decoded.sub);
    if (!Number.isInteger(userId) || userId <= 0) {
      throw new Error('Invalid sub');
    }
  } catch {
    throw new HttpError(401, 'INVALID_TOKEN', 'Phiên đăng nhập đã hết hạn, vui lòng đăng nhập lại.');
  }

  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: { id: true, role: true },
  });
  if (!user) {
    throw new HttpError(401, 'UNAUTHORIZED', 'Tài khoản không tồn tại.');
  }

  req.userId = user.id;
  req.userRole = user.role;
  next();
});

export function requireAdmin(req: AuthedRequest, _res: Response, next: NextFunction): void {
  if (req.userRole !== 'admin') {
    return next(new HttpError(403, 'FORBIDDEN', 'Bạn không có quyền truy cập trang quản trị.'));
  }
  next();
}

export const authRateLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 20,
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    code: 'RATE_LIMITED',
    message: 'Bạn thao tác quá nhanh, vui lòng thử lại sau ít phút.',
  },
});

export const emailActionRateLimiter = rateLimit({
  windowMs: 60 * 1000,
  limit: 3,
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    code: 'RATE_LIMITED',
    message: 'Vui lòng đợi 60 giây trước khi gửi lại email.',
  },
});

export function errorHandler(err: unknown, _req: Request, res: Response, _next: NextFunction): void {
  if (err instanceof HttpError) {
    res.status(err.status).json({
      code: err.code,
      message: err.message,
      ...(err.details ? { details: err.details } : {}),
    });
    return;
  }

  if (err instanceof ZodError) {
    const firstIssue = err.issues[0];
    res.status(400).json({
      code: 'VALIDATION_ERROR',
      message: firstIssue?.message || 'Dữ liệu đầu vào không hợp lệ.',
      issues: err.issues.map((i) => ({ path: i.path.join('.'), message: i.message })),
    });
    return;
  }

  const prismaCode = (err as { code?: string })?.code;
  if (prismaCode === 'P2002') {
    res.status(409).json({
      code: 'CONFLICT',
      message: 'Dữ liệu đã tồn tại hoặc bị trùng lặp.',
    });
    return;
  }

  console.error('[ServerError]', err);
  res.status(500).json({
    code: 'INTERNAL_ERROR',
    message: 'Đã xảy ra lỗi hệ thống, vui lòng thử lại sau.',
  });
}
