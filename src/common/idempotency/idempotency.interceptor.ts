import {
  BadRequestException,
  CallHandler,
  ConflictException,
  ExecutionContext,
  Injectable,
  Logger,
  NestInterceptor,
} from '@nestjs/common';
import { createHash } from 'crypto';
import { Request, Response } from 'express';
import { Observable, from, of, throwError } from 'rxjs';
import { catchError, mergeMap } from 'rxjs/operators';
import { PrismaService } from '../../infrastructure/prisma/prisma.service.js';

function getCanonicalString(obj: unknown): string {
  if (obj === null || obj === undefined) {
    return '';
  }
  if (typeof obj !== 'object') {
    return JSON.stringify(obj);
  }
  if (Array.isArray(obj)) {
    return '[' + obj.map(getCanonicalString).join(',') + ']';
  }
  const keys = Object.keys(obj as Record<string, unknown>).sort();
  const pairs = keys.map(
    (k) => `${JSON.stringify(k)}:${getCanonicalString((obj as Record<string, unknown>)[k])}`,
  );
  return '{' + pairs.join(',') + '}';
}

@Injectable()
export class IdempotencyInterceptor implements NestInterceptor {
  private readonly logger = new Logger(IdempotencyInterceptor.name);
  private static readonly IDEMPOTENT_METHODS = ['POST', 'PUT', 'PATCH'];
  private static readonly EXPIRATION_HOURS = 24;
  private static readonly PENDING_TIMEOUT_MS = 60 * 1000; // 60 seconds lock timeout

  constructor(private readonly prisma: PrismaService) {}

  intercept(context: ExecutionContext, next: CallHandler): Observable<unknown> {
    if (context.getType() !== 'http') {
      return next.handle();
    }

    const ctx = context.switchToHttp();
    const req = ctx.getRequest<Request>();
    const res = ctx.getResponse<Response>();

    if (!req?.method) {
      return next.handle();
    }

    const method = req.method.toUpperCase();
    if (!IdempotencyInterceptor.IDEMPOTENT_METHODS.includes(method)) {
      return next.handle();
    }

    const rawKey = req.headers['idempotency-key'];
    if (!rawKey) {
      return next.handle();
    }

    const key = (Array.isArray(rawKey) ? rawKey[0] : rawKey).trim();
    if (!key || key.length > 128) {
      throw new BadRequestException(
        'Idempotency-Key must be a non-empty string of up to 128 characters',
      );
    }

    const userId = (req as { user?: { id?: string } }).user?.id || 'ANONYMOUS';
    const targetPath = (req.baseUrl || '') + (req.path || req.url.split('?')[0]);
    const targetMethod = method;

    const requestCanonical = getCanonicalString(req.body || {});
    const requestHash = createHash('sha256').update(requestCanonical).digest('hex');

    return from(this.handleIdempotency(key, userId, targetMethod, targetPath, requestHash, res)).pipe(
      mergeMap((existingResult) => {
        if (existingResult.replayed) {
          return of(existingResult.responseBody);
        }

        return next.handle().pipe(
          mergeMap(async (responseBody) => {
            const statusCode = res.statusCode || 200;
            try {
              let serializableBody: unknown = responseBody;
              try {
                serializableBody = responseBody !== undefined ? JSON.parse(JSON.stringify(responseBody)) : null;
              } catch {
                serializableBody = null;
              }

              await this.prisma.idempotencyRecord.update({
                where: {
                  key_userId_targetMethod_targetPath: {
                    key,
                    userId,
                    targetMethod,
                    targetPath,
                  },
                },
                data: {
                  status: 'COMPLETED',
                  responseStatus: statusCode,
                  responseBody: serializableBody as object,
                },
              });
            } catch (err) {
              this.logger.error(`Failed to update idempotency record status: ${err}`);
            }

            res.setHeader('Idempotency-Key', key);
            return responseBody;
          }),
          catchError((err) => {
            // Delete or clear the pending lock so that the client can retry the failed mutation
            this.prisma.idempotencyRecord
              .deleteMany({
                where: {
                  key,
                  userId,
                  targetMethod,
                  targetPath,
                  status: 'PENDING',
                },
              })
              .catch((delErr) => {
                this.logger.warn(`Failed to clean up pending idempotency lock on error: ${delErr}`);
              });

            return throwError(() => err);
          }),
        );
      }),
    );
  }

  private async handleIdempotency(
    key: string,
    userId: string,
    targetMethod: string,
    targetPath: string,
    requestHash: string,
    res: Response,
  ): Promise<{ replayed: boolean; responseBody?: unknown }> {
    const existing = await this.prisma.idempotencyRecord.findUnique({
      where: {
        key_userId_targetMethod_targetPath: {
          key,
          userId,
          targetMethod,
          targetPath,
        },
      },
    });

    const now = new Date();

    if (existing) {
      // If expired, clean up and treat as new
      if (now > existing.expiresAt) {
        await this.prisma.idempotencyRecord.delete({ where: { id: existing.id } });
      } else {
        // Enforce exact payload match
        if (existing.requestHash !== requestHash) {
          throw new BadRequestException(
            'Idempotency key was previously used with a different request payload',
          );
        }

        if (existing.status === 'COMPLETED') {
          res.setHeader('Idempotency-Key', key);
          res.setHeader('Idempotency-Replayed', 'true');
          res.status(existing.responseStatus || 200);
          return { replayed: true, responseBody: existing.responseBody };
        }

        if (existing.status === 'PENDING') {
          const elapsed = now.getTime() - new Date(existing.createdAt).getTime();
          if (elapsed < IdempotencyInterceptor.PENDING_TIMEOUT_MS) {
            throw new ConflictException(
              'A request with this idempotency key is currently being processed',
            );
          }

          // Orphaned lock (> 60s), renew it and continue
          await this.prisma.idempotencyRecord.update({
            where: { id: existing.id },
            data: { createdAt: now },
          });
          return { replayed: false };
        }

        if (existing.status === 'FAILED') {
          // Previous run failed, renew to PENDING
          await this.prisma.idempotencyRecord.update({
            where: { id: existing.id },
            data: { status: 'PENDING', createdAt: now },
          });
          return { replayed: false };
        }
      }
    }

    // Insert new PENDING record
    const expiresAt = new Date(
      now.getTime() + IdempotencyInterceptor.EXPIRATION_HOURS * 60 * 60 * 1000,
    );

    try {
      await this.prisma.idempotencyRecord.create({
        data: {
          key,
          userId,
          targetMethod,
          targetPath,
          requestHash,
          status: 'PENDING',
          expiresAt,
        },
      });
    } catch (err: unknown) {
      if (typeof err === 'object' && err !== null && 'code' in err && (err as { code: string }).code === 'P2002') {
        throw new ConflictException(
          'A request with this idempotency key is currently being processed',
        );
      }
      throw err;
    }

    return { replayed: false };
  }
}
