import { User } from '../entities/user.entity.js';
import { Role } from '../enums/role.enum.js';
import { UserStatus } from '../enums/user-status.enum.js';

export interface FindUsersFilter {
  role?: Role;
  status?: UserStatus;
  search?: string;
  allowedBranchesFilter?: string[] | null;
  skip?: number;
  take?: number;
}

export interface CreateUserData {
  name: string;
  email: string;
  passwordHash: string;
  phone?: string | null;
  role?: Role;
  status?: UserStatus;
  allowedSectors?: string[];
  canAccessAmigoFees?: boolean;
  canAccessCollegeFees?: boolean;
  canAccessGroupChat?: boolean;
  allowedBranches?: string[];
  menuPermissions?: Record<string, boolean> | null;
}

export interface UpdateUserData {
  name?: string;
  phone?: string | null;
  role?: Role;
  allowedSectors?: string[];
  canAccessAmigoFees?: boolean;
  canAccessCollegeFees?: boolean;
  canAccessGroupChat?: boolean;
  allowedBranches?: string[];
  menuPermissions?: Record<string, boolean> | null;
}

export interface IUserRepository {
  create(data: CreateUserData): Promise<User>;
  findById(id: string): Promise<User | null>;
  findByEmail(email: string): Promise<User | null>;
  findMany(filter: FindUsersFilter): Promise<{ users: User[]; total: number }>;
  update(id: string, data: UpdateUserData): Promise<User>;
  updateRole(id: string, role: Role): Promise<User>;
  updateStatus(id: string, status: UserStatus): Promise<User>;
  updatePermissions(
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
  ): Promise<User>;
  countActiveAdmins(): Promise<number>;
  delete(id: string): Promise<void>;
}

export const USER_REPOSITORY = Symbol('IUserRepository');
