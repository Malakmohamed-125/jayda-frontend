import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';
import { PageHeader } from '@/components/feedback/page-header';
import { Card } from '@/components/ui/card';
import { useSession } from '@/lib/auth/auth-store';
import { hasPermission } from '@/lib/auth/permissions';
import { NAV_GROUPS } from '../layouts/nav-items';

/** Role-based home (FAP B7 UI plan): shortcuts to the tasks this role may perform. */
export function HomePage() {
  const { t, i18n } = useTranslation();
  const session = useSession();
  if (!session) return null;
  const name = i18n.language === 'ar' ? session.user.displayNameAr : session.user.displayNameEn;
  const items = NAV_GROUPS.flatMap((g) => g.items).filter(
    (item) => item.to !== '/' && (!item.permission || hasPermission(session, item.permission)),
  );
  return (
    <>
      <PageHeader
        title={t('common.home.title', { name })}
        description={t('common.home.description')}
      />
      <ul className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-3">
        {items.map((item) => (
          <li key={item.to}>
            <Card className="hover:border-primary-border h-full">
              <Link
                to={item.to}
                className="flex min-h-20 items-center gap-3 p-4 font-semibold text-slate-800"
              >
                <span className="bg-primary-soft text-primary flex size-10 items-center justify-center rounded-lg">
                  <item.icon className="size-5" aria-hidden="true" />
                </span>
                {t(item.labelKey)}
              </Link>
            </Card>
          </li>
        ))}
      </ul>
    </>
  );
}
