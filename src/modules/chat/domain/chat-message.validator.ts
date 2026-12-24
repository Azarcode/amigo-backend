import { BadRequestException, ForbiddenException } from '@nestjs/common';
import {
  CANONICAL_BRANCH_NAMES,
  HEAD_OFFICE_BRANCH,
  isCanonicalBranch,
  normalizeBranchList,
  normalizeBranchName,
} from '../../../common/utils/branch-access.util.js';
import { hasFeatureAccess } from '../../../common/constants/features.js';
import type { SafeUser } from '../../users/domain/entities/user.entity.js';
import { Role } from '../../users/domain/enums/role.enum.js';

export const MAX_CHAT_MESSAGE_LENGTH = 2000;

const DISALLOWED_CONTENT_PATTERNS: { pattern: RegExp; reason: string }[] = [
  {
    pattern: /data:(image|video|audio|application)\//i,
    reason: 'Media or binary data URLs are not allowed in group chat',
  },
  {
    pattern: /blob:/i,
    reason: 'Blob media links are not allowed in group chat',
  },
  {
    pattern: /<\s*(img|video|audio|source|iframe|object|embed|svg|script)\b/i,
    reason: 'Embedded HTML or media elements are not allowed in group chat',
  },
];

export function hasGroupChatAccess(user?: SafeUser | null): boolean {
  return hasFeatureAccess(user, 'group_chat');
}

export function assertGroupChatAccess(user?: SafeUser | null): asserts user is SafeUser {
  if (!hasGroupChatAccess(user)) {
    throw new ForbiddenException(
      'You do not have Group Chat permission. Please request access from the Super Admin.',
    );
  }
}

export function getAccessibleChatBranches(user?: SafeUser | null): string[] {
  if (!hasGroupChatAccess(user) || !user) return [];
  if (user.role === Role.SUPER_ADMIN) {
    return [...CANONICAL_BRANCH_NAMES];
  }
  return normalizeBranchList(user.allowedBranches);
}

export function resolveChatBranch(
  user: SafeUser,
  requestedBranch?: string | null,
): string {
  assertGroupChatAccess(user);

  const normalizedRequested = normalizeBranchName(requestedBranch);

  if (user.role === Role.SUPER_ADMIN) {
    if (requestedBranch?.trim() && !isCanonicalBranch(normalizedRequested)) {
      throw new BadRequestException(
        `Invalid branch "${requestedBranch}". Allowed branches: ${CANONICAL_BRANCH_NAMES.join(', ')}`,
      );
    }
    return normalizedRequested && isCanonicalBranch(normalizedRequested)
      ? normalizedRequested
      : HEAD_OFFICE_BRANCH;
  }

  const authorized = getAccessibleChatBranches(user);
  if (authorized.length === 0) {
    throw new ForbiddenException(
      'No branch is assigned to your account. Please ask the Super Admin to assign your branch.',
    );
  }

  if (requestedBranch?.trim()) {
    if (!normalizedRequested || !authorized.includes(normalizedRequested)) {
      throw new ForbiddenException(
        `Access denied: You can only participate in your assigned branch chat (${authorized.join(', ')}).`,
      );
    }
    return normalizedRequested;
  }

  return authorized[0];
}

export function getBranchChatRoom(branch: string): string {
  return `crm_group_chat:${branch}`;
}

export function validateGroupChatContent(raw: unknown): string {
  if (typeof raw !== 'string') {
    throw new BadRequestException('Message must be text or emoji content');
  }

  const normalized = raw.replace(/\r\n/g, '\n').trim();
  if (!normalized) {
    throw new BadRequestException('Message cannot be empty or whitespace only');
  }

  if (normalized.length > MAX_CHAT_MESSAGE_LENGTH) {
    throw new BadRequestException(
      `Message cannot exceed ${MAX_CHAT_MESSAGE_LENGTH} characters`,
    );
  }

  for (let i = 0; i < normalized.length; i++) {
    const code = normalized.charCodeAt(i);
    if (
      (code >= 0x00 && code <= 0x08) ||
      code === 0x0b ||
      code === 0x0c ||
      (code >= 0x0e && code <= 0x1f) ||
      code === 0x7f
    ) {
      throw new BadRequestException('Message contains invalid control characters');
    }
  }

  for (const check of DISALLOWED_CONTENT_PATTERNS) {
    if (check.pattern.test(normalized)) {
      throw new BadRequestException(check.reason);
    }
  }

  return normalized;
}
