import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import { createPortal } from 'react-dom';
import {
  AlertCircle,
  ArrowLeft,
  Building2,
  CheckCircle2,
  CreditCard,
  FlaskConical,
  Loader2,
  Lock,
  QrCode,
  ShieldCheck,
  Smartphone,
  Wallet,
  X,
} from 'lucide-react';
import { formatINR } from '../data/products';
import {
  SANDBOX_BANKS,
  SANDBOX_TEST_CARDS,
  SANDBOX_UPI_APPS,
  SANDBOX_WALLETS,
  generateSandboxTransactionId,
  type SandboxTestCard,
} from '../lib/paymentGateway';
import type { PaymentGatewayConfig, PaymentVerificationResult } from '../types/cart';

interface PaymentGatewayModalProps {
  isOpen: boolean;
  orderId: string;
  amount: number;
  customerName: string;
  customerPhone: string;
  customerEmail?: string | null;
  config: PaymentGatewayConfig;
  fallbackNotice?: string | null;
  onCancel: () => void;
  onPaymentSuccess: (result: PaymentVerificationResult) => void;
}

type SandboxMethod = 'upi' | 'card' | 'netbanking' | 'wallet';
type SandboxStage = 'select' | 'bank-auth' | 'processing' | 'failed';

function formatCardNumberInput(raw: string): string {
  const digits = raw.replace(/\D/g, '').slice(0, 16);
  return digits.replace(/(\d{4})(?=\d)/g, '$1 ');
}

function formatExpiryInput(raw: string): string {
  const digits = raw.replace(/\D/g, '').slice(0, 4);
  if (digits.length <= 2) return digits;
  return `${digits.slice(0, 2)}/${digits.slice(2)}`;
}

function detectCardBrand(digits: string): string {
  if (digits.startsWith('4')) return 'Visa';
  if (digits.startsWith('5')) return 'Mastercard';
  if (digits.startsWith('6')) return 'RuPay';
  return 'Card';
}

