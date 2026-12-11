import type {
  PaymentGatewayConfig,
  PaymentMode,
  PaymentVerificationResult,
} from '../types/cart';

const RAZORPAY_CHECKOUT_SCRIPT_URL = 'https://checkout.razorpay.com/v1/checkout.js';

export interface RazorpayKeyStatus {
  configured: boolean;
  mode: PaymentMode | null;
}

export interface SandboxTestCard {
  id: string;
  brand: 'Visa' | 'Mastercard' | 'RuPay';
  label: string;
  number: string;
  last4: string;
  expiry: string;
  cvv: string;
  outcome: 'success' | 'decline';
  declineReason?: string;
}

export const SANDBOX_TEST_CARDS: SandboxTestCard[] = [
  {
    id: 'visa-success',
    brand: 'Visa',
    label: 'Visa Test (Success)',
    number: '4111 1111 1111 1111',
    last4: '1111',
    expiry: '12/28',
    cvv: '123',
    outcome: 'success',
  },
  {
    id: 'rupay-success',
    brand: 'RuPay',
    label: 'RuPay Test (Success)',
    number: '6070 9311 1111 0001',
    last4: '0001',
    expiry: '08/29',
    cvv: '456',
    outcome: 'success',
  },
  {
    id: 'mc-success',
    brand: 'Mastercard',
    label: 'Mastercard Test (Success)',
    number: '5555 5555 5555 4444',
    last4: '4444',
    expiry: '11/28',
    cvv: '789',
    outcome: 'success',
  },
  {
    id: 'visa-decline',
    brand: 'Visa',
    label: 'Test Declined Card',
    number: '4000 0000 0000 0002',
    last4: '0002',
    expiry: '10/28',
    cvv: '999',
    outcome: 'decline',
    declineReason: 'Bank declined transaction — insufficient test balance (code: TEST_DECLINE).',
  },
];

export const SANDBOX_BANKS = [
  { id: 'HDFC', name: 'HDFC Bank', short: 'HDFC' },
  { id: 'ICIC', name: 'ICICI Bank', short: 'ICICI' },
  { id: 'SBIN', name: 'State Bank of India', short: 'SBI' },
  { id: 'UTIB', name: 'Axis Bank', short: 'Axis' },
  { id: 'KKBK', name: 'Kotak Mahindra Bank', short: 'Kotak' },
] as const;

export const SANDBOX_WALLETS = [
  { id: 'amazonpay', name: 'Amazon Pay', hint: 'Instant Sandbox Wallet' },
  { id: 'phonepe', name: 'PhonePe Wallet', hint: 'Instant Sandbox Wallet' },
  { id: 'mobikwik', name: 'Mobikwik', hint: 'Instant Sandbox Wallet' },
  { id: 'freecharge', name: 'Freecharge', hint: 'Instant Sandbox Wallet' },
] as const;

export const SANDBOX_UPI_APPS = ['GPay', 'PhonePe', 'Paytm', 'BHIM'] as const;

function getRawRazorpayKeyId(): string {
  const raw = import.meta.env.VITE_RAZORPAY_KEY_ID;
  if (typeof raw !== 'string') return '';
  const trimmed = raw.trim();
  if (/^rzp_(test|live)_[a-zA-Z0-9]{8,40}$/.test(trimmed)) {
    return trimmed;
  }
  return '';
}

export function getRazorpayKeyStatus(): RazorpayKeyStatus {
  const key = getRawRazorpayKeyId();
  if (!key) {
    return { configured: false, mode: null };
  }
  return {
    configured: true,
    mode: key.startsWith('rzp_live_') ? 'live' : 'test',
  };
}

export function generateSandboxTransactionId(prefix: 'pay_test' | 'cod_ref' = 'pay_test'): string {
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789';
  let suffix = '';
  if (typeof crypto !== 'undefined' && typeof crypto.getRandomValues === 'function') {
    const bytes = new Uint8Array(14);
    crypto.getRandomValues(bytes);
    for (const byte of bytes) {
      suffix += alphabet[byte % alphabet.length];
    }
  } else {
    for (let i = 0; i < 14; i++) {
      suffix += alphabet[Math.floor(Math.random() * alphabet.length)];
    }
  }
  return `${prefix}_${suffix}`;
}

interface RazorpayHandlerResponse {
  razorpay_payment_id: string;
}

interface RazorpayFailureResponse {
  error?: {
    description?: string;
    reason?: string;
  };
}

