import { useCallback, useEffect, useState } from 'react';
import { Download, Smartphone, X } from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';

interface PWAInstallSectionProps {
  externalGuideOpen?: boolean;
  onCloseExternalGuide?: () => void;
}

export function PWAInstallSection({
  externalGuideOpen = false,
  onCloseExternalGuide,
}: PWAInstallSectionProps) {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showGuideModal, setShowGuideModal] = useState(false);

  const modalVisible = showGuideModal || externalGuideOpen;

  const closeGuide = useCallback(() => {
    setShowGuideModal(false);
    onCloseExternalGuide?.();
  }, [onCloseExternalGuide]);

  useEffect(() => {
    if (!modalVisible) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') closeGuide();
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [modalVisible, closeGuide]);

  // Suppress install banner automatically when running in installed standalone mode
  if (isInstalled) {
    return null;
  }

  const handleInstallClick = async () => {
    if (isInstallable) {
      await install();
      return;
    }
    setShowGuideModal(true);
  };

  return (
    <>
      <section className="bg-white border-b border-[#171918]/10 py-10 sm:py-12">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-6">
            <div className="flex items-start gap-4">
              <div className="w-12 h-12 rounded-xl bg-[#007A6E] text-[#FAF9F6] flex items-center justify-center shrink-0">
                <Smartphone className="w-6 h-6" aria-hidden="true" />
              </div>
              <div>
                <p className="text-xs font-medium text-[#007A6E]">
                  Android · iOS · Desktop App
                </p>
                <h2 className="mt-0.5 font-display text-xl sm:text-2xl font-bold text-[#171918]">
                  Install the Snackergy App on your phone
                </h2>
                <p className="mt-1 text-sm text-[#5C6360] max-w-[54ch]">
                  One-tap reordering, saved Google &amp; Phone OTP login, offline catalog browsing,
                  and instant order tracking straight from your home screen.
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={handleInstallClick}
              className="inline-flex items-center justify-center gap-2 px-5 py-3 min-h-[46px] rounded-xl bg-[#007A6E] text-white text-sm font-semibold hover:bg-[#00635A] active:scale-[0.98] transition-all whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Download className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>{isIOS ? 'Install on iPhone / iPad' : 'Install Snackergy App'}</span>
            </button>
          </div>
        </div>
      </section>

      {/* Guided Install Modal (iOS Safari or browsers awaiting native prompt) */}
      {modalVisible && (
        <div
          className="fixed inset-0 z-[65] flex items-center justify-center p-4 bg-[#151B19]/60 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
          aria-labelledby="pwa-guide-title"
          onClick={closeGuide}
        >
          <div
            className="w-full max-w-sm bg-[#FAF9F6] rounded-2xl border border-[#171918]/12 shadow-2xl overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-6 py-4 border-b border-[#171918]/10 bg-white flex items-center justify-between">
              <h3 id="pwa-guide-title" className="font-display text-lg font-bold text-[#171918]">
                {isIOS ? 'Install on iPhone / iPad' : 'Install Snackergy App'}
              </h3>
              <button
                type="button"
                onClick={closeGuide}
                aria-label="Close install instructions"
                className="p-2 -mr-2 rounded-lg text-[#5C6360] hover:text-[#171918] hover:bg-[#171918]/5 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-6 space-y-4 text-sm text-[#4A504D]">
              {isIOS ? (
                <ol className="space-y-3 list-decimal list-inside">
                  <li>
                    Open this page in <strong className="text-[#171918]">Safari</strong> and tap the{' '}
                    <strong className="text-[#171918]">Share</strong> icon in the toolbar.
                  </li>
                  <li>
                    Scroll down and tap <strong className="text-[#171918]">Add to Home Screen</strong>.
                  </li>
                  <li>
                    Tap <strong className="text-[#171918]">Add</strong> — Snackergy will launch full-screen like a native app.
                  </li>
                </ol>
              ) : (
                <ol className="space-y-3 list-decimal list-inside">
                  <li>
                    Open your live Snackergy URL in <strong className="text-[#171918]">Chrome</strong> or{' '}
                    <strong className="text-[#171918]">Edge</strong> (outside embedded preview).
                  </li>
                  <li>
                    Tap the browser menu (<strong className="text-[#171918]">⋮</strong>) or address bar install icon.
                  </li>
                  <li>
                    Select <strong className="text-[#171918]">Install app</strong> or{' '}
                    <strong className="text-[#171918]">Add to Home screen</strong>.
                  </li>
                </ol>
              )}

              <button
                type="button"
                onClick={closeGuide}
                className="w-full h-11 rounded-xl bg-[#171918] text-white text-sm font-semibold hover:bg-[#007A6E] transition-colors cursor-pointer"
              >
                Got it
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
