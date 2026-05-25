import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import cookieParser from 'cookie-parser';
import authRoutes from './routes/auth.js';
import sessionsRoutes from './routes/sessions.js';
import focusRoutes from './routes/focus.js';
import usersRoutes from './routes/users.js';
import insightsRoutes from './routes/insights.js';
import paymentsRoutes from './routes/payments.js';
import { apiRateLimit } from './middleware/rateLimit.js';
import { requireAuth } from './middleware/auth.js';
import { errorHandler } from './middleware/errorHandler.js';
import { checkDbConnection, pool } from './db/client.js';
import { corsOrigin, env } from './env.js';
import { sendSuccess } from './http.js';

const app = express();

app.set('trust proxy', 1);

app.use(helmet({
  crossOriginResourcePolicy: { policy: 'cross-origin' },
  contentSecurityPolicy: {
    directives: {
      defaultSrc: ["'self'"],
      scriptSrc: ["'self'", "'unsafe-inline'", 'https://cdn.jsdelivr.net', 'https://checkout.razorpay.com'],
      styleSrc: ["'self'", "'unsafe-inline'", 'https://fonts.googleapis.com'],
      fontSrc: ["'self'", 'https://fonts.gstatic.com'],
      imgSrc: ["'self'", 'data:', 'blob:', 'https:'],
      connectSrc: ["'self'", corsOrigin, 'https://cdn.jsdelivr.net', 'https://api.razorpay.com', 'https://checkout.razorpay.com'],
      mediaSrc: ["'self'", 'blob:'],
      workerSrc: ["'self'", 'blob:'],
      frameAncestors: ["'none'"],
    },
  },
}));
app.use(cors({
  origin: corsOrigin,
  credentials: true,
}));
app.use(express.json({ limit: '1mb' }));
app.use(cookieParser());
app.use(apiRateLimit);

app.get('/api/health', async (_req, res, next) => {
  try {
    await checkDbConnection();
    sendSuccess(res, {
      status: 'ok',
      db: 'connected',
      version: process.env.npm_package_version ?? '1.0.0',
    });
  } catch (error) {
    next(error);
  }
});

app.use('/api/auth', authRoutes);
app.use('/api/users', requireAuth, usersRoutes);
app.use('/api/sessions', requireAuth, sessionsRoutes);
app.use('/api/focus', requireAuth, focusRoutes);
app.use('/api/insights', requireAuth, insightsRoutes);
app.use('/api/payments', requireAuth, paymentsRoutes);

app.use((_req, res) => {
  res.status(404).json({
    success: false,
    data: null,
    error: 'Route not found.',
  });
});

app.use(errorHandler);

const server = app.listen(env.PORT, () => {
  console.log(`Focus Buddy API listening on port ${env.PORT}`);
});

async function shutdown(signal: string) {
  console.log(`${signal} received, shutting down gracefully.`);
  server.close(async () => {
    await pool.end();
    process.exit(0);
  });
}

process.on('SIGTERM', () => {
  void shutdown('SIGTERM');
});

process.on('SIGINT', () => {
  void shutdown('SIGINT');
});

export default app;
