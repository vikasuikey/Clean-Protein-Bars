import { useEffect, useMemo, useState } from 'react';
import {
  Check,
  CreditCard,
  FlaskConical,
  Printer,
  ShieldCheck,
  Sparkles,
} from 'lucide-react';
import { formatINR } from '../data/products';
import { getRazorpayKeyStatus } from '../lib/paymentGateway';
import type { OrderRecord, PaymentGatewayConfig } from '../types/cart';

interface AdminPaymentsTabProps {
  config: PaymentGatewayConfig;
  orders: OrderRecord[];
  isVerifiedAdmin: boolean;
  onSaveConfig: (config: PaymentGatewayConfig) => Promise<void>;
  onOpenInvoice: (order: OrderRecord) => void;
}

export function AdminPaymentsTab({
  config,
  orders,
  isVerifiedAdmin,
  onSaveConfig,
  onOpenInvoice,
}: AdminPaymentsTabProps) {
  const [draft, setDraft] = useState<PaymentGatewayConfig>(config);
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const razorpayStatus = getRazorpayKeyStatus();

  useEffect(() => {
    setDraft(config);
  }, [config]);

  const paymentStats = useMemo(() => {
    let onlineTotal = 0;
    let onlineCount = 0;
    let codTotal = 0;
    let codCount = 0;
    for (const order of orders) {
      if (order.paymentMethod === 'cod') {
        codTotal += order.total;
        codCount += 1;
      } else {
        onlineTotal += order.total;
        onlineCount += 1;
      }
    }
    return { onlineTotal, onlineCount, codTotal, codCount };
  }, [orders]);

  const handleToggle = (key: keyof Omit<PaymentGatewayConfig, 'provider'>) => {
    setFeedback(null);
    setErrorMsg(null);
    setDraft((prev) => {
      const next = { ...prev, [key]: !prev[key] };
      // Prevent disabling both online and COD at the same time
      if (!next.onlineEnabled && !next.codEnabled) {
        setErrorMsg('Keep at least one checkout option enabled (Online Payments or COD).');
        return prev;
      }
      return next;
    });
  };

  const handleSave = async () => {
    setFeedback(null);
    setErrorMsg(null);
    if (!isVerifiedAdmin) {
      setErrorMsg('Connect your store owner Gmail above to save payment gateway settings to cloud.');
      return;
    }
    setSaving(true);
    try {
      await onSaveConfig(draft);
      setFeedback('Payment gateway settings saved to live storefront.');
    } catch {
      setErrorMsg('Could not save payment settings right now. Please try again.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-5">
      {/* Gateway Configuration Panel */}
      <div className="p-4 sm:p-5 rounded-xl bg-white border border-[#171918]/10 space-y-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h3 className="font-display text-base font-bold text-[#171918]">
              Payment Gateway &amp; Sandbox Mode
            </h3>
            <p className="text-xs text-[#5C6360] mt-0.5">
              Choose how online checkout runs and toggle payment options across your storefront.
            </p>
          </div>
          <button
            type="button"
            onClick={() => {
              void handleSave();
            }}
            disabled={saving}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#007A6E] text-white text-xs font-semibold hover:bg-[#00635A] transition-colors cursor-pointer disabled:opacity-60"
          >
            <Check className="w-3.5 h-3.5" aria-hidden="true" />
            <span>{saving ? 'Saving...' : 'Save Payment Settings'}</span>
          </button>
        </div>

        {/* Provider Cards */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          <button
            type="button"
            onClick={() => {
              setDraft((prev) => ({ ...prev, provider: 'sandbox' }));
              setFeedback(null);
              setErrorMsg(null);
            }}
            className={`p-4 rounded-xl border text-left transition-all cursor-pointer space-y-2 ${
              draft.provider === 'sandbox'
                ? 'border-[#007A6E] bg-[#007A6E]/[0.05]'
                : 'border-[#171918]/12 bg-[#FAF9F6]'
            }`}
          >
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <FlaskConical className="w-4 h-4 text-[#007A6E]" aria-hidden="true" />
                <span className="text-sm font-bold text-[#171918]">Built-in Free Sandbox</span>
              </div>
              <span className="text-[10px] font-mono font-semibold px-2 py-0.5 rounded bg-[#007A6E]/10 text-[#00635A]">
                READY · ₹0
              </span>
            </div>
            <p className="text-xs text-[#5C6360] leading-relaxed">
              Works instantly on AI Studio &amp; GitHub Pages with zero API keys. Includes UPI QR
              &amp; VPA, Visa/RuPay/Mastercard test cards, 3DS OTP approval, Netbanking, Wallets,
              and decline simulation.
            </p>
          </button>

          <button
            type="button"
            onClick={() => {
              setDraft((prev) => ({ ...prev, provider: 'razorpay' }));
              setFeedback(null);
              setErrorMsg(null);
            }}
            className={`p-4 rounded-xl border text-left transition-all cursor-pointer space-y-2 ${
              draft.provider === 'razorpay'
                ? 'border-[#007A6E] bg-[#007A6E]/[0.05]'
                : 'border-[#171918]/12 bg-[#FAF9F6]'
            }`}
          >
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <CreditCard className="w-4 h-4 text-[#007A6E]" aria-hidden="true" />
                <span className="text-sm font-bold text-[#171918]">Razorpay Checkout SDK</span>
              </div>
              <span
                className={`text-[10px] font-mono font-semibold px-2 py-0.5 rounded ${
                  razorpayStatus.configured
                    ? 'bg-[#ECFDF5] text-[#047857]'
                    : 'bg-[#FFFBEB] text-[#92400E]'
                }`}
              >
                {razorpayStatus.configured
                  ? razorpayStatus.mode === 'live'
                    ? 'LIVE KEY ACTIVE'
                    : 'TEST KEY ACTIVE'
                  : 'ENV KEY OPTIONAL'}
              </span>
            </div>
            <p className="text-xs text-[#5C6360] leading-relaxed">
              {razorpayStatus.configured
                ? `Detected publishable Razorpay ${razorpayStatus.mode} key from environment. Shoppers will open the official Razorpay Checkout sheet.`
                : 'Set VITE_RAZORPAY_KEY_ID (rzp_test_...) in Secrets or GitHub Actions variables to open Razorpay Test Checkout. Falls back to Built-in Sandbox automatically until set.'}
            </p>
          </button>
        </div>

        {/* Payment Method Toggles */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 pt-1">
          <div className="p-3.5 rounded-xl bg-[#FAF9F6] border border-[#171918]/8 space-y-2.5">
            <p className="text-xs font-semibold text-[#171918]">Checkout Payment Channels</p>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => handleToggle('onlineEnabled')}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold border transition-colors cursor-pointer ${
                  draft.onlineEnabled
                    ? 'border-[#007A6E] bg-[#007A6E] text-white'
                    : 'border-[#171918]/15 bg-white text-[#5C6360]'
                }`}
              >
                Online Gateway: {draft.onlineEnabled ? 'ON' : 'OFF'}
              </button>
              <button
                type="button"
                onClick={() => handleToggle('codEnabled')}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold border transition-colors cursor-pointer ${
                  draft.codEnabled
                    ? 'border-[#007A6E] bg-[#007A6E] text-white'
                    : 'border-[#171918]/15 bg-white text-[#5C6360]'
                }`}
              >
                Cash on Delivery (COD): {draft.codEnabled ? 'ON' : 'OFF'}
              </button>
            </div>
          </div>

          <div className="p-3.5 rounded-xl bg-[#FAF9F6] border border-[#171918]/8 space-y-2.5">
            <p className="text-xs font-semibold text-[#171918]">Enabled Online Payment Rails</p>
            <div className="flex flex-wrap gap-2">
              {(
                [
                  { key: 'upiEnabled', label: 'UPI' },
                  { key: 'cardEnabled', label: 'Cards' },
                  { key: 'netbankingEnabled', label: 'Netbanking' },
                  { key: 'walletEnabled', label: 'Wallets' },
                ] as const
              ).map((rail) => (
                <button
                  key={rail.key}
                  type="button"
                  onClick={() => handleToggle(rail.key)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold border transition-colors cursor-pointer ${
                    draft[rail.key]
                      ? 'border-[#007A6E] bg-[#007A6E]/10 text-[#00635A]'
                      : 'border-[#171918]/15 bg-white text-[#787F7C]'
                  }`}
                >
                  {rail.label}: {draft[rail.key] ? 'ON' : 'OFF'}
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Sandbox Test Cheatsheet */}
        <div className="p-3.5 rounded-xl bg-[#FFFBEB] border border-[#FDE68A] text-xs text-[#78350F] flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-start gap-2">
            <Sparkles className="w-4 h-4 text-[#D97706] shrink-0 mt-0.5" aria-hidden="true" />
            <div className="space-y-0.5">
              <p className="font-semibold">Quick Sandbox Test Credentials</p>
              <p className="text-[11px] font-mono">
                UPI: success@razorpay (Pass) · failure@razorpay (Decline) · Visa: 4111 •••• •••• 1111 ·
                OTP: 123456
              </p>
            </div>
          </div>
          <span className="inline-flex items-center gap-1 text-[11px] font-medium text-[#92400E]">
            <ShieldCheck className="w-3.5 h-3.5" aria-hidden="true" />
            <span>No card data stored</span>
          </span>
        </div>

        {feedback && (
          <p className="text-xs font-medium text-[#007A6E] bg-[#ECFDF5] border border-[#A7F3D0] px-3.5 py-2 rounded-lg">
            {feedback}
          </p>
        )}
        {errorMsg && (
          <p className="text-xs font-medium text-[#991B1B] bg-[#FEF2F2] border border-[#FECACA] px-3.5 py-2 rounded-lg">
            {errorMsg}
          </p>
        )}
      </div>

      {/* Payment Ledger Summary */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <div className="p-3.5 rounded-xl bg-white border border-[#171918]/10">
          <p className="text-[11px] text-[#5C6360]">Online Gateway Captured</p>
          <p className="mt-1 font-mono text-lg font-bold text-[#007A6E] tabular-nums">
            {formatINR(paymentStats.onlineTotal)}
            <span className="ml-2 text-[11px] font-sans font-normal text-[#5C6360]">
              ({paymentStats.onlineCount} txns)
            </span>
          </p>
        </div>
        <div className="p-3.5 rounded-xl bg-white border border-[#171918]/10">
          <p className="text-[11px] text-[#5C6360]">Cash on Delivery Pending</p>
          <p className="mt-1 font-mono text-lg font-bold text-[#171918] tabular-nums">
            {formatINR(paymentStats.codTotal)}
            <span className="ml-2 text-[11px] font-sans font-normal text-[#5C6360]">
              ({paymentStats.codCount} orders)
            </span>
          </p>
        </div>
        <div className="p-3.5 rounded-xl bg-white border border-[#171918]/10">
          <p className="text-[11px] text-[#5C6360]">Active Gateway Mode</p>
          <p className="mt-1 text-sm font-bold text-[#171918]">
            {draft.provider === 'razorpay' && razorpayStatus.configured
              ? `Razorpay (${razorpayStatus.mode === 'live' ? 'Live' : 'Test Mode'})`
              : 'Free Sandbox (Test Mode)'}
          </p>
        </div>
      </div>

      {/* Transactions Table */}
      <div className="overflow-x-auto bg-white rounded-xl border border-[#171918]/10">
        <table className="w-full text-left border-collapse text-xs">
          <thead>
            <tr className="border-b border-[#171918]/10 bg-[#FAF9F6] text-[11px] uppercase tracking-[0.06em] text-[#5C6360]">
              <th className="py-3 px-4 font-semibold">Order / Txn ID</th>
              <th className="py-3 px-4 font-semibold">Customer</th>
              <th className="py-3 px-4 font-semibold">Gateway &amp; Instrument</th>
              <th className="py-3 px-4 font-semibold">Status</th>
              <th className="py-3 px-4 font-semibold text-right">Amount</th>
              <th className="py-3 px-4 font-semibold text-right">Invoice</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#171918]/8">
            {orders.length === 0 ? (
              <tr>
                <td colSpan={6} className="py-10 text-center text-[#5C6360]">
                  No payment transactions recorded yet. Place a test order to see it appear here.
                </td>
              </tr>
            ) : (
              orders.map((order) => (
                <tr key={order.orderId} className="hover:bg-[#FAF9F6]/70">
                  <td className="py-3 px-4 align-top">
                    <p className="font-mono font-bold text-[#007A6E]">#{order.orderId}</p>
                    <p className="font-mono text-[11px] text-[#5C6360] mt-0.5">
                      {order.paymentTransactionId || 'Legacy order'}
                    </p>
                  </td>
                  <td className="py-3 px-4 align-top">
                    <p className="font-semibold text-[#171918]">{order.shipping.fullName}</p>
                    <p className="font-mono text-[11px] text-[#5C6360]">+91 {order.shipping.phone}</p>
                  </td>
                  <td className="py-3 px-4 align-top">
                    <p className="font-medium text-[#171918]">
                      {order.paymentInstrument ||
                        (order.paymentMethod === 'cod' ? 'Cash on Delivery' : 'UPI / Card')}
                    </p>
                    <p className="text-[10px] font-mono uppercase text-[#5C6360] mt-0.5">
                      {(order.paymentGateway || (order.paymentMethod === 'cod' ? 'cod' : 'sandbox'))}{' '}
                      · {order.paymentMode || 'test'}
                    </p>
                  </td>
                  <td className="py-3 px-4 align-top">
                    <span
                      className={`inline-block px-2 py-0.5 rounded text-[10px] font-semibold ${
                        order.paymentMethod === 'cod'
                          ? 'bg-[#EFECE5] text-[#4A504D]'
                          : 'bg-[#ECFDF5] text-[#047857]'
                      }`}
                    >
                      {order.paymentMethod === 'cod' ? 'COD Pending' : 'Captured'}
                    </span>
                  </td>
                  <td className="py-3 px-4 align-top text-right font-mono font-bold text-[#171918] tabular-nums">
                    {formatINR(order.total)}
                  </td>
                  <td className="py-3 px-4 align-top text-right">
                    <button
                      type="button"
                      onClick={() => onOpenInvoice(order)}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded border border-[#007A6E] text-[#007A6E] text-[11px] font-semibold hover:bg-[#007A6E]/8 cursor-pointer"
                    >
                      <Printer className="w-3 h-3" aria-hidden="true" />
                      <span>Print</span>
                    </button>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
