import cookieParser from 'cookie-parser';
import cors from 'cors';
import express, { type RequestHandler } from 'express';
import rateLimit from 'express-rate-limit';
import helmet from 'helmet';
import pinoHttp from 'pino-http';
import { config } from './config';
import { logger } from './logger';
import { errorHandler } from './middleware/error';
import { adminRouter } from './routes/admin';
import { authRouter } from './routes/auth';
import { cartRouter } from './routes/cart';
import { catalogRouter } from './routes/catalog';
import { healthRouter } from './routes/health';
import { libraryRouter } from './routes/library';
import { ordersRouter } from './routes/orders';
import { searchRouter } from './routes/search';
import { createRazorpayWebhookHandler } from './routes/webhooks';
import { wishlistRouter } from './routes/wishlist';

export interface CreateAppOptions {
  rateLimit?: boolean;
}

function makeLimiter(max: number): RequestHandler {
  return rateLimit({
    windowMs: 60 * 1000,
    max,
    standardHeaders: true,
    legacyHeaders: false,
    handler: (_req, res) => {
      res.status(429).json({
        error: {
          code: 'RATE_LIMITED',
          message: 'Too many requests, please try again later',
        },
      });
    },
  });
}

export function createApp(opts: CreateAppOptions = {}) {
  const disableViaEnv =
    config.NODE_ENV !== 'production' && process.env.DISABLE_RATE_LIMIT === 'true';
  const enableRateLimit =
    opts.rateLimit ?? (config.NODE_ENV !== 'test' && !disableViaEnv);
  const app = express();
  app.set('trust proxy', 1);

  app.use(
    pinoHttp({
      logger,
      autoLogging: config.NODE_ENV !== 'test',
    }),
  );
  app.use(helmet());
  app.use(
    cors({
      origin: config.WEB_ORIGIN,
      credentials: true,
    }),
  );

  if (config.PAYMENT_PROVIDER === 'razorpay') {
    app.post(
      '/api/v1/webhooks/razorpay',
      express.raw({ type: 'application/json' }),
      createRazorpayWebhookHandler(config.RAZORPAY_WEBHOOK_SECRET),
    );
  }

  app.use(express.json({ limit: '100kb' }));
  app.use(cookieParser());

  if (enableRateLimit) {
    app.use('/api/v1', makeLimiter(100));
    app.use('/api/v1/auth/login', makeLimiter(10));
    app.use('/api/v1/auth/signup', makeLimiter(10));
  }

  const api = express.Router();
  api.use(healthRouter);
  api.use(authRouter);
  api.use(catalogRouter);
  api.use(searchRouter);
  api.use(cartRouter);
  api.use(ordersRouter);
  api.use(libraryRouter);
  api.use(wishlistRouter);
  api.use(adminRouter);

  app.use('/api/v1', api);

  app.use((_req, res) => {
    res.status(404).json({
      error: {
        code: 'NOT_FOUND',
        message: 'Route not found',
      },
    });
  });

  app.use(errorHandler);

  return app;
}
