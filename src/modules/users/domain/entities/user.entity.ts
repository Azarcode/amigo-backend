import { Role } from '../enums/role.enum.js';
import { UserStatus } from '../enums/user-status.enum.js';

export interface UserProps {
  id: string;
  name: string;
  email: string;
  passwordHash: string;
  phone?: string | null;
  role: Role;
  status: UserStatus;
  allowedSectors?: string[];
  canAccessAmigoFees?: boolean;
  canAccessCollegeFees?: boolean;
  canAccessGroupChat?: boolean;
  allowedBranches?: string[];
  menuPermissions?: Record<string, boolean> | null;
  createdAt: Date;
  updatedAt: Date;
}

export interface SafeUser {
  id: string;
  name: string;
  email: string;
  phone?: string | null;
  role: Role;
  status: UserStatus;
  allowedSectors: string[];
  canAccessAmigoFees: boolean;
  canAccessCollegeFees: boolean;
  canAccessGroupChat: boolean;
  allowedBranches: string[];
  menuPermissions?: Record<string, boolean> | null;
  createdAt: Date;
  updatedAt: Date;
}

export class User {
  readonly id: string;
  readonly name: string;
  readonly email: string;
  readonly passwordHash: string;
  readonly phone?: string | null;
  readonly role: Role;
  readonly status: UserStatus;
  readonly allowedSectors: string[];
  readonly canAccessAmigoFees: boolean;
  readonly canAccessCollegeFees: boolean;
  readonly canAccessGroupChat: boolean;
  readonly allowedBranches: string[];
  readonly menuPermissions?: Record<string, boolean> | null;
  readonly createdAt: Date;
  readonly updatedAt: Date;

  constructor(props: UserProps) {
    this.id = props.id;
    this.name = props.name;
    this.email = props.email;
    this.passwordHash = props.passwordHash;
    this.phone = props.phone ?? null;
    this.role = props.role;
    this.status = props.status;
    this.allowedSectors = props.allowedSectors ?? ['EDUCATION'];
    this.canAccessAmigoFees = props.canAccessAmigoFees ?? false;
    this.canAccessCollegeFees = props.canAccessCollegeFees ?? false;
    this.canAccessGroupChat = props.canAccessGroupChat ?? false;
    this.allowedBranches = props.allowedBranches ?? [];
    this.menuPermissions = props.menuPermissions ?? null;
    this.createdAt = props.createdAt;
    this.updatedAt = props.updatedAt;
  }

  toSafe(): SafeUser {
    return {
      id: this.id,
      name: this.name,
      email: this.email,
      phone: this.phone,
      role: this.role,
      status: this.status,
      allowedSectors: this.allowedSectors,
      canAccessAmigoFees: this.canAccessAmigoFees,
      canAccessCollegeFees: this.canAccessCollegeFees,
      canAccessGroupChat: this.canAccessGroupChat,
      allowedBranches: this.allowedBranches,
      menuPermissions: this.menuPermissions,
      createdAt: this.createdAt,
      updatedAt: this.updatedAt,
    };
  }

  isActive(): boolean {
    return this.status === UserStatus.ACTIVE;
  }
}
