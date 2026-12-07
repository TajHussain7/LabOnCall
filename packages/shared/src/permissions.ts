export const USER_ROLES = [
  'super_admin',
  'operations',
  'support_agent',
  'content_manager',
] as const;

export type UserRole = (typeof USER_ROLES)[number];

export type Permission =
  | 'bookings:read'
  | 'bookings:write'
  | 'bookings:assign'
  | 'bookings:export'
  | 'catalog:write'
  | 'schedule:write'
  | 'content:write'
  | 'users:manage'
  | 'settings:manage'
  | 'audit:read';

const ROLE_PERMISSIONS: Record<UserRole, readonly Permission[]> = {
  super_admin: [
    'bookings:read',
    'bookings:write',
    'bookings:assign',
    'bookings:export',
    'catalog:write',
    'schedule:write',
    'content:write',
    'users:manage',
    'settings:manage',
    'audit:read',
  ],
  operations: [
    'bookings:read',
    'bookings:write',
    'bookings:assign',
    'bookings:export',
    'schedule:write',
    'audit:read',
  ],
  support_agent: [
    'bookings:read',
    'bookings:write',
    'bookings:assign',
  ],
  content_manager: [
    'catalog:write',
    'content:write',
  ],
};

export function hasPermission(role: UserRole, permission: Permission): boolean {
  return ROLE_PERMISSIONS[role].includes(permission);
}
