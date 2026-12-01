import { NotFoundException } from '@nestjs/common';
import {
  assertBranchRecordAccess,
  getUserAuthorizedBranches,
  HEAD_OFFICE_BRANCH,
  isSuperAdminUser,
  normalizeBranchList,
  normalizeBranchName,
} from '../../../../common/utils/branch-access.util.js';
import type { PrismaService } from '../../../../infrastructure/prisma/prisma.service.js';
import type { SafeUser } from '../../../users/domain/entities/user.entity.js';
import { Role } from '../../../users/domain/enums/role.enum.js';

export function normalizeAgentName(raw?: string | null): string {
  if (!raw || typeof raw !== 'string') return '';
  return raw.trim().replace(/\s+/g, ' ');
}

export interface ResolvedAgentReferral {
  referredByAgentId: string | null;
  referredByAgentName: string | null;
}

/**
 * Resolves a typed referring agent name (or explicit agent ID) to a single AgentPartner record,
 * reusing existing AgentPartner or active AGENT-role User records to avoid duplicates.
 */
export async function resolveOrCreateReferredAgent(
  prisma: PrismaService,
  params: {
    referredByAgentName?: string;
    referredByAgentId?: string;
    assignedBranch: string;
    currentUser: SafeUser;
  },
): Promise<ResolvedAgentReferral> {
  const { referredByAgentName, referredByAgentId, assignedBranch, currentUser } = params;

  if (referredByAgentId !== undefined) {
    const trimmedId = referredByAgentId.trim();
    if (!trimmedId) {
      return { referredByAgentId: null, referredByAgentName: null };
    }

    const agent = await prisma.agentPartner.findUnique({
      where: { id: trimmedId },
      select: { id: true, name: true, branch: true },
    });
    if (!agent) {
      throw new NotFoundException(`Referring Agent Partner with ID "${trimmedId}" not found`);
    }
    assertBranchRecordAccess(currentUser, agent.branch);
    return {
      referredByAgentId: agent.id,
      referredByAgentName: normalizeAgentName(agent.name),
    };
  }

  if (referredByAgentName !== undefined) {
    const cleanName = normalizeAgentName(referredByAgentName);
    if (!cleanName) {
      return { referredByAgentId: null, referredByAgentName: null };
    }

    const lowerCleanName = cleanName.toLowerCase();
    const firstToken = cleanName.split(' ')[0];
    const isSuperAdmin = isSuperAdminUser(currentUser);
    const allowedBranches = getUserAuthorizedBranches(currentUser);

    const candidates = await prisma.agentPartner.findMany({
      where: {
        OR: [
          { name: { equals: cleanName, mode: 'insensitive' } },
          { name: { contains: firstToken, mode: 'insensitive' } },
        ],
      },
      select: { id: true, name: true, branch: true, status: true, createdAt: true },
      orderBy: { createdAt: 'asc' },
    });

    const nameMatched = candidates.filter(
      (c) => normalizeAgentName(c.name).toLowerCase() === lowerCleanName,
    );

    const effectiveBranch = normalizeBranchName(assignedBranch) || HEAD_OFFICE_BRANCH;

    // 1. Prefer an agent in the exact target branch
    const branchMatch = nameMatched.find(
      (c) => (normalizeBranchName(c.branch) || HEAD_OFFICE_BRANCH) === effectiveBranch,
    );
    if (branchMatch) {
      return {
        referredByAgentId: branchMatch.id,
        referredByAgentName: normalizeAgentName(branchMatch.name),
      };
    }

    // 2. Next, check other accessible branches (or any branch for Super Admin)
    const accessibleMatch = nameMatched.find((c) => {
      const cBranch = normalizeBranchName(c.branch) || HEAD_OFFICE_BRANCH;
      return isSuperAdmin || allowedBranches.includes(cBranch);
    });
    if (accessibleMatch) {
      return {
        referredByAgentId: accessibleMatch.id,
        referredByAgentName: normalizeAgentName(accessibleMatch.name),
      };
    }

    // 3. Check if an active AGENT user exists with this name in an accessible branch and reuse/sync them
    const agentUsers = await prisma.user.findMany({
      where: {
        role: Role.AGENT,
        status: 'ACTIVE',
        name: { contains: firstToken, mode: 'insensitive' },
      },
      select: { id: true, name: true, email: true, phone: true, allowedBranches: true },
      orderBy: { createdAt: 'asc' },
    });

    const matchedAgentUser = agentUsers.find((u) => {
      if (normalizeAgentName(u.name).toLowerCase() !== lowerCleanName) return false;
      const userBranches = normalizeBranchList(u.allowedBranches);
      const userBranch = userBranches[0] || HEAD_OFFICE_BRANCH;
      return isSuperAdmin || userBranch === effectiveBranch || allowedBranches.includes(userBranch);
    });

    if (matchedAgentUser) {
      const userBranch =
        normalizeBranchList(matchedAgentUser.allowedBranches)[0] || HEAD_OFFICE_BRANCH;
      const existingByContact = await prisma.agentPartner.findFirst({
        where: {
          OR: [
            ...(matchedAgentUser.email ? [{ email: matchedAgentUser.email }] : []),
            ...(matchedAgentUser.phone ? [{ phone: matchedAgentUser.phone }] : []),
          ],
        },
        select: { id: true, name: true },
      });

      if (existingByContact) {
        return {
          referredByAgentId: existingByContact.id,
          referredByAgentName: normalizeAgentName(existingByContact.name),
        };
      }

      const synced = await prisma.agentPartner.create({
        data: {
          name: normalizeAgentName(matchedAgentUser.name),
          phone: matchedAgentUser.phone || null,
          email: matchedAgentUser.email || null,
          branch: userBranch,
          status: 'ACTIVE',
        },
        select: { id: true, name: true },
      });

      return {
        referredByAgentId: synced.id,
        referredByAgentName: synced.name,
      };
    }

    // 4. Create a new AgentPartner record in the assigned branch
    const created = await prisma.agentPartner.create({
      data: {
        name: cleanName,
        phone: null,
        branch: effectiveBranch,
        status: 'ACTIVE',
      },
      select: { id: true, name: true },
    });

    return {
      referredByAgentId: created.id,
      referredByAgentName: created.name,
    };
  }

  return { referredByAgentId: null, referredByAgentName: null };
}
