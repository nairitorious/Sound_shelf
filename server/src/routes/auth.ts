import { Prisma } from '@prisma/client';
import bcrypt from 'bcryptjs';
import { Router, type Response } from 'express';
import jwt from 'jsonwebtoken';
import { z } from 'zod';
import { config } from '../config';
import { toUserDTO } from '../dto';
import { AppError, asyncHandler } from '../errors';
import { requireAuth } from '../middleware/auth';
import { validate } from '../middleware/validate';
import { prisma } from '../prisma';

export const authRouter = Router();

const SEVEN_DAYS_MS = 7 * 24 * 60 * 60 * 1000;

const emailSchema = z.string().trim().toLowerCase().email('Valid email is required');

const passwordSchema = z
  .string()
  .min(8, 'Password must be at least 8 characters')
  .regex(/[A-Za-z]/, 'Password must contain at least one letter')
  .regex(/\d/, 'Password must contain at least one number');

const signupBodySchema = z.object({
  email: emailSchema,
  password: passwordSchema,
  name: z.string().trim().min(1, 'Name is required').max(60, 'Name must be at most 60 characters'),
});

const loginBodySchema = z.object({
  email: emailSchema,
  password: z.string().min(1, 'Password is required'),
});

function setAuthCookie(res: Response, userId: string, role: 'USER' | 'ADMIN'): void {
  const token = jwt.sign({ sub: userId, role }, config.JWT_SECRET, {
    expiresIn: config.JWT_EXPIRES_IN as jwt.SignOptions['expiresIn'],
  });
  res.cookie('token', token, {
    httpOnly: true,
    sameSite: 'lax',
    secure: config.NODE_ENV === 'production',
    maxAge: SEVEN_DAYS_MS,
    path: '/',
  });
}

function clearAuthCookie(res: Response): void {
  res.clearCookie('token', {
    httpOnly: true,
    sameSite: 'lax',
    secure: config.NODE_ENV === 'production',
    path: '/',
  });
}

authRouter.post(
  '/auth/signup',
  validate({ body: signupBodySchema }),
  asyncHandler(async (req, res) => {
    const { email, password, name } = req.body as z.infer<typeof signupBodySchema>;
    const existing = await prisma.user.findUnique({ where: { email } });
    if (existing) {
      throw new AppError(409, 'CONFLICT', 'An account with this email already exists');
    }

    const cost = config.NODE_ENV === 'test' ? 4 : 12;
    const passwordHash = await bcrypt.hash(password, cost);

    try {
      const user = await prisma.user.create({
        data: { email, passwordHash, name, role: 'USER' },
      });
      setAuthCookie(res, user.id, user.role);
      res.status(201).json({ user: toUserDTO(user) });
    } catch (err) {
      if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2002') {
        throw new AppError(409, 'CONFLICT', 'An account with this email already exists');
      }
      throw err;
    }
  }),
);

authRouter.post(
  '/auth/login',
  validate({ body: loginBodySchema }),
  asyncHandler(async (req, res) => {
    const { email, password } = req.body as z.infer<typeof loginBodySchema>;
    const user = await prisma.user.findUnique({ where: { email } });
    const valid = user ? await bcrypt.compare(password, user.passwordHash) : false;

    if (!user || !valid) {
      throw new AppError(401, 'UNAUTHORIZED', 'Invalid email or password');
    }

    setAuthCookie(res, user.id, user.role);
    res.json({ user: toUserDTO(user) });
  }),
);

authRouter.post('/auth/logout', (_req, res) => {
  clearAuthCookie(res);
  res.status(204).send();
});

authRouter.get(
  '/auth/me',
  requireAuth,
  asyncHandler(async (req, res) => {
    const user = await prisma.user.findUnique({ where: { id: req.user!.id } });
    if (!user) {
      throw new AppError(401, 'UNAUTHORIZED', 'Authentication required');
    }
    res.json({ user: toUserDTO(user) });
  }),
);
