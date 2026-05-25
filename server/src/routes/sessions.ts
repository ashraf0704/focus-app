import { Router } from 'express';
import { z } from 'zod';
import { pool } from '../db/client.js';
import { asyncHandler, HttpError, sendSuccess } from '../http.js';
import { authReq } from '../middleware/auth.js';

const router = Router();

const sessionBodySchema = z.object({
  subjectId: z.string().max(120).nullable().optional(),
  durationMinutes: z.number().int().min(0).max(1440),
  mode: z.enum(['pomodoro', 'custom']),
  completed: z.boolean().default(false),
  startedAt: z.string().datetime().optional(),
  endedAt: z.string().datetime().nullable().optional(),
});

const sessionPatchSchema = sessionBodySchema.partial();

interface SessionRow {
  id: string;
  user_id: string;
  subject_id: string | null;
  duration_minutes: number;
  mode: 'pomodoro' | 'custom';
  completed: boolean;
  started_at: string;
  ended_at: string | null;
}

function mapSession(row: SessionRow) {
  return {
    id: row.id,
    userId: row.user_id,
    subjectId: row.subject_id,
    durationMinutes: row.duration_minutes,
    mode: row.mode,
    completed: row.completed,
    startedAt: row.started_at,
    endedAt: row.ended_at,
  };
}

router.get('/', asyncHandler(async (req, res) => {
  const { user } = authReq(req);
  const result = await pool.query<SessionRow>(
    `SELECT id, user_id, subject_id, duration_minutes, mode, completed, started_at, ended_at
     FROM sessions
     WHERE user_id = $1
     ORDER BY started_at DESC
     LIMIT 100`,
    [user.id],
  );

  sendSuccess(res, result.rows.map(mapSession));
}));

router.post('/', asyncHandler(async (req, res) => {
  const { user } = authReq(req);
  const body = sessionBodySchema.parse(req.body);

  const result = await pool.query<SessionRow>(
    `INSERT INTO sessions (user_id, subject_id, duration_minutes, mode, completed, started_at, ended_at)
     VALUES ($1, $2, $3, $4, $5, COALESCE($6::timestamptz, now()), $7::timestamptz)
     RETURNING id, user_id, subject_id, duration_minutes, mode, completed, started_at, ended_at`,
    [
      user.id,
      body.subjectId ?? null,
      body.durationMinutes,
      body.mode,
      body.completed,
      body.startedAt ?? null,
      body.endedAt ?? null,
    ],
  );

  sendSuccess(res, mapSession(result.rows[0]), 201);
}));

router.get('/:id', asyncHandler(async (req, res) => {
  const { user } = authReq(req);
  const result = await pool.query<SessionRow>(
    `SELECT id, user_id, subject_id, duration_minutes, mode, completed, started_at, ended_at
     FROM sessions
     WHERE user_id = $1 AND id = $2`,
    [user.id, req.params.id],
  );

  if (!result.rows[0]) {
    throw new HttpError(404, 'Session not found.');
  }

  sendSuccess(res, mapSession(result.rows[0]));
}));

router.patch('/:id', asyncHandler(async (req, res) => {
  const { user } = authReq(req);
  const body = sessionPatchSchema.parse(req.body);

  const result = await pool.query<SessionRow>(
    `UPDATE sessions
     SET subject_id = COALESCE($3, subject_id),
         duration_minutes = COALESCE($4, duration_minutes),
         mode = COALESCE($5, mode),
         completed = COALESCE($6, completed),
         started_at = COALESCE($7::timestamptz, started_at),
         ended_at = COALESCE($8::timestamptz, ended_at)
     WHERE user_id = $1 AND id = $2
     RETURNING id, user_id, subject_id, duration_minutes, mode, completed, started_at, ended_at`,
    [
      user.id,
      req.params.id,
      body.subjectId ?? null,
      body.durationMinutes ?? null,
      body.mode ?? null,
      body.completed ?? null,
      body.startedAt ?? null,
      body.endedAt ?? null,
    ],
  );

  if (!result.rows[0]) {
    throw new HttpError(404, 'Session not found.');
  }

  sendSuccess(res, mapSession(result.rows[0]));
}));

router.delete('/:id', asyncHandler(async (req, res) => {
  const { user } = authReq(req);
  const result = await pool.query(
    `DELETE FROM sessions
     WHERE user_id = $1 AND id = $2`,
    [user.id, req.params.id],
  );

  if (result.rowCount === 0) {
    throw new HttpError(404, 'Session not found.');
  }

  sendSuccess(res, { deleted: true });
}));

export default router;
