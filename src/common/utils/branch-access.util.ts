import { BadRequestException, ForbiddenException } from '@nestjs/common';
import type { SafeUser } from '../../modules/users/domain/entities/user.entity.js';
import { Role } from '../../modules/users/domain/enums/role.enum.js';

export interface CanonicalBranchDef {
  name: string;
  code: string;
  city: string;
}

export const HEAD_OFFICE_BRANCH = 'Kollam (Head Office)';

export const CANONICAL_BRANCHES: readonly CanonicalBranchDef[] = [
  { name: 'Kollam (Head Office)', code: 'KLM', city: 'Kollam' },
  { name: 'Calicut', code: 'CLT', city: 'Calicut' },
  { name: 'Perinthalmanna', code: 'PMN', city: 'Perinthalmanna' },
  { name: 'Changanassery', code: 'CGR', city: 'Changanassery' },
  { name: 'Perambra', code: 'PBR', city: 'Perambra' },
  { name: 'Bangalore', code: 'BLR', city: 'Bangalore' },
] as const;

export const CANONICAL_BRANCH_NAMES: readonly string[] = CANONICAL_BRANCHES.map(
  (b) => b.name,
);

const BRANCH_ALIASES: Record<string, string> = {
  'kollam (head office)': 'Kollam (Head Office)',
  kollam: 'Kollam (Head Office)',
  'head office': 'Kollam (Head Office)',
  'main branch': 'Kollam (Head Office)',
  calicut: 'Calicut',
  kozhikode: 'Calicut',
  'kozhikode branch': 'Calicut',
  perinthalmanna: 'Perinthalmanna',
  changanassery: 'Changanassery',
  perambra: 'Perambra',
  bangalore: 'Bangalore',
  bengaluru: 'Bangalore',
  'bangalore branch': 'Bangalore',
};

export function normalizeBranchName(raw?: string | null): string | null {
  if (!raw || typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  if (!trimmed || trimmed.toUpperCase() === 'ALL') return null;
  const aliased = BRANCH_ALIASES[trimmed.toLowerCase()];
  if (aliased) return aliased;
  const exact = CANONICAL_BRANCH_NAMES.find(
    (name) => name.toLowerCase() === trimmed.toLowerCase(),
  );
  return exact ?? trimmed;
}

export function isCanonicalBranch(raw?: string | null): boolean {
  const normalized = normalizeBranchName(raw);
  return Boolean(normalized && CANONICAL_BRANCH_NAMES.includes(normalized));
}

export function normalizeBranchList(branches?: Array<string | null | undefined>): string[] {
  if (!Array.isArray(branches)) return [];
  const unique: string[] = [];
  for (const item of branches) {
    const normalized = normalizeBranchName(item);
    if (normalized && CANONICAL_BRANCH_NAMES.includes(normalized) && !unique.includes(normalized)) {
      unique.push(normalized);
    }
  }
  return unique;
}

export function isSuperAdminUser(user?: SafeUser | null): boolean {
  return user?.role === Role.SUPER_ADMIN;
}

export function getUserAuthorizedBranches(user?: SafeUser | null): string[] {
  if (!user) return [];
  if (isSuperAdminUser(user)) return [...CANONICAL_BRANCH_NAMES];
  return normalizeBranchList(user.allowedBranches);
}

/**
 * Resolves the branch filter array to apply on Prisma `where` queries.
 * - Returns `null` when SUPER_ADMIN wants ALL branches.
 * - Returns `[branch]` when filtering to one canonical branch.
 * - Throws `ForbiddenException` if a non-SUPER_ADMIN attempts to request another branch.
 */
export function resolveScopedBranchFilter(
  user?: SafeUser | null,
  requestedBranch?: string | null,
): string[] | null {
  const requestedTrimmed = requestedBranch?.trim();
  const isRequestingAll = !requestedTrimmed || requestedTrimmed.toUpperCase() === 'ALL';

  if (isSuperAdminUser(user)) {
    if (isRequestingAll) return null;
    const normalized = normalizeBranchName(requestedTrimmed);
    return normalized ? [normalized] : [requestedTrimmed!];
  }

  const allowed = getUserAuthorizedBranches(user);
  if (isRequestingAll) {
    return allowed;
  }

  const normalized = normalizeBranchName(requestedTrimmed);
  if (!normalized || !allowed.includes(normalized)) {
    throw new ForbiddenException(
      `Access denied: You are not authorized to access data for branch "${requestedTrimmed}".`,
    );
  }
  return [normalized];
}

/**
 * Resolves the target branch when creating a new record (Lead, Student, Employee, Visitor, etc.).
 * Non-SUPER_ADMIN users cannot forge a branch outside their assigned `allowedBranches`.
 */
export function resolveAssignableBranch(
  user?: SafeUser | null,
  requestedBranch?: string | null,
): string {
  const normalizedRequested = normalizeBranchName(requestedBranch);

  if (isSuperAdminUser(user)) {
    if (requestedBranch?.trim() && !isCanonicalBranch(normalizedRequested)) {
      throw new BadRequestException(
        `Invalid branch "${requestedBranch}". Allowed branches: ${CANONICAL_BRANCH_NAMES.join(', ')}`,
      );
    }
    return normalizedRequested && isCanonicalBranch(normalizedRequested)
      ? normalizedRequested
      : HEAD_OFFICE_BRANCH;
  }

  const allowed = getUserAuthorizedBranches(user);
  if (allowed.length === 0) {
    throw new ForbiddenException(
      'Access denied: Your account does not have an assigned branch.',
    );
  }

  if (normalizedRequested) {
    if (!allowed.includes(normalizedRequested)) {
      throw new ForbiddenException(
        `Access denied: You cannot create or move records in branch "${requestedBranch}".`,
      );
    }
    return normalizedRequested;
  }

  return allowed[0];
}

/**
 * Verifies a single record's branch is accessible to the user.
 * Legacy records with `branch = null` are treated as belonging to Head Office.
 */
export function assertBranchRecordAccess(
  user?: SafeUser | null,
  recordBranch?: string | null,
): void {
  if (!user || isSuperAdminUser(user)) return;

  const allowed = getUserAuthorizedBranches(user);
  if (allowed.length === 0) {
    throw new ForbiddenException(
      'Access denied: Your account does not have an assigned branch.',
    );
  }

  const effectiveBranch = normalizeBranchName(recordBranch) ?? HEAD_OFFICE_BRANCH;
  if (!allowed.includes(effectiveBranch)) {
    throw new ForbiddenException(
      `Access denied: This record belongs to branch "${effectiveBranch}" outside your authorized branch access.`,
    );
  }
}

export function buildBranchPrismaWhere(
  scopedBranches: string[] | null,
  fieldName: string = 'branch',
): Record<string, unknown> | undefined {
  if (scopedBranches === null) return undefined;
  if (scopedBranches.length === 0) {
    return { [fieldName]: '__NO_AUTHORIZED_BRANCH__' };
  }
  const hasHeadOffice = scopedBranches.includes(HEAD_OFFICE_BRANCH);
  if (hasHeadOffice) {
    return {
      OR: [
        { [fieldName]: { in: scopedBranches } },
        { [fieldName]: null },
      ],
    };
  }
  return { [fieldName]: { in: scopedBranches } };
}
