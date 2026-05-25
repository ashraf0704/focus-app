import { Router } from 'express';
import { pool } from '../db/client.js';
import { asyncHandler, sendSuccess } from '../http.js';
import { authReq } from '../middleware/auth.js';

const router = Router();

interface SessionInsightRow {
  duration_minutes: number;
  started_at: string;
  ended_at: string | null;
}

function isoDate(date: Date) {
  return date.toISOString().slice(0, 10);
}

function startOfUtcDay(date: Date) {
  return new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()));
}

function buildDailyBuckets(days: number) {
  const today = startOfUtcDay(new Date());
  const buckets = new Map<string, number>();

  for (let offset = days - 1; offset >= 0; offset -= 1) {
    const day = new Date(today);
    day.setUTCDate(today.getUTCDate() - offset);
    buckets.set(isoDate(day), 0);
  }

  return buckets;
}

async function getDailyFocusMinutes(userId: string, days: number) {
  const buckets = buildDailyBuckets(days);
  const oldestDay = [...buckets.keys()][0];
  const result = await pool.query<SessionInsightRow>(
    `SELECT duration_minutes, started_at, ended_at
     FROM sessions
     WHERE user_id = $1
       AND completed = true
       AND COALESCE(ended_at, started_at) >= $2::timestamptz
     ORDER BY COALESCE(ended_at, started_at) ASC`,
    [userId, `${oldestDay}T00:00:00.000Z`],
  );

  result.rows.forEach((row) => {
    const date = isoDate(new Date(row.ended_at ?? row.started_at));
    if (!buckets.has(date)) return;
    buckets.set(date, (buckets.get(date) ?? 0) + row.duration_minutes);
  });

  return [...buckets.entries()];
}

router.get('/weekly', asyncHandler(async (req, res) => {
  const { user } = authReq(req);
  const dailyFocusMinutes = await getDailyFocusMinutes(user.id, 7);

  sendSuccess(res, dailyFocusMinutes.map(([day, focusMinutes]) => ({
    day,
    focusMinutes,
  })));
}));

router.get('/heatmap', asyncHandler(async (req, res) => {
  const { user } = authReq(req);
  const dailyFocusMinutes = await getDailyFocusMinutes(user.id, 90);

  sendSuccess(res, dailyFocusMinutes.map(([date, focusMinutes]) => ({
    date,
    focusMinutes,
  })));
}));

export default router;
