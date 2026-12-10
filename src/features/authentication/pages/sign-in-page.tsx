import { zodResolver } from '@hookform/resolvers/zod';
import { ShieldAlert } from 'lucide-react';
import { useState } from 'react';
import { env } from '@/lib/env';
import { useForm } from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import { Navigate, useNavigate, useSearchParams } from 'react-router';
import { InlineAlert } from '@/components/feedback/inline-alert';
import { FormField } from '@/components/forms/form-field';
import { SubmitButton } from '@/components/forms/submit-readiness';
import { useFormReadiness } from '@/components/forms/use-form-readiness';
import { JaydaLogo } from '@/components/layout/jayda-logo';
import { LanguageSwitcher } from '@/components/layout/language-switcher';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { authActions, useAuth } from '@/lib/auth/auth-store';
import { signInSchema, type SignInValues } from '../schemas/sign-in.schema';

/** Only same-app relative paths are accepted as return targets (no open redirects). */
function safeReturnTo(value: string | null): string {
  return value && value.startsWith('/') && !value.startsWith('//') ? value : '/';
}

export function SignInPage() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const status = useAuth((s) => s.status);
  const reason = useAuth((s) => s.lastSignOutReason);
  const [failed, setFailed] = useState(false);
  const form = useForm<SignInValues>({
    resolver: zodResolver(signInSchema),
    defaultValues: { username: '' },
  });
  const readiness = useFormReadiness(signInSchema, form.control);
  const returnTo = safeReturnTo(params.get('returnTo'));

  if (status === 'authenticated') return <Navigate to={returnTo} replace />;

  const signIn = async (username: string) => {
    setFailed(false);
    try {
      await authActions.signIn(username);
      await navigate(returnTo, { replace: true });
    } catch {
      setFailed(true);
    }
  };
  const onSubmit = form.handleSubmit(({ username }) => signIn(username));

  const usernameError = form.formState.errors.username?.message;

  return (
    <div className="flex min-h-[calc(100vh-2rem)] items-center justify-center p-4">
      <Card className="w-full max-w-md">
        <CardContent className="space-y-5 p-6">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-3">
              <JaydaLogo className="size-10" />
              <h1 className="text-lg font-bold">{t('auth.signIn.title')}</h1>
            </div>
            <LanguageSwitcher />
          </div>
          <InlineAlert tone="warning" title={t('common.mockBannerShort')}>
            <span className="inline-flex gap-1">
              <ShieldAlert className="size-4 shrink-0" aria-hidden="true" />
              {t('auth.signIn.description')}
            </span>
          </InlineAlert>
          {reason === 'expired' ? (
            <InlineAlert tone="info" title={t('auth.session.expired')} />
          ) : null}
          {reason === 'idle' ? (
            <InlineAlert tone="info" title={t('auth.session.idleLocked')} />
          ) : null}
          {reason === 'user' ? (
            <InlineAlert tone="success" title={t('auth.session.signedOut')} />
          ) : null}
          {failed ? <InlineAlert tone="danger" title={t('auth.signIn.failed')} /> : null}
          <form onSubmit={(e) => void onSubmit(e)} noValidate className="space-y-4">
            <FormField
              label={t('auth.signIn.username')}
              hint={t('auth.signIn.usernameHint')}
              error={usernameError ? t(`errors.field.${usernameError as 'required'}`) : undefined}
              required
            >
              <Input autoComplete="username" dir="ltr" {...form.register('username')} />
            </FormField>
            <SubmitButton
              {...readiness}
              className="w-full"
              pending={form.formState.isSubmitting}
              disabled={form.formState.isSubmitting}
            >
              {t('auth.signIn.submit')}
            </SubmitButton>
          </form>
          {env.mocksEnabled ? (
            <Button
              type="button"
              variant="soft"
              className="w-full"
              data-testid="sign-in-demo"
              onClick={() => void signIn('demo')}
            >
              {t('auth.signIn.demoButton')}
            </Button>
          ) : null}
        </CardContent>
      </Card>
    </div>
  );
}
