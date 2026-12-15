import { CheckCircle2, Download, Share, Smartphone, WifiOff, X } from 'lucide-react';
import { useState } from 'react';
import { useLanguage } from '../i18n';
import { useOnlineStatus, usePWAInstall } from '../lib/usePWAInstall';

interface PWAInstallButtonProps {
  variant?: 'header' | 'sidebar' | 'settings';
}

export function PWAInstallButton({ variant = 'header' }: PWAInstallButtonProps) {
  const { t } = useLanguage();
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showGuideModal, setShowGuideModal] = useState(false);

  if (isInstalled) {
    if (variant === 'settings') {
      return (
        <div className="inline-flex min-h-[44px] items-center gap-2 rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-2 text-xs font-semibold text-[#047857]">
          <CheckCircle2 className="h-4 w-4 shrink-0" />
          <span>{t('pwaAlreadyInstalled')}</span>
        </div>
      );
    }
    return null;
  }

  // In compact header/sidebar, show whenever Chromium prompt or iOS Safari is available;
  // in Settings, always keep it accessible (showing native prompt or browser install instructions).
  if (variant !== 'settings' && !isInstallable && !isIOS) {
    return null;
  }

  const handleClick = async () => {
    if (isInstallable) {
      await install();
      return;
    }
    setShowGuideModal(true);
  };

  const buttonClasses =
    variant === 'sidebar'
      ? 'flex min-h-[44px] w-full items-center gap-3 rounded-lg bg-[#FBBF24] px-3.5 py-2.5 text-sm font-semibold text-[#064E3B] transition-colors hover:bg-[#f59e0b] whitespace-nowrap'
      : variant === 'settings'
      ? 'inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-lg bg-[#059669] px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-[#047857] sm:w-auto whitespace-nowrap'
      : 'inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-[#059669]/30 bg-emerald-50 px-3 py-1.5 text-xs font-semibold text-[#047857] transition-colors hover:bg-emerald-100 whitespace-nowrap shrink-0';

  return (
    <>
      <button type="button" onClick={() => void handleClick()} className={buttonClasses}>
        {variant === 'sidebar' || variant === 'settings' ? (
          <Smartphone className="h-4 w-4 shrink-0" />
        ) : (
          <Download className="h-3.5 w-3.5 shrink-0" />
        )}
        <span>{t('pwaInstallBtn')}</span>
      </button>

      {showGuideModal && (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center bg-slate-950/50 sm:items-center sm:p-4"
          role="dialog"
          aria-modal="true"
          onClick={() => setShowGuideModal(false)}
        >
          <div
            className="pb-safe animate-sheet-up w-full rounded-t-3xl border border-slate-200 bg-white p-5 shadow-2xl sm:max-w-md sm:rounded-2xl sm:p-6"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mx-auto mb-3 h-1.5 w-10 rounded-full bg-slate-300 sm:hidden" />
            <div className="flex items-center justify-between border-b border-slate-200 pb-3.5">
              <div className="flex items-center gap-2">
                <Smartphone className="h-5 w-5 text-[#059669]" />
                <h3 className="text-base font-semibold text-slate-900">
                  {isIOS ? t('pwaIosTitle') : t('pwaManualTitle')}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setShowGuideModal(false)}
                className="flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl text-slate-400 hover:bg-slate-100 hover:text-slate-700"
                aria-label={t('close')}
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="mt-4 space-y-3 text-sm leading-relaxed text-slate-700">
              {isIOS ? (
                <>
                  <p className="flex items-start gap-2.5">
                    <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-emerald-100 font-mono text-xs font-bold text-[#047857]">
                      1
                    </span>
                    <span>
                      {t('pwaIosStep1')} <Share className="mx-0.5 inline h-4 w-4 text-[#059669]" />
                    </span>
                  </p>
                  <p className="flex items-start gap-2.5">
                    <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-emerald-100 font-mono text-xs font-bold text-[#047857]">
                      2
                    </span>
                    <span>{t('pwaIosStep2')}</span>
                  </p>
                </>
              ) : (
                <>
                  <p className="flex items-start gap-2.5">
                    <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-emerald-100 font-mono text-xs font-bold text-[#047857]">
                      1
                    </span>
                    <span>{t('pwaManualStep1')}</span>
                  </p>
                  <p className="flex items-start gap-2.5">
                    <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-emerald-100 font-mono text-xs font-bold text-[#047857]">
                      2
                    </span>
                    <span>{t('pwaManualStep2')}</span>
                  </p>
                </>
              )}
            </div>

            <button
              type="button"
              onClick={() => setShowGuideModal(false)}
              className="mt-5 min-h-[48px] w-full rounded-xl bg-[#059669] py-2.5 text-sm font-semibold text-white hover:bg-[#047857] active:scale-[0.98] sm:min-h-[44px]"
            >
              {t('close')}
            </button>
          </div>
        </div>
      )}
    </>
  );
}

export function OfflineIndicator() {
  const isOnline = useOnlineStatus();
  const { t } = useLanguage();

  if (isOnline) return null;

  return (
    <div
      role="status"
      aria-live="polite"
      className="no-print fixed bottom-20 left-3 z-40 flex items-center gap-2 rounded-xl border border-amber-300 bg-amber-50 px-3 py-2 text-xs font-semibold text-amber-900 shadow-md lg:bottom-4 lg:left-4"
    >
      <WifiOff className="h-3.5 w-3.5 shrink-0 text-amber-700" />
      <span>{t('pwaOfflineMsg')}</span>
    </div>
  );
}
