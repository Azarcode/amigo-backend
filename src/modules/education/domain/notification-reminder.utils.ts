import { BadRequestException } from '@nestjs/common';

export type ReminderPreset =
  | '1_DAY'
  | '2_DAYS'
  | '3_DAYS'
  | '1_WEEK'
  | 'CUSTOM'
  | 'AT_DEADLINE';

export type ReminderComputedState = 'UPCOMING' | 'OVERDUE' | 'COMPLETED';

const VALID_NOTIFICATION_CATEGORIES = new Set([
  'ENTRANCE_EXAM',
  'KEAM',
  'LBS',
  'ITI',
  'REPORTING_DATE',
  'CLASS_COMMENCEMENT',
  'FEE_DEADLINE',
  'REGISTRATION_DEADLINE',
  'DOCUMENT_DEADLINE',
  'FOLLOW_UP',
  'TASK',
  'OTHER',
]);

const LEGACY_CATEGORY_MAP: Record<string, string> = {
  APPLICATION_DEADLINE: 'REGISTRATION_DEADLINE',
  ADMISSION_DEADLINE: 'REPORTING_DATE',
  FEE_REMINDER: 'FEE_DEADLINE',
  GENERAL: 'OTHER',
};

export function normalizeNotificationCategory(raw?: string | null): string {
  const upper = (raw || 'OTHER').trim().toUpperCase();
  if (VALID_NOTIFICATION_CATEGORIES.has(upper)) return upper;
  if (LEGACY_CATEGORY_MAP[upper]) return LEGACY_CATEGORY_MAP[upper];
  return 'OTHER';
}

export function inferTaskTypeFromCategory(
  taskType?: string | null,
  category?: string | null,
): string {
  if (taskType && taskType.trim()) {
    return taskType.trim().toUpperCase();
  }
  const cat = normalizeNotificationCategory(category);
  switch (cat) {
    case 'FOLLOW_UP':
      return 'FOLLOW_UP';
    case 'DOCUMENT_DEADLINE':
      return 'DOCUMENT_SUBMISSION';
    case 'FEE_DEADLINE':
      return 'FEE_PAYMENT';
    case 'TASK':
      return 'TASK';
    case 'ENTRANCE_EXAM':
    case 'KEAM':
    case 'LBS':
    case 'ITI':
    case 'REPORTING_DATE':
    case 'CLASS_COMMENCEMENT':
    case 'REGISTRATION_DEADLINE':
      return 'ANNOUNCEMENT';
    default:
      return 'OTHER';
  }
}

export function computeReminderSchedule(
  deadline: Date,
  preset?: string | null,
  customReminderAt?: string | Date | null,
  now = new Date(),
): {
  reminderPreset: string;
  reminderAt: Date;
  triggeredAt: Date | null;
} {
  if (Number.isNaN(deadline.getTime())) {
    throw new BadRequestException('Invalid deadline date provided');
  }

  const normalizedPreset = (preset || '1_DAY').trim().toUpperCase();
  let reminderAt: Date;

  switch (normalizedPreset) {
    case '1_DAY':
      reminderAt = new Date(deadline.getTime() - 24 * 60 * 60 * 1000);
      break;
    case '2_DAYS':
      reminderAt = new Date(deadline.getTime() - 2 * 24 * 60 * 60 * 1000);
      break;
    case '3_DAYS':
      reminderAt = new Date(deadline.getTime() - 3 * 24 * 60 * 60 * 1000);
      break;
    case '1_WEEK':
      reminderAt = new Date(deadline.getTime() - 7 * 24 * 60 * 60 * 1000);
      break;
    case 'AT_DEADLINE':
      reminderAt = new Date(deadline.getTime());
      break;
    case 'CUSTOM': {
      if (!customReminderAt) {
        throw new BadRequestException(
          'Custom reminder date/time is required when reminderPreset is CUSTOM',
        );
      }
      const parsedCustom =
        customReminderAt instanceof Date
          ? new Date(customReminderAt.getTime())
          : new Date(customReminderAt);
      if (Number.isNaN(parsedCustom.getTime())) {
        throw new BadRequestException('Invalid custom reminder date/time');
      }
      if (parsedCustom.getTime() > deadline.getTime()) {
        throw new BadRequestException(
          'Custom reminder date/time cannot be later than the deadline',
        );
      }
      reminderAt = parsedCustom;
      break;
    }
    default:
      throw new BadRequestException(
        `Unsupported reminderPreset "${normalizedPreset}"`,
      );
  }

  const triggeredAt = reminderAt.getTime() <= now.getTime() ? now : null;

  return {
    reminderPreset: normalizedPreset,
    reminderAt,
    triggeredAt,
  };
}

