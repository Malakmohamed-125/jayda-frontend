import { Dialog as DialogPrimitive } from 'radix-ui';
import { Printer, X } from 'lucide-react';
import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';

/**
 * Official print preview, laid out exactly like the remix-jayda-his prototype's
 * PrintDocumentModal (8 Dec): grey toolbar, teal "Print / Export PDF" button, and a white
 * bordered sheet (max 780 px, 12 px text). In print, only the sheet is printed (styles/index.css).
 */
export function PrintDocumentDialog({
  onClose,
  children,
  testId,
  onPrint,
  toolbarExtra,
}: {
  onClose: () => void;
  children: ReactNode;
  testId?: string;
  /** Runs before the browser print dialog, e.g. to record a print request (13 Dec). */
  onPrint?: () => Promise<void> | void;
  /** Extra controls shown in the toolbar (never printed). */
  toolbarExtra?: ReactNode;
}) {
  const { t } = useTranslation();
  return (
    <DialogPrimitive.Root open onOpenChange={(open) => !open && onClose()}>
      <DialogPrimitive.Portal>
        <DialogPrimitive.Overlay className="print-overlay fixed inset-0 z-50 bg-slate-900/60" />
        <DialogPrimitive.Content
          aria-describedby={undefined}
          className="print-dialog fixed inset-0 z-50 m-auto flex h-fit max-h-[92vh] w-[calc(100%-2rem)] max-w-4xl flex-col overflow-hidden rounded-xl border border-slate-200 bg-white"
        >
          <div className="no-print flex items-center justify-between border-b border-slate-200 bg-slate-50 px-5 py-3">
            <div className="flex items-center gap-3">
              <DialogPrimitive.Title className="font-display text-sm font-bold text-slate-900">
                {t('common.print.previewTitle')}
              </DialogPrimitive.Title>
              <span className="text-xs text-slate-500">·</span>
              <span className="text-xs text-slate-500">{t('common.print.matchesPaper')}</span>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  void (async () => {
                    await onPrint?.();
                    window.print();
                  })();
                }}
                className="inline-flex min-h-[38px] items-center gap-2 rounded-lg bg-teal-700 px-4 py-2 text-xs font-semibold text-white hover:bg-teal-800"
                data-testid="print-document"
              >
                <Printer className="h-4 w-4" aria-hidden="true" />
                <span>{t('common.print.printExport')}</span>
              </button>
              <DialogPrimitive.Close
                className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-600 hover:text-slate-900"
                aria-label={t('common.actions.close')}
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </DialogPrimitive.Close>
            </div>
          </div>
          {toolbarExtra ? (
            <div className="no-print border-b border-slate-200 bg-slate-50 px-5 py-2">
              {toolbarExtra}
            </div>
          ) : null}
          <div className="print-body flex-1 overflow-y-auto bg-slate-100 p-6">
            <div
              className="print-sheet mx-auto max-w-[780px] border border-slate-400 bg-white p-6 text-xs leading-relaxed text-slate-900"
              dir="rtl"
              lang="ar"
              data-testid={testId}
            >
              {children}
            </div>
          </div>
        </DialogPrimitive.Content>
      </DialogPrimitive.Portal>
    </DialogPrimitive.Root>
  );
}
