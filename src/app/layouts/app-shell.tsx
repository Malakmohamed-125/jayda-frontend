import { LogOut, Menu, X } from 'lucide-react';
import { useQueryClient } from '@tanstack/react-query';
import { useCallback, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, Navigate, Outlet, useLocation } from 'react-router';
import { LanguageSwitcher } from '@/components/layout/language-switcher';
import { OfflineIndicator } from '@/components/layout/offline-indicator';
import { ConfirmDialog } from '@/components/ui/alert-dialog';
import { JaydaLogo } from '@/components/layout/jayda-logo';
import { Button } from '@/components/ui/button';
import { authActions, useAuth } from '@/lib/auth/auth-store';
import { hasPermission } from '@/lib/auth/permissions';
import { useIdleSignOut } from '@/lib/auth/use-idle-sign-out';
import { useOfflineDrafts, useOfflineSync } from '@/lib/offline/offline-store';
import { cn } from '@/lib/utils/cn';
import { registerClinicalDraftSenders } from '@/features/clinical-care/public';
import { RouteErrorBoundary } from '../error-boundaries/route-error-boundary';
import { isNavItemActive, NAV_MODULES } from './nav-items';

registerClinicalDraftSenders();

/** Authenticated layout: role-aware navigation (presentation only), header, idle protection. */
export function AppShell() {
  const { t, i18n } = useTranslation();
  const location = useLocation();
  const status = useAuth((s) => s.status);
  const session = useAuth((s) => s.session);
  const [menuOpen, setMenuOpen] = useState(false);
  const [confirmSignOut, setConfirmSignOut] = useState(false);
  const queryClient = useQueryClient();
  const unsent = useOfflineDrafts((s) => s.drafts.length);
  // Drafts the server confirmed change what other screens show: refetch everything visible.
  const onDraftsSent = useCallback(() => void queryClient.invalidateQueries(), [queryClient]);
  useOfflineSync(status === 'authenticated' ? (session?.user.id ?? null) : null, onDraftsSent);
  useIdleSignOut();

  if (status !== 'authenticated' || !session) {
    const returnTo = encodeURIComponent(location.pathname + location.search);
    return <Navigate to={`/sign-in?returnTo=${returnTo}`} replace />;
  }

  const displayName =
    i18n.language === 'ar' ? session.user.displayNameAr : session.user.displayNameEn;
  const modules = NAV_MODULES.map((module) => ({
    ...module,
    groups: module.groups
      .map((group) => ({
        ...group,
        items: group.items.filter(
          (item) => !item.permission || hasPermission(session, item.permission),
        ),
      }))
      .filter((group) => group.items.length > 0),
  })).filter((module) => module.groups.length > 0);

  return (
    <div className="flex min-h-[calc(100vh-2rem)]">
      <a
        href="#main"
        className="sr-only focus:not-sr-only focus:absolute focus:start-2 focus:top-2 focus:z-50 focus:rounded focus:bg-white focus:p-2"
      >
        {t('common.nav.skipToContent')}
      </a>
      {menuOpen ? (
        <div
          className="fixed inset-0 z-30 bg-slate-900/40 lg:hidden"
          aria-hidden="true"
          onClick={() => setMenuOpen(false)}
        />
      ) : null}
      <aside
        id="app-sidebar"
        className={cn(
          'fixed inset-y-0 start-0 z-40 flex w-66 flex-col border-e border-slate-200 bg-white transition-transform lg:sticky lg:top-0 lg:h-[calc(100vh-2rem)] lg:self-start',
          menuOpen ? 'translate-x-0' : 'max-lg:ltr:-translate-x-full max-lg:rtl:translate-x-full',
        )}
      >
        <div className="flex items-center justify-between border-b border-slate-200 px-4 py-4">
          <div className="flex items-center gap-2.5">
            <JaydaLogo className="size-9 shrink-0" />
            <div>
              <div className="font-display text-sm leading-tight font-bold">
                {t('common.appName')}
              </div>
              <div className="text-[11px] text-slate-500">{t('common.appFullName')}</div>
            </div>
          </div>
          <Button
            variant="ghost"
            size="icon"
            className="lg:hidden"
            aria-label={t('common.actions.closeMenu')}
            onClick={() => setMenuOpen(false)}
          >
            <X aria-hidden="true" />
          </Button>
        </div>
        <nav
          aria-label={t('common.nav.main')}
          data-testid="sidebar-nav"
          className="min-h-0 flex-1 [scrollbar-width:thin] [scrollbar-color:var(--color-slate-300)_transparent] [scrollbar-gutter:stable] overflow-y-auto p-3"
        >
          {modules.map((module) => (
            <section key={module.labelKey} className="mb-5" aria-label={t(module.labelKey)}>
              <h2 className="mb-2 border-b border-slate-200 px-2 pb-1 text-xs font-bold text-teal-800">
                {t(module.labelKey)}
              </h2>
              {module.groups.map((group, index) => (
                <div key={group.labelKey ?? index} className="mb-3">
                  {group.labelKey ? (
                    <p className="mb-1 px-2 text-[11px] font-semibold text-slate-500">
                      {t(group.labelKey)}
                    </p>
                  ) : null}
                  <ul className="space-y-0.5">
                    {group.items.map((item) => {
                      const active = isNavItemActive(item, location.pathname, location.search);
                      return (
                        <li key={item.to}>
                          <Link
                            to={item.to}
                            aria-current={active ? 'page' : undefined}
                            onClick={() => setMenuOpen(false)}
                            className={cn(
                              'min-h-touch flex items-center gap-2.5 rounded-lg px-3 text-sm font-medium text-slate-700 hover:bg-slate-100',
                              active && 'bg-primary-soft font-semibold text-teal-800',
                            )}
                          >
                            <item.icon className="size-4.5 shrink-0" aria-hidden="true" />
                            {t(item.labelKey)}
                          </Link>
                        </li>
                      );
                    })}
                  </ul>
                </div>
              ))}
            </section>
          ))}
        </nav>
        <div className="border-t border-slate-200 p-3 text-xs text-slate-500">
          <p>
            {t('auth.session.signedInAs')}:{' '}
            <span className="font-semibold text-slate-800">{displayName}</span>
          </p>
          <p>{t(`auth.roles.${session.user.role}`)}</p>
        </div>
      </aside>
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-20 flex items-center justify-between gap-3 border-b border-slate-200 bg-white px-4 py-3 lg:px-6">
          <div className="flex items-center gap-3">
            <Button
              variant="secondary"
              size="icon"
              className="lg:hidden"
              aria-label={t('common.actions.openMenu')}
              aria-controls="app-sidebar"
              aria-expanded={menuOpen}
              onClick={() => setMenuOpen(true)}
            >
              <Menu aria-hidden="true" />
            </Button>
            <span className="font-display font-bold">Jayda HIS</span>
          </div>
          <div className="flex items-center gap-2">
            <OfflineIndicator />
            <LanguageSwitcher />
            <Button
              variant="secondary"
              size="sm"
              onClick={() => {
                if (unsent > 0) setConfirmSignOut(true);
                else void authActions.signOut('user');
              }}
              data-testid="sign-out"
            >
              <LogOut aria-hidden="true" />
              {t('common.actions.signOut')}
            </Button>
          </div>
        </header>
        <ConfirmDialog
          open={confirmSignOut}
          onOpenChange={setConfirmSignOut}
          title={t('common.offline.signOutTitle')}
          description={t('common.offline.signOutDescription', { count: unsent })}
          confirmLabel={t('common.offline.signOutConfirm')}
          cancelLabel={t('common.actions.cancel')}
          destructive
          onConfirm={() => {
            setConfirmSignOut(false);
            void authActions.signOut('user');
          }}
        />
        <main id="main" tabIndex={-1} className="flex-1 p-4 lg:p-6">
          <RouteErrorBoundary key={location.pathname}>
            <Outlet />
          </RouteErrorBoundary>
        </main>
      </div>
    </div>
  );
}
