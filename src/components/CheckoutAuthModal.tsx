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
  const [errorCode, setErrorCode] = useState<string | null>(null);
  const [phoneProviderUnavailable, setPhoneProviderUnavailable] = useState(false);
  const [useVisibleCaptcha, setUseVisibleCaptcha] = useState(false);

  const recaptchaRef = useRef<RecaptchaVerifier | null>(null);
  const recaptchaHostRef = useRef<HTMLDivElement | null>(null);

  const clearRecaptcha = () => {
    if (recaptchaRef.current) {
      try {
        recaptchaRef.current.clear();
      } catch {
        // Ignore clear errors if widget was already detached
      }
      recaptchaRef.current = null;
    }
    if (recaptchaHostRef.current) {
      recaptchaHostRef.current.replaceChildren();
    }
  };

  useEffect(() => {
    if (!isOpen) {
      clearRecaptcha();
      return;
    }
    setErrorMessage(null);
    setErrorCode(null);
    setPhoneProviderUnavailable(false);
    setUseVisibleCaptcha(false);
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
      clearRecaptcha();
    };
  }, []);

  if (!isOpen) return null;

  const normalizePhoneInput = (raw: string, selectedCountryCode: string): string => {
    let digits = raw.replace(/\D/g, '');
    const codeDigits = selectedCountryCode.replace(/\D/g, '');

    if (codeDigits && digits.startsWith(codeDigits) && digits.length > 10) {
      digits = digits.slice(codeDigits.length);
    }
    if (digits.startsWith('0') && digits.length > 10) {
      digits = digits.slice(1);
    }
    return digits.slice(0, 10);
  };

  const createFreshRecaptcha = async (visible: boolean): Promise<RecaptchaVerifier> => {
    clearRecaptcha();

    const host = recaptchaHostRef.current;
    if (!host) {
      throw new Error('reCAPTCHA container is not ready. Please try again.');
    }

    const mountNode = document.createElement('div');
    host.appendChild(mountNode);

    const verifier = new RecaptchaVerifier(auth, mountNode, {
      size: visible ? 'normal' : 'invisible',
      'expired-callback': () => {
        setErrorMessage('Verification check expired. Please tap Send OTP again.');
        clearRecaptcha();
      },
      'error-callback': () => {
        setErrorMessage('Security check could not load. Please retry or use Google sign-in.');
        clearRecaptcha();
      },
    });

    recaptchaRef.current = verifier;
    await verifier.render();
    return verifier;
  };

  const handleGoogleLogin = async () => {
    setErrorMessage(null);
    setErrorCode(null);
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
      } else if (code === 'auth/unauthorized-domain') {
        setErrorCode(code);
        setErrorMessage(
          `Add "${window.location.hostname}" to Firebase Console → Authentication → Settings → Authorized domains.`
        );
      } else {
        if (code) setErrorCode(code);
        setErrorMessage('Could not complete Google sign-in right now. Please try again.');
      }
    } finally {
      setLoadingGoogle(false);
    }
  };

  const sendOtp = async (forceVisibleCaptcha = useVisibleCaptcha) => {
    setErrorMessage(null);
    setErrorCode(null);
    setPhoneProviderUnavailable(false);

    const cleanedDigits = normalizePhoneInput(phoneDigits, countryCode);
    if (cleanedDigits !== phoneDigits) {
      setPhoneDigits(cleanedDigits);
    }

    if (cleanedDigits.length < 10) {
      setErrorMessage('Please enter a valid 10-digit mobile number.');
      return;
    }

    const fullNumber = `${countryCode}${cleanedDigits}`;
    setSendingOtp(true);

    try {
      auth.useDeviceLanguage();
      const verifier = await createFreshRecaptcha(forceVisibleCaptcha);
      const confirmation = await signInWithPhoneNumber(auth, fullNumber, verifier);
      setConfirmationResult(confirmation);
      setResendCooldown(30);
    } catch (error) {
      console.error('Firebase Phone OTP error:', error);
      clearRecaptcha();

      const firebaseError = error as { code?: string; message?: string };
      const code = firebaseError?.code ?? '';
      const rawMessage = firebaseError?.message ?? '';
      if (code) setErrorCode(code);

      if (code === 'auth/billing-not-enabled') {
        setPhoneProviderUnavailable(true);
        setErrorMessage(
          'Live SMS OTP requires Firebase Blaze billing. On Starter Tier ($0/month), add this number + a 6-digit test code under Firebase Console → Authentication → Sign-in method → Phone → Phone numbers for testing, or sign in instantly with Google.'
        );
      } else if (
        code === 'auth/operation-not-allowed' ||
        code === 'auth/configuration-not-found'
      ) {
        setPhoneProviderUnavailable(true);
        if (rawMessage.toLowerCase().includes('region') || rawMessage.toLowerCase().includes('sms')) {
          setErrorMessage(
            'SMS is blocked for this region. In Firebase Console, open Authentication → Settings → SMS region policy and allow India (+91), or use a test phone number / Google sign-in.'
          );
        } else {
          setErrorMessage(
            'Phone sign-in is not saved/enabled yet in Firebase Console (Authentication → Sign-in method → Phone → Enable → Save). Also allow India (+91) under Authentication → Settings → SMS region policy.'
          );
        }
      } else if (code === 'auth/unauthorized-domain') {
        setPhoneProviderUnavailable(true);
        setErrorMessage(
          `This domain ("${window.location.hostname}") is not authorized for OTP. Add it in Firebase Console → Authentication → Settings → Authorized domains.`
        );
      } else if (code === 'auth/invalid-phone-number') {
        setErrorMessage('That phone number format looks invalid. Enter 10 digits without spaces or country code.');
      } else if (code === 'auth/too-many-requests' || code === 'auth/quota-exceeded') {
        setPhoneProviderUnavailable(true);
        setErrorMessage(
          'Too many OTP requests or daily SMS limit reached for this project. Wait a bit, use a Firebase test phone number, or continue with Google.'
        );
      } else if (
        code === 'auth/captcha-check-failed' ||
        code === 'auth/invalid-app-credential' ||
        code === 'auth/missing-client-identifier' ||
        code === 'auth/app-not-authorized'
      ) {
        setUseVisibleCaptcha(true);
        setPhoneProviderUnavailable(true);
        setErrorMessage(
          'reCAPTCHA verification could not complete automatically. Tap "Send 6-Digit OTP" again to complete the checkbox check, or continue with Google.'
        );
      } else {
        setPhoneProviderUnavailable(true);
        setErrorMessage(
          'Unable to send SMS OTP right now. Check that Phone sign-in is saved in Firebase Console, or continue instantly with Google.'
        );
      }
    } finally {
      setSendingOtp(false);
    }
  };

  const handleSendOtp = async (e: FormEvent) => {
    e.preventDefault();
    await sendOtp();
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
    setErrorCode(null);
    setVerifyingOtp(true);
    try {
      const credential = await confirmationResult.confirm(cleanedOtp);
      clearRecaptcha();
      try {
        await syncUserProfile(credential.user);
      } catch {
        // Profile sync errors are logged; still allow checkout completion
      }
      onAuthSuccess(credential.user);
    } catch (error) {
      console.error('Firebase OTP verification error:', error);
      const code = (error as { code?: string })?.code ?? '';
      if (code) setErrorCode(code);
      if (code === 'auth/invalid-verification-code') {
        setErrorMessage('Incorrect OTP code. Please double-check your 6-digit code and try again.');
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
        className="w-full max-w-md bg-[#FAF9F6] rounded-2xl border border-[#171918]/12 shadow-2xl overflow-hidden max-h-[92vh] overflow-y-auto"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Modal Header */}
        <div className="px-6 py-5 border-b border-[#171918]/10 bg-white flex items-start justify-between gap-4">
          <div>
            <p className="text-xs font-medium text-[#007A6E]">
              {itemCount > 0 ? 'Quick Checkout Sign-In' : 'Account Sign-In'}
            </p>
            <h2
              id="checkout-auth-title"
              className="mt-1 font-display text-xl font-bold text-[#171918]"
            >
              {itemCount > 0 ? 'Sign in to continue to checkout' : 'Sign in to track your orders'}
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
                setErrorCode(null);
                clearRecaptcha();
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
                setErrorCode(null);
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
                  setErrorCode(null);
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
                        autoComplete="tel-national"
                        maxLength={16}
                        required
                        value={phoneDigits}
                        onChange={(e) =>
                          setPhoneDigits(normalizePhoneInput(e.target.value, countryCode))
                        }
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
                        clearRecaptcha();
                        setConfirmationResult(null);
                        setOtpDigits('');
                        setErrorMessage(null);
                        setErrorCode(null);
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
                        onClick={() => {
                          void sendOtp();
                        }}
                        disabled={sendingOtp}
                        className="text-[#007A6E] font-semibold hover:underline cursor-pointer"
                      >
                        {sendingOtp ? 'Resending OTP...' : 'Resend OTP'}
                      </button>
                    )}
                  </div>
                </form>
              )}
            </div>
          )}

          {errorMessage && (
            <div className="p-3.5 rounded-xl bg-[#FEF2F2] border border-[#FECACA] text-xs text-[#991B1B] space-y-2">
              <p className="leading-relaxed">{errorMessage}</p>
              {errorCode && (
                <p className="font-mono text-[11px] text-[#B91C1C]/80">
                  Firebase code: {errorCode}
                </p>
              )}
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

          {/* Dynamic reCAPTCHA host container for Firebase Phone Auth */}
          <div
            ref={recaptchaHostRef}
            className={useVisibleCaptcha ? 'flex justify-center pt-1' : undefined}
          />

          <div className="pt-3 border-t border-[#171918]/10 flex items-center justify-center gap-1.5 text-[11px] text-[#5C6360]">
            <Lock className="w-3 h-3 shrink-0" aria-hidden="true" />
            <span>Secured with Firebase Authentication · Zero password needed</span>
          </div>
        </div>
      </div>
    </div>
  );
}
