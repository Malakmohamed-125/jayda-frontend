import type { auth as ar } from '../ar/auth';
import type { LocaleShape } from '../shape';

export const auth: LocaleShape<typeof ar> = {
  signIn: {
    title: 'Sign in (simulated)',
    description:
      'Development-only demo sign-in. There are no passwords and this is NOT the production security model. Choose a demo user.',
    username: 'Demo username',
    usernameHint:
      'Type demo for an account that sees every screen. Other demo users are in the README',
    demoButton: 'Sign in with the all-access demo account',
    submit: 'Sign in',
    failed: 'Sign-in failed',
  },
  roles: {
    reception: 'Receptionist',
    doctor: 'Doctor',
    nurse: 'Nurse',
    clinic_manager: 'Clinic manager',
    admin: 'Administrator',
    anesthetist: 'Anesthetist',
    lab_tech: 'Lab technician',
    admission_clerk: 'Admission clerk',
    billing: 'Billing (simulated)',
    demo_all: 'All access (demo)',
  },
  session: {
    signedInAs: 'Signed in as',
    expired: 'Your session ended. Sign in again.',
    idleLocked: 'Screen locked after inactivity',
    idleWarning: 'Session will lock soon due to inactivity',
    signedOut: 'Signed out and temporary data cleared',
  },
};
