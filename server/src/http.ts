import type { NextFunction, Request, Response } from 'express';

export interface ApiResponse<T> {
  success: boolean;
  data: T | null;
  error?: string;
}

export class HttpError extends Error {
  constructor(
    public status: number,
    message: string,
  ) {
    super(message);
  }
}

export function sendSuccess<T>(res: Response, data: T, status = 200) {
  const body: ApiResponse<T> = { success: true, data };
  return res.status(status).json(body);
}

export function asyncHandler(
  handler: (req: Request, res: Response, next: NextFunction) => Promise<void>,
) {
  return (req: Request, res: Response, next: NextFunction) => {
    handler(req, res, next).catch(next);
  };
}
