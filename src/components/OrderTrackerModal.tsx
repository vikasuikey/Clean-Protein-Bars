import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react';
import type { User } from 'firebase/auth';
import { Check, Loader2, LogIn, Package, Printer, Truck, X } from 'lucide-react';
import { formatINR } from '../data/products';
import {
  lookupOrderForTracking,
  normalizeOrderIdInput,
  type PublicOrderTracking,
} from '../lib/firebase';
import type { OrderRecord, OrderShipment, OrderStatus } from '../types/cart';

interface OrderTrackerModalProps {
  isOpen: boolean;
  isAuthModalOpen?: boolean;
  orders: OrderRecord[];
  user: User | null;
  onClose: () => void;
  onOpenInvoice: (order: OrderRecord) => void;
  onRequestSignIn: () => void;
  onOrderSynced: (order: OrderRecord) => void;
}

type LookupNotice =
  | { kind: 'auth_required'; orderId: string }
  | { kind: 'not_found'; orderId: string; permissionDenied?: boolean }
  | null;

export function OrderTrackerModal({
  isOpen,
  isAuthModalOpen = false,
  orders,
  user,
  onClose,
  onOpenInvoice,
  onRequestSignIn,
  onOrderSynced,
}: OrderTrackerModalProps) {
  const [lookupId, setLookupId] = useState('');
  const [selectedOrder, setSelectedOrder] = useState<OrderRecord | null>(null);
  const [publicTracking, setPublicTracking] = useState<PublicOrderTracking | null>(null);
  const [searching, setSearching] = useState(false);
  const [notice, setNotice] = useState<LookupNotice>(null);
  const [pendingAuthLookupId, setPendingAuthLookupId] = useState<string | null>(null);
  const wasOpenRef = useRef(false);

  const runLookup = useCallback(
    async (rawInput: string, activeUser: User | null) => {
      const normalized = normalizeOrderIdInput(rawInput);
      if (!normalized) return;

      setSearching(true);
      setNotice(null);

      // 1. Check local/loaded orders for an instant match
      const exactLocal = orders.find((o) => o.orderId.toUpperCase() === normalized);
      if (exactLocal) {
        setSelectedOrder(exactLocal);
        setPublicTracking(null);
      }

      // 2. Always query Firestore to get live cross-device data & latest admin status
      try {
        const result = await lookupOrderForTracking(normalized, activeUser);
        if (result.kind === 'full') {
          setSelectedOrder(result.order);
          setPublicTracking(null);
          setNotice(null);
          onOrderSynced(result.order);
          return;
        }

        if (result.kind === 'tracking') {
          if (exactLocal) {
            // Merge latest live status & shipments onto the local order so Print Invoice stays available
            const updatedLocal: OrderRecord = {
              ...exactLocal,
              status: result.tracking.status,
              shipments: result.tracking.shipments ?? exactLocal.shipments,
            };
            setSelectedOrder(updatedLocal);
            setPublicTracking(null);
            onOrderSynced(updatedLocal);
          } else {
            setSelectedOrder(null);
            setPublicTracking(result.tracking);
          }
          setNotice(null);
          return;
        }

        // If we already had an exact local order on this device, keep showing it
        if (exactLocal) {
          setNotice(null);
          return;
        }

        // Check for a unique prefix match in the user's loaded orders (e.g., if a trailing digit was missed)
        const prefixMatches = orders.filter((o) =>
          o.orderId.toUpperCase().startsWith(normalized)
        );
        if (prefixMatches.length === 1) {
          setSelectedOrder(prefixMatches[0]);
          setPublicTracking(null);
          setLookupId(prefixMatches[0].orderId);
          setNotice(null);
          return;
        }

        setSelectedOrder(null);
        setPublicTracking(null);
        if (result.kind === 'auth_required') {
          setNotice({ kind: 'auth_required', orderId: result.normalizedId || normalized });
        } else {
          setNotice({
            kind: 'not_found',
            orderId: result.normalizedId || normalized,
            permissionDenied: result.permissionDenied,
          });
        }
      } finally {
        setSearching(false);
      }
    },
    [orders, onOrderSynced]
  );

  // Initialize state only when opening the modal (avoid resetting mid-search when orders array updates)
  useEffect(() => {
    if (isOpen && !wasOpenRef.current) {
      setSelectedOrder(orders[0] ?? null);
      setPublicTracking(null);
      setNotice(null);
      setLookupId('');
      setPendingAuthLookupId(null);
    }
    wasOpenRef.current = isOpen;
  }, [isOpen, orders]);

  // Keep currently displayed order in sync if its status or shipments change in parent state
  useEffect(() => {
    if (!isOpen || !selectedOrder) return;
    const fresher = orders.find((o) => o.orderId === selectedOrder.orderId);
    if (
      fresher &&
      (fresher.status !== selectedOrder.status ||
        JSON.stringify(fresher.shipments) !== JSON.stringify(selectedOrder.shipments))
    ) {
      setSelectedOrder(fresher);
    }
  }, [isOpen, orders, selectedOrder]);

  // Auto re-run cloud lookup immediately after the user signs in from the tracker modal
  useEffect(() => {
    if (!isOpen || !user || !pendingAuthLookupId) return;
    const idToCheck = pendingAuthLookupId;
    setPendingAuthLookupId(null);
    void runLookup(idToCheck, user);
  }, [isOpen, user, pendingAuthLookupId, runLookup]);

  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (
        e.key === 'Escape' &&
        !isAuthModalOpen &&
        !document.body.classList.contains('invoice-preview-open')
      ) {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, isAuthModalOpen, onClose]);

  if (!isOpen) return null;

  const handleSearch = (e: FormEvent) => {
    e.preventDefault();
    if (!lookupId.trim()) return;
    void runLookup(lookupId, user);
  };

  const handleSignInAndTrack = (orderIdToRetry: string) => {
    setPendingAuthLookupId(orderIdToRetry);
    onRequestSignIn();
  };

  const activeStatus: OrderStatus | null = selectedOrder?.status ?? publicTracking?.status ?? null;
  const activeOrderId = selectedOrder?.orderId ?? publicTracking?.orderId ?? null;
  const activeTotal = selectedOrder?.total ?? publicTracking?.total ?? 0;
  const activeCity = selectedOrder?.shipping.city ?? publicTracking?.city ?? '';
  const activePin = selectedOrder?.shipping.pinCode ?? publicTracking?.pinCode ?? '';
  const activeShipments: OrderShipment[] =
    selectedOrder?.shipments ?? publicTracking?.shipments ?? [];

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#151B19]/60 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-labelledby="tracker-title"
      onClick={onClose}
    >
      <div
        className="w-full max-w-lg bg-[#FAF9F6] rounded-2xl border border-[#171918]/12 shadow-2xl overflow-hidden max-h-[90vh] flex flex-col"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-6 h-16 border-b border-[#171918]/10 flex items-center justify-between shrink-0">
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

        <div className="p-6 space-y-5 overflow-y-auto">
          <form onSubmit={handleSearch} className="flex gap-2">
            <input
              type="text"
              value={lookupId}
              onChange={(e) => setLookupId(e.target.value)}
              placeholder="Enter Order ID (e.g., SNK-40701)"
              aria-label="Order ID"
              className="flex-1 px-3.5 py-2.5 text-sm font-mono bg-white border border-[#171918]/15 rounded-lg text-[#171918] uppercase placeholder:normal-case placeholder:font-sans focus:outline-none focus:border-[#007A6E]"
            />
            <button
              type="submit"
              disabled={searching || !lookupId.trim()}
              className="px-4 py-2.5 rounded-lg bg-[#007A6E] text-white text-sm font-semibold hover:bg-[#00635A] disabled:opacity-60 transition-colors whitespace-nowrap inline-flex items-center gap-1.5 cursor-pointer"
            >
              {searching ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                  <span>Finding…</span>
                </>
              ) : (
                <span>Find Order</span>
              )}
            </button>
          </form>

          {orders.length > 0 && (
            <div className="flex flex-wrap items-center gap-2 text-xs text-[#5C6360]">
              <span>Recent orders:</span>
              {orders.slice(0, 4).map((o) => (
                <button
                  key={o.orderId}
                  type="button"
                  onClick={() => {
                    setLookupId(o.orderId);
                    void runLookup(o.orderId, user);
                  }}
                  className={`font-mono px-2.5 py-1 rounded border transition-colors cursor-pointer ${
                    activeOrderId === o.orderId
                      ? 'border-[#007A6E] bg-[#007A6E]/10 text-[#00635A] font-medium'
                      : 'border-[#171918]/12 bg-white text-[#171918]'
                  }`}
                >
                  #{o.orderId}
                </button>
              ))}
            </div>
          )}

          {notice?.kind === 'auth_required' && (
            <div className="p-4 rounded-xl bg-white border border-[#007A6E]/25 space-y-3">
              <p className="text-sm text-[#171918] leading-relaxed">
                Order <span className="font-mono font-semibold">#{notice.orderId}</span> isn&apos;t
                saved on this browser yet. Sign in with the Google account or phone number used at
                checkout to fetch it from the cloud.
              </p>
              <button
                type="button"
                onClick={() => handleSignInAndTrack(notice.orderId)}
                className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg bg-[#007A6E] text-white text-xs font-semibold hover:bg-[#00635A] transition-colors cursor-pointer"
              >
                <LogIn className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Sign In to Find #{notice.orderId}</span>
              </button>
            </div>
          )}

          {notice?.kind === 'not_found' && (
            <div className="text-sm text-[#B91C1C] bg-[#FEE2E2] px-4 py-3 rounded-xl space-y-1.5">
              <p className="font-medium">
                No order found for <span className="font-mono">#{notice.orderId}</span>.
              </p>
              <p className="text-xs text-[#991B1B] leading-relaxed">
                Double-check every digit on your receipt (order IDs look like{' '}
                <span className="font-mono">SNK-XXXXXX</span>).{' '}
                {notice.permissionDenied
                  ? 'If this order was placed under a different Google account or phone number, sign in with that account to view it.'
                  : 'Make sure you are signed into the account used when placing the order.'}
              </p>
            </div>
          )}

          {activeOrderId && activeStatus ? (
            <div className="p-5 rounded-xl bg-white border border-[#171918]/10 space-y-4">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <p className="font-mono text-xs text-[#007A6E] font-medium">
                    Order #{activeOrderId}
                  </p>
                  <p className="text-sm font-semibold text-[#171918] mt-0.5">{activeStatus}</p>
                </div>
                <span className="font-mono text-sm font-semibold text-[#171918] tabular-nums">
                  {formatINR(activeTotal)}
                </span>
              </div>

              {/* Split Shipments OR Single Shipment Progress (WH location kept internal) */}
              {activeShipments.length > 1 ? (
                <div className="pt-2 border-t border-[#171918]/8 space-y-3">
                  <p className="text-xs font-semibold text-[#007A6E] flex items-center gap-1.5">
                    <Truck className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                    <span>
                      Split into {activeShipments.length} Shipments for Fastest Delivery
                    </span>
                  </p>
                  {activeShipments.map((sh, idx) => (
                    <div
                      key={sh.shipmentId}
                      className="p-3.5 rounded-xl bg-[#FAF9F6] border border-[#171918]/10 space-y-2.5 text-xs"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <p className="font-semibold text-[#171918]">
                            Shipment {idx + 1} of {activeShipments.length} ·{' '}
                            <span className="font-mono text-[#007A6E]">#{sh.shipmentId}</span>
                          </p>
                          <p className="text-[11px] text-[#5C6360] mt-0.5">
                            Delivery in <strong className="text-[#007A6E]">{sh.etaLabel}</strong> (
                            {sh.expectedDateLabel})
                          </p>
                        </div>
                        <span className="px-2 py-0.5 rounded bg-white border border-[#171918]/10 text-[10px] font-semibold text-[#171918] shrink-0">
                          {sh.status === 'Delivered'
                            ? 'Delivered'
                            : sh.status === 'Packed & Dispatched'
                              ? 'In Transit'
                              : 'Preparing'}
                        </span>
                      </div>

                      <ol className="space-y-1.5 pt-2 border-t border-[#171918]/8 text-[11px]">
                        {[
                          { label: 'Freshly Packed & Preparing Dispatch', done: true },
                          {
                            label: 'Dispatched & In Transit',
                            done:
                              sh.status === 'Packed & Dispatched' || sh.status === 'Delivered',
                          },
                          {
                            label: activePin
                              ? `Delivered to ${activeCity} (${activePin})`
                              : `Delivered to ${activeCity || 'Customer Address'}`,
                            done: sh.status === 'Delivered',
                          },
                        ].map((stage) => (
                          <li key={stage.label} className="flex items-center gap-2">
                            <span
                              className={`w-4 h-4 rounded-full flex items-center justify-center shrink-0 ${
                                stage.done
                                  ? 'bg-[#007A6E] text-white'
                                  : 'border border-[#171918]/20 text-transparent'
                              }`}
                            >
                              <Check className="w-2.5 h-2.5" aria-hidden="true" />
                            </span>
                            <span
                              className={
                                stage.done ? 'text-[#171918] font-medium' : 'text-[#787F7C]'
                              }
                            >
                              {stage.label}
                            </span>
                          </li>
                        ))}
                      </ol>

                      <p className="text-[11px] text-[#5C6360] pt-1.5 border-t border-[#171918]/8">
                        {sh.itemsSummary.join(', ')}
                      </p>
                    </div>
                  ))}
                </div>
              ) : (
                <ol className="space-y-2.5 pt-2 border-t border-[#171918]/8 text-xs">
                  {[
                    { label: 'Order Confirmed', done: true },
                    {
                      label:
                        activeShipments.length === 1
                          ? `Freshly Packed · Est. delivery in ${activeShipments[0].etaLabel} (${activeShipments[0].expectedDateLabel})`
                          : 'Freshly Packed & Preparing Dispatch',
                      done: true,
                    },
                    {
                      label: 'Courier Pickup & Pan-India Transit',
                      done:
                        activeStatus === 'Packed & Dispatched' || activeStatus === 'Delivered',
                    },
                    {
                      label: activePin
                        ? `Delivered to ${activeCity} (${activePin})`
                        : `Delivered to ${activeCity || 'Customer Address'}`,
                      done: activeStatus === 'Delivered',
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
              )}

              <div className="pt-3 border-t border-[#171918]/8 text-xs text-[#5C6360] space-y-1">
                {selectedOrder ? (
                  <>
                    {selectedOrder.items.map((item) => (
                      <p key={item.lineId}>
                        {item.quantity}× {item.name} · {item.packLabel}
                      </p>
                    ))}
                    {selectedOrder.paymentTransactionId && (
                      <p className="pt-1.5 text-[11px] font-mono text-[#007A6E]">
                        Payment: {selectedOrder.paymentInstrument || selectedOrder.paymentMethod} ·{' '}
                        {selectedOrder.paymentTransactionId}
                        {selectedOrder.paymentMode === 'test' &&
                        selectedOrder.paymentMethod !== 'cod'
                          ? ' (Test Mode)'
                          : ''}
                      </p>
                    )}
                  </>
                ) : (
                  publicTracking?.itemsSummary.map((line, index) => (
                    <p key={`${publicTracking.orderId}-item-${index}`}>{line}</p>
                  ))
                )}
              </div>

              <div className="pt-3 border-t border-[#171918]/8">
                {selectedOrder ? (
                  <button
                    type="button"
                    onClick={() => onOpenInvoice(selectedOrder)}
                    className="w-full h-10 px-4 rounded-lg border border-[#007A6E] text-[#007A6E] text-xs font-semibold hover:bg-[#007A6E]/8 transition-colors flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <Printer className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Print / View Tax Invoice</span>
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => handleSignInAndTrack(activeOrderId)}
                    className="w-full h-10 px-4 rounded-lg border border-[#007A6E] text-[#007A6E] text-xs font-semibold hover:bg-[#007A6E]/8 transition-colors flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <LogIn className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Sign In to View Full Receipt &amp; Tax Invoice</span>
                  </button>
                )}
              </div>
            </div>
          ) : (
            !notice &&
            !searching && (
              <div className="py-8 text-center text-sm text-[#5C6360] space-y-3">
                <Package className="w-8 h-8 mx-auto text-[#9CA3AF]" aria-hidden="true" />
                <div>
                  <p className="font-medium text-[#171918]">Enter an Order ID to track</p>
                  <p className="mt-1 text-xs">
                    Search any <span className="font-mono">SNK-</span> receipt code, or sign in to
                    load your saved cloud orders.
                  </p>
                </div>
                {!user && (
                  <button
                    type="button"
                    onClick={onRequestSignIn}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg border border-[#007A6E] text-[#007A6E] text-xs font-semibold hover:bg-[#007A6E]/8 transition-colors cursor-pointer"
                  >
                    <LogIn className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Sign In to View Your Orders</span>
                  </button>
                )}
              </div>
            )
          )}
        </div>
      </div>
    </div>
  );
}
