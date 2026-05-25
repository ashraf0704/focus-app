import type { ErrorRequestHandler } from 'express';
import { ZodError } from 'zod';
import { env } from '../env.js';
import { HttpError, ApiResponse } from '../http.js';

export const errorHandler: ErrorRequestHandler = (err, _req, res, _next) => {
  if (err instanceof ZodError) {
    const body: ApiResponse<null> = {
      success: false,
      data: null,
      error: err.issues.map((issue) => `${issue.path.join('.')}: ${issue.message}`).join('; '),
    };
    res.status(400).json(body);
    return;
  }

  if (err instanceof HttpError) {
    const body: ApiResponse<null> = {
      success: false,
      data: null,
      error: err.message,
    };
    res.status(err.status).json(body);
    return;
  }

  console.error(err);
  const body: ApiResponse<null> = {
    success: false,
    data: null,
    error: env.NODE_ENV === 'production' ? 'Internal server error' : err instanceof Error ? err.message : 'Unknown error',
  };
  res.status(500).json(body);
};
