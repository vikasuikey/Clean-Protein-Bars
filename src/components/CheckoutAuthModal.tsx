import { useEffect, useRef, useState, type FormEvent } from 'react';
import {
  RecaptchaVerifier,
  signInWithPhoneNumber,
  signInWithPopup,
  type ConfirmationResult,
  type User,
} from 'firebase/auth';
import { ArrowRight, Lock, Phone, X } from 'lucide-react';
import { auth, googleProvider, syncUserProfile } from '../lib/firebase';
import { formatINR } from '../data/products';

interface CheckoutAuthModalProps {
  isOpen: boolean;
  orderTotal: number;
  itemCount: number;
  onClose: () => void;
  onAuthSuccess: (user: User) => void;
}

type AuthTab = 'google' | 'phone';

export function CheckoutAuthModal({
  isOpen,
  orderTotal,
  itemCount,
  onClose,
  onAuthSuccess,
}: CheckoutAuthModalProps) {
  const [activeTab, setActiveTab] = useState<AuthTab>('google');
  const [loadingGoogle, setLoadingGoogle] = useState(false);

  // Phone OTP state
  const [countryCode, setCountryCode] = useState('+91');
  const [phoneDigits, setPhoneDigits] = useState('');
  const [otpDigits, setOtpDigits] = useState('');
  const [confirmationResult, setConfirmationResult] = useState<ConfirmationResult | null>(null);
  const [sendingOtp, setSendingOtp] = useState(false);
  const [verifyingOtp, setVerifyingOtp] = useState(false);
  const [resendCooldown, setResendCooldown] = useState(0);

  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [phoneProviderUnavailable, setPhoneProviderUnavailable] = useState(false);

  const recaptchaRef = useRef<RecaptchaVerifier | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    setErrorMessage(null);
    setPhoneProviderUnavailable(false);
    setConfirmationResult(null);
    setOtpDigits('');
    setResendCooldown(0);
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [isOpen, onClose]);

  useEffect(() => {
    if (resendCooldown <= 0) return;
    const timer = window.setInterval(() => {
      setResendCooldown((prev) => Math.max(0, prev - 1));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [resendCooldown]);

  useEffect(() => {
    return () => {
      if (recaptchaRef.current) {
        recaptchaRef.current.clear();
        recaptchaRef.current = null;
      }
    };
  }, []);

  if (!isOpen) return null;

  const ensureRecaptcha = (): RecaptchaVerifier => {
    if (recaptchaRef.current) {
      recaptchaRef.current.clear();
      recaptchaRef.current = null;
    }
    const verifier = new RecaptchaVerifier(auth, 'snackergy-recaptcha-container', {
      size: 'invisible',
    });
    recaptchaRef.current = verifier;
    return verifier;
  };

  const handleGoogleLogin = async () => {
    setErrorMessage(null);
    setPhoneProviderUnavailable(false);
    setLoadingGoogle(true);
    try {
      const result = await signInWithPopup(auth, googleProvider);
      try {
        await syncUserProfile(result.user);
      } catch {
        // Profile sync errors are logged; still allow checkout completion
      }
      onAuthSuccess(result.user);
    } catch (error) {
      const code = (error as { code?: string })?.code ?? '';
      if (code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request') {
        setErrorMessage('Google sign-in window was closed. Click again to continue.');
      } else if (code === 'auth/popup-blocked') {
        setErrorMessage('Your browser blocked the sign-in popup. Please allow popups and retry.');
      } else {
        setErrorMessage('Could not complete Google sign-in right now. Please try again.');
      }
    } finally {
      setLoadingGoogle(false);
    }
  };

  const handleSendOtp = async (e: FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);
    setPhoneProviderUnavailable(false);

    const cleanedDigits = phoneDigits.replace(/\D/g, '');
    if (cleanedDigits.length < 10) {
      setErrorMessage('Please enter a valid 10-digit mobile number.');
      return;
    }

    const fullNumber = `${countryCode}${cleanedDigits}`;
    setSendingOtp(true);

    try {
      const verifier = ensureRecaptcha();
      const confirmation = await signInWithPhoneNumber(auth, fullNumber, verifier);
      setConfirmationResult(confirmation);
      setResendCooldown(30);
    } catch (error) {
      const code = (error as { code?: string })?.code ?? '';
      if (
        code === 'auth/operation-not-allowed' ||
        code === 'auth/configuration-not-found' ||
        code === 'auth/billing-not-enabled'
      ) {
        setPhoneProviderUnavailable(true);
        setErrorMessage(
          'Phone OTP sign-in needs to be enabled in Firebase Console (Authentication → Sign-in method → Phone). You can sign in instantly with Google / Gmail right now.'
        );
      } else if (code === 'auth/invalid-phone-number') {
        setErrorMessage('That phone number format looks invalid. Check the digits and try again.');
      } else if (code === 'auth/too-many-requests') {
        setErrorMessage('Too many OTP requests from this device. Please wait a minute or use Google.');
      } else {
        setErrorMessage('Unable to send SMS OTP right now. Please try again or continue with Google.');
      }
    } finally {
      setSendingOtp(false);
    }
  };

  const handleVerifyOtp = async (e: FormEvent) => {
    e.preventDefault();
    if (!confirmationResult) return;

    const cleanedOtp = otpDigits.replace(/\D/g, '');
    if (cleanedOtp.length !== 6) {
      setErrorMessage('Please enter the 6-digit OTP sent to your mobile.');
      return;
    }

    setErrorMessage(null);
    setVerifyingOtp(true);
    try {
      const credential = await confirmationResult.confirm(cleanedOtp);
      try {
        await syncUserProfile(credential.user);
      } catch {
        // Profile sync errors are logged; still allow checkout completion
      }
      onAuthSuccess(credential.user);
    } catch (error) {
      const code = (error as { code?: string })?.code ?? '';
      if (code === 'auth/invalid-verification-code') {
        setErrorMessage('Incorrect OTP code. Please double-check your SMS and try again.');
      } else if (code === 'auth/code-expired') {
        setErrorMessage('That OTP has expired. Tap Resend OTP to get a fresh code.');
      } else {
        setErrorMessage('Verification failed. Please check the code or sign in with Google.');
      }
    } finally {
      setVerifyingOtp(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-[60] flex items-center justify-center p-4 bg-[#151B19]/65 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-labelledby="checkout-auth-title"
      onClick={onClose}
    >
      <div
        className="w-full max-w-md bg-[#FAF9F6] rounded-2xl border border-[#171918]/12 shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Modal Header */}
        <div className="px-6 py-5 border-b border-[#171918]/10 bg-white flex items-start justify-between gap-4">
          <div>
            <p className="text-xs font-medium text-[#007A6E]">
              Quick Checkout Sign-In
            </p>
            <h2
              id="checkout-auth-title"
              className="mt-1 font-display text-xl font-bold text-[#171918]"
            >
              Sign in to continue to checkout
            </h2>
            {itemCount > 0 && (
              <p className="mt-1 text-xs text-[#5C6360] tabular-nums">
                {itemCount} {itemCount === 1 ? 'item' : 'items'} in bag · Total{' '}
                <strong className="font-mono text-[#171918]">{formatINR(orderTotal)}</strong>
              </p>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close sign in dialog"
            className="p-2 -mr-2 -mt-1 rounded-lg text-[#5C6360] hover:text-[#171918] hover:bg-[#171918]/5 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-6 space-y-5">
          {/* Segmented Method Switcher: Google Gmail vs Phone OTP */}
          <div
            role="tablist"
            aria-label="Choose sign-in method"
            className="grid grid-cols-2 gap-1 p-1 rounded-xl bg-[#EFECE5]"
          >
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'google'}
              onClick={() => {
                setActiveTab('google');
                setErrorMessage(null);
              }}
              className={`py-2.5 px-3 rounded-lg text-xs sm:text-sm font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                activeTab === 'google'
                  ? 'bg-white text-[#171918] shadow-xs'
                  : 'text-[#545A57] hover:text-[#171918]'
              }`}
            >
              Google / Gmail
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'phone'}
              onClick={() => {
                setActiveTab('phone');
                setErrorMessage(null);
              }}
              className={`py-2.5 px-3 rounded-lg text-xs sm:text-sm font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                activeTab === 'phone'
                  ? 'bg-white text-[#171918] shadow-xs'
                  : 'text-[#545A57] hover:text-[#171918]'
              }`}
            >
              Phone OTP
            </button>
          </div>

          {/* TAB 1: GOOGLE / GMAIL SIGN-IN */}
          {activeTab === 'google' && (
            <div className="space-y-4">
              <p className="text-sm text-[#4A504D] leading-relaxed">
                Continue in one tap with your Google (Gmail) account to save your delivery details
                and track your Snackergy orders across devices.
              </p>

              <button
                type="button"
                onClick={handleGoogleLogin}
                disabled={loadingGoogle}
                className="w-full h-12 px-5 rounded-xl bg-white border border-[#171918]/18 text-[#171918] text-sm font-semibold hover:bg-[#F5F3EE] active:scale-[0.99] transition-all flex items-center justify-center gap-3 cursor-pointer disabled:opacity-60"
              >
                <svg viewBox="0 0 24 24" className="w-5 h-5 shrink-0" aria-hidden="true">
                  <path
                    fill="#4285F4"
                    d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17z"
                  />
                  <path
                    fill="#34A853"
                    d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.11-6.72-4.96H1.29v3.14C3.26 21.3 7.31 24 12 24z"
                  />
                  <path
                    fill="#FBBC05"
                    d="M5.28 14.24c-.24-.72-.38-1.49-.38-2.24s.14-1.52.38-2.24V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.99-3.14z"
                  />
                  <path
                    fill="#EA4335"
                    d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.99 3.14c.95-2.85 3.6-4.96 6.72-4.96z"
                  />
                </svg>
                <span>{loadingGoogle ? 'Connecting to Google...' : 'Continue with Google (Gmail)'}</span>
              </button>

              <div className="relative py-1">
                <div className="absolute inset-0 flex items-center" aria-hidden="true">
                  <div className="w-full border-t border-[#171918]/10" />
                </div>
                <div className="relative flex justify-center text-xs">
                  <span className="bg-[#FAF9F6] px-3 text-[#5C6360]">or prefer SMS?</span>
                </div>
              </div>

              <button
                type="button"
                onClick={() => {
                  setActiveTab('phone');
                  setErrorMessage(null);
                }}
                className="w-full h-11 px-4 rounded-xl border border-[#171918]/12 bg-transparent text-xs font-semibold text-[#171918] hover:bg-[#171918]/5 transition-colors flex items-center justify-center gap-2 cursor-pointer"
              >
                <Phone className="w-3.5 h-3.5 text-[#007A6E]" aria-hidden="true" />
                <span>Sign in with Phone OTP instead</span>
              </button>
            </div>
          )}

          {/* TAB 2: PHONE OTP SIGN-IN */}
          {activeTab === 'phone' && (
            <div className="space-y-4">
              {!confirmationResult ? (
                <form onSubmit={handleSendOtp} className="space-y-4">
                  <div>
                    <label htmlFor="otp-phone-input" className="block text-xs font-semibold text-[#171918] mb-1.5">
                      Mobile Number
                    </label>
                    <div className="flex gap-2">
                      <select
                        value={countryCode}
                        onChange={(e) => setCountryCode(e.target.value)}
                        aria-label="Country code"
                        className="w-24 px-2.5 py-2.5 text-sm font-mono bg-white border border-[#171918]/15 rounded-lg text-[#171918] focus:outline-none focus:border-[#007A6E]"
                      >
                        <option value="+91">+91 IN</option>
                        <option value="+1">+1 US</option>
                        <option value="+44">+44 UK</option>
                        <option value="+971">+971 AE</option>
                      </select>
                      <input
                        id="otp-phone-input"
                        type="tel"
                        inputMode="numeric"
                        maxLength={10}
                        required
                        value={phoneDigits}
                        onChange={(e) => setPhoneDigits(e.target.value.replace(/\D/g, '').slice(0, 10))}
                        placeholder="9876543210"
                        className="flex-1 px-3.5 py-2.5 text-sm font-mono bg-white border border-[#171918]/15 rounded-lg text-[#171918] placeholder:font-sans focus:outline-none focus:border-[#007A6E]"
                      />
                    </div>
                    <p className="mt-1.5 text-xs text-[#5C6360]">
                      We will send a 6-digit SMS verification code to confirm your number.
                    </p>
                  </div>

                  <button
                    type="submit"
                    disabled={sendingOtp}
                    className="w-full h-12 px-5 rounded-xl bg-[#007A6E] text-white text-sm font-semibold hover:bg-[#00635A] active:scale-[0.99] transition-all flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60"
                  >
                    <span>{sendingOtp ? 'Sending OTP...' : 'Send 6-Digit OTP'}</span>
                    <ArrowRight className="w-4 h-4" aria-hidden="true" />
                  </button>
                </form>
              ) : (
                <form onSubmit={handleVerifyOtp} className="space-y-4">
                  <div className="flex items-center justify-between text-xs">
                    <span className="text-[#4A504D]">
                      OTP sent to <strong className="font-mono text-[#171918]">{countryCode} {phoneDigits}</strong>
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        setConfirmationResult(null);
                        setOtpDigits('');
                        setErrorMessage(null);
                      }}
                      className="text-[#007A6E] font-medium hover:underline cursor-pointer"
                    >
                      Change
                    </button>
                  </div>

                  <div>
                    <label htmlFor="otp-code-input" className="block text-xs font-semibold text-[#171918] mb-1.5">
                      Enter 6-Digit OTP
                    </label>
                    <input
                      id="otp-code-input"
                      type="text"
                      inputMode="numeric"
                      autoComplete="one-time-code"
                      maxLength={6}
                      required
                      value={otpDigits}
                      onChange={(e) => setOtpDigits(e.target.value.replace(/\D/g, '').slice(0, 6))}
                      placeholder="123456"
                      className="w-full px-4 py-3 text-center text-lg font-mono tracking-[0.4em] bg-white border border-[#171918]/18 rounded-xl text-[#171918] focus:outline-none focus:border-[#007A6E]"
                    />
                  </div>

                  <button
                    type="submit"
                    disabled={verifyingOtp || otpDigits.length !== 6}
                    className="w-full h-12 px-5 rounded-xl bg-[#007A6E] text-white text-sm font-semibold hover:bg-[#00635A] disabled:bg-[#9CA3AF] transition-all cursor-pointer disabled:cursor-not-allowed"
                  >
                    {verifyingOtp ? 'Verifying OTP...' : 'Verify & Continue to Checkout'}
                  </button>

                  <div className="text-center text-xs text-[#5C6360]">
                    {resendCooldown > 0 ? (
                      <span className="tabular-nums">Resend OTP in {resendCooldown}s</span>
                    ) : (
                      <button
                        type="button"
                        onClick={handleSendOtp}
                        disabled={sendingOtp}
                        className="text-[#007A6E] font-semibold hover:underline cursor-pointer"
                      >
                        Resend OTP
                      </button>
                    )}
                  </div>
                </form>
              )}
            </div>
          )}

          {errorMessage && (
            <div className="p-3.5 rounded-xl bg-[#FEF2F2] border border-[#FECACA] text-xs text-[#991B1B] space-y-2.5">
              <p className="leading-relaxed">{errorMessage}</p>
              {phoneProviderUnavailable && (
                <button
                  type="button"
                  onClick={() => {
                    setActiveTab('google');
                    void handleGoogleLogin();
                  }}
                  className="inline-flex items-center gap-1.5 font-semibold text-[#007A6E] hover:underline cursor-pointer"
                >
                  <span>Continue instantly with Google (Gmail)</span>
                  <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
                </button>
              )}
            </div>
          )}

          {/* Invisible reCAPTCHA anchor for Firebase Phone Auth */}
          <div id="snackergy-recaptcha-container" />

          <div className="pt-3 border-t border-[#171918]/10 flex items-center justify-center gap-1.5 text-[11px] text-[#5C6360]">
            <Lock className="w-3 h-3 shrink-0" aria-hidden="true" />
            <span>Secured with Firebase Authentication · Zero password needed</span>
          </div>
        </div>
      </div>
    </div>
  );
}
