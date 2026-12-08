export const auth = {
  signIn: {
    title: 'تسجيل الدخول (محاكاة)',
    description:
      'هذه شاشة دخول تجريبية لمرحلة التطوير فقط. لا توجد كلمات مرور ولا تمثل نظام الأمان الفعلي. اختر مستخدماً تجريبياً.',
    username: 'اسم المستخدم التجريبي',
    usernameHint: 'أسماء المستخدمين التجريبيين موجودة في ملف README',
    submit: 'دخول',
    failed: 'تعذر تسجيل الدخول',
  },
  roles: {
    reception: 'موظف استقبال',
    doctor: 'طبيب',
    nurse: 'تمريض',
    clinic_manager: 'مدير العيادات',
    admin: 'مدير النظام',
    anesthetist: 'طبيب تخدير',
    lab_tech: 'فني معمل',
    admission_clerk: 'موظف الدخول',
    billing: 'الحسابات (محاكاة)',
  },
  session: {
    signedInAs: 'مسجل باسم',
    expired: 'انتهت الجلسة. سجّل الدخول مرة أخرى.',
    idleLocked: 'تم قفل الشاشة بسبب عدم النشاط',
    idleWarning: 'سيتم قفل الجلسة قريباً بسبب عدم النشاط',
    signedOut: 'تم تسجيل الخروج ومسح البيانات المؤقتة',
  },
} as const;
