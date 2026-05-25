import type { NextFunction, Request, Response } from 'express';
import jwt from 'jsonwebtoken';
import { env } from '../env.js';
import { HttpError } from '../http.js';

export interface AuthUser {
  id: string;
  email: string;
}

export interface AuthRequest extends Request {
  user: AuthUser;
}

export function requireAuth(req: Request, _res: Response, next: NextFunction) {
  const header = req.header('authorization');
  const token = header?.startsWith('Bearer ') ? header.slice('Bearer '.length) : null;

  if (!token) {
    next(new HttpError(401, 'Missing bearer token.'));
    return;
  }

  try {
    const payload = jwt.verify(token, env.JWT_SECRET) as AuthUser;
    (req as AuthRequest).user = {
      id: payload.id,
      email: payload.email,
    };
    next();
  } catch {
    next(new HttpError(401, 'Invalid or expired bearer token.'));
  }
}

export function authReq(req: Request) {
  return req as AuthRequest;
}
