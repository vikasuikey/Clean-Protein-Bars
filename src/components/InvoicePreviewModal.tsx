import { useEffect } from 'react';
import { createPortal } from 'react-dom';
import { CheckCircle2, Printer, X } from 'lucide-react';
import { formatINR } from '../data/products';
import type { OrderRecord } from '../types/cart';

interface InvoicePreviewModalProps {
  order: OrderRecord | null;
  customerEmail?: string | null;
  onClose: () => void;
}

function formatInvoiceDate(iso: string): string {
  try {
    return new Intl.DateTimeFormat('en-IN', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
      hour12: true,
    }).format(new Date(iso));
  } catch {
    return iso;
  }
}

export function InvoicePreviewModal({
  order,
  customerEmail,
  onClose,
}: InvoicePreviewModalProps) {
  useEffect(() => {
    if (!order) return;
    document.body.classList.add('invoice-preview-open');
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      document.body.classList.remove('invoice-preview-open');
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [order, onClose]);

  if (!order) return null;

  const invoiceNumber = `INV-${order.orderId.replace(/^SNK-/, '')}`;
  const totalQuantity = order.items.reduce((sum, item) => sum + item.quantity, 0);

  // Prices are MRP inclusive of 18% GST (CGST 9% + SGST 9%)
  const taxableValue = Math.round((order.total / 1.18) * 100) / 100;
  const gstTotal = Math.round((order.total - taxableValue) * 100) / 100;
  const halfGst = Math.round((gstTotal / 2) * 100) / 100;

  const handlePrint = () => {
    window.print();
  };

  return createPortal(
    <div
      className="invoice-print-overlay fixed inset-0 z-[70] bg-[#151B19]/75 backdrop-blur-xs flex flex-col items-center overflow-y-auto p-3 sm:p-6"
      role="dialog"
      aria-modal="true"
      aria-labelledby="invoice-preview-title"
      onClick={onClose}
    >
      {/* Top Preview Action Bar (Hidden when printing) */}
      <div
        className="invoice-no-print w-full max-w-3xl mb-3 px-4 py-3 rounded-xl bg-[#151B19] text-[#FAF9F6] border border-white/10 shadow-xl flex flex-wrap items-center justify-between gap-3 sticky top-0 z-10"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center gap-2.5 min-w-0">
          <CheckCircle2 className="w-4 h-4 text-[#7FE0D4] shrink-0" aria-hidden="true" />
          <div className="min-w-0">
            <h2 id="invoice-preview-title" className="text-sm font-semibold truncate">
              Invoice Print Preview · #{order.orderId}
            </h2>
            <p className="text-[11px] text-[#FAF9F6]/65 truncate">
              {order.status}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={handlePrint}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#007A6E] hover:bg-[#00635A] text-white text-xs font-semibold transition-colors cursor-pointer"
          >
            <Printer className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Print / Save PDF</span>
          </button>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close invoice preview"
            className="inline-flex items-center gap-1 px-3 py-2 rounded-lg bg-white/10 hover:bg-white/15 text-[#FAF9F6] text-xs font-medium transition-colors cursor-pointer"
          >
            <X className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Close</span>
          </button>
        </div>
      </div>

      {/* Printable A4 Invoice Paper */}
      <article
        className="invoice-paper w-full max-w-3xl bg-white text-[#171918] rounded-2xl border border-[#171918]/12 shadow-2xl p-6 sm:p-10 space-y-6"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Seller & Invoice Header */}
        <header className="pb-6 border-b border-[#171918]/12 flex flex-col sm:flex-row sm:items-start sm:justify-between gap-4">
          <div>
            <p className="font-display text-2xl font-extrabold tracking-tight text-[#007A6E]">
              SNACKERGY
            </p>
            <p className="text-xs font-medium text-[#171918] mt-1">
              Snackergy Clean Nutrition Foods Pvt. Ltd.
            </p>
            <p className="text-xs text-[#5C6360] mt-0.5 leading-relaxed">
              100 Feet Road, Indiranagar, Bengaluru, Karnataka — 560038
              <br />
              Support: hello@snackergy.in · FSSAI Lic. 11224334001982
            </p>
          </div>

          <div className="sm:text-right space-y-1">
            <p className="text-xs font-semibold uppercase tracking-[0.14em] text-[#5C6360]">
              Tax Invoice
            </p>
            <p className="font-mono text-sm font-bold text-[#171918]">
              {invoiceNumber}
            </p>
            <p className="font-mono text-xs text-[#007A6E] font-medium">
              Order #{order.orderId}
            </p>
            <p className="text-xs text-[#5C6360] tabular-nums">
              {formatInvoiceDate(order.createdAt)}
            </p>
          </div>
        </header>

        {/* Customer & Order Meta */}
        <section className="grid grid-cols-1 sm:grid-cols-2 gap-5 text-xs">
          <div className="p-4 rounded-xl bg-[#FAF9F6] border border-[#171918]/8 space-y-1">
            <p className="text-[11px] font-semibold uppercase tracking-[0.08em] text-[#5C6360]">
              Billed &amp; Shipped To
            </p>
            <p className="text-sm font-semibold text-[#171918] pt-0.5">
              {order.shipping.fullName}
            </p>
            <p className="text-[#4A504D] leading-relaxed">
              {order.shipping.address}
              <br />
              {order.shipping.city} — <span className="font-mono">{order.shipping.pinCode}</span>
            </p>
            <p className="font-mono text-[#171918] pt-1">
              Phone: +91 {order.shipping.phone}
            </p>
            {customerEmail && (
              <p className="text-[#5C6360] break-all">Email: {customerEmail}</p>
            )}
          </div>

          <div className="p-4 rounded-xl bg-[#FAF9F6] border border-[#171918]/8 space-y-2">
            <p className="text-[11px] font-semibold uppercase tracking-[0.08em] text-[#5C6360]">
              Order Summary
            </p>
            <div className="flex justify-between gap-2 pt-0.5">
              <span className="text-[#5C6360]">Status</span>
              <span className="font-semibold text-[#007A6E] text-right">{order.status}</span>
            </div>
            <div className="flex justify-between gap-2">
              <span className="text-[#5C6360]">Payment Method</span>
              <span className="font-medium text-[#171918] text-right">
                {order.paymentInstrument ||
                  (order.paymentMethod === 'cod'
                    ? 'Cash on Delivery (COD)'
                    : 'UPI / Card (Prepaid)')}
              </span>
            </div>
            <div className="flex justify-between gap-2">
              <span className="text-[#5C6360]">Payment Status</span>
              <span className="font-medium text-[#171918] text-right">
                {order.paymentMethod === 'cod'
                  ? 'Payable on Delivery'
                  : order.paymentMode === 'test'
                    ? 'Paid (Sandbox Test Mode)'
                    : 'Paid in Full'}
              </span>
            </div>
            {order.paymentTransactionId && (
              <div className="flex justify-between gap-2">
                <span className="text-[#5C6360]">Transaction ID</span>
                <span className="font-mono text-[11px] font-medium text-[#007A6E] text-right break-all">
                  {order.paymentTransactionId}
                </span>
              </div>
            )}
            <div className="flex justify-between gap-2">
              <span className="text-[#5C6360]">Total Units</span>
              <span className="font-mono font-medium text-[#171918] tabular-nums">
                {totalQuantity} {totalQuantity === 1 ? 'pack' : 'packs'}
              </span>
            </div>
            {order.shipments && order.shipments.length > 0 && (
              <div className="flex justify-between gap-2">
                <span className="text-[#5C6360]">Shipments</span>
                <span className="font-medium text-[#007A6E] text-right">
                  {order.shipments.length}{' '}
                  {order.shipments.length === 1 ? 'Shipment' : 'Split Shipments'}
                </span>
              </div>
            )}
          </div>
        </section>

        {/* Fulfillment Shipments Schedule */}
        {order.shipments && order.shipments.length > 0 && (
          <section className="p-4 rounded-xl bg-[#FAF9F6] border border-[#171918]/10 space-y-2 text-xs">
            <p className="text-[11px] font-semibold uppercase tracking-[0.08em] text-[#5C6360]">
              {order.shipments.length > 1
                ? `Split Shipments (${order.shipments.length})`
                : 'Delivery Schedule'}
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {order.shipments.map((sh, idx) => (
                <div
                  key={sh.shipmentId}
                  className="p-3 rounded-lg bg-white border border-[#171918]/10 space-y-1"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-semibold text-[#171918]">
                      Shipment {idx + 1} ·{' '}
                      <span className="font-mono text-[#007A6E]">#{sh.shipmentId}</span>
                    </span>
                    <span className="font-mono text-[11px] font-semibold text-[#007A6E]">
                      {sh.etaLabel}
                    </span>
                  </div>
                  <p className="text-[11px] text-[#4A504D]">
                    {sh.expectedDateLabel} · <strong>{sh.status}</strong>
                  </p>
                  <p className="text-[10px] text-[#5C6360]">{sh.itemsSummary.join(', ')}</p>
                </div>
              ))}
            </div>
          </section>
        )}

        {/* Line Items Table */}
        <section className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="border-y border-[#171918]/15 text-[11px] uppercase tracking-[0.06em] text-[#5C6360] bg-[#FAF9F6]">
                <th className="py-2.5 pl-3 pr-2 font-semibold w-8">#</th>
                <th className="py-2.5 px-2 font-semibold">Item Description</th>
                <th className="py-2.5 px-2 font-semibold">Pack</th>
                <th className="py-2.5 px-2 font-semibold text-right">Qty</th>
                <th className="py-2.5 px-2 font-semibold text-right">Rate</th>
                <th className="py-2.5 pl-2 pr-3 font-semibold text-right">Amount</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#171918]/10">
              {order.items.map((item, idx) => (
                <tr key={item.lineId}>
                  <td className="py-3 pl-3 pr-2 font-mono text-[#5C6360] align-top">
                    {idx + 1}
                  </td>
                  <td className="py-3 px-2 align-top">
                    <p className="font-semibold text-[#171918]">{item.name}</p>
                    {item.customMixSummary && (
                      <p className="text-[11px] text-[#007A6E] mt-0.5 leading-snug">
                        Mix: {item.customMixSummary}
                      </p>
                    )}
                    <p className="text-[10px] text-[#5C6360] mt-0.5">
                      HSN: 21069099 · 18% GST incl.
                      {(() => {
                        const matchedSh = order.shipments?.find((sh) =>
                          sh.itemLineIds.includes(item.lineId)
                        );
                        return matchedSh
                          ? ` · Est. delivery: ${matchedSh.etaLabel} (${matchedSh.expectedDateLabel})`
                          : '';
                      })()}
                    </p>
                  </td>
                  <td className="py-3 px-2 text-[#4A504D] align-top whitespace-nowrap">
                    {item.packLabel}
                  </td>
                  <td className="py-3 px-2 font-mono tabular-nums text-right text-[#171918] align-top">
                    {item.quantity}
                  </td>
                  <td className="py-3 px-2 font-mono tabular-nums text-right text-[#4A504D] align-top whitespace-nowrap">
                    {formatINR(item.unitPrice)}
                  </td>
                  <td className="py-3 pl-2 pr-3 font-mono tabular-nums text-right font-semibold text-[#171918] align-top whitespace-nowrap">
                    {formatINR(item.unitPrice * item.quantity)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>

        {/* Tax & Grand Total Summary */}
        <section className="flex flex-col sm:flex-row sm:justify-between gap-6 pt-2">
          <div className="text-[11px] text-[#5C6360] space-y-1 sm:max-w-xs">
            <p className="font-semibold text-[#171918]">GST Breakdown (Included in Total)</p>
            <p className="font-mono tabular-nums">
              Taxable Value: ₹{taxableValue.toFixed(2)}
            </p>
            <p className="font-mono tabular-nums">
              CGST (9%): ₹{halfGst.toFixed(2)} · SGST (9%): ₹{halfGst.toFixed(2)}
            </p>
            <p className="pt-1 leading-relaxed">
              Freshly packed at our Bengaluru kitchen. Estimated pan-India delivery in 2–4 business days.
            </p>
          </div>

          <div className="w-full sm:w-64 space-y-2 text-xs">
            <div className="flex justify-between text-[#4A504D]">
              <span>Subtotal</span>
              <span className="font-mono tabular-nums text-[#171918]">
                {formatINR(order.subtotal)}
              </span>
            </div>
            {order.discount > 0 && (
              <div className="flex justify-between text-[#007A6E]">
                <span>Discount {order.promoCode ? `(${order.promoCode})` : ''}</span>
                <span className="font-mono tabular-nums">−{formatINR(order.discount)}</span>
              </div>
            )}
            <div className="flex justify-between text-[#4A504D]">
              <span>Shipping</span>
              <span className="font-mono tabular-nums text-[#171918]">
                {order.shippingFee === 0 ? 'Free' : formatINR(order.shippingFee)}
              </span>
            </div>
            <div className="flex justify-between pt-2.5 border-t border-[#171918]/15 text-base font-bold text-[#171918]">
              <span>{order.paymentMethod === 'cod' ? 'Total Due (COD)' : 'Grand Total'}</span>
              <span className="font-mono tabular-nums">{formatINR(order.total)}</span>
            </div>
          </div>
        </section>

        {/* Footer */}
        <footer className="pt-5 border-t border-[#171918]/10 text-center text-[11px] text-[#5C6360] space-y-1">
          <p>
            This is a computer-generated invoice and does not require a physical signature.
          </p>
          <p className="font-medium text-[#171918]">
            Thank you for choosing Snackergy Clean Protein Bars.
          </p>
        </footer>
      </article>
    </div>,
    document.body
  );
}
