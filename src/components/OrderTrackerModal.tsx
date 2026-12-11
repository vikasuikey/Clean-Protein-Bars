import { useEffect, useState, type FormEvent } from 'react';
import { Check, Package, Printer, X } from 'lucide-react';
import { formatINR } from '../data/products';
import type { OrderRecord } from '../types/cart';

interface OrderTrackerModalProps {
  isOpen: boolean;
  orders: OrderRecord[];
  onClose: () => void;
  onOpenInvoice: (order: OrderRecord) => void;
}

export function OrderTrackerModal({
  isOpen,
  orders,
  onClose,
  onOpenInvoice,
}: OrderTrackerModalProps) {
  const [lookupId, setLookupId] = useState('');
  const [selectedOrder, setSelectedOrder] = useState<OrderRecord | null>(null);
  const [notFound, setNotFound] = useState(false);

  useEffect(() => {
    if (!isOpen) return;
    setSelectedOrder(orders[0] ?? null);
    setNotFound(false);
    setLookupId('');
  }, [isOpen, orders]);

  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !document.body.classList.contains('invoice-preview-open')) {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const handleSearch = (e: FormEvent) => {
    e.preventDefault();
    const cleaned = lookupId.trim().toUpperCase().replace(/^#/, '');
    const match = orders.find((o) => o.orderId.toUpperCase() === cleaned);
    if (match) {
      setSelectedOrder(match);
      setNotFound(false);
    } else {
      setSelectedOrder(null);
      setNotFound(true);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#151B19]/60 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-labelledby="tracker-title"
      onClick={onClose}
    >
      <div
        className="w-full max-w-lg bg-[#FAF9F6] rounded-2xl border border-[#171918]/12 shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-6 h-16 border-b border-[#171918]/10 flex items-center justify-between">
          <h2 id="tracker-title" className="font-display text-lg font-bold text-[#171918]">
            Track Your Order
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close order tracker"
            className="p-2 rounded-lg text-[#5C6360] hover:text-[#171918] hover:bg-[#171918]/5 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-6 space-y-5">
          <form onSubmit={handleSearch} className="flex gap-2">
            <input
              type="text"
              value={lookupId}
              onChange={(e) => setLookupId(e.target.value)}
              placeholder="Enter Order ID (e.g., SNK-4821)"
              aria-label="Order ID"
              className="flex-1 px-3.5 py-2.5 text-sm font-mono bg-white border border-[#171918]/15 rounded-lg text-[#171918] uppercase placeholder:normal-case placeholder:font-sans focus:outline-none focus:border-[#007A6E]"
            />
            <button
              type="submit"
              className="px-4 py-2.5 rounded-lg bg-[#007A6E] text-white text-sm font-semibold hover:bg-[#00635A] transition-colors whitespace-nowrap cursor-pointer"
            >
              Find Order
            </button>
          </form>

          {orders.length > 1 && (
            <div className="flex flex-wrap items-center gap-2 text-xs text-[#5C6360]">
              <span>Recent orders:</span>
              {orders.slice(0, 4).map((o) => (
                <button
                  key={o.orderId}
                  type="button"
                  onClick={() => {
                    setSelectedOrder(o);
                    setNotFound(false);
                  }}
                  className={`font-mono px-2.5 py-1 rounded border transition-colors cursor-pointer ${
                    selectedOrder?.orderId === o.orderId
                      ? 'border-[#007A6E] bg-[#007A6E]/10 text-[#00635A] font-medium'
                      : 'border-[#171918]/12 bg-white text-[#171918]'
                  }`}
                >
                  #{o.orderId}
                </button>
              ))}
            </div>
          )}

          {notFound && (
            <p className="text-sm text-[#B91C1C] bg-[#FEE2E2] px-4 py-3 rounded-xl">
              No order found with that ID on this device. Double-check your receipt code.
            </p>
          )}

          {selectedOrder ? (
            <div className="p-5 rounded-xl bg-white border border-[#171918]/10 space-y-4">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <p className="font-mono text-xs text-[#007A6E] font-medium">
                    Order #{selectedOrder.orderId}
                  </p>
                  <p className="text-sm font-semibold text-[#171918] mt-0.5">
                    {selectedOrder.status}
                  </p>
                </div>
                <span className="font-mono text-sm font-semibold text-[#171918] tabular-nums">
                  {formatINR(selectedOrder.total)}
                </span>
              </div>

              {/* Clean Shipment Progress */}
              <ol className="space-y-2.5 pt-2 border-t border-[#171918]/8 text-xs">
                {[
                  { label: 'Order Confirmed', done: true },
                  { label: 'Freshly Packed in Bengaluru Kitchen', done: true },
                  {
                    label: 'Courier Pickup & Pan-India Transit',
                    done:
                      selectedOrder.status === 'Packed & Dispatched' ||
                      selectedOrder.status === 'Delivered',
                  },
                  {
                    label: `Delivered to ${selectedOrder.shipping.city} (${selectedOrder.shipping.pinCode})`,
                    done: selectedOrder.status === 'Delivered',
                  },
                ].map((stage) => (
                  <li key={stage.label} className="flex items-center gap-2.5">
                    <span
                      className={`w-5 h-5 rounded-full flex items-center justify-center shrink-0 ${
                        stage.done
                          ? 'bg-[#007A6E] text-white'
                          : 'border border-[#171918]/20 text-transparent'
                      }`}
                    >
                      <Check className="w-3 h-3" aria-hidden="true" />
                    </span>
                    <span className={stage.done ? 'text-[#171918] font-medium' : 'text-[#787F7C]'}>
                      {stage.label}
                    </span>
                  </li>
                ))}
              </ol>

              <div className="pt-3 border-t border-[#171918]/8 text-xs text-[#5C6360] space-y-1">
                {selectedOrder.items.map((item) => (
                  <p key={item.lineId}>
                    {item.quantity}× {item.name} · {item.packLabel}
                  </p>
                ))}
                {selectedOrder.paymentTransactionId && (
                  <p className="pt-1.5 text-[11px] font-mono text-[#007A6E]">
                    Payment: {selectedOrder.paymentInstrument || selectedOrder.paymentMethod} ·{' '}
                    {selectedOrder.paymentTransactionId}
                    {selectedOrder.paymentMode === 'test' && selectedOrder.paymentMethod !== 'cod'
                      ? ' (Test Mode)'
                      : ''}
                  </p>
                )}
              </div>

              <div className="pt-3 border-t border-[#171918]/8">
                <button
                  type="button"
                  onClick={() => onOpenInvoice(selectedOrder)}
                  className="w-full h-10 px-4 rounded-lg border border-[#007A6E] text-[#007A6E] text-xs font-semibold hover:bg-[#007A6E]/8 transition-colors flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <Printer className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Print / View Tax Invoice</span>
                </button>
              </div>
            </div>
          ) : (
            !notFound && (
              <div className="py-8 text-center text-sm text-[#5C6360]">
                <Package className="w-8 h-8 mx-auto mb-2.5 text-[#9CA3AF]" aria-hidden="true" />
                <p className="font-medium text-[#171918]">No orders placed yet</p>
                <p className="mt-1 text-xs">
                  Complete an order in your shopping bag and track its status right here.
                </p>
              </div>
            )
          )}
        </div>
      </div>
    </div>
  );
}
