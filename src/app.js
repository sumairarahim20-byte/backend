import cors from 'cors';
import express from 'express';
import helmet from 'helmet';
import { env } from './config/env.js';
import { generalApiLimiter } from './middleware/rateLimit.js';
import adminRoutes from './routes/adminRoutes.js';
import authRoutes from './routes/authRoutes.js';
import availabilityRoutes from './routes/availabilityRoutes.js';
import bookingRoutes from './routes/bookingRoutes.js';
import categoryRoutes from './routes/categoryRoutes.js';
import notificationRoutes from './routes/notificationRoutes.js';
import paymentRoutes from './routes/paymentRoutes.js';
import providerRoutes from './routes/providerRoutes.js';
import publicRoutes from './routes/publicRoutes.js';
import reportRoutes from './routes/reportRoutes.js';
import reviewRoutes from './routes/reviewRoutes.js';
import serviceRoutes from './routes/serviceRoutes.js';
import userRoutes from './routes/userRoutes.js';
import walletRoutes from './routes/walletRoutes.js';
import { errorHandler, notFoundHandler } from './utils/errors.js';
import { noSqlSanitizer } from './utils/sanitize.js';

export function createApp({ mountNotFound = true } = {}) {
  const app = express();

  app.set('trust proxy', 1);

  app.use(
    helmet({
      crossOriginResourcePolicy: { policy: 'cross-origin' },
      contentSecurityPolicy: false,
    })
  );

  // const allowedOrigins = new Set(
  //   [
  //     ...env.frontendUrl.split(',').map((o) => o.trim()),
  //     env.appUrl,
  //   ].filter(Boolean)
  // );
///////////////////
const allowedOrigins = new Set(
  [
    ...env.frontendUrl.split(',').map((o) => o.trim()),
    env.appUrl,
  ]
    .filter(Boolean)
    .map((origin) => origin.replace(/\/+$/, ''))
);
////////////////////////

app.use(
    cors((req, callback) => {
      const origin = req.header('Origin');
      if (!origin) {
        return callback(null, { origin: true });
      }

      const forwardedHost = req.header('x-forwarded-host');
      const requestHost = (forwardedHost || req.header('host') || '').split(',')[0].trim();
      const isSameOrigin =
        Boolean(requestHost) &&
        (origin === `https://${requestHost}` || origin === `http://${requestHost}`);

      const isAllowed =
        isSameOrigin ||
        allowedOrigins.has(origin) ||
        origin.startsWith('http://localhost:') ||
        origin.startsWith('http://127.0.0.1:');

      return callback(null, {
        origin: isAllowed,
        credentials: false,
        methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
        allowedHeaders: ['Content-Type', 'Authorization'],
      });
    })
  );

  app.use(express.json({ limit: '1mb' }));
  app.use(express.urlencoded({ extended: true, limit: '1mb' }));
  app.use(noSqlSanitizer);
  app.use('/api', generalApiLimiter);

  app.get('/', (_req, res) => {
  res.json({
    success: true,
    message: 'Welcome to Sahulat Backend API',
    status: 'running',
    health: '/api/health'
  });
});

  app.get('/api/health', (_req, res) => {
    res.json({
      success: true,
      service: 'Sahulat Backend API',
      status: 'healthy',
      realtimeMode: 'smart-polling',
      timestamp: new Date().toISOString(),
    });
  });

  app.use('/api/auth', authRoutes);
  app.use('/api/users', userRoutes);
  app.use('/api/providers', providerRoutes);
  app.use('/api/services', serviceRoutes);
  app.use('/api/categories', categoryRoutes);
  app.use('/api/bookings', bookingRoutes);
  app.use('/api/wallet', walletRoutes);
  app.use('/api/payments', paymentRoutes);
  app.use('/api/notifications', notificationRoutes);
  app.use('/api/reviews', reviewRoutes);
  app.use('/api/availability', availabilityRoutes);
  app.use('/api/admin', adminRoutes);
  app.use('/api/reports', reportRoutes);
  app.use('/api/public', publicRoutes);

  if (mountNotFound) {
    app.use('/api/*', notFoundHandler);
    app.use(errorHandler);
  }

  return app;
}

export default createApp;
