import { BadRequestException, Injectable } from '@nestjs/common';
import {
  buildBranchPrismaWhere,
  normalizeBranchList,
  resolveScopedBranchFilter,
} from '../../../../common/utils/branch-access.util.js';
import { PrismaService } from '../../../../infrastructure/prisma/prisma.service.js';
import type { SafeUser } from '../../../users/domain/entities/user.entity.js';
import { Role } from '../../../users/domain/enums/role.enum.js';
import { LeadStatus } from '../../domain/enums/lead-status.enum.js';
import type { Sector } from '../../domain/enums/sector.enum.js';

export interface StaffPerformanceQuery {
  startDate?: string;
  endDate?: string;
  tzOffsetMinutes?: number;
  sector?: 'EDUCATION' | 'JOBS' | 'ALL';
  branch?: string;
  employeeId?: string;
}

export interface StaffPerformancePoint {
  key: string;
  label: string;
  overallCount: number;
  employeeCount: number | null;
}

export interface StaffBreakdownItem {
  userId: string;
  name: string;
  email: string;
  role: Role;
  periodLeadsCount: number;
  allTimeLeadsCount: number;
  convertedCount: number;
  sharePercent: number;
}

export interface StaffPerformanceEmployeeOption {
  id: string;
  name: string;
  email: string;
  role: Role;
  sector: string | null;
  branch: string | null;
}

export interface StaffPerformanceResult {
  startDate: string;
  endDate: string;
  totalDays: number;
  sector: 'EDUCATION' | 'JOBS' | 'ALL';
  branch: string;
  canSelectEmployee: boolean;
  selectedEmployee: {
    id: string;
    name: string;
    email: string;
    role: Role;
  } | null;
  series: StaffPerformancePoint[];
  summary: {
    totalOverallLeads: number;
    totalSelectedEmployeeLeads: number | null;
    allTimeOverallLeads: number;
    allTimeUnattributedLeads: number;
    averagePerPeriod: number;
    employeeAveragePerPeriod: number | null;
    peakBucket: { label: string; count: number } | null;
    activeCreatorsCount: number;
  };
  staffBreakdown: StaffBreakdownItem[];
  employees: StaffPerformanceEmployeeOption[];
}

const SHORT_MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

function formatLocalDayKey(date: Date, tzOffsetMinutes = 0): string {
  const shifted = new Date(date.getTime() - tzOffsetMinutes * 60_000);
  return shifted.toISOString().slice(0, 10);
}

function parseLocalDateRange(
  startStr?: string,
  endStr?: string,
  tzOffsetMinutes = 0,
): {
  startDateKey: string;
  endDateKey: string;
  rangeStartUtc: Date;
  rangeEndUtc: Date;
  dayKeys: { key: string; label: string }[];
} {
  const todayKey = formatLocalDayKey(new Date(), tzOffsetMinutes);
  const effectiveEndKey = endStr?.trim() || todayKey;
  const effectiveStartKey =
    startStr?.trim() ||
    (() => {
      const endMs = Date.parse(`${effectiveEndKey}T00:00:00.000Z`);
      const d = new Date(endMs);
      d.setUTCDate(1);
      return d.toISOString().slice(0, 10);
    })();

  const startMs = Date.parse(`${effectiveStartKey}T00:00:00.000Z`);
  const endMs = Date.parse(`${effectiveEndKey}T00:00:00.000Z`);

  if (Number.isNaN(startMs) || Number.isNaN(endMs)) {
    throw new BadRequestException('Invalid startDate or endDate provided.');
  }
  if (startMs > endMs) {
    throw new BadRequestException('Start date cannot be after end date.');
  }

  const totalDays = Math.floor((endMs - startMs) / 86_400_000) + 1;
  if (totalDays > 366) {
    throw new BadRequestException('Selected date range cannot exceed 366 days.');
  }

  const rangeStartUtc = new Date(startMs + tzOffsetMinutes * 60_000);
  const rangeEndUtc = new Date(endMs + tzOffsetMinutes * 60_000 + 86_400_000 - 1);

  const dayKeys: { key: string; label: string }[] = [];
  for (let i = 0; i < totalDays; i++) {
    const d = new Date(startMs + i * 86_400_000);
    const key = d.toISOString().slice(0, 10);
    dayKeys.push({
      key,
      label: `${SHORT_MONTHS[d.getUTCMonth()]} ${d.getUTCDate()}`,
    });
  }

  return {
    startDateKey: effectiveStartKey,
    endDateKey: effectiveEndKey,
    rangeStartUtc,
    rangeEndUtc,
    dayKeys,
  };
}

@Injectable()
export class GetStaffPerformanceUseCase {
  constructor(private readonly prisma: PrismaService) {}

