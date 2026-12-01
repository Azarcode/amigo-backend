import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../../infrastructure/prisma/prisma.service.js';
import { User } from '../domain/entities/user.entity.js';
import { Role } from '../domain/enums/role.enum.js';
import { UserStatus } from '../domain/enums/user-status.enum.js';
import {
  CreateUserData,
  FindUsersFilter,
  IUserRepository,
  UpdateUserData,
} from '../domain/repositories/user.repository.interface.js';

interface PrismaUserRecord {
  id: string;
  name: string;
  email: string;
  passwordHash: string;
  phone: string | null;
  role: string;
  status: string;
  allowedSectors?: string[];
  canAccessAmigoFees?: boolean;
  canAccessCollegeFees?: boolean;
  canAccessGroupChat?: boolean;
  allowedBranches?: string[];
  menuPermissions?: Record<string, boolean> | null;
  createdAt: Date;
  updatedAt: Date;
}

@Injectable()
export class PrismaUserRepository implements IUserRepository {
  constructor(private readonly prisma: PrismaService) {}

  private toDomain(raw: PrismaUserRecord): User {
    return new User({
      id: raw.id,
      name: raw.name,
      email: raw.email,
      passwordHash: raw.passwordHash,
      phone: raw.phone,
      role: raw.role as Role,
      status: raw.status as UserStatus,
      allowedSectors: (raw.allowedSectors as string[]) || ['EDUCATION'],
      canAccessAmigoFees: !!raw.canAccessAmigoFees,
      canAccessCollegeFees: !!raw.canAccessCollegeFees,
      canAccessGroupChat: !!raw.canAccessGroupChat,
      allowedBranches: (raw.allowedBranches as string[]) || [],
      menuPermissions: (raw.menuPermissions as Record<string, boolean>) || null,
      createdAt: raw.createdAt,
      updatedAt: raw.updatedAt,
    });
  }

  async create(data: CreateUserData): Promise<User> {
    const created = await this.prisma.user.create({
      data: {
        name: data.name,
        email: data.email.toLowerCase().trim(),
        passwordHash: data.passwordHash,
        phone: data.phone ?? null,
        role: data.role ?? Role.STAFF,
        status: data.status ?? UserStatus.ACTIVE,
        allowedSectors: (data.allowedSectors as any) ?? ['EDUCATION'],
        canAccessAmigoFees: data.canAccessAmigoFees ?? false,
        canAccessCollegeFees: data.canAccessCollegeFees ?? false,
        canAccessGroupChat: data.canAccessGroupChat ?? false,
        allowedBranches: data.allowedBranches ?? [],
        menuPermissions: (data.menuPermissions as any) ?? undefined,
      },
    });

    return this.toDomain(created as unknown as PrismaUserRecord);
  }

  async findById(id: string): Promise<User | null> {
    const found = await this.prisma.user.findUnique({
      where: { id },
    });

    return found ? this.toDomain(found as unknown as PrismaUserRecord) : null;
  }

  async findByEmail(email: string): Promise<User | null> {
    const found = await this.prisma.user.findUnique({
      where: { email: email.toLowerCase().trim() },
    });

    return found ? this.toDomain(found as unknown as PrismaUserRecord) : null;
  }

  async findMany(filter: FindUsersFilter): Promise<{ users: User[]; total: number }> {
    const where: Record<string, unknown> = {};

    if (filter.role) {
      where.role = filter.role;
    }

    if (filter.status) {
      where.status = filter.status;
    }

    if (filter.allowedBranchesFilter !== undefined && filter.allowedBranchesFilter !== null) {
      where.allowedBranches =
        filter.allowedBranchesFilter.length > 0
          ? { hasSome: filter.allowedBranchesFilter }
          : { has: '__NO_AUTHORIZED_BRANCH__' };
    }

    if (filter.search) {
      const term = filter.search.trim();
      where.OR = [
        { name: { contains: term, mode: 'insensitive' } },
        { email: { contains: term, mode: 'insensitive' } },
        { phone: { contains: term, mode: 'insensitive' } },
      ];
    }

    const [records, total] = await Promise.all([
      this.prisma.user.findMany({
        where,
        skip: filter.skip ?? 0,
        take: filter.take ?? 10,
        orderBy: { createdAt: 'desc' },
      }),
      this.prisma.user.count({ where }),
    ]);

    return {
      users: (records as unknown as PrismaUserRecord[]).map((r) => this.toDomain(r)),
      total,
    };
  }

  async update(id: string, data: UpdateUserData): Promise<User> {
    const updated = await this.prisma.user.update({
      where: { id },
      data: {
        ...(data.name !== undefined ? { name: data.name } : {}),
        ...(data.phone !== undefined ? { phone: data.phone } : {}),
        ...(data.role !== undefined ? { role: data.role } : {}),
        ...(data.allowedSectors !== undefined ? { allowedSectors: data.allowedSectors as any } : {}),
        ...(data.canAccessAmigoFees !== undefined ? { canAccessAmigoFees: data.canAccessAmigoFees } : {}),
        ...(data.canAccessCollegeFees !== undefined ? { canAccessCollegeFees: data.canAccessCollegeFees } : {}),
        ...(data.canAccessGroupChat !== undefined ? { canAccessGroupChat: data.canAccessGroupChat } : {}),
        ...(data.allowedBranches !== undefined ? { allowedBranches: data.allowedBranches } : {}),
        ...(data.menuPermissions !== undefined ? { menuPermissions: data.menuPermissions as any } : {}),
      },
    });

    return this.toDomain(updated as unknown as PrismaUserRecord);
  }

  async updatePermissions(
    id: string,
    data: {
      role?: Role;
      allowedSectors?: string[];
      canAccessAmigoFees?: boolean;
      canAccessCollegeFees?: boolean;
      canAccessGroupChat?: boolean;
      allowedBranches?: string[];
      menuPermissions?: Record<string, boolean> | null;
    },
  ): Promise<User> {
    const updated = await this.prisma.user.update({
      where: { id },
      data: {
        ...(data.role !== undefined ? { role: data.role } : {}),
        ...(data.allowedSectors !== undefined ? { allowedSectors: data.allowedSectors as any } : {}),
        ...(data.canAccessAmigoFees !== undefined ? { canAccessAmigoFees: data.canAccessAmigoFees } : {}),
        ...(data.canAccessCollegeFees !== undefined ? { canAccessCollegeFees: data.canAccessCollegeFees } : {}),
        ...(data.canAccessGroupChat !== undefined ? { canAccessGroupChat: data.canAccessGroupChat } : {}),
        ...(data.allowedBranches !== undefined ? { allowedBranches: data.allowedBranches } : {}),
        ...(data.menuPermissions !== undefined ? { menuPermissions: data.menuPermissions as any } : {}),
      },
    });

    return this.toDomain(updated as unknown as PrismaUserRecord);
  }

  async updateRole(id: string, role: Role): Promise<User> {
    const updated = await this.prisma.user.update({
      where: { id },
      data: { role },
    });

    return this.toDomain(updated as unknown as PrismaUserRecord);
  }

  async updateStatus(id: string, status: UserStatus): Promise<User> {
    const updated = await this.prisma.user.update({
      where: { id },
      data: { status },
    });

    return this.toDomain(updated as unknown as PrismaUserRecord);
  }

  async countActiveAdmins(): Promise<number> {
    return this.prisma.user.count({
      where: {
        role: Role.ADMIN,
        status: UserStatus.ACTIVE,
      },
    });
  }

  async delete(id: string): Promise<void> {
    await this.prisma.user.delete({
      where: { id },
    });
  }
}