export function PaymentGatewayModal({
  isOpen,
  orderId,
  amount,
  customerName,
  customerPhone,
  customerEmail,
  config,
  fallbackNotice,
  onCancel,
  onPaymentSuccess,
}: PaymentGatewayModalProps) {
  const availableMethods = useMemo<SandboxMethod[]>(() => {
    const list: SandboxMethod[] = [];
    if (config.upiEnabled) list.push('upi');
    if (config.cardEnabled) list.push('card');
    if (config.netbankingEnabled) list.push('netbanking');
    if (config.walletEnabled) list.push('wallet');
    return list.length > 0 ? list : ['upi', 'card'];
  }, [config]);

  const [method, setMethod] = useState<SandboxMethod>(availableMethods[0]);
  const [stage, setStage] = useState<SandboxStage>('select');
  const [processingLabel, setProcessingLabel] = useState('Authorizing payment...');
  const [failureReason, setFailureReason] = useState<string | null>(null);
  const [validationError, setValidationError] = useState<string | null>(null);

  // UPI state
  const [upiId, setUpiId] = useState('success@razorpay');
  const [selectedUpiApp, setSelectedUpiApp] = useState<(typeof SANDBOX_UPI_APPS)[number]>('GPay');

  // Card state (sandbox test presets only — never persisted)
  const [cardHolder, setCardHolder] = useState(customerName);
  const [cardNumber, setCardNumber] = useState(SANDBOX_TEST_CARDS[0].number);
  const [cardExpiry, setCardExpiry] = useState(SANDBOX_TEST_CARDS[0].expiry);
  const [cardCvv, setCardCvv] = useState(SANDBOX_TEST_CARDS[0].cvv);
  const [selectedTestCard, setSelectedTestCard] = useState<SandboxTestCard>(SANDBOX_TEST_CARDS[0]);
  const [otpInput, setOtpInput] = useState('123456');

  // Netbanking & Wallet state
  const [selectedBank, setSelectedBank] = useState<string>(SANDBOX_BANKS[0].id);
  const [selectedWallet, setSelectedWallet] = useState<string>(SANDBOX_WALLETS[0].id);

  // Pending auth context for 3DS / Bank redirect simulation
  const [pendingInstrument, setPendingInstrument] = useState('');
  const [pendingShouldDecline, setPendingShouldDecline] = useState(false);
  const [pendingDeclineMessage, setPendingDeclineMessage] = useState('');
  const timersRef = useRef<number[]>([]);

  const clearPendingTimers = () => {
    for (const id of timersRef.current) {
      window.clearTimeout(id);
    }
    timersRef.current = [];
  };

  useEffect(() => {
    return () => {
      clearPendingTimers();
    };
  }, []);

  useEffect(() => {
    if (!isOpen) {
      clearPendingTimers();
      return;
    }
    setMethod(availableMethods[0]);
    setStage('select');
    setFailureReason(null);
    setValidationError(null);
    setCardHolder(customerName);
    setOtpInput('123456');
  }, [isOpen, availableMethods, customerName]);

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && stage !== 'processing') {
        onCancel();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, stage, onCancel]);

  if (!isOpen) return null;

  const finalizeSandboxPayment = (
    instrumentLabel: string,
    outcome: 'success' | 'decline',
    declineMsg?: string
  ) => {
    clearPendingTimers();
    setStage('processing');
    setProcessingLabel('Connecting to Sandbox Payment Gateway...');

    const t1 = window.setTimeout(() => {
      setProcessingLabel('Verifying bank response & payment signature...');
    }, 450);

    const t2 = window.setTimeout(() => {
      if (outcome === 'decline') {
        setFailureReason(
          declineMsg || 'Payment declined by sandbox bank (code: GATEWAY_TEST_DECLINE).'
        );
        setStage('failed');
        return;
      }

      const txnId = generateSandboxTransactionId('pay_test');
      onPaymentSuccess({
        paymentStatus: 'paid',
        paymentGateway: 'sandbox',
        paymentMode: 'test',
        paymentTransactionId: txnId,
        paymentInstrument: instrumentLabel,
      });
    }, 1050);

    timersRef.current = [t1, t2];
  };

  const handleUpiSubmit = (e: FormEvent) => {
    e.preventDefault();
    setValidationError(null);
    const cleaned = upiId.trim().toLowerCase();
    if (!/^[a-z0-9._-]{2,}@[a-z0-9]{2,}$/i.test(cleaned)) {
      setValidationError('Enter a valid UPI ID (e.g., success@razorpay or yourname@okaxis).');
      return;
    }

    const isSimulatedFailure =
      cleaned.startsWith('fail') ||
      cleaned.startsWith('decline') ||
      cleaned.includes('failure');

    finalizeSandboxPayment(
      `UPI (${cleaned})`,
      isSimulatedFailure ? 'decline' : 'success',
      isSimulatedFailure
        ? `UPI collect request declined for ${cleaned} (simulated sandbox failure).`
        : undefined
    );
  };

  const handleQuickUpiQrPay = () => {
    setValidationError(null);
    finalizeSandboxPayment(`UPI QR · ${selectedUpiApp}`, 'success');
  };

  const handleCardStart = (e: FormEvent) => {
    e.preventDefault();
    setValidationError(null);
    const digits = cardNumber.replace(/\D/g, '');
    if (digits.length < 15) {
      setValidationError('Enter a valid 16-digit test card number or tap a test card preset.');
      return;
    }
    if (!/^(0[1-9]|1[0-2])\/\d{2}$/.test(cardExpiry.trim())) {
      setValidationError('Enter card expiry in MM/YY format (e.g., 12/28).');
      return;
    }
    if (!/^\d{3,4}$/.test(cardCvv.trim())) {
      setValidationError('Enter a 3-digit test CVV (e.g., 123).');
      return;
    }

    const brand = detectCardBrand(digits);
    const last4 = digits.slice(-4);
    const matchingDeclinePreset = SANDBOX_TEST_CARDS.find(
      (c) => c.number.replace(/\D/g, '') === digits && c.outcome === 'decline'
    );

    setPendingInstrument(`${brand} •••• ${last4}`);
    setPendingShouldDecline(Boolean(matchingDeclinePreset));
    setPendingDeclineMessage(
      matchingDeclinePreset?.declineReason ||
        'Card issuer declined this test transaction.'
    );
    setOtpInput('123456');
    setStage('bank-auth');
  };

  const handleNetbankingStart = () => {
    const bank = SANDBOX_BANKS.find((b) => b.id === selectedBank) ?? SANDBOX_BANKS[0];
    setPendingInstrument(`Netbanking (${bank.name})`);
    setPendingShouldDecline(false);
    setPendingDeclineMessage('Sandbox bank session cancelled or timed out.');
    setStage('bank-auth');
  };

  const handleWalletPay = () => {
    const wallet = SANDBOX_WALLETS.find((w) => w.id === selectedWallet) ?? SANDBOX_WALLETS[0];
    finalizeSandboxPayment(`Wallet (${wallet.name})`, 'success');
  };

  const handleBankAuthApprove = (e: FormEvent) => {
    e.preventDefault();
    if (method === 'card' && otpInput.trim().length < 4) {
      setValidationError('Enter test OTP 123456 to approve.');
      return;
    }
    setValidationError(null);
    finalizeSandboxPayment(
      pendingInstrument,
      pendingShouldDecline ? 'decline' : 'success',
      pendingDeclineMessage
    );
  };

  const handleBankAuthDecline = () => {
    finalizeSandboxPayment(
      pendingInstrument,
      'decline',
      'Payment authorization rejected on Sandbox Bank ACS screen.'
    );
  };

  return createPortal(
    <div
      className="fixed inset-0 z-[75] bg-[#151B19]/75 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4 overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-labelledby="sandbox-gateway-title"
      onClick={() => {
        if (stage !== 'processing') onCancel();
      }}
    >
      <div
        className="w-full max-w-md bg-[#FAF9F6] rounded-2xl border border-[#171918]/12 shadow-2xl overflow-hidden my-auto"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Gateway Header */}
        <div className="bg-[#151B19] text-[#FAF9F6] px-5 py-4 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-xl bg-[#007A6E] text-white flex items-center justify-center font-display font-extrabold text-base shrink-0">
              S
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <h2 id="sandbox-gateway-title" className="font-display text-sm font-bold truncate">
                  Snackergy Pay
                </h2>
                <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-[#F59E0B]/20 text-[#FCD34D] text-[10px] font-mono font-semibold uppercase tracking-wide shrink-0">
                  <FlaskConical className="w-2.5 h-2.5" aria-hidden="true" />
                  Test Mode
                </span>
              </div>
              <p className="text-[11px] text-[#FAF9F6]/65 font-mono truncate">
                Order #{orderId} · +91 {customerPhone}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            <div className="text-right">
              <p className="text-[10px] uppercase tracking-wider text-[#FAF9F6]/60">Payable</p>
              <p className="font-mono text-base font-bold text-white tabular-nums">
                {formatINR(amount)}
              </p>
            </div>
            {stage !== 'processing' && (
              <button
                type="button"
                onClick={onCancel}
                aria-label="Cancel payment"
                className="p-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-white transition-colors cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </div>
        </div>

        {/* Sandbox Notice Banner */}
        <div className="px-5 py-2.5 bg-[#FFFBEB] border-b border-[#FDE68A] text-[11px] text-[#92400E] flex items-center justify-between gap-2">
          <span>
            <strong>Free Sandbox Mode</strong> — No real money is deducted. Test both success &amp;
            decline flows freely.
          </span>
        </div>

        {fallbackNotice && (
          <div className="px-5 py-2 bg-[#EEF2FF] border-b border-[#C7D2FE] text-[11px] text-[#3730A3]">
            {fallbackNotice}
          </div>
        )}

        {/* STAGE 1: METHOD SELECTION */}
        {stage === 'select' && (
          <div className="p-5 space-y-4">
            {/* Payment Rail Selector */}
            <div
              className="grid gap-1.5"
              style={{
                gridTemplateColumns: `repeat(${Math.min(availableMethods.length, 4)}, minmax(0, 1fr))`,
              }}
            >
              {availableMethods.includes('upi') && (
                <button
                  type="button"
                  onClick={() => {
                    setMethod('upi');
                    setValidationError(null);
                  }}
                  className={`py-2.5 px-2 rounded-xl border text-center transition-all cursor-pointer flex flex-col items-center gap-1 ${
                    method === 'upi'
                      ? 'border-[#007A6E] bg-[#007A6E]/8 text-[#007A6E]'
                      : 'border-[#171918]/12 bg-white text-[#5C6360] hover:text-[#171918]'
                  }`}
                >
                  <Smartphone className="w-4 h-4" aria-hidden="true" />
                  <span className="text-[11px] font-semibold">UPI</span>
                </button>
              )}

              {availableMethods.includes('card') && (
                <button
                  type="button"
                  onClick={() => {
                    setMethod('card');
                    setValidationError(null);
                  }}
                  className={`py-2.5 px-2 rounded-xl border text-center transition-all cursor-pointer flex flex-col items-center gap-1 ${
                    method === 'card'
                      ? 'border-[#007A6E] bg-[#007A6E]/8 text-[#007A6E]'
                      : 'border-[#171918]/12 bg-white text-[#5C6360] hover:text-[#171918]'
                  }`}
                >
                  <CreditCard className="w-4 h-4" aria-hidden="true" />
                  <span className="text-[11px] font-semibold">Card</span>
                </button>
              )}

              {availableMethods.includes('netbanking') && (
                <button
                  type="button"
                  onClick={() => {
                    setMethod('netbanking');
                    setValidationError(null);
                  }}
                  className={`py-2.5 px-2 rounded-xl border text-center transition-all cursor-pointer flex flex-col items-center gap-1 ${
                    method === 'netbanking'
                      ? 'border-[#007A6E] bg-[#007A6E]/8 text-[#007A6E]'
                      : 'border-[#171918]/12 bg-white text-[#5C6360] hover:text-[#171918]'
                  }`}
                >
                  <Building2 className="w-4 h-4" aria-hidden="true" />
                  <span className="text-[11px] font-semibold">Netbanking</span>
                </button>
              )}

              {availableMethods.includes('wallet') && (
                <button
                  type="button"
                  onClick={() => {
                    setMethod('wallet');
                    setValidationError(null);
                  }}
                  className={`py-2.5 px-2 rounded-xl border text-center transition-all cursor-pointer flex flex-col items-center gap-1 ${
                    method === 'wallet'
                      ? 'border-[#007A6E] bg-[#007A6E]/8 text-[#007A6E]'
                      : 'border-[#171918]/12 bg-white text-[#5C6360] hover:text-[#171918]'
                  }`}
                >
                  <Wallet className="w-4 h-4" aria-hidden="true" />
                  <span className="text-[11px] font-semibold">Wallet</span>
                </button>
              )}
            </div>

            {/* UPI RAIL */}
            {method === 'upi' && (
              <div className="space-y-4">
                {/* Instant Test QR Box */}
                <div className="p-3.5 rounded-xl bg-white border border-[#171918]/10 flex items-center gap-3.5">
                  <div className="w-16 h-16 rounded-lg bg-[#151B19] text-white flex items-center justify-center shrink-0">
                    <QrCode className="w-11 h-11 text-[#FAF9F6]" aria-hidden="true" />
                  </div>
                  <div className="flex-1 min-w-0">
                    <p className="text-xs font-semibold text-[#171918]">Instant Sandbox UPI QR</p>
                    <p className="text-[11px] text-[#5C6360] mt-0.5">
                      Pick an app and simulate instant scan &amp; pay.
                    </p>
                    <div className="mt-2 flex flex-wrap gap-1.5">
                      {SANDBOX_UPI_APPS.map((app) => (
                        <button
                          key={app}
                          type="button"
                          onClick={() => setSelectedUpiApp(app)}
                          className={`px-2 py-0.5 rounded text-[10px] font-semibold border cursor-pointer ${
                            selectedUpiApp === app
                              ? 'border-[#007A6E] bg-[#007A6E] text-white'
                              : 'border-[#171918]/12 bg-[#FAF9F6] text-[#4A504D]'
                          }`}
                        >
                          {app}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={handleQuickUpiQrPay}
                  className="w-full h-11 rounded-xl bg-[#007A6E] text-white text-sm font-semibold hover:bg-[#00635A] active:scale-[0.99] transition-all cursor-pointer"
                >
                  Simulate {selectedUpiApp} QR Payment · {formatINR(amount)}
                </button>

                <div className="relative flex items-center py-0.5">
                  <div className="flex-grow border-t border-[#171918]/10" />
                  <span className="px-2.5 text-[10px] uppercase tracking-wider text-[#5C6360]">
                    or pay via test UPI ID
                  </span>
                  <div className="flex-grow border-t border-[#171918]/10" />
                </div>

                <form onSubmit={handleUpiSubmit} className="space-y-3">
                  <div>
                    <div className="flex items-center justify-between mb-1">
                      <label htmlFor="sandbox-upi-id" className="text-xs font-medium text-[#171918]">
                        UPI ID / VPA
                      </label>
                      <div className="flex items-center gap-1.5 text-[10px]">
                        <button
                          type="button"
                          onClick={() => setUpiId('success@razorpay')}
                          className="text-[#007A6E] hover:underline font-mono cursor-pointer"
                        >
                          success@razorpay
                        </button>
                        <span className="text-[#9CA3AF]">·</span>
                        <button
                          type="button"
                          onClick={() => setUpiId('failure@razorpay')}
                          className="text-[#B91C1C] hover:underline font-mono cursor-pointer"
                        >
                          failure@razorpay
                        </button>
                      </div>
                    </div>
                    <input
                      id="sandbox-upi-id"
                      type="text"
                      value={upiId}
                      onChange={(e) => setUpiId(e.target.value)}
                      placeholder="success@razorpay"
                      className="w-full px-3.5 py-2.5 text-sm font-mono bg-white border border-[#171918]/15 rounded-lg text-[#171918] focus:outline-none focus:border-[#007A6E]"
                    />
                  </div>
                  <button
                    type="submit"
                    className="w-full h-10 rounded-lg border border-[#171918]/20 bg-white text-[#171918] text-xs font-semibold hover:bg-[#171918] hover:text-white transition-colors cursor-pointer"
                  >
                    Verify &amp; Pay via UPI ID
                  </button>
                </form>
              </div>
            )}

            {/* CARD RAIL */}
            {method === 'card' && (
              <form onSubmit={handleCardStart} className="space-y-3.5">
                <div>
                  <p className="text-[11px] font-medium text-[#5C6360] mb-1.5">
                    One-tap Test Card Presets:
                  </p>
                  <div className="grid grid-cols-2 gap-1.5">
                    {SANDBOX_TEST_CARDS.map((card) => (
                      <button
                        key={card.id}
                        type="button"
                        onClick={() => {
                          setSelectedTestCard(card);
                          setCardNumber(card.number);
                          setCardExpiry(card.expiry);
                          setCardCvv(card.cvv);
                          setValidationError(null);
                        }}
                        className={`px-2.5 py-1.5 rounded-lg border text-left transition-all cursor-pointer ${
                          selectedTestCard.id === card.id
                            ? card.outcome === 'decline'
                              ? 'border-[#B91C1C] bg-[#FEF2F2] text-[#991B1B]'
                              : 'border-[#007A6E] bg-[#007A6E]/8 text-[#00635A]'
                            : 'border-[#171918]/12 bg-white text-[#4A504D]'
                        }`}
                      >
                        <p className="text-[11px] font-semibold truncate">{card.label}</p>
                        <p className="text-[10px] font-mono opacity-80">•••• {card.last4}</p>
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <label htmlFor="sandbox-card-number" className="block text-xs text-[#5C6360] mb-1">
                    Test Card Number
                  </label>
                  <input
                    id="sandbox-card-number"
                    type="text"
                    inputMode="numeric"
                    value={cardNumber}
                    onChange={(e) => setCardNumber(formatCardNumberInput(e.target.value))}
                    placeholder="4111 1111 1111 1111"
                    className="w-full px-3.5 py-2.5 text-sm font-mono bg-white border border-[#171918]/15 rounded-lg text-[#171918] focus:outline-none focus:border-[#007A6E]"
                  />
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label htmlFor="sandbox-card-exp" className="block text-xs text-[#5C6360] mb-1">
                      Expiry (MM/YY)
                    </label>
                    <input
                      id="sandbox-card-exp"
                      type="text"
                      inputMode="numeric"
                      maxLength={5}
                      value={cardExpiry}
                      onChange={(e) => setCardExpiry(formatExpiryInput(e.target.value))}
                      placeholder="12/28"
                      className="w-full px-3.5 py-2.5 text-sm font-mono bg-white border border-[#171918]/15 rounded-lg text-[#171918] focus:outline-none focus:border-[#007A6E]"
                    />
                  </div>
                  <div>
                    <label htmlFor="sandbox-card-cvv" className="block text-xs text-[#5C6360] mb-1">
                      CVV
                    </label>
                    <input
                      id="sandbox-card-cvv"
                      type="password"
                      inputMode="numeric"
                      maxLength={4}
                      value={cardCvv}
                      onChange={(e) => setCardCvv(e.target.value.replace(/\D/g, '').slice(0, 4))}
                      placeholder="123"
                      className="w-full px-3.5 py-2.5 text-sm font-mono bg-white border border-[#171918]/15 rounded-lg text-[#171918] focus:outline-none focus:border-[#007A6E]"
                    />
                  </div>
                </div>

                <div>
                  <label htmlFor="sandbox-card-name" className="block text-xs text-[#5C6360] mb-1">
                    Cardholder Name
                  </label>
                  <input
                    id="sandbox-card-name"
                    type="text"
                    value={cardHolder}
                    onChange={(e) => setCardHolder(e.target.value)}
                    placeholder="Test Customer"
                    className="w-full px-3.5 py-2.5 text-sm bg-white border border-[#171918]/15 rounded-lg text-[#171918] focus:outline-none focus:border-[#007A6E]"
                  />
                </div>

                <button
                  type="submit"
                  className="w-full h-11 rounded-xl bg-[#007A6E] text-white text-sm font-semibold hover:bg-[#00635A] active:scale-[0.99] transition-all cursor-pointer"
                >
                  Continue to Bank OTP · {formatINR(amount)}
                </button>
              </form>
            )}

            {/* NETBANKING RAIL */}
            {method === 'netbanking' && (
              <div className="space-y-4">
                <p className="text-xs font-medium text-[#171918]">Select Sandbox Test Bank</p>
                <div className="grid grid-cols-1 gap-2">
                  {SANDBOX_BANKS.map((bank) => (
                    <button
                      key={bank.id}
                      type="button"
                      onClick={() => setSelectedBank(bank.id)}
                      className={`px-3.5 py-2.5 rounded-xl border flex items-center justify-between text-xs transition-all cursor-pointer ${
                        selectedBank === bank.id
                          ? 'border-[#007A6E] bg-[#007A6E]/8 text-[#00635A] font-semibold'
                          : 'border-[#171918]/12 bg-white text-[#171918]'
                      }`}
                    >
                      <span>{bank.name}</span>
                      <span className="font-mono text-[10px] text-[#5C6360]">{bank.id}</span>
                    </button>
                  ))}
                </div>
                <button
                  type="button"
                  onClick={handleNetbankingStart}
                  className="w-full h-11 rounded-xl bg-[#007A6E] text-white text-sm font-semibold hover:bg-[#00635A] active:scale-[0.99] transition-all cursor-pointer"
                >
                  Proceed to Bank Page · {formatINR(amount)}
                </button>
              </div>
            )}

            {/* WALLET RAIL */}
            {method === 'wallet' && (
              <div className="space-y-4">
                <p className="text-xs font-medium text-[#171918]">Select Sandbox Wallet</p>
                <div className="grid grid-cols-2 gap-2">
                  {SANDBOX_WALLETS.map((wallet) => (
                    <button
                      key={wallet.id}
                      type="button"
                      onClick={() => setSelectedWallet(wallet.id)}
                      className={`p-3 rounded-xl border text-left transition-all cursor-pointer ${
                        selectedWallet === wallet.id
                          ? 'border-[#007A6E] bg-[#007A6E]/8 text-[#00635A]'
                          : 'border-[#171918]/12 bg-white text-[#171918]'
                      }`}
                    >
                      <p className="text-xs font-semibold">{wallet.name}</p>
                      <p className="text-[10px] text-[#5C6360] mt-0.5">{wallet.hint}</p>
                    </button>
                  ))}
                </div>
                <button
                  type="button"
                  onClick={handleWalletPay}
                  className="w-full h-11 rounded-xl bg-[#007A6E] text-white text-sm font-semibold hover:bg-[#00635A] active:scale-[0.99] transition-all cursor-pointer"
                >
                  Pay via Wallet · {formatINR(amount)}
                </button>
              </div>
            )}

            {validationError && (
              <p className="text-xs text-[#991B1B] bg-[#FEF2F2] border border-[#FECACA] px-3 py-2 rounded-lg">
                {validationError}
              </p>
            )}

            <div className="pt-2 border-t border-[#171918]/10 flex items-center justify-between text-[11px] text-[#5C6360]">
              <span className="inline-flex items-center gap-1">
                <Lock className="w-3 h-3 text-[#007A6E]" aria-hidden="true" />
                <span>256-bit TLS · No card data stored</span>
              </span>
              {customerEmail && <span className="truncate max-w-[160px]">{customerEmail}</span>}
            </div>
          </div>
        )}

        {/* STAGE 2: 3D SECURE / SANDBOX BANK AUTHORIZATION */}
        {stage === 'bank-auth' && (
          <form onSubmit={handleBankAuthApprove} className="p-5 space-y-4">
            <button
              type="button"
              onClick={() => setStage('select')}
              className="inline-flex items-center gap-1 text-xs font-medium text-[#5C6360] hover:text-[#171918] cursor-pointer"
            >
              <ArrowLeft className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Change payment method</span>
            </button>

            <div className="p-4 rounded-xl bg-white border border-[#171918]/10 space-y-2 text-xs">
              <div className="flex items-center gap-2 text-[#007A6E] font-semibold">
                <ShieldCheck className="w-4 h-4" aria-hidden="true" />
                <span>Sandbox Bank 3D-Secure Verification</span>
              </div>
              <p className="text-[#4A504D]">
                Approving <strong className="font-mono">{formatINR(amount)}</strong> to{' '}
                <strong>Snackergy Clean Nutrition</strong> via{' '}
                <span className="font-medium text-[#171918]">{pendingInstrument}</span>.
              </p>
            </div>

            {method === 'card' && (
              <div>
                <label htmlFor="sandbox-otp" className="block text-xs font-medium text-[#171918] mb-1">
                  Enter Sandbox Bank OTP (use <span className="font-mono">123456</span>)
                </label>
                <input
                  id="sandbox-otp"
                  type="text"
                  inputMode="numeric"
                  maxLength={6}
                  value={otpInput}
                  onChange={(e) => setOtpInput(e.target.value.replace(/\D/g, '').slice(0, 6))}
                  className="w-full px-4 py-2.5 text-center text-lg font-mono tracking-[0.4em] bg-white border border-[#171918]/18 rounded-xl text-[#171918] focus:outline-none focus:border-[#007A6E]"
                />
              </div>
            )}

            {validationError && (
              <p className="text-xs text-[#991B1B] bg-[#FEF2F2] border border-[#FECACA] px-3 py-2 rounded-lg">
                {validationError}
              </p>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-1">
              <button
                type="submit"
                className="h-11 rounded-xl bg-[#007A6E] text-white text-xs sm:text-sm font-semibold hover:bg-[#00635A] transition-colors flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <CheckCircle2 className="w-4 h-4" aria-hidden="true" />
                <span>{pendingShouldDecline ? 'Submit (Will Decline)' : 'Approve & Pay'}</span>
              </button>
              <button
                type="button"
                onClick={handleBankAuthDecline}
                className="h-11 rounded-xl border border-[#DC2626]/35 bg-[#FEF2F2] text-[#991B1B] text-xs sm:text-sm font-semibold hover:bg-[#FEE2E2] transition-colors cursor-pointer"
              >
                Simulate Failure
              </button>
            </div>
          </form>
        )}

        {/* STAGE 3: PROCESSING */}
        {stage === 'processing' && (
          <div className="px-6 py-12 text-center space-y-3">
            <Loader2 className="w-10 h-10 text-[#007A6E] animate-spin mx-auto" aria-hidden="true" />
            <p className="font-display text-base font-bold text-[#171918]">{processingLabel}</p>
            <p className="text-xs text-[#5C6360]">
              Do not close this window while your test payment is captured.
            </p>
          </div>
        )}

        {/* STAGE 4: SIMULATED FAILURE / RETRY */}
        {stage === 'failed' && (
          <div className="p-6 text-center space-y-4">
            <div className="w-12 h-12 rounded-full bg-[#FEF2F2] text-[#DC2626] flex items-center justify-center mx-auto">
              <AlertCircle className="w-6 h-6" aria-hidden="true" />
            </div>
            <div>
              <h3 className="font-display text-lg font-bold text-[#171918]">
                Test Payment Declined
              </h3>
              <p className="mt-1.5 text-xs text-[#5C6360] leading-relaxed">
                {failureReason || 'The sandbox gateway declined this test transaction.'}
              </p>
            </div>
            <div className="grid grid-cols-2 gap-2.5 pt-2">
              <button
                type="button"
                onClick={() => {
                  setFailureReason(null);
                  setStage('select');
                }}
                className="h-10 rounded-xl bg-[#007A6E] text-white text-xs font-semibold hover:bg-[#00635A] transition-colors cursor-pointer"
              >
                Retry / Switch Method
              </button>
              <button
                type="button"
                onClick={onCancel}
                className="h-10 rounded-xl border border-[#171918]/18 bg-white text-[#171918] text-xs font-semibold hover:bg-[#EFECE5] transition-colors cursor-pointer"
              >
                Back to Checkout
              </button>
            </div>
          </div>
        )}
      </div>
    </div>,
    document.body
  );
}
