import type { ReactNode } from 'react';
import { usePermission } from './auth-store';
import type { Permission } from './permissions';

/** Presentation-only permission gate. The backend still authorizes every request. */
export function Can({
  permission,
  children,
  fallback = null,
}: {
  permission: Permission;
  children: ReactNode;
  fallback?: ReactNode;
}) {
  return usePermission(permission) ? children : fallback;
}
