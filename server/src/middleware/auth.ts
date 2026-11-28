import type { Role } from '@prisma/client';
import type { NextFunction, Request, RequestHandler, Response } from 'express';
import jwt from 'jsonwebtoken';
import { config } from '../config';
import { AppError } from '../errors';

declare global {
  namespace Express {
    interface Request {
      user?: {
        id: string;
        role: Role;
      };
    }
  }
}

interface JwtPayloadShape {
  sub: string;
  role: Role;
}

function parseTokenFromRequest(req: Request): JwtPayloadShape | null {
  const token = req.cookies?.token;
  if (typeof token !== 'string' || !token) {
    return null;
  }

  try {
    const decoded = jwt.verify(token, config.JWT_SECRET);
    if (
      typeof decoded === 'object' &&
      decoded !== null &&
      typeof decoded.sub === 'string' &&
      (decoded.role === 'USER' || decoded.role === 'ADMIN')
    ) {
      return { sub: decoded.sub, role: decoded.role };
    }
    return null;
  } catch {
    return null;
  }
}

export const requireAuth: RequestHandler = (
  req: Request,
  _res: Response,
  next: NextFunction,
) => {
  const payload = parseTokenFromRequest(req);
  if (!payload) {
    next(new AppError(401, 'UNAUTHORIZED', 'Authentication required'));
    return;
  }
  req.user = { id: payload.sub, role: payload.role };
  next();
};

export const optionalAuth: RequestHandler = (
  req: Request,
  _res: Response,
  next: NextFunction,
) => {
  const payload = parseTokenFromRequest(req);
  if (payload) {
    req.user = { id: payload.sub, role: payload.role };
  }
  next();
};

export const requireAdmin: RequestHandler = (
  req: Request,
  _res: Response,
  next: NextFunction,
) => {
  if (!req.user) {
    next(new AppError(401, 'UNAUTHORIZED', 'Authentication required'));
    return;
  }
  if (req.user.role !== 'ADMIN') {
    next(new AppError(403, 'FORBIDDEN', 'Admin access required'));
    return;
  }
  next();
};