interface RazorpayOptions {
  key: string;
  amount: number;
  currency: 'INR';
  name: string;
  description: string;
  prefill?: {
    name?: string;
    email?: string;
    contact?: string;
  };
  notes?: Record<string, string>;
  theme?: {
    color?: string;
  };
  method?: {
    upi?: boolean;
    card?: boolean;
    netbanking?: boolean;
    wallet?: boolean;
  };
  handler: (response: RazorpayHandlerResponse) => void;
  modal?: {
    ondismiss?: () => void;
  };
}

interface RazorpayInstance {
  open: () => void;
  on: (event: 'payment.failed', cb: (response: RazorpayFailureResponse) => void) => void;
}

declare global {
  interface Window {
    Razorpay?: new (options: RazorpayOptions) => RazorpayInstance;
  }
}

let razorpayScriptPromise: Promise<void> | null = null;

function loadRazorpayCheckoutScript(): Promise<void> {
  if (typeof window === 'undefined') {
    return Promise.reject(new Error('Browser window is unavailable.'));
  }
  if (window.Razorpay) {
    return Promise.resolve();
  }
  if (razorpayScriptPromise) {
    return razorpayScriptPromise;
  }

  razorpayScriptPromise = new Promise<void>((resolve, reject) => {
    const existing = document.querySelector<HTMLScriptElement>(
      `script[src="${RAZORPAY_CHECKOUT_SCRIPT_URL}"]`
    );
    if (existing) {
      existing.addEventListener('load', () => resolve(), { once: true });
      existing.addEventListener(
        'error',
        () => {
          razorpayScriptPromise = null;
          reject(new Error('Could not load Razorpay checkout script.'));
        },
        { once: true }
      );
      return;
    }

    const script = document.createElement('script');
    script.src = RAZORPAY_CHECKOUT_SCRIPT_URL;
    script.async = true;
    script.onload = () => resolve();
    script.onerror = () => {
      razorpayScriptPromise = null;
      reject(new Error('Could not load Razorpay checkout script.'));
    };
    document.head.appendChild(script);
  });

  return razorpayScriptPromise;
}

export interface RazorpayCheckoutParams {
  orderId: string;
  amountInr: number;
  customerName: string;
  customerPhone: string;
  customerEmail?: string | null;
  config: PaymentGatewayConfig;
}

export async function launchRazorpayCheckout(
  params: RazorpayCheckoutParams
): Promise<PaymentVerificationResult> {
  const key = getRawRazorpayKeyId();
  const keyStatus = getRazorpayKeyStatus();
  if (!key || !keyStatus.configured || !keyStatus.mode) {
    throw new Error('RAZORPAY_NOT_CONFIGURED');
  }

  await loadRazorpayCheckoutScript();
  if (!window.Razorpay) {
    throw new Error('Razorpay SDK failed to initialize.');
  }

  const amountPaise = Math.max(100, Math.round(params.amountInr * 100));

  return new Promise<PaymentVerificationResult>((resolve, reject) => {
    let settled = false;
    const RazorpayCtor = window.Razorpay!;

    const rzp = new RazorpayCtor({
      key,
      amount: amountPaise,
      currency: 'INR',
      name: 'Snackergy Clean Nutrition',
      description: `Order #${params.orderId}`,
      prefill: {
        name: params.customerName,
        contact: params.customerPhone.replace(/\D/g, '').slice(-10),
        ...(params.customerEmail ? { email: params.customerEmail } : {}),
      },
      notes: {
        orderId: params.orderId,
        store: 'Snackergy India',
      },
      theme: {
        color: '#007A6E',
      },
      method: {
        upi: params.config.upiEnabled,
        card: params.config.cardEnabled,
        netbanking: params.config.netbankingEnabled,
        wallet: params.config.walletEnabled,
      },
      handler: (response) => {
        if (settled) return;
        settled = true;
        resolve({
          paymentStatus: 'paid',
          paymentGateway: 'razorpay',
          paymentMode: keyStatus.mode!,
          paymentTransactionId: response.razorpay_payment_id,
          paymentInstrument:
            keyStatus.mode === 'test' ? 'Razorpay Test Checkout' : 'Razorpay Checkout',
        });
      },
      modal: {
        ondismiss: () => {
          if (settled) return;
          settled = true;
          reject(new Error('PAYMENT_CANCELLED'));
        },
      },
    });

    rzp.on('payment.failed', (failure) => {
      if (settled) return;
      settled = true;
      reject(
        new Error(
          failure.error?.description ||
            failure.error?.reason ||
            'Razorpay payment failed. Please retry.'
        )
      );
    });

    rzp.open();
  });
}
