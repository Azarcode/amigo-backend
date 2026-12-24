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
  branch: string;
  periodLeadsCount: number;
  allTimeLeadsCount: number;
  convertedCount: number;
  followUpsCompleted: number;
  admissionsConfirmed: number;
  presentDays: number;
  absentDays: number;
  leaveDays: number;
  halfDays: number;
  attendancePercentage: number;
  performanceScore: number;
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

export interface BestPerformerSummary {
  userId: string;
  name: string;
  role: Role;
  branch: string;
  periodLabel: string;
  leadsCreated: number;
  followUpsCompleted: number;
  admissionsConfirmed: number;
  attendancePercentage: number;
  performanceScore: number;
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
    totalLeadsCreated: number;
    totalFollowUpsCompleted: number;
    totalAdmissionsConfirmed: number;
    totalPresentDays: number;
    totalAbsentDays: number;
    totalLeaveDays: number;
    averageAttendancePercentage: number;
    averagePerformanceScore: number;
  };
  bestPerformer: BestPerformerSummary | null;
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
    const scopedEmployeeId = isPrivileged ? requestedEmployeeId : currentUser.id;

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

    const attendanceStartUtc = new Date(`${startDateKey}T00:00:00.000Z`);
    const attendanceEndUtc = new Date(`${endDateKey}T23:59:59.999Z`);

    const [
      activeEmployees,
      allAttributedLeads,
      allTimeOverallCount,
      unattributedCount,
      leadFollowUpLogs,
      confirmedStudentHistory,
      confirmedStudentsInPeriod,
      hrEmployees,
    ] = await Promise.all([
      isPrivileged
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
        : Promise.resolve([
            {
              id: currentUser.id,
              name: currentUser.name,
              email: currentUser.email,
              role: currentUser.role,
              allowedSectors: currentUser.allowedSectors ?? [],
              allowedBranches: currentUser.allowedBranches ?? [],
            },
          ]),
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
              allowedBranches: true,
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
      this.prisma.leadStatusHistory.findMany({
        where: {
          changedById: { not: null },
          createdAt: { gte: rangeStartUtc, lte: rangeEndUtc },
          lead: leadBaseWhere,
          ...(isPrivileged ? {} : { changedById: currentUser.id }),
        },
        select: {
          id: true,
          changedById: true,
          changedBy: {
            select: { id: true, name: true, email: true, role: true, allowedBranches: true },
          },
        },
      }),
      this.prisma.studentStatusHistory.findMany({
        where: {
          toStatus: { in: ['ADMISSION_CONFIRMED', 'ADMISSION_COMPLETED'] as any },
          createdAt: { gte: rangeStartUtc, lte: rangeEndUtc },
          student: {
            ...(branchWhere ?? {}),
          },
        },
        select: {
          studentId: true,
          changedById: true,
          changedBy: {
            select: { id: true, name: true, email: true, role: true, allowedBranches: true },
          },
          student: {
            select: {
              id: true,
              assignedAgentId: true,
              assignedAgent: {
                select: { id: true, name: true, email: true, role: true, allowedBranches: true },
              },
              lead: {
                select: {
                  calledById: true,
                  createdById: true,
                  calledBy: {
                    select: { id: true, name: true, email: true, role: true, allowedBranches: true },
                  },
                },
              },
            },
          },
        },
      }),
      this.prisma.student.findMany({
        where: {
          ...(branchWhere ?? {}),
          admissionStatus: { in: ['ADMISSION_CONFIRMED', 'ADMISSION_COMPLETED'] as any },
          admissionDate: { gte: rangeStartUtc, lte: rangeEndUtc },
        },
        select: {
          id: true,
          assignedAgentId: true,
          assignedAgent: {
            select: { id: true, name: true, email: true, role: true, allowedBranches: true },
          },
          lead: {
            select: {
              calledById: true,
              createdById: true,
              calledBy: {
                select: { id: true, name: true, email: true, role: true, allowedBranches: true },
              },
            },
          },
        },
      }),
      this.prisma.hrEmployee.findMany({
        where: {
          status: 'ACTIVE',
          ...(branchWhere ?? {}),
        },
        select: {
          id: true,
          userId: true,
          name: true,
          email: true,
          branch: true,
          attendances: {
            where: {
              date: { gte: attendanceStartUtc, lte: attendanceEndUtc },
            },
            select: {
              id: true,
              status: true,
            },
          },
        },
      }),
    ]);

    const overallSeriesMap = new Map<string, number>();
    const employeeSeriesMap = new Map<string, number>();
    for (const day of dayKeys) {
      overallSeriesMap.set(day.key, 0);
      employeeSeriesMap.set(day.key, 0);
    }

    type InternalStaffStats = {
      userId: string;
      name: string;
      email: string;
      role: Role;
      branch: string;
      periodLeadsCount: number;
      allTimeLeadsCount: number;
      convertedCount: number;
      followUpsCompleted: number;
      admissionsConfirmed: number;
      presentDays: number;
      absentDays: number;
      leaveDays: number;
      halfDays: number;
    };

    const breakdownMap = new Map<string, InternalStaffStats>();

    const formatUserBranches = (allowedBranches?: string[] | null, fallback?: string | null) => {
      const normalized = normalizeBranchList(allowedBranches ?? undefined);
      if (normalized.length > 0) return normalized.join(', ');
      return fallback || 'Kollam (Head Office)';
    };

    const ensureEntry = (userObj: {
      id: string;
      name?: string | null;
      email?: string | null;
      role?: string | null;
      allowedBranches?: string[] | null;
    }, fallbackBranch?: string | null): InternalStaffStats => {
      let existing = breakdownMap.get(userObj.id);
      if (!existing) {
        existing = {
          userId: userObj.id,
          name: userObj.name ?? 'Unknown Staff',
          email: userObj.email ?? '',
          role: (userObj.role as Role) ?? Role.STAFF,
          branch: formatUserBranches(userObj.allowedBranches, fallbackBranch),
          periodLeadsCount: 0,
          allTimeLeadsCount: 0,
          convertedCount: 0,
          followUpsCompleted: 0,
          admissionsConfirmed: 0,
          presentDays: 0,
          absentDays: 0,
          leaveDays: 0,
          halfDays: 0,
        };
        breakdownMap.set(userObj.id, existing);
      }
      return existing;
    };

    for (const emp of activeEmployees) {
      ensureEntry(emp);
    }

    let totalOverallInPeriod = 0;
    let totalEmployeeInPeriod = 0;

    // 1. Attribute Leads Created strictly to `lead.createdById`
    for (const lead of allAttributedLeads) {
      if (!lead.createdById) continue;

      const entry = ensureEntry({
        id: lead.createdById,
        name: lead.createdBy?.name ?? 'Deleted / Unknown Staff',
        email: lead.createdBy?.email ?? '',
        role: lead.createdBy?.role ?? lead.createdByRole ?? Role.STAFF,
        allowedBranches: lead.createdBy?.allowedBranches,
      });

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

    // 2. Attribute Follow-ups Completed strictly to `LeadStatusHistory.changedById`
    for (const log of leadFollowUpLogs) {
      if (!log.changedById) continue;
      if (!isPrivileged && log.changedById !== currentUser.id) continue;
      const entry = ensureEntry({
        id: log.changedById,
        name: log.changedBy?.name ?? 'Unknown Staff',
        email: log.changedBy?.email ?? '',
        role: log.changedBy?.role ?? Role.STAFF,
        allowedBranches: log.changedBy?.allowedBranches,
      });
      entry.followUpsCompleted += 1;
    }

    // 3. Attribute Confirmed Admissions (deduplicated per student)
    const countedStudentIds = new Set<string>();
    const creditAdmission = (
      studentId: string,
      userId?: string | null,
      userMeta?: {
        id: string;
        name?: string | null;
        email?: string | null;
        role?: string | null;
        allowedBranches?: string[] | null;
      } | null,
    ) => {
      if (!userId || countedStudentIds.has(studentId)) return;
      if (!isPrivileged && userId !== currentUser.id) return;
      countedStudentIds.add(studentId);
      const entry = ensureEntry({
        id: userId,
        name: userMeta?.name ?? 'Unknown Staff',
        email: userMeta?.email ?? '',
        role: userMeta?.role ?? Role.STAFF,
        allowedBranches: userMeta?.allowedBranches,
      });
      entry.admissionsConfirmed += 1;
    };

    for (const hist of confirmedStudentHistory) {
      const ownerId =
        hist.student?.assignedAgentId ??
        hist.changedById ??
        hist.student?.lead?.calledById ??
        hist.student?.lead?.createdById;
      const ownerMeta =
        hist.student?.assignedAgent ??
        hist.changedBy ??
        hist.student?.lead?.calledBy ??
        null;
      creditAdmission(hist.studentId, ownerId, ownerMeta);
    }

    for (const st of confirmedStudentsInPeriod) {
      const ownerId =
        st.assignedAgentId ?? st.lead?.calledById ?? st.lead?.createdById;
      const ownerMeta = st.assignedAgent ?? st.lead?.calledBy ?? null;
      creditAdmission(st.id, ownerId, ownerMeta);
    }

    // 4. Attach HR Attendance Records to matching staff user
    const breakdownList = Array.from(breakdownMap.values());
    for (const hr of hrEmployees) {
      const matched =
        (hr.userId ? breakdownMap.get(hr.userId) : undefined) ||
        (hr.email
          ? breakdownList.find(
              (b) => b.email && b.email.toLowerCase() === hr.email!.trim().toLowerCase(),
            )
          : undefined) ||
        breakdownList.find(
          (b) => b.name.trim().toLowerCase() === hr.name.trim().toLowerCase(),
        );

      if (!matched) continue;
      if (!isPrivileged && matched.userId !== currentUser.id) continue;

      if (hr.branch && (!matched.branch || matched.branch === 'Kollam (Head Office)')) {
        matched.branch = hr.branch;
      }

      for (const att of hr.attendances) {
        if (att.status === 'PRESENT') matched.presentDays += 1;
        else if (att.status === 'ABSENT') matched.absentDays += 1;
        else if (att.status === 'ON_LEAVE') matched.leaveDays += 1;
        else if (att.status === 'HALF_DAY') matched.halfDays += 1;
      }
    }

    const filteredBreakdownSource = breakdownList.filter((item) => {
      if (scopedEmployeeId && item.userId !== scopedEmployeeId) return false;
      return (
        item.allTimeLeadsCount > 0 ||
        item.periodLeadsCount > 0 ||
        item.followUpsCompleted > 0 ||
        item.admissionsConfirmed > 0 ||
        item.presentDays + item.absentDays + item.leaveDays + item.halfDays > 0 ||
        isPrivileged
      );
    });

    // Cohort maximums across visible/active staff for transparent relative performance score
    const scoringBasis = breakdownList.filter(
      (item) =>
        item.periodLeadsCount > 0 ||
        item.followUpsCompleted > 0 ||
        item.admissionsConfirmed > 0 ||
        item.presentDays + item.absentDays + item.leaveDays + item.halfDays > 0,
    );
    const maxLeads = Math.max(0, ...scoringBasis.map((s) => s.periodLeadsCount));
    const maxFollowUps = Math.max(0, ...scoringBasis.map((s) => s.followUpsCompleted));
    const maxAdmissions = Math.max(0, ...scoringBasis.map((s) => s.admissionsConfirmed));

    const staffBreakdown: StaffBreakdownItem[] = filteredBreakdownSource
      .map((item) => {
        const totalMarkedAttendance =
          item.presentDays + item.absentDays + item.leaveDays + item.halfDays;
        const attendancePercentage =
          totalMarkedAttendance > 0
            ? Math.round(
                ((item.presentDays + item.halfDays * 0.5) / totalMarkedAttendance) * 1000,
              ) / 10
            : 0;

        const leadsComponent = maxLeads > 0 ? (item.periodLeadsCount / maxLeads) * 25 : 0;
        const followUpsComponent =
          maxFollowUps > 0 ? (item.followUpsCompleted / maxFollowUps) * 25 : 0;
        const admissionsComponent =
          maxAdmissions > 0 ? (item.admissionsConfirmed / maxAdmissions) * 35 : 0;
        const attendanceComponent = (attendancePercentage / 100) * 15;
        const performanceScore =
          Math.round(
            (leadsComponent + followUpsComponent + admissionsComponent + attendanceComponent) * 10,
          ) / 10;

        return {
          ...item,
          attendancePercentage,
          performanceScore,
          sharePercent:
            totalOverallInPeriod > 0
              ? Math.round((item.periodLeadsCount / totalOverallInPeriod) * 1000) / 10
              : 0,
        };
      })
      .sort((a, b) => {
        if (b.performanceScore !== a.performanceScore) {
          return b.performanceScore - a.performanceScore;
        }
        if (b.admissionsConfirmed !== a.admissionsConfirmed) {
          return b.admissionsConfirmed - a.admissionsConfirmed;
        }
        return b.periodLeadsCount - a.periodLeadsCount;
      });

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

    const activeCreatorsCount = staffBreakdown.filter((item) => item.periodLeadsCount > 0).length;
    const totalLeadsCreated = staffBreakdown.reduce((sum, s) => sum + s.periodLeadsCount, 0);
    const totalFollowUpsCompleted = staffBreakdown.reduce(
      (sum, s) => sum + s.followUpsCompleted,
      0,
    );
    const totalAdmissionsConfirmed = staffBreakdown.reduce(
      (sum, s) => sum + s.admissionsConfirmed,
      0,
    );
    const totalPresentDays = staffBreakdown.reduce((sum, s) => sum + s.presentDays, 0);
    const totalAbsentDays = staffBreakdown.reduce((sum, s) => sum + s.absentDays, 0);
    const totalLeaveDays = staffBreakdown.reduce((sum, s) => sum + s.leaveDays, 0);
    const totalHalfDays = staffBreakdown.reduce((sum, s) => sum + s.halfDays, 0);
    const totalMarkedDays = totalPresentDays + totalAbsentDays + totalLeaveDays + totalHalfDays;
    const averageAttendancePercentage =
      totalMarkedDays > 0
        ? Math.round(((totalPresentDays + totalHalfDays * 0.5) / totalMarkedDays) * 1000) / 10
        : 0;
    const scoredCount = staffBreakdown.length || 1;
    const averagePerformanceScore =
      staffBreakdown.length > 0
        ? Math.round(
            (staffBreakdown.reduce((sum, s) => sum + s.performanceScore, 0) / scoredCount) * 10,
          ) / 10
        : 0;

    const topCandidate = staffBreakdown.find(
      (item) =>
        item.periodLeadsCount > 0 ||
        item.followUpsCompleted > 0 ||
        item.admissionsConfirmed > 0 ||
        item.attendancePercentage > 0,
    );
    const bestPerformer: BestPerformerSummary | null = topCandidate
      ? {
          userId: topCandidate.userId,
          name: topCandidate.name,
          role: topCandidate.role,
          branch: topCandidate.branch,
          periodLabel: `${startDateKey} to ${endDateKey}`,
          leadsCreated: topCandidate.periodLeadsCount,
          followUpsCompleted: topCandidate.followUpsCompleted,
          admissionsConfirmed: topCandidate.admissionsConfirmed,
          attendancePercentage: topCandidate.attendancePercentage,
          performanceScore: topCandidate.performanceScore,
        }
      : null;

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
      canSelectEmployee: isPrivileged,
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
        totalLeadsCreated,
        totalFollowUpsCompleted,
        totalAdmissionsConfirmed,
        totalPresentDays,
        totalAbsentDays,
        totalLeaveDays,
        averageAttendancePercentage,
        averagePerformanceScore,
      },
      bestPerformer,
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
