import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { PrismaService } from '../../../infrastructure/prisma/prisma.service.js';

export interface TableStorageStat {
  tableName: string;
  totalBytes: number | null;
  tableBytes: number | null;
  indexBytes: number | null;
  liveRows: number | null;
}

export interface PostgresUsageMetrics {
  available: boolean;
  error: string | null;
  databaseName: string | null;
  postgresVersion: string | null;
  databaseSizeBytes: number | null;
  activeConnections: number | null;
  idleConnections: number | null;
  totalConnections: number | null;
  maxConnections: number | null;
  cacheHitRatioPercent: number | null;
  xactCommit: number | null;
  xactRollback: number | null;
  blocksRead: number | null;
  blocksHit: number | null;
  tuplesInserted: number | null;
  tuplesUpdated: number | null;
  tuplesDeleted: number | null;
  tableCount: number | null;
  totalLiveRows: number | null;
  totalDeadRows: number | null;
  largestTables: TableStorageStat[];
}

export interface NeonCloudConsumption {
  periodStart: string | null;
  periodEnd: string | null;
  computeTimeSeconds: number | null;
  activeTimeSeconds: number | null;
  cpuUsedSeconds: number | null;
  writtenDataBytes: number | null;
  dataTransferBytes: number | null;
  syntheticStorageBytes: number | null;
  logicalSizeBytes: number | null;
  quota: {
    activeTimeSeconds: number | null;
    computeTimeSeconds: number | null;
    writtenDataBytes: number | null;
    dataTransferBytes: number | null;
    logicalSizeBytes: number | null;
  } | null;
}

export interface NeonApiUsageResult {
  configured: boolean;
  available: boolean;
  error: string | null;
  reason: string | null;
  project: {
    id: string;
    name: string;
    regionId: string | null;
    platformId: string | null;
    pgVersion: number | null;
  } | null;
  consumption: NeonCloudConsumption | null;
}

export interface NeonUsageResponse {
  fetchedAt: string;
  provider: {
    host: string | null;
    isNeonHost: boolean;
  };
  database: PostgresUsageMetrics;
  neonApi: NeonApiUsageResult;
}

function toNumberOrNull(value: unknown): number | null {
  if (value === null || value === undefined) return null;
  if (typeof value === 'bigint') return Number(value);
  if (typeof value === 'number') return Number.isFinite(value) ? value : null;
  if (typeof value === 'string' && value.trim() !== '') {
    const parsed = Number(value);
    return Number.isFinite(parsed) ? parsed : null;
  }
  return null;
}

function parseDatabaseHost(databaseUrl: string | undefined): string | null {
  if (!databaseUrl) return null;
  try {
    const url = new URL(databaseUrl);
    return url.hostname || null;
  } catch {
    return null;
  }
}

function extractShortPgVersion(fullVersion: unknown): string | null {
  if (typeof fullVersion !== 'string' || !fullVersion.trim()) return null;
  const match = fullVersion.match(/PostgreSQL\s+([^\s,]+)/i);
  return match ? `PostgreSQL ${match[1]}` : fullVersion.slice(0, 60);
}

@Injectable()
export class NeonUsageService {
  private readonly logger = new Logger(NeonUsageService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly configService: ConfigService,
  ) {}

  async getNeonUsage(): Promise<NeonUsageResponse> {
    const databaseUrl = this.configService.get<string>('DATABASE_URL');
    const host = parseDatabaseHost(databaseUrl);
    const isNeonHost = Boolean(host && host.toLowerCase().includes('neon.tech'));

    const [database, neonApi] = await Promise.all([
      this.fetchPostgresMetrics(),
      this.fetchNeonCloudApiMetrics(host),
    ]);

    return {
      fetchedAt: new Date().toISOString(),
      provider: {
        host,
        isNeonHost,
      },
      database,
      neonApi,
    };
  }

