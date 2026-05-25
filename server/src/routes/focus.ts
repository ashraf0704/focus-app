import { Router } from 'express';
import { z } from 'zod';
import { pool } from '../db/client.js';
import { asyncHandler, sendSuccess } from '../http.js';
import { authReq } from '../middleware/auth.js';

const router = Router();

const focusEventSchema = z.object({
  sessionId: z.string().uuid().nullable().optional(),
  eventType: z.enum(['eyes_closed', 'rapid_blink', 'sleep_detected']),
  durationMs: z.number().int().min(0).max(60 * 60 * 1000).default(0),
  earValue: z.number().min(0).max(1).nullable().optional(),
});

interface FocusEventRow {
  id: string;
  user_id: string;
  session_id: string | null;
  event_type: 'eyes_closed' | 'rapid_blink' | 'sleep_detected';
  duration_ms: number;
  ear_value: string | null;
  timestamp: string;
}

function mapFocusEvent(row: FocusEventRow) {
  return {
    id: row.id,
    userId: row.user_id,
    sessionId: row.session_id,
    eventType: row.event_type,
    durationMs: row.duration_ms,
    earValue: row.ear_value === null ? null : Number(row.ear_value),
    timestamp: row.timestamp,
  };
}

router.post('/event', asyncHandler(async (req, res) => {
  const { user } = authReq(req);
  const body = focusEventSchema.parse(req.body);

  const result = await pool.query<FocusEventRow>(
    `INSERT INTO focus_events (user_id, session_id, event_type, duration_ms, ear_value)
     VALUES ($1, $2, $3, $4, $5)
     RETURNING id, user_id, session_id, event_type, duration_ms, ear_value, timestamp`,
    [
      user.id,
      body.sessionId ?? null,
      body.eventType,
      body.durationMs,
      body.earValue ?? null,
    ],
  );

  sendSuccess(res, mapFocusEvent(result.rows[0]), 201);
}));

export default router;
