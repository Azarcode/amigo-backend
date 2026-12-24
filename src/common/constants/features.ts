export const CRM_FEATURE_KEYS = [
  'leads',
  'students',
  'fees',
  'agents',
  'documents',
  'document_tracking',
  'office_reception',
  'notifications',
  'group_chat',
  'hr',
  'expenses',
  'reports',
  'staff_performance',
  'job_candidates',
  'companies',
] as const;

export type FeatureKey = (typeof CRM_FEATURE_KEYS)[number];

const FEATURE_KEY_SET = new Set<string>(CRM_FEATURE_KEYS);

export interface FeatureCheckUser {
  id?: string;
  role?: string | null;
  canAccessGroupChat?: boolean;
  menuPermissions?: Record<string, boolean> | null;
}

export function hasConfiguredFeaturePermissions(
  menuPermissions?: Record<string, boolean> | null,
): boolean {
  if (!menuPermissions || typeof menuPermissions !== 'object') {
    return false;
  }
  return Object.keys(menuPermissions).some((key) => FEATURE_KEY_SET.has(key));
}

export function normalizeMenuPermissions(
  input?: Record<string, boolean> | null,
): Record<FeatureKey, boolean> | null {
  if (!input || typeof input !== 'object') {
    return null;
  }
  const normalized = {} as Record<FeatureKey, boolean>;
  for (const key of CRM_FEATURE_KEYS) {
    normalized[key] = Boolean(input[key]);
  }
  return normalized;
}

export function hasFeatureAccess(
  user: FeatureCheckUser | null | undefined,
  feature: FeatureKey,
): boolean {
  if (!user || !user.role) return false;
  if (user.role === 'SUPER_ADMIN') return true;

  const perms = user.menuPermissions;
  if (feature === 'group_chat') {
    if (perms && typeof perms === 'object' && typeof perms.group_chat === 'boolean') {
      return perms.group_chat;
    }
    return Boolean(user.canAccessGroupChat);
  }

  // Existing users whose feature permissions have not been configured yet retain default role access
  if (!hasConfiguredFeaturePermissions(perms)) {
    return true;
  }

  return Boolean(perms?.[feature]);
}

export function hasAnyFeatureAccess(
  user: FeatureCheckUser | null | undefined,
  features: FeatureKey[],
): boolean {
  if (features.length === 0) return true;
  return features.some((feature) => hasFeatureAccess(user, feature));
}
