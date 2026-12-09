import { Search, UserPlus } from 'lucide-react';
import { useId, useState, type SyntheticEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, useNavigate } from 'react-router';
import { Button, buttonVariants } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { usePermission } from '@/lib/auth/auth-store';
import { PERMISSIONS } from '@/lib/auth/permissions';

/**
 * The single starting point for patient work (UX-02): search first, register only when the
 * patient is not found. Searching before registering avoids duplicate files.
 */
export function PatientFrontDoor() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const inputId = useId();
  const hintId = useId();
  const [q, setQ] = useState('');
  const canRegister = usePermission(PERMISSIONS.patientRegister);
  const onSubmit = (event: SyntheticEvent) => {
    event.preventDefault();
    const term = q.trim();
    void navigate(term ? `/patients?q=${encodeURIComponent(term)}` : '/patients');
  };
  return (
    <Card className="p-4" data-testid="today-front-door">
      <form role="search" onSubmit={onSubmit} className="flex flex-col gap-2">
        <label htmlFor={inputId} className="font-semibold text-slate-900">
          {t('common.today.frontDoor.label')}
        </label>
        <p id={hintId} className="text-sm text-slate-600">
          {t('common.today.frontDoor.hint')}
        </p>
        <div className="flex flex-wrap gap-2">
          <Input
            id={inputId}
            aria-describedby={hintId}
            value={q}
            onChange={(e) => setQ(e.target.value)}
            className="min-w-60 flex-1"
            autoComplete="off"
          />
          <Button type="submit">
            <Search aria-hidden="true" />
            {t('common.today.frontDoor.find')}
          </Button>
          {canRegister ? (
            <Link to="/patients/new" className={buttonVariants({ variant: 'secondary' })}>
              <UserPlus aria-hidden="true" />
              {t('common.today.frontDoor.register')}
            </Link>
          ) : null}
        </div>
      </form>
    </Card>
  );
}