export function evaluateReminderState(
  item: {
    status: string;
    eventDate: Date;
    reminderAt?: Date | null;
    triggeredAt?: Date | null;
    completedAt?: Date | null;
  },
  now = new Date(),
): {
  reminderState: ReminderComputedState;
  isTriggered: boolean;
  isApproaching: boolean;
} {
  if (item.status === 'COMPLETED' || Boolean(item.completedAt)) {
    return {
      reminderState: 'COMPLETED',
      isTriggered: false,
      isApproaching: false,
    };
  }

  const nowMs = now.getTime();
  const deadlineMs = new Date(item.eventDate).getTime();
  const triggerMs = item.reminderAt ? new Date(item.reminderAt).getTime() : deadlineMs;
  const isTriggered = Boolean(item.triggeredAt) || triggerMs <= nowMs;

  if (nowMs > deadlineMs) {
    return {
      reminderState: 'OVERDUE',
      isTriggered: true,
      isApproaching: false,
    };
  }

  return {
    reminderState: 'UPCOMING',
    isTriggered,
    isApproaching: isTriggered || deadlineMs - nowMs <= 7 * 24 * 60 * 60 * 1000,
  };
}

export async function syncLeadFollowUpReminder(
  prisma: { notificationItem: any },
  params: {
    leadId: string;
    studentName: string;
    sector?: string | null;
    leadStatus: string;
    nextFollowUp?: Date | null;
    calledById?: string | null;
    createdById?: string | null;
    reminderPreset?: string | null;
    reminderAt?: string | Date | null;
    remarks?: string | null;
    actorId?: string | null;
  },
): Promise<void> {
  const now = new Date();

  if (params.leadStatus === 'CONVERTED' || params.leadStatus === 'LOST') {
    await prisma.notificationItem.updateMany({
      where: {
        leadId: params.leadId,
        taskType: 'FOLLOW_UP',
        status: 'ACTIVE',
      },
      data: {
        status: 'COMPLETED',
        completedAt: now,
      },
    });
    return;
  }

  if (params.nextFollowUp === undefined) {
    return;
  }

  if (params.nextFollowUp === null) {
    await prisma.notificationItem.updateMany({
      where: {
        leadId: params.leadId,
        taskType: 'FOLLOW_UP',
        status: 'ACTIVE',
      },
      data: {
        status: 'CANCELLED',
        completedAt: now,
      },
    });
    return;
  }

  const schedule = computeReminderSchedule(
    params.nextFollowUp,
    params.reminderPreset ?? 'AT_DEADLINE',
    params.reminderAt,
    now,
  );

  const existing = await prisma.notificationItem.findFirst({
    where: {
      leadId: params.leadId,
      taskType: 'FOLLOW_UP',
      status: 'ACTIVE',
    },
    orderBy: { createdAt: 'desc' },
  });

  const payload = {
    title: `Follow-up: ${params.studentName}`,
    category: 'FOLLOW_UP',
    taskType: 'FOLLOW_UP',
    sector: params.sector || 'EDUCATION',
    eventDate: params.nextFollowUp,
    reminderPreset: schedule.reminderPreset,
    reminderAt: schedule.reminderAt,
    triggeredAt: schedule.triggeredAt,
    completedAt: null,
    description: params.remarks?.trim() || undefined,
    priority: params.leadStatus === 'HOT' ? 'HIGH' : 'MEDIUM',
    assignedToId: params.calledById ?? params.actorId ?? null,
  };

  if (existing) {
    await prisma.notificationItem.update({
      where: { id: existing.id },
      data: payload,
    });
  } else {
    await prisma.notificationItem.create({
      data: {
        ...payload,
        leadId: params.leadId,
        createdById: params.createdById ?? params.actorId ?? null,
      },
    });
  }
}
