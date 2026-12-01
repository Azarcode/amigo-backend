import { Inject, Injectable } from '@nestjs/common';
import {
  buildBranchPrismaWhere,
  resolveScopedBranchFilter,
} from '../../../../common/utils/branch-access.util.js';
import { PrismaService } from '../../../../infrastructure/prisma/prisma.service.js';
import { evaluateReminderState } from '../../../education/domain/notification-reminder.utils.js';
import { SafeUser } from '../../../users/domain/entities/user.entity.js';
import { Role } from '../../../users/domain/enums/role.enum.js';
import { Lead } from '../../domain/entities/lead.entity.js';
import {
  LEAD_REPOSITORY,
  type ILeadRepository,
} from '../../domain/repositories/lead.repository.interface.js';

export interface GetFollowUpRemindersQuery {
  todayStart?: string;
  todayEnd?: string;
  branch?: string;
}

export interface DeadlineReminderSummary {
  id: string;
  title: string;
  category: string;
  taskType: string;
  sector: string | null;
  eventDate: Date;
  reminderPreset: string | null;
  reminderAt: Date | null;
  triggeredAt: Date | null;
  completedAt: Date | null;
  description: string | null;
  priority: string;
  status: string;
  reminderState: 'UPCOMING' | 'OVERDUE' | 'COMPLETED';
  isTriggered: boolean;
  isApproaching: boolean;
  leadId: string | null;
  studentId: string | null;
  lead?: {
    id: string;
    serialNumber: number;
    studentName: string;
    phoneNumber: string;
    sector: string;
    leadStatus: string;
  } | null;
  student?: {
    id: string;
    studentId: string;
    name: string;
    phone: string;
    courseSelected: string | null;
    feeStatus: string;
  } | null;
  assignedTo?: {
    id: string;
    name: string;
    email: string;
    role: string;
  } | null;
  createdBy?: {
    id: string;
    name: string;
    email: string;
    role: string;
  } | null;
}

export interface FollowUpRemindersResult {
  today: Lead[];
  overdue: Lead[];
  deadlineReminders: {
    upcoming: DeadlineReminderSummary[];
    overdue: DeadlineReminderSummary[];
  };
  counts: {
    today: number;
    overdue: number;
    deadlineUpcoming: number;
    deadlineOverdue: number;
    total: number;
  };
}

@Injectable()
export class GetFollowUpRemindersUseCase {
  constructor(
    @Inject(LEAD_REPOSITORY)
    private readonly leadRepository: ILeadRepository,
    private readonly prisma: PrismaService,
  ) {}