  private async fetchPostgresMetrics(): Promise<PostgresUsageMetrics> {
    try {
      const [dbInfoRows, connRows, statDbRows, tableSummaryRows, largestTableRows] =
        await Promise.all([
          this.prisma.$queryRaw<
            Array<{
              database_name: string;
              pg_version: string;
              database_size_bytes: bigint;
              max_connections: number;
            }>
          >`
            SELECT
              current_database()::text AS database_name,
              version()::text AS pg_version,
              pg_database_size(current_database())::bigint AS database_size_bytes,
              current_setting('max_connections')::int AS max_connections
          `,
          this.prisma.$queryRaw<
            Array<{
              active_connections: bigint;
              idle_connections: bigint;
              total_connections: bigint;
            }>
          >`
            SELECT
              COUNT(*) FILTER (WHERE state = 'active')::bigint AS active_connections,
              COUNT(*) FILTER (WHERE state = 'idle')::bigint AS idle_connections,
              COUNT(*)::bigint AS total_connections
            FROM pg_stat_activity
            WHERE datname = current_database()
          `,
          this.prisma.$queryRaw<
            Array<{
              xact_commit: bigint;
              xact_rollback: bigint;
              blks_read: bigint;
              blks_hit: bigint;
              tup_inserted: bigint;
              tup_updated: bigint;
              tup_deleted: bigint;
              cache_hit_ratio: string | number | null;
            }>
          >`
            SELECT
              xact_commit::bigint,
              xact_rollback::bigint,
              blks_read::bigint,
              blks_hit::bigint,
              tup_inserted::bigint,
              tup_updated::bigint,
              tup_deleted::bigint,
              CASE
                WHEN (blks_hit + blks_read) > 0
                THEN ROUND((blks_hit::numeric / (blks_hit + blks_read)::numeric) * 100, 2)::float8
                ELSE NULL
              END AS cache_hit_ratio
            FROM pg_stat_database
            WHERE datname = current_database()
            LIMIT 1
          `,
          this.prisma.$queryRaw<
            Array<{
              table_count: bigint;
              total_live_rows: bigint | null;
              total_dead_rows: bigint | null;
            }>
          >`
            SELECT
              COUNT(*)::bigint AS table_count,
              COALESCE(SUM(n_live_tup), 0)::bigint AS total_live_rows,
              COALESCE(SUM(n_dead_tup), 0)::bigint AS total_dead_rows
            FROM pg_stat_user_tables
          `,
          this.prisma.$queryRaw<
            Array<{
              table_name: string;
              total_bytes: bigint;
              table_bytes: bigint;
              index_bytes: bigint;
              live_rows: bigint;
            }>
          >`
            SELECT
              relname::text AS table_name,
              pg_total_relation_size(relid)::bigint AS total_bytes,
              pg_relation_size(relid)::bigint AS table_bytes,
              pg_indexes_size(relid)::bigint AS index_bytes,
              n_live_tup::bigint AS live_rows
            FROM pg_stat_user_tables
            ORDER BY pg_total_relation_size(relid) DESC
            LIMIT 8
          `,
        ]);

      const dbInfo = dbInfoRows[0];
      const conn = connRows[0];
      const statDb = statDbRows[0];
      const tableSummary = tableSummaryRows[0];

      return {
        available: true,
        error: null,
        databaseName: dbInfo?.database_name ?? null,
        postgresVersion: extractShortPgVersion(dbInfo?.pg_version),
        databaseSizeBytes: toNumberOrNull(dbInfo?.database_size_bytes),
        activeConnections: toNumberOrNull(conn?.active_connections),
        idleConnections: toNumberOrNull(conn?.idle_connections),
        totalConnections: toNumberOrNull(conn?.total_connections),
        maxConnections: toNumberOrNull(dbInfo?.max_connections),
        cacheHitRatioPercent: toNumberOrNull(statDb?.cache_hit_ratio),
        xactCommit: toNumberOrNull(statDb?.xact_commit),
        xactRollback: toNumberOrNull(statDb?.xact_rollback),
        blocksRead: toNumberOrNull(statDb?.blks_read),
        blocksHit: toNumberOrNull(statDb?.blks_hit),
        tuplesInserted: toNumberOrNull(statDb?.tup_inserted),
        tuplesUpdated: toNumberOrNull(statDb?.tup_updated),
        tuplesDeleted: toNumberOrNull(statDb?.tup_deleted),
        tableCount: toNumberOrNull(tableSummary?.table_count),
        totalLiveRows: toNumberOrNull(tableSummary?.total_live_rows),
        totalDeadRows: toNumberOrNull(tableSummary?.total_dead_rows),
        largestTables: largestTableRows.map((row) => ({
          tableName: row.table_name,
          totalBytes: toNumberOrNull(row.total_bytes),
          tableBytes: toNumberOrNull(row.table_bytes),
          indexBytes: toNumberOrNull(row.index_bytes),
          liveRows: toNumberOrNull(row.live_rows),
        })),
      };
    } catch (err) {
      const message =
        err instanceof Error ? err.message : 'Failed to query PostgreSQL system metrics';
      this.logger.error(`Failed to query PostgreSQL usage metrics: ${message}`);
      return {
        available: false,
        error: message,
        databaseName: null,
        postgresVersion: null,
        databaseSizeBytes: null,
        activeConnections: null,
        idleConnections: null,
        totalConnections: null,
        maxConnections: null,
        cacheHitRatioPercent: null,
        xactCommit: null,
        xactRollback: null,
        blocksRead: null,
        blocksHit: null,
        tuplesInserted: null,
        tuplesUpdated: null,
        tuplesDeleted: null,
        tableCount: null,
        totalLiveRows: null,
        totalDeadRows: null,
        largestTables: [],
      };
    }
  }

