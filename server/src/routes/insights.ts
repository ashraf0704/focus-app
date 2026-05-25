import { Router } from 'express';
import { pool } from '../db/client.js';
import { asyncHandler, sendSuccess } from '../http.js';
import { authReq } from '../middleware/auth.js';

const router = Router();

interface InsightRow {
  day: string;
  focus_minutes: string;
}

router.get('/weekly', asyncHandler(async (req, res) => {
  const { user } = authReq(req);
  const result = await pool.query<InsightRow>(
    `WITH days AS (
       SELECT generate_series(
         date_trunc('day', now()) - interval '6 days',
         date_trunc('day', now()),
         interval '1 day'
       ) AS day
     )
     SELECT
       days.day::date::text AS day,
       COALESCE(SUM(s.duration_minutes) FILTER (WHERE s.completed = true), 0)::text AS focus_minutes
     FROM days
     LEFT JOIN sessions s
       ON s.user_id = $1
      AND date_trunc('day', COALESCE(s.ended_at, s.started_at)) = days.day
     GROUP BY days.day
     ORDER BY days.day ASC`,
    [user.id],
  );

  sendSuccess(res, result.rows.map((row) => ({
    day: row.day,
    focusMinutes: Number(row.focus_minutes),
  })));
}));

router.get('/heatmap', asyncHandler(async (req, res) => {
  const { user } = authReq(req);
  const result = await pool.query<InsightRow>(
    `WITH days AS (
       SELECT generate_series(
         date_trunc('day', now()) - interval '89 days',
         date_trunc('day', now()),
         interval '1 day'
       ) AS day
     )
     SELECT
       days.day::date::text AS day,
       COALESCE(SUM(s.duration_minutes) FILTER (WHERE s.completed = true), 0)::text AS focus_minutes
     FROM days
     LEFT JOIN sessions s
       ON s.user_id = $1
      AND date_trunc('day', COALESCE(s.ended_at, s.started_at)) = days.day
     GROUP BY days.day
     ORDER BY days.day ASC`,
    [user.id],
  );

  sendSuccess(res, result.rows.map((row) => ({
    date: row.day,
    focusMinutes: Number(row.focus_minutes),
  })));
}));

export default router;
