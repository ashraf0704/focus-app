import { Router } from 'express';
import { z } from 'zod';
import { pool } from '../db/client.js';
import { asyncHandler, HttpError, sendSuccess } from '../http.js';
import { authReq } from '../middleware/auth.js';

const router = Router();

const updateUserSchema = z.object({
  fullName: z.string().min(2).max(120).optional(),
  dailyGoalMinutes: z.number().int().positive().max(1440).optional(),
});

interface UserRow {
  id: string;
  email: string;
  full_name: string;
  daily_goal_minutes: number;
  streak: number;
  buddy_points: number;
  created_at: string;
}

function mapUser(row: UserRow) {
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

router.get('/me', asyncHandler(async (req, res) => {
  const { user } = authReq(req);
  const result = await pool.query<UserRow>(
    `SELECT id, email, full_name, daily_goal_minutes, streak, buddy_points, created_at
     FROM users
     WHERE id = $1`,
    [user.id],
  );

  if (!result.rows[0]) {
    throw new HttpError(404, 'User not found.');
  }

  sendSuccess(res, mapUser(result.rows[0]));
}));

router.patch('/me', asyncHandler(async (req, res) => {
  const { user } = authReq(req);
  const body = updateUserSchema.parse(req.body);

  const result = await pool.query<UserRow>(
    `UPDATE users
     SET full_name = COALESCE($2, full_name),
         daily_goal_minutes = COALESCE($3, daily_goal_minutes)
     WHERE id = $1
     RETURNING id, email, full_name, daily_goal_minutes, streak, buddy_points, created_at`,
    [user.id, body.fullName ?? null, body.dailyGoalMinutes ?? null],
  );

  if (!result.rows[0]) {
    throw new HttpError(404, 'User not found.');
  }

  sendSuccess(res, mapUser(result.rows[0]));
}));

export default router;
