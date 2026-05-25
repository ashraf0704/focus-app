import { Router } from 'express';
import bcrypt from 'bcryptjs';
import { z } from 'zod';
import { pool } from '../db/client.js';
import { asyncHandler, HttpError, sendSuccess } from '../http.js';
import { env } from '../env.js';
import { signAccessToken, signRefreshToken, verifyRefreshToken } from '../tokens.js';

const router = Router();
const COOKIE_NAME = 'focus_refresh_token';

const registerSchema = z.object({
  email: z.string().email().transform((value) => value.toLowerCase()),
  fullName: z.string().min(2).max(120),
  password: z.string().min(8).max(128),
  dailyGoalMinutes: z.number().int().positive().max(1440).default(25),
});

const loginSchema = z.object({
  email: z.string().email().transform((value) => value.toLowerCase()),
  password: z.string().min(1),
});

interface UserRow {
  id: string;
  email: string;
  full_name: string;
  password_hash: string;
  daily_goal_minutes: number;
  streak: number;
  buddy_points: number;
  created_at: string;
}

function setRefreshCookie(res: Parameters<typeof sendSuccess>[0], token: string) {
  res.cookie(COOKIE_NAME, token, {
    httpOnly: true,
    secure: env.NODE_ENV === 'production',
    sameSite: env.NODE_ENV === 'production' ? 'none' : 'lax',
    maxAge: 7 * 24 * 60 * 60 * 1000,
    path: '/api/auth',
  });
}

function publicUser(row: UserRow) {
  return {
    id: row.id,
    email: row.email,
    fullName: row.full_name,
    dailyGoalMinutes: row.daily_goal_minutes,
    streak: row.streak,
    buddyPoints: row.buddy_points,
    createdAt: row.created_at,
  };
}

function authPayload(row: UserRow) {
  return {
    id: row.id,
    email: row.email,
  };
}

router.post('/register', asyncHandler(async (req, res) => {
  const body = registerSchema.parse(req.body);
  const passwordHash = await bcrypt.hash(body.password, 12);

  const result = await pool.query<UserRow>(
    `INSERT INTO users (email, full_name, password_hash, daily_goal_minutes)
     VALUES ($1, $2, $3, $4)
     RETURNING id, email, full_name, password_hash, daily_goal_minutes, streak, buddy_points, created_at`,
    [body.email, body.fullName, passwordHash, body.dailyGoalMinutes],
  ).catch((error: { code?: string }) => {
    if (error.code === '23505') {
      throw new HttpError(409, 'An account with this email already exists.');
    }
    throw error;
  });

  const user = result.rows[0];
  const accessToken = signAccessToken(authPayload(user));
  setRefreshCookie(res, signRefreshToken(authPayload(user)));
  sendSuccess(res, { accessToken, user: publicUser(user) }, 201);
}));

router.post('/login', asyncHandler(async (req, res) => {
  const body = loginSchema.parse(req.body);
  const result = await pool.query<UserRow>(
    `SELECT id, email, full_name, password_hash, daily_goal_minutes, streak, buddy_points, created_at
     FROM users
     WHERE email = $1`,
    [body.email],
  );

  const user = result.rows[0];
  if (!user || !(await bcrypt.compare(body.password, user.password_hash))) {
    throw new HttpError(401, 'Invalid email or password.');
  }

  const accessToken = signAccessToken(authPayload(user));
  setRefreshCookie(res, signRefreshToken(authPayload(user)));
  sendSuccess(res, { accessToken, user: publicUser(user) });
}));

router.post('/refresh', asyncHandler(async (req, res) => {
  const refreshToken = req.cookies?.[COOKIE_NAME];
  if (!refreshToken) {
    throw new HttpError(401, 'Missing refresh token.');
  }

  const payload = verifyRefreshToken(refreshToken);
  const result = await pool.query<UserRow>(
    `SELECT id, email, full_name, password_hash, daily_goal_minutes, streak, buddy_points, created_at
     FROM users
     WHERE id = $1`,
    [payload.id],
  );

  const user = result.rows[0];
  if (!user) {
    throw new HttpError(401, 'Refresh token user no longer exists.');
  }

  const accessToken = signAccessToken(authPayload(user));
  setRefreshCookie(res, signRefreshToken(authPayload(user)));
  sendSuccess(res, { accessToken, user: publicUser(user) });
}));

router.post('/logout', (_req, res) => {
  res.clearCookie(COOKIE_NAME, { path: '/api/auth' });
  sendSuccess(res, { loggedOut: true });
});

export default router;
