import { Outlet } from 'react-router';
import { usePermission } from '@/lib/auth/auth-store';
import type { Permission } from '@/lib/auth/permissions';
import { ForbiddenState } from '@/components/feedback/forbidden-state';

/** Route-level UI guard. A safeguard only: the backend authorizes every operation (ARCH 5). */
export function RequirePermission({ permission }: { permission: Permission }) {
  return usePermission(permission) ? <Outlet /> : <ForbiddenState />;
}
