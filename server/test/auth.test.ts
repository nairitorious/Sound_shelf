import jwt from 'jsonwebtoken';
import request from 'supertest';
import { beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../src/app';
import { config } from '../src/config';
import { createUser, loginAs, resetDb } from './helpers';

describe('Auth API', () => {
  const app = createApp({ rateLimit: false });

  beforeEach(async () => {
    await resetDb();
  });

  it('signs up a user, sets httpOnly cookie, and hides passwordHash', async () => {
    const res = await request(app).post('/api/v1/auth/signup').send({
      email: 'Alice@Example.com',
      password: 'Password123',
      name: 'Alice',
    });

    expect(res.status).toBe(201);
    expect(res.body.user).toEqual({
      id: expect.any(String),
      email: 'alice@example.com',
      name: 'Alice',
      role: 'USER',
    });
    expect(res.body.user.passwordHash).toBeUndefined();

    const setCookie = res.headers['set-cookie'];
    expect(setCookie).toBeDefined();
    expect(setCookie[0]).toContain('token=');
    expect(setCookie[0]).toContain('HttpOnly');
  });

  it('rejects duplicate email regardless of letter case with 409', async () => {
    await createUser({ email: 'alice@example.com' });

    const res = await request(app).post('/api/v1/auth/signup').send({
      email: 'ALICE@Example.COM',
      password: 'Password123',
      name: 'Alice Two',
    });

    expect(res.status).toBe(409);
    expect(res.body.error.code).toBe('CONFLICT');
  });

  it('rejects weak passwords with 400 VALIDATION_ERROR', async () => {
    for (const password of ['short1', 'onlyletters', '12345678']) {
      const res = await request(app).post('/api/v1/auth/signup').send({
        email: 'weak@example.com',
        password,
        name: 'Weak User',
      });
      expect(res.status).toBe(400);
      expect(res.body.error.code).toBe('VALIDATION_ERROR');
    }
  });

  it('logs in with valid credentials and returns identical 401 message for unknown email or wrong password', async () => {
    await createUser({ email: 'listener@example.com', password: 'Password123' });

    const okRes = await request(app).post('/api/v1/auth/login').send({
      email: '  LISTENER@example.com ',
      password: 'Password123',
    });
    expect(okRes.status).toBe(200);
    expect(okRes.body.user.email).toBe('listener@example.com');
    expect(okRes.headers['set-cookie'][0]).toContain('HttpOnly');

    const badPassRes = await request(app).post('/api/v1/auth/login').send({
      email: 'listener@example.com',
      password: 'WrongPassword1',
    });
    const unknownRes = await request(app).post('/api/v1/auth/login').send({
      email: 'nobody@example.com',
      password: 'Password123',
    });

    expect(badPassRes.status).toBe(401);
    expect(unknownRes.status).toBe(401);
    expect(badPassRes.body.error.code).toBe('UNAUTHORIZED');
    expect(badPassRes.body.error.message).toBe('Invalid email or password');
    expect(unknownRes.body.error.message).toBe(badPassRes.body.error.message);
  });

  it('returns current user on /auth/me with cookie and 401 without it', async () => {
    const anonRes = await request(app).get('/api/v1/auth/me');
    expect(anonRes.status).toBe(401);
    expect(anonRes.body.error.code).toBe('UNAUTHORIZED');

    const { user, password } = await createUser({ email: 'me@example.com' });
    const agent = await loginAs(app, user.email, password);

    const meRes = await agent.get('/api/v1/auth/me');
    expect(meRes.status).toBe(200);
    expect(meRes.body.user).toEqual({
      id: user.id,
      email: user.email,
      name: user.name,
      role: user.role,
    });
  });

  it('clears cookie on logout', async () => {
    const { user, password } = await createUser({ email: 'logout@example.com' });
    const agent = await loginAs(app, user.email, password);

    const logoutRes = await agent.post('/api/v1/auth/logout');
    expect(logoutRes.status).toBe(204);

    const meRes = await agent.get('/api/v1/auth/me');
    expect(meRes.status).toBe(401);
  });

  it('rejects tampered or expired tokens with 401', async () => {
    const tamperedRes = await request(app)
      .get('/api/v1/auth/me')
      .set('Cookie', ['token=not.a.valid.jwt']);
    expect(tamperedRes.status).toBe(401);

    const expiredToken = jwt.sign(
      { sub: '00000000-0000-4000-8000-000000000001', role: 'USER' },
      config.JWT_SECRET,
      { expiresIn: -10 },
    );
    const expiredRes = await request(app)
      .get('/api/v1/auth/me')
      .set('Cookie', [`token=${expiredToken}`]);
    expect(expiredRes.status).toBe(401);
  });

  it('rate limits login attempts on the 11th request when rateLimit is enabled', async () => {
    const limitedApp = createApp({ rateLimit: true });

    for (let i = 0; i < 10; i++) {
      const res = await request(limitedApp).post('/api/v1/auth/login').send({
        email: 'nobody@example.com',
        password: 'Password123',
      });
      expect(res.status).toBe(401);
    }

    const eleventh = await request(limitedApp).post('/api/v1/auth/login').send({
      email: 'nobody@example.com',
      password: 'Password123',
    });
    expect(eleventh.status).toBe(429);
    expect(eleventh.body.error.code).toBe('RATE_LIMITED');
  });
});