  async execute(
    query: GetFollowUpRemindersQuery,
    currentUser: SafeUser,
  ): Promise<FollowUpRemindersResult> {
    const isPrivileged =
      currentUser.role === Role.SUPER_ADMIN ||
      currentUser.role === Role.ADMIN ||
      currentUser.role === Role.MANAGER;
    const now = new Date();
    const todayStart = query.todayStart
      ? new Date(query.todayStart)
      : new Date(new Date().setHours(0, 0, 0, 0));
    const todayEnd = query.todayEnd
      ? new Date(query.todayEnd)
      : new Date(new Date().setHours(23, 59, 59, 999));

    // Trigger any due deadline reminders atomically once
    await this.prisma.notificationItem.updateMany({
      where: {
        status: 'ACTIVE',
        completedAt: null,
        triggeredAt: null,
        reminderAt: { lte: now },
      },
      data: {
        triggeredAt: now,
      },
    });

    const notificationWhere: any = {
      status: 'ACTIVE',
      completedAt: null,
      OR: [
        { triggeredAt: { not: null } },
        { reminderAt: { lte: now } },
        { eventDate: { lte: todayEnd } },
      ],
    };

    const allowedBranchesFilter = resolveScopedBranchFilter(currentUser, query.branch);
    const branchWhere = buildBranchPrismaWhere(allowedBranchesFilter, 'branch');

    const notificationAndConditions: any[] = [];
    if (branchWhere) {
      notificationAndConditions.push({
        OR: [
          { lead: branchWhere },
          { student: branchWhere },
          ...(allowedBranchesFilter?.includes('Kollam (Head Office)')
            ? [{ AND: [{ leadId: null }, { studentId: null }] }]
            : []),
        ],
      });
    }

    if (!isPrivileged) {
      notificationAndConditions.push({
        OR: [
          { assignedToId: currentUser.id },
          { createdById: currentUser.id },
          { lead: { calledById: currentUser.id } },
          { lead: { createdById: currentUser.id } },
          { student: { assignedAgentId: currentUser.id } },
        ],
      });
    }

    if (notificationAndConditions.length > 0) {
      notificationWhere.AND = notificationAndConditions;
    }

    const [{ today, overdue }, activeNotifications] = await Promise.all([
      this.leadRepository.findFollowUpReminders({
        todayStart,
        todayEnd,
        userId: currentUser.id,
        isPrivileged,
        allowedBranchesFilter,
      }),
      this.prisma.notificationItem.findMany({
        where: notificationWhere,
        include: {
          lead: {
            select: {
              id: true,
              serialNumber: true,
              studentName: true,
              phoneNumber: true,
              sector: true,
              leadStatus: true,
            },
          },
          student: {
            select: {
              id: true,
              studentId: true,
              name: true,
              phone: true,
              courseSelected: true,
              feeStatus: true,
            },
          },
          assignedTo: {
            select: { id: true, name: true, email: true, role: true },
          },
          createdBy: {
            select: { id: true, name: true, email: true, role: true },
          },
        },
        orderBy: [{ eventDate: 'asc' }],
      }),
    ]);

    const leadIdsInFollowUpLists = new Set<string>([
      ...today.map((l) => l.id),
      ...overdue.map((l) => l.id),
    ]);

    const deadlineUpcoming: DeadlineReminderSummary[] = [];
    const deadlineOverdue: DeadlineReminderSummary[] = [];

    for (const item of activeNotifications) {
      // Prevent duplicating a Lead follow-up that is already listed in `today`/`overdue`
      if (
        item.taskType === 'FOLLOW_UP' &&
        item.leadId &&
        leadIdsInFollowUpLists.has(item.leadId)
      ) {
        continue;
      }

      const evaluated = evaluateReminderState(item, now);
      if (evaluated.reminderState === 'COMPLETED') continue;

      const summary: DeadlineReminderSummary = {
        id: item.id,
        title: item.title,
        category: item.category,
        taskType: item.taskType,
        sector: item.sector ?? item.lead?.sector ?? (item.studentId ? 'EDUCATION' : null),
        eventDate: item.eventDate,
        reminderPreset: item.reminderPreset,
        reminderAt: item.reminderAt,
        triggeredAt: item.triggeredAt,
        completedAt: item.completedAt,
        description: item.description,
        priority: item.priority,
        status: item.status,
        reminderState: evaluated.reminderState,
        isTriggered: evaluated.isTriggered,
        isApproaching: evaluated.isApproaching,
        leadId: item.leadId,
        studentId: item.studentId,
        lead: item.lead,
        student: item.student,
        assignedTo: item.assignedTo,
        createdBy: item.createdBy,
      };

      if (evaluated.reminderState === 'OVERDUE') {
        deadlineOverdue.push(summary);
      } else {
        deadlineUpcoming.push(summary);
      }
    }

    return {
      today,
      overdue,
      deadlineReminders: {
        upcoming: deadlineUpcoming,
        overdue: deadlineOverdue,
      },
      counts: {
        today: today.length,
        overdue: overdue.length,
        deadlineUpcoming: deadlineUpcoming.length,
        deadlineOverdue: deadlineOverdue.length,
        total:
          today.length +
          overdue.length +
          deadlineUpcoming.length +
          deadlineOverdue.length,
      },
    };
  }
}
