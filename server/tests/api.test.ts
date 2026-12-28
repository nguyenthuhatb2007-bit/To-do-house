import test, { after, before } from 'node:test';
import assert from 'node:assert/strict';
import type { Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { createApp } from '../src/app.js';
import { HttpError, requireAdmin, type AuthedRequest } from '../src/middleware/http.js';

let server: Server;
let baseUrl = '';

before(async () => {
  const app = createApp();
  await new Promise<void>((resolve) => {
    server = app.listen(0, '127.0.0.1', () => {
      const { port } = server.address() as AddressInfo;
      baseUrl = `http://127.0.0.1:${port}`;
      resolve();
    });
  });
});

after(async () => {
  await new Promise<void>((resolve) => server.close(() => resolve()));
});

test('private endpoints reject unauthenticated requests with 401', async () => {
  for (const path of [
    '/api/auth/me',
    '/api/tasks',
    '/api/house',
    '/api/shop',
    '/api/admin/overview',
    '/api/admin/activities',
    '/api/admin/users/1',
  ]) {
    const res = await fetch(`${baseUrl}${path}`);
    assert.equal(res.status, 401, `Expected 401 for ${path}`);
    const body = (await res.json()) as { code: string };
    assert.equal(body.code, 'UNAUTHORIZED');
  }
});

test('requireAdmin blocks regular users with 403 and allows admin role', () => {
  let errForUser: unknown;
  requireAdmin({ userRole: 'user' } as AuthedRequest, {} as never, (err?: unknown) => {
    errForUser = err;
  });
  assert.ok(errForUser instanceof HttpError);
  assert.equal((errForUser as HttpError).status, 403);
  assert.equal((errForUser as HttpError).code, 'FORBIDDEN');

  let calledForAdmin = false;
  let errForAdmin: unknown;
  requireAdmin({ userRole: 'admin' } as AuthedRequest, {} as never, (err?: unknown) => {
    calledForAdmin = true;
    errForAdmin = err;
  });
  assert.equal(calledForAdmin, true);
  assert.equal(errForAdmin, undefined);
});

test('register endpoint enforces Zod email and bcrypt 8-72 password bounds', async () => {
  const badEmail = await fetch(`${baseUrl}/api/auth/register`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email: 'not-an-email', password: 'password123' }),
  });
  assert.equal(badEmail.status, 400);

  const shortPwd = await fetch(`${baseUrl}/api/auth/register`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email: 'ok@example.com', password: 'short' }),
  });
  assert.equal(shortPwd.status, 400);

  const longPwd = await fetch(`${baseUrl}/api/auth/register`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email: 'ok@example.com', password: 'a'.repeat(73) }),
  });
  assert.equal(longPwd.status, 400);
});

test('internal cron endpoint rejects missing or wrong CRON_SECRET', async () => {
  const noAuth = await fetch(`${baseUrl}/api/internal/cron/daily-alerts`, { method: 'POST' });
  assert.equal(noAuth.status, 401);

  const wrongSecret = await fetch(`${baseUrl}/api/internal/cron/daily-alerts`, {
    method: 'POST',
    headers: { Authorization: 'Bearer wrong-secret-value' },
  });
  assert.equal(wrongSecret.status, 401);
});

test('unknown routes return structured 404 JSON', async () => {
  const res = await fetch(`${baseUrl}/api/does-not-exist`);
  assert.equal(res.status, 404);
  const body = (await res.json()) as { code: string };
  assert.equal(body.code, 'NOT_FOUND');
});
