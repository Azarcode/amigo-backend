import { Logger, ValidationPipe } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module.js';
import { HttpExceptionFilter, LoggingInterceptor } from './common/index.js';

async function bootstrap() {
  const logger = new Logger('Bootstrap');
  const app = await NestFactory.create(AppModule);

  const configService = app.get(ConfigService);
  const port = configService.get<number>('app.port', 3000);
  const apiPrefix = configService.get<string>('app.apiPrefix', 'api');

  // Enable CORS with environment-based configuration
  const hasExplicitCorsOrigin = Boolean(process.env.CORS_ORIGIN?.trim());
  const corsOrigins = configService.get<string[]>('app.corsOrigins', [
    'http://localhost:3000',
    'http://127.0.0.1:3000',
  ]);
  const nodeEnv = configService.get<string>('app.nodeEnv', 'development');
  const isProduction = nodeEnv === 'production';

  app.enableCors({
    origin: (
      origin: string | undefined,
      callback: (err: Error | null, allow?: boolean) => void,
    ) => {
      // Allow requests with no origin (e.g. mobile apps, curl, or server-to-server calls)
      if (!origin) {
        return callback(null, true);
      }

      // Allow all origins when CORS is open ('*' or no explicit CORS_ORIGIN restriction)
      if (!hasExplicitCorsOrigin || corsOrigins.includes('*') || corsOrigins.includes(origin)) {
        return callback(null, true);
      }

      // Always allow localhost development ports and ngrok tunnel origins
      if (
        (!isProduction && /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(origin)) ||
        /^https?:\/\/[a-z0-9-]+\.(ngrok-free\.dev|ngrok-free\.app|ngrok\.io)$/i.test(origin)
      ) {
        return callback(null, true);
      }

      logger.warn(`Blocked CORS request from disallowed origin: ${origin}`);
      return callback(new Error(`Origin ${origin} not allowed by CORS`));
    },
    methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS', 'HEAD'],
    allowedHeaders: [
      'Authorization',
      'Content-Type',
      'Idempotency-Key',
      'Accept',
      'Origin',
      'X-Requested-With',
      'ngrok-skip-browser-warning',
      'Cache-Control',
      'Pragma',
    ],
    exposedHeaders: ['Idempotency-Key', 'Idempotency-Replayed'],
    credentials: true,
    preflightContinue: false,
    optionsSuccessStatus: 204,
  });

  // Global Route Prefix
  app.setGlobalPrefix(apiPrefix);

  // Global Validation Pipe
  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: true,
      transform: true,
      transformOptions: {
        enableImplicitConversion: true,
      },
    }),
  );

  // Global Filters & Interceptors
  app.useGlobalFilters(new HttpExceptionFilter());
  app.useGlobalInterceptors(new LoggingInterceptor());

  await app.listen(port);
  logger.log(`Server is running at http://localhost:${port}/${apiPrefix}`);
}

await bootstrap();