  private async fetchNeonCloudApiMetrics(
    dbHost: string | null,
  ): Promise<NeonApiUsageResult> {
    const apiKey = this.configService.get<string>('NEON_API_KEY')?.trim();
    const configuredProjectId = this.configService.get<string>('NEON_PROJECT_ID')?.trim();

    if (!apiKey) {
      return {
        configured: false,
        available: false,
        error: null,
        reason:
          'NEON_API_KEY is not configured on the server. Live PostgreSQL usage metrics are shown directly from the connected database.',
        project: null,
        consumption: null,
      };
    }

    const headers = {
      Authorization: `Bearer ${apiKey}`,
      Accept: 'application/json',
    };

    try {
      let projectId = configuredProjectId || null;

      if (!projectId) {
        const listRes = await fetch('https://console.neon.tech/api/v2/projects?limit=20', {
          headers,
          signal: AbortSignal.timeout(8000),
        });
        if (!listRes.ok) {
          throw new Error(`Neon API projects lookup failed (HTTP ${listRes.status})`);
        }
        const listData = (await listRes.json()) as {
          projects?: Array<{ id: string; name?: string }>;
        };
        const projects = listData.projects ?? [];
        if (projects.length === 0) {
          throw new Error('No Neon projects accessible for the configured NEON_API_KEY.');
        }

        if (projects.length === 1) {
          projectId = projects[0].id;
        } else if (dbHost) {
          for (const candidate of projects) {
            const epRes = await fetch(
              `https://console.neon.tech/api/v2/projects/${encodeURIComponent(candidate.id)}/endpoints`,
              { headers, signal: AbortSignal.timeout(5000) },
            );
            if (epRes.ok) {
              const epData = (await epRes.json()) as {
                endpoints?: Array<{ host?: string }>;
              };
              const normalizedDbHost = dbHost.replace('-pooler.', '.');
              const matches = (epData.endpoints ?? []).some(
                (ep) =>
                  ep.host &&
                  (ep.host === dbHost ||
                    ep.host === normalizedDbHost ||
                    dbHost.startsWith(ep.host.split('.')[0])),
              );
              if (matches) {
                projectId = candidate.id;
                break;
              }
            }
          }
          if (!projectId) {
            throw new Error(
              'Multiple Neon projects found; set NEON_PROJECT_ID on the server to select the target project.',
            );
          }
        } else {
          projectId = projects[0].id;
        }
      }

      const projectRes = await fetch(
        `https://console.neon.tech/api/v2/projects/${encodeURIComponent(projectId)}`,
        {
          headers,
          signal: AbortSignal.timeout(8000),
        },
      );

      if (!projectRes.ok) {
        throw new Error(`Neon API project fetch failed (HTTP ${projectRes.status})`);
      }

      const payload = (await projectRes.json()) as {
        project?: Record<string, unknown>;
      };
      const proj = payload.project;
      if (!proj) {
        throw new Error('Neon API response did not include project details.');
      }

      const quotaRaw =
        proj.quota && typeof proj.quota === 'object'
          ? (proj.quota as Record<string, unknown>)
          : null;

      return {
        configured: true,
        available: true,
        error: null,
        reason: null,
        project: {
          id: String(proj.id ?? projectId),
          name: typeof proj.name === 'string' ? proj.name : projectId,
          regionId: typeof proj.region_id === 'string' ? proj.region_id : null,
          platformId: typeof proj.platform_id === 'string' ? proj.platform_id : null,
          pgVersion: toNumberOrNull(proj.pg_version),
        },
        consumption: {
          periodStart:
            typeof proj.consumption_period_start === 'string'
              ? proj.consumption_period_start
              : null,
          periodEnd:
            typeof proj.consumption_period_end === 'string'
              ? proj.consumption_period_end
              : null,
          computeTimeSeconds: toNumberOrNull(proj.compute_time_seconds),
          activeTimeSeconds: toNumberOrNull(proj.active_time_seconds),
          cpuUsedSeconds: toNumberOrNull(proj.cpu_used_sec),
          writtenDataBytes: toNumberOrNull(proj.written_data_bytes),
          dataTransferBytes: toNumberOrNull(proj.data_transfer_bytes),
          syntheticStorageBytes: toNumberOrNull(proj.synthetic_storage_size),
          logicalSizeBytes: toNumberOrNull(proj.logical_size),
          quota: quotaRaw
            ? {
                activeTimeSeconds: toNumberOrNull(quotaRaw.active_time_seconds),
                computeTimeSeconds: toNumberOrNull(quotaRaw.compute_time_seconds),
                writtenDataBytes: toNumberOrNull(quotaRaw.written_data_bytes),
                dataTransferBytes: toNumberOrNull(quotaRaw.data_transfer_bytes),
                logicalSizeBytes: toNumberOrNull(quotaRaw.logical_size),
              }
            : null,
        },
      };
    } catch (err) {
      const message =
        err instanceof Error ? err.message : 'Failed to retrieve Neon Cloud API metrics';
      this.logger.warn(`Neon Cloud API unavailable: ${message}`);
      return {
        configured: true,
        available: false,
        error: message,
        reason: null,
        project: null,
        consumption: null,
      };
    }
  }
}