  async execute(query: StaffPerformanceQuery, currentUser: SafeUser): Promise<StaffPerformanceResult> {
    const tzOffsetMinutes = query.tzOffsetMinutes ?? 0;
    const { startDateKey, endDateKey, rangeStartUtc, rangeEndUtc, dayKeys } =
      parseLocalDateRange(query.startDate, query.endDate, tzOffsetMinutes);

    const sector: 'EDUCATION' | 'JOBS' | 'ALL' = query.sector ?? 'ALL';
    const isSuperAdmin = currentUser.role === Role.SUPER_ADMIN;
    const isPrivileged =
      isSuperAdmin || currentUser.role === Role.ADMIN || currentUser.role === Role.MANAGER;

    const scopedBranches = resolveScopedBranchFilter(currentUser, query.branch);
    const branchWhere = buildBranchPrismaWhere(scopedBranches, 'branch');

    const requestedEmployeeId = query.employeeId?.trim() || null;
    const scopedEmployeeId = isSuperAdmin
      ? requestedEmployeeId
      : isPrivileged
        ? null
        : currentUser.id;

    const sectorFilter = sector !== 'ALL' ? { sector: sector as Sector } : {};
    const leadBaseWhere: any = {
      ...sectorFilter,
      ...(branchWhere ?? {}),
    };

    const employeeRoleScope = [Role.SUPER_ADMIN, Role.ADMIN, Role.MANAGER, Role.STAFF, Role.AGENT];

    const employeeWhere: any = {
      status: 'ACTIVE',
      role: { in: employeeRoleScope },
    };
    if (scopedBranches !== null && scopedBranches.length > 0) {
      employeeWhere.OR = [
        { role: Role.SUPER_ADMIN },
        { allowedBranches: { hasSome: scopedBranches } },
      ];
    }

    const [activeEmployees, allAttributedLeads, allTimeOverallCount, unattributedCount] =
      await Promise.all([
        isSuperAdmin
          ? this.prisma.user.findMany({
              where: employeeWhere,
              select: {
                id: true,
                name: true,
                email: true,
                role: true,
                allowedSectors: true,
                allowedBranches: true,
              },
              orderBy: { name: 'asc' },
            })
          : Promise.resolve([]),
        this.prisma.lead.findMany({
          where: {
            ...leadBaseWhere,
            createdById: { not: null },
            ...(isPrivileged ? {} : { createdById: currentUser.id }),
          },
          select: {
            id: true,
            createdById: true,
            createdByRole: true,
            leadStatus: true,
            createdAt: true,
            createdBy: {
              select: {
                id: true,
                name: true,
                email: true,
                role: true,
              },
            },
          },
        }),
        this.prisma.lead.count({
          where: {
            ...leadBaseWhere,
            ...(isPrivileged ? {} : { createdById: currentUser.id }),
          },
        }),
        this.prisma.lead.count({
          where: {
            ...leadBaseWhere,
            createdById: null,
            ...(isPrivileged ? {} : { createdById: currentUser.id }),
          },
        }),
      ]);

    const overallSeriesMap = new Map<string, number>();
    const employeeSeriesMap = new Map<string, number>();
    for (const day of dayKeys) {
      overallSeriesMap.set(day.key, 0);
      employeeSeriesMap.set(day.key, 0);
    }

    const breakdownMap = new Map<
      string,
      {
        userId: string;
        name: string;
        email: string;
        role: Role;
        periodLeadsCount: number;
        allTimeLeadsCount: number;
        convertedCount: number;
      }
    >();

    for (const emp of activeEmployees) {
      breakdownMap.set(emp.id, {
        userId: emp.id,
        name: emp.name,
        email: emp.email,
        role: emp.role as Role,
        periodLeadsCount: 0,
        allTimeLeadsCount: 0,
        convertedCount: 0,
      });
    }

    let totalOverallInPeriod = 0;
    let totalEmployeeInPeriod = 0;

    for (const lead of allAttributedLeads) {
      if (!lead.createdById) continue;

      let entry = breakdownMap.get(lead.createdById);
      if (!entry) {
        entry = {
          userId: lead.createdById,
          name: lead.createdBy?.name ?? 'Deleted / Unknown Staff',
          email: lead.createdBy?.email ?? '',
          role: ((lead.createdBy?.role ?? lead.createdByRole) as Role) ?? Role.STAFF,
          periodLeadsCount: 0,
          allTimeLeadsCount: 0,
          convertedCount: 0,
        };
        breakdownMap.set(lead.createdById, entry);
      }

      entry.allTimeLeadsCount += 1;
      if (lead.leadStatus === LeadStatus.CONVERTED) {
        entry.convertedCount += 1;
      }

      if (lead.createdAt >= rangeStartUtc && lead.createdAt <= rangeEndUtc) {
        entry.periodLeadsCount += 1;
        totalOverallInPeriod += 1;

        const bucketKey = formatLocalDayKey(lead.createdAt, tzOffsetMinutes);
        if (overallSeriesMap.has(bucketKey)) {
          overallSeriesMap.set(bucketKey, (overallSeriesMap.get(bucketKey) ?? 0) + 1);
        }

        if (scopedEmployeeId && lead.createdById === scopedEmployeeId) {
          totalEmployeeInPeriod += 1;
          if (employeeSeriesMap.has(bucketKey)) {
            employeeSeriesMap.set(bucketKey, (employeeSeriesMap.get(bucketKey) ?? 0) + 1);
          }
        }
      }
    }

    const series: StaffPerformancePoint[] = dayKeys.map((b) => ({
      key: b.key,
      label: b.label,
      overallCount: overallSeriesMap.get(b.key) ?? 0,
      employeeCount: scopedEmployeeId ? (employeeSeriesMap.get(b.key) ?? 0) : null,
    }));

    const selectedBreakdown = scopedEmployeeId ? breakdownMap.get(scopedEmployeeId) : undefined;
    const selectedEmpRecord = activeEmployees.find((e) => e.id === scopedEmployeeId);
    const selectedEmployee = scopedEmployeeId
      ? selectedBreakdown
        ? {
            id: selectedBreakdown.userId,
            name: selectedBreakdown.name,
            email: selectedBreakdown.email,
            role: selectedBreakdown.role,
          }
        : selectedEmpRecord
          ? {
              id: selectedEmpRecord.id,
              name: selectedEmpRecord.name,
              email: selectedEmpRecord.email,
              role: selectedEmpRecord.role as Role,
            }
          : null
      : null;

    const peakSourceSeries = series.map((p) => ({
      label: p.label,
      count: scopedEmployeeId ? (p.employeeCount ?? 0) : p.overallCount,
    }));
    const nonZeroPeak = peakSourceSeries.reduce<{ label: string; count: number } | null>(
      (best, cur) => {
        if (cur.count <= 0) return best;
        if (!best || cur.count > best.count) return cur;
        return best;
      },
      null,
    );

    const staffBreakdown: StaffBreakdownItem[] = Array.from(breakdownMap.values())
      .filter((item) => item.allTimeLeadsCount > 0 || item.periodLeadsCount > 0 || isSuperAdmin)
      .sort((a, b) => {
        if (b.periodLeadsCount !== a.periodLeadsCount) {
          return b.periodLeadsCount - a.periodLeadsCount;
        }
        return b.allTimeLeadsCount - a.allTimeLeadsCount;
      })
      .map((item) => ({
        ...item,
        sharePercent:
          totalOverallInPeriod > 0
            ? Math.round((item.periodLeadsCount / totalOverallInPeriod) * 1000) / 10
            : 0,
      }));

    const activeCreatorsCount = Array.from(breakdownMap.values()).filter(
      (item) => item.periodLeadsCount > 0,
    ).length;

    const divisor = dayKeys.length || 1;

    return {
      startDate: startDateKey,
      endDate: endDateKey,
      totalDays: dayKeys.length,
      sector,
      branch:
        scopedBranches === null
          ? 'ALL'
          : scopedBranches.length === 1
            ? scopedBranches[0]
            : scopedBranches.join(', '),
      canSelectEmployee: isSuperAdmin,
      selectedEmployee,
      series,
      summary: {
        totalOverallLeads: totalOverallInPeriod,
        totalSelectedEmployeeLeads: scopedEmployeeId ? totalEmployeeInPeriod : null,
        allTimeOverallLeads: allTimeOverallCount,
        allTimeUnattributedLeads: unattributedCount,
        averagePerPeriod: Math.round((totalOverallInPeriod / divisor) * 10) / 10,
        employeeAveragePerPeriod: scopedEmployeeId
          ? Math.round((totalEmployeeInPeriod / divisor) * 10) / 10
          : null,
        peakBucket: nonZeroPeak,
        activeCreatorsCount,
      },
      staffBreakdown,
      employees: activeEmployees.map((emp) => {
        const branches = normalizeBranchList(emp.allowedBranches);
        return {
          id: emp.id,
          name: emp.name,
          email: emp.email,
          role: emp.role as Role,
          sector:
            Array.isArray(emp.allowedSectors) && emp.allowedSectors.length > 0
              ? emp.allowedSectors.join(', ')
              : null,
          branch: branches.length > 0 ? branches.join(', ') : null,
        };
      }),
    };
  }
}
