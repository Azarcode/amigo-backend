import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../../infrastructure/prisma/prisma.service.js';
import type { SafeUser } from '../../users/domain/entities/user.entity.js';
import {
  assertGroupChatAccess,
  getAccessibleChatBranches,
  resolveChatBranch,
  validateGroupChatContent,
} from '../domain/chat-message.validator.js';
import {
  QueryChatDatesDto,
  QueryChatMessagesDto,
} from '../presentation/dtos/chat.dtos.js';

export interface GroupChatMessageView {
  id: string;
  senderId: string;
  branch: string;
  content: string;
  createdAt: Date;
  sender: {
    id: string;
    name: string;
    email: string;
    role: string;
  };
}

export interface ChatDateSummary {
  date: string;
  count: number;
}

function getDateRangeUtcForLocalDate(
  dateStr: string,
  tzOffsetMinutes = 0,
): { start: Date; end: Date } {
  const baseUtcMs = Date.parse(`${dateStr}T00:00:00.000Z`);
  const startMs = baseUtcMs + tzOffsetMinutes * 60_000;
  const endMs = startMs + 24 * 60 * 60_000 - 1;
  return {
    start: new Date(startMs),
    end: new Date(endMs),
  };
}

function formatLocalDateKey(utcDate: Date, tzOffsetMinutes = 0): string {
  const shifted = new Date(utcDate.getTime() - tzOffsetMinutes * 60_000);
  return shifted.toISOString().slice(0, 10);
}

@Injectable()
export class ChatService {
  constructor(private readonly prisma: PrismaService) {}

  async getAccessibleBranches(user: SafeUser): Promise<{
    branches: string[];
    defaultBranch: string | null;
  }> {
    assertGroupChatAccess(user);
    const branches = getAccessibleChatBranches(user);
    return {
      branches,
      defaultBranch: branches[0] ?? null,
    };
  }

  async createMessage(
    user: SafeUser,
    rawContent: string,
    requestedBranch?: string,
  ): Promise<GroupChatMessageView> {
    const branch = resolveChatBranch(user, requestedBranch);
    const content = validateGroupChatContent(rawContent);

    const created = await this.prisma.groupChatMessage.create({
      data: {
        senderId: user.id,
        branch,
        content,
      },
      include: {
        sender: {
          select: {
            id: true,
            name: true,
            email: true,
            role: true,
          },
        },
      },
    });

    return created;
  }

  async getMessages(
    user: SafeUser,
    query: QueryChatMessagesDto,
  ): Promise<{
    branch: string;
    date: string | null;
    messages: GroupChatMessageView[];
    total: number;
  }> {
    const branch = resolveChatBranch(user, query.branch);

    const tzOffset = query.tzOffsetMinutes ?? 0;
    const where: Record<string, unknown> = { branch };

    if (query.date) {
      const { start, end } = getDateRangeUtcForLocalDate(query.date, tzOffset);
      where.createdAt = {
        gte: start,
        lte: end,
      };
    } else if (query.since) {
      where.createdAt = {
        gt: new Date(query.since),
      };
    }

    const messages = await this.prisma.groupChatMessage.findMany({
      where,
      include: {
        sender: {
          select: {
            id: true,
            name: true,
            email: true,
            role: true,
          },
        },
      },
      orderBy: { createdAt: 'asc' },
      take: query.limit ?? 300,
    });

    return {
      branch,
      date: query.date ?? null,
      messages,
      total: messages.length,
    };
  }

  async getActiveDates(
    user: SafeUser,
    query: QueryChatDatesDto,
  ): Promise<ChatDateSummary[]> {
    const branch = resolveChatBranch(user, query.branch);

    const tzOffset = query.tzOffsetMinutes ?? 0;
    const rows = await this.prisma.groupChatMessage.findMany({
      where: { branch },
      select: { createdAt: true },
      orderBy: { createdAt: 'desc' },
    });

    const countByDate = new Map<string, number>();
    for (const row of rows) {
      const key = formatLocalDateKey(row.createdAt, tzOffset);
      countByDate.set(key, (countByDate.get(key) ?? 0) + 1);
    }

    return Array.from(countByDate.entries()).map(([date, count]) => ({
      date,
      count,
    }));
  }
}
