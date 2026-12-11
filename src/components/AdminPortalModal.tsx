import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import { signInWithPopup, type User } from 'firebase/auth';
import {
  Check,
  KeyRound,
  Lock,
  MapPin,
  Package,
  Printer,
  RefreshCw,
  Search,
  ShieldCheck,
  ShoppingBag,
  Users,
  X,
} from 'lucide-react';
import { SNACKERGY_PRODUCTS, formatINR } from '../data/products';
import {
  ADMIN_EMAIL,
  DEFAULT_ADMIN_PIN,
  auth,
  fetchAdminSecurityPinHash,
  fetchAllCustomersAdmin,
  fetchAllOrdersAdmin,
  googleProvider,
  hashAdminPin,
  isAdminUser,
  saveAdminSecurityPinHash,
  updateOrderStatusAdmin,
  type CustomerProfile,
} from '../lib/firebase';
import type { OrderRecord, OrderStatus } from '../types/cart';

interface AdminPortalModalProps {
  isOpen: boolean;
  user: User | null;
  onClose: () => void;
  onOpenInvoice: (order: OrderRecord) => void;
  onOrderStatusChanged?: (orderId: string, status: OrderStatus) => void;
}

type AdminTab = 'orders' | 'customers' | 'items';

const ORDER_STATUS_OPTIONS: OrderStatus[] = [
  'Confirmed — Preparing Shipment',
  'Packed & Dispatched',
  'Delivered',
];

function formatDateTime(iso?: string): string {
  if (!iso) return '—';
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

export function AdminPortalModal({
  isOpen,
  user,
  onClose,
  onOpenInvoice,
  onOrderStatusChanged,
}: AdminPortalModalProps) {
  const [pinInput, setPinInput] = useState('');
  const [pinError, setPinError] = useState<string | null>(null);
  const [verifyingPin, setVerifyingPin] = useState(false);
  const [pinVerified, setPinVerified] = useState(false);
  const [signingInAdmin, setSigningInAdmin] = useState(false);

  const [activeTab, setActiveTab] = useState<AdminTab>('orders');
  const [orders, setOrders] = useState<OrderRecord[]>([]);
  const [customers, setCustomers] = useState<CustomerProfile[]>([]);
  const [loadingData, setLoadingData] = useState(false);
  const [dataError, setDataError] = useState<string | null>(null);

  const [orderSearch, setOrderSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | OrderStatus>('all');
  const [customerSearch, setCustomerSearch] = useState('');
  const [updatingOrderId, setUpdatingOrderId] = useState<string | null>(null);

  // Change PIN panel
  const [changePinOpen, setChangePinOpen] = useState(false);
  const [newPin, setNewPin] = useState('');
  const [confirmPin, setConfirmPin] = useState('');
  const [savingPin, setSavingPin] = useState(false);
  const [pinSavedMessage, setPinSavedMessage] = useState<string | null>(null);

  const isVerifiedAdmin = isAdminUser(user);

  const loadAdminData = useCallback(async () => {
    setLoadingData(true);
    setDataError(null);
    try {
      const [allOrders, allCustomers] = await Promise.all([
        fetchAllOrdersAdmin(),
        fetchAllCustomersAdmin(),
      ]);
      setOrders(allOrders);
      setCustomers(allCustomers);
    } catch {
      setDataError(
        `Could not load store records from Firestore. Ensure you are signed in with ${ADMIN_EMAIL}.`
      );
    } finally {
      setLoadingData(false);
    }
  }, []);

  useEffect(() => {
    if (!isOpen) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [isOpen, onClose]);

  useEffect(() => {
    if (!isOpen) {
      setPinInput('');
      setPinError(null);
      setChangePinOpen(false);
      setPinSavedMessage(null);
      return;
    }
  }, [isOpen]);

  useEffect(() => {
    if (isOpen && pinVerified && isVerifiedAdmin) {
      void loadAdminData();
    }
  }, [isOpen, pinVerified, isVerifiedAdmin, loadAdminData]);

  // Derived KPIs & item analytics
  const metrics = useMemo(() => {
    const totalRevenue = orders.reduce((sum, o) => sum + o.total, 0);
    const totalPacksSold = orders.reduce(
      (sum, o) => sum + o.items.reduce((itemSum, i) => itemSum + i.quantity, 0),
      0
    );
    const codOrders = orders.filter((o) => o.paymentMethod === 'cod').length;
    return {
      totalRevenue,
      totalOrders: orders.length,
      totalCustomers: customers.length,
      totalPacksSold,
      codOrders,
      prepaidOrders: orders.length - codOrders,
    };
  }, [orders, customers]);

  const itemSalesMap = useMemo(() => {
    const map = new Map<
      string,
      { unitsSold: number; revenue: number; orderCount: number; packBreakdown: Map<string, number> }
    >();

    for (const order of orders) {
      const seenInOrder = new Set<string>();
      for (const item of order.items) {
        const current = map.get(item.productId) ?? {
          unitsSold: 0,
          revenue: 0,
          orderCount: 0,
          packBreakdown: new Map<string, number>(),
        };
        current.unitsSold += item.quantity;
        current.revenue += item.unitPrice * item.quantity;
        if (!seenInOrder.has(item.productId)) {
          current.orderCount += 1;
          seenInOrder.add(item.productId);
        }
        current.packBreakdown.set(
          item.packLabel,
          (current.packBreakdown.get(item.packLabel) ?? 0) + item.quantity
        );
        map.set(item.productId, current);
      }
    }
    return map;
  }, [orders]);

  const customerOrderStats = useMemo(() => {
    const byUid = new Map<string, { orderCount: number; totalSpent: number; lastOrderAt?: string }>();
    for (const order of orders) {
      if (!order.userId) continue;
      const existing = byUid.get(order.userId) ?? { orderCount: 0, totalSpent: 0 };
      existing.orderCount += 1;
      existing.totalSpent += order.total;
      if (!existing.lastOrderAt || new Date(order.createdAt) > new Date(existing.lastOrderAt)) {
        existing.lastOrderAt = order.createdAt;
      }
      byUid.set(order.userId, existing);
    }
    return byUid;
  }, [orders]);

  const filteredOrders = useMemo(() => {
    const q = orderSearch.trim().toLowerCase();
    return orders.filter((order) => {
      if (statusFilter !== 'all' && order.status !== statusFilter) return false;
      if (!q) return true;
      return (
        order.orderId.toLowerCase().includes(q) ||
        order.shipping.fullName.toLowerCase().includes(q) ||
        order.shipping.phone.toLowerCase().includes(q) ||
        order.shipping.city.toLowerCase().includes(q) ||
        order.shipping.pinCode.toLowerCase().includes(q) ||
        (order.customerEmail ?? '').toLowerCase().includes(q) ||
        order.items.some((item) => item.name.toLowerCase().includes(q))
      );
    });
  }, [orders, orderSearch, statusFilter]);

  const filteredCustomers = useMemo(() => {
    const q = customerSearch.trim().toLowerCase();
    if (!q) return customers;
    return customers.filter((c) => {
      return (
        c.displayName.toLowerCase().includes(q) ||
        (c.email ?? '').toLowerCase().includes(q) ||
        (c.phone ?? '').toLowerCase().includes(q) ||
        (c.savedShipping?.fullName ?? '').toLowerCase().includes(q) ||
        (c.savedShipping?.city ?? '').toLowerCase().includes(q) ||
        (c.savedShipping?.pinCode ?? '').toLowerCase().includes(q)
      );
    });
  }, [customers, customerSearch]);

  if (!isOpen) return null;

  const verifyEnteredPin = async (enteredPin: string, activeUser: User | null) => {
    setPinError(null);
    const cleaned = enteredPin.replace(/\D/g, '');
    if (cleaned.length !== 4) {
      setPinError('Enter your 4-digit admin PIN.');
      return;
    }

    setVerifyingPin(true);
    try {
      const enteredHash = await hashAdminPin(cleaned);
      let expectedHash = await hashAdminPin(DEFAULT_ADMIN_PIN);

      if (isAdminUser(activeUser)) {
        const storedHash = await fetchAdminSecurityPinHash().catch(() => null);
        if (storedHash) {
          expectedHash = storedHash;
        }
      }

      if (enteredHash !== expectedHash) {
        setPinError('Incorrect admin PIN. Please try again.');
        setPinInput('');
        return;
      }

      setPinVerified(true);
      setPinInput('');
    } finally {
      setVerifyingPin(false);
    }
  };

  const handlePinSubmit = async (e: FormEvent) => {
    e.preventDefault();
    await verifyEnteredPin(pinInput, user);
  };

  const handleAdminGoogleSignIn = async () => {
    setPinError(null);
    setSigningInAdmin(true);
    try {
      const res = await signInWithPopup(auth, googleProvider);
      if (!isAdminUser(res.user)) {
        setPinError(
          `Signed in as ${res.user.email ?? 'non-admin'}. Please sign in with the store owner account (${ADMIN_EMAIL}).`
        );
        return;
      }
      // If a custom PIN is stored in Firestore, require confirming it before unlocking
      const storedHash = await fetchAdminSecurityPinHash().catch(() => null);
      if (storedHash && pinVerified) {
        const defaultHash = await hashAdminPin(DEFAULT_ADMIN_PIN);
        if (storedHash !== defaultHash) {
          setPinVerified(false);
          setPinInput('');
          setPinError('Admin account verified. Enter your custom 4-digit admin PIN to unlock.');
        }
      }
    } catch {
      setPinError('Google sign-in was cancelled or blocked. Please try again.');
    } finally {
      setSigningInAdmin(false);
    }
  };

  const handleStatusUpdate = async (orderId: string, nextStatus: OrderStatus) => {
    setUpdatingOrderId(orderId);
    try {
      await updateOrderStatusAdmin(orderId, nextStatus);
      setOrders((prev) =>
        prev.map((o) => (o.orderId === orderId ? { ...o, status: nextStatus } : o))
      );
      onOrderStatusChanged?.(orderId, nextStatus);
    } catch {
      setDataError(`Failed to update status for order #${orderId}.`);
    } finally {
      setUpdatingOrderId(null);
    }
  };

  const handleSaveNewPin = async (e: FormEvent) => {
    e.preventDefault();
    setPinSavedMessage(null);
    const cleanedNew = newPin.replace(/\D/g, '');
    const cleanedConfirm = confirmPin.replace(/\D/g, '');

    if (cleanedNew.length !== 4) {
      setPinSavedMessage('New PIN must be exactly 4 digits.');
      return;
    }
    if (cleanedNew !== cleanedConfirm) {
      setPinSavedMessage('PINs do not match.');
      return;
    }

    setSavingPin(true);
    try {
      const digest = await hashAdminPin(cleanedNew);
      await saveAdminSecurityPinHash(digest);
      setNewPin('');
      setConfirmPin('');
      setPinSavedMessage('Admin PIN updated and saved securely.');
      window.setTimeout(() => {
        setChangePinOpen(false);
        setPinSavedMessage(null);
      }, 1500);
    } catch {
      setPinSavedMessage('Could not save PIN right now. Please try again.');
    } finally {
      setSavingPin(false);
    }
  };

  const handleLock = () => {
    setPinVerified(false);
    setPinInput('');
    setPinError(null);
    setChangePinOpen(false);
  };

  const isFullyUnlocked = pinVerified && isVerifiedAdmin;

  return (
    <div
      className="fixed inset-0 z-[65] flex items-center justify-center p-3 sm:p-5 bg-[#151B19]/75 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-labelledby="admin-portal-title"
      onClick={onClose}
    >
      {!isFullyUnlocked ? (
        /* PIN & ADMIN ACCOUNT GATE */
        <div
          className="w-full max-w-sm bg-[#FAF9F6] rounded-2xl border border-[#171918]/12 shadow-2xl overflow-hidden"
          onClick={(e) => e.stopPropagation()}
        >
          <div className="px-6 py-5 bg-white border-b border-[#171918]/10 flex items-start justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <div className="w-9 h-9 rounded-xl bg-[#007A6E]/10 text-[#007A6E] flex items-center justify-center shrink-0">
                <Lock className="w-4 h-4" aria-hidden="true" />
              </div>
              <div>
                <h2 id="admin-portal-title" className="font-display text-lg font-bold text-[#171918]">
                  Admin Console
                </h2>
                <p className="text-xs text-[#5C6360]">PIN-protected store access</p>
              </div>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close admin dialog"
              className="p-1.5 rounded-lg text-[#5C6360] hover:text-[#171918] hover:bg-[#171918]/5 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="p-6 space-y-5">
            {!pinVerified ? (
              <form onSubmit={handlePinSubmit} className="space-y-4">
                <div>
                  <label
                    htmlFor="admin-pin-input"
                    className="block text-xs font-semibold text-[#171918] mb-1.5"
                  >
                    Enter 4-Digit Admin PIN
                  </label>
                  <input
                    id="admin-pin-input"
                    type="password"
                    inputMode="numeric"
                    autoComplete="off"
                    maxLength={4}
                    autoFocus
                    value={pinInput}
                    onChange={(e) => {
                      setPinError(null);
                      setPinInput(e.target.value.replace(/\D/g, '').slice(0, 4));
                    }}
                    placeholder="••••"
                    className="w-full px-4 py-3 text-center text-xl font-mono tracking-[0.6em] bg-white border border-[#171918]/18 rounded-xl text-[#171918] focus:outline-none focus:border-[#007A6E]"
                  />
                </div>

                {/* Tactile quick PIN pad for mobile/desktop */}
                <div className="grid grid-cols-3 gap-2">
                  {['1', '2', '3', '4', '5', '6', '7', '8', '9', 'Clear', '0', '⌫'].map((key) => (
                    <button
                      key={key}
                      type="button"
                      onClick={() => {
                        setPinError(null);
                        if (key === 'Clear') {
                          setPinInput('');
                        } else if (key === '⌫') {
                          setPinInput((prev) => prev.slice(0, -1));
                        } else {
                          setPinInput((prev) => (prev.length < 4 ? prev + key : prev));
                        }
                      }}
                      className="h-10 rounded-lg bg-white border border-[#171918]/12 text-sm font-mono font-semibold text-[#171918] hover:bg-[#EFECE5] active:scale-[0.98] transition-all cursor-pointer"
                    >
                      {key}
                    </button>
                  ))}
                </div>

                <button
                  type="submit"
                  disabled={verifyingPin || pinInput.length !== 4}
                  className="w-full h-11 rounded-xl bg-[#007A6E] text-white text-sm font-semibold hover:bg-[#00635A] disabled:bg-[#9CA3AF] transition-colors cursor-pointer disabled:cursor-not-allowed"
                >
                  {verifyingPin ? 'Checking PIN...' : 'Unlock Admin Console'}
                </button>
              </form>
            ) : (
              /* PIN accepted, now confirm verified owner Google account for Firestore RBAC */
              <div className="space-y-4">
                <div className="p-3.5 rounded-xl bg-[#007A6E]/8 border border-[#007A6E]/20 text-xs text-[#00635A] flex items-start gap-2.5">
                  <ShieldCheck className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
                  <p className="leading-relaxed">
                    PIN verified. Sign in with your store owner Gmail account (
                    <strong className="font-mono">{ADMIN_EMAIL}</strong>) to load live orders and
                    customer records securely.
                  </p>
                </div>

                <button
                  type="button"
                  onClick={() => {
                    void handleAdminGoogleSignIn();
                  }}
                  disabled={signingInAdmin}
                  className="w-full h-11 px-4 rounded-xl bg-[#171918] text-white text-sm font-semibold hover:bg-[#007A6E] transition-colors cursor-pointer disabled:opacity-60"
                >
                  {signingInAdmin ? 'Verifying Google Account...' : 'Sign in with Admin Google Account'}
                </button>
              </div>
            )}

            {pinError && (
              <p className="text-xs text-[#991B1B] bg-[#FEF2F2] border border-[#FECACA] px-3.5 py-2.5 rounded-xl leading-relaxed">
                {pinError}
              </p>
            )}
          </div>
        </div>
      ) : (
        /* UNLOCKED ADMIN DASHBOARD */
        <div
          className="w-full max-w-6xl h-[90vh] bg-[#FAF9F6] rounded-2xl border border-[#171918]/12 shadow-2xl flex flex-col overflow-hidden"
          onClick={(e) => e.stopPropagation()}
        >
          {/* Top Bar */}
          <div className="px-5 sm:px-6 py-4 bg-[#151B19] text-[#FAF9F6] flex flex-wrap items-center justify-between gap-3 shrink-0">
            <div className="flex items-center gap-3 min-w-0">
              <div className="w-9 h-9 rounded-xl bg-[#007A6E] text-white flex items-center justify-center shrink-0">
                <ShieldCheck className="w-4 h-4" aria-hidden="true" />
              </div>
              <div className="min-w-0">
                <h2 id="admin-portal-title" className="font-display text-base sm:text-lg font-bold truncate">
                  Snackergy Store Admin
                </h2>
                <p className="text-[11px] text-[#FAF9F6]/65 truncate font-mono">
                  {user?.email}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2 flex-wrap">
              <button
                type="button"
                onClick={() => {
                  void loadAdminData();
                }}
                disabled={loadingData}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white/10 hover:bg-white/15 text-xs font-medium transition-colors cursor-pointer disabled:opacity-50"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${loadingData ? 'animate-spin' : ''}`} aria-hidden="true" />
                <span>Refresh</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setChangePinOpen((prev) => !prev);
                  setPinSavedMessage(null);
                }}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white/10 hover:bg-white/15 text-xs font-medium transition-colors cursor-pointer"
              >
                <KeyRound className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Change PIN</span>
              </button>
              <button
                type="button"
                onClick={handleLock}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white/10 hover:bg-white/15 text-xs font-medium transition-colors cursor-pointer"
              >
                <Lock className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Lock</span>
              </button>
              <button
                type="button"
                onClick={onClose}
                aria-label="Close admin console"
                className="p-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-white transition-colors cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>

          {/* Inline Change PIN Bar */}
          {changePinOpen && (
            <form
              onSubmit={handleSaveNewPin}
              className="px-5 sm:px-6 py-3.5 bg-[#EFECE5] border-b border-[#171918]/10 flex flex-wrap items-center gap-3 shrink-0"
            >
              <span className="text-xs font-semibold text-[#171918]">Update 4-Digit Admin PIN:</span>
              <input
                type="password"
                inputMode="numeric"
                maxLength={4}
                placeholder="New PIN"
                value={newPin}
                onChange={(e) => setNewPin(e.target.value.replace(/\D/g, '').slice(0, 4))}
                className="w-28 px-3 py-1.5 text-xs font-mono bg-white border border-[#171918]/15 rounded-lg text-[#171918] focus:outline-none focus:border-[#007A6E]"
              />
              <input
                type="password"
                inputMode="numeric"
                maxLength={4}
                placeholder="Confirm PIN"
                value={confirmPin}
                onChange={(e) => setConfirmPin(e.target.value.replace(/\D/g, '').slice(0, 4))}
                className="w-28 px-3 py-1.5 text-xs font-mono bg-white border border-[#171918]/15 rounded-lg text-[#171918] focus:outline-none focus:border-[#007A6E]"
              />
              <button
                type="submit"
                disabled={savingPin}
                className="px-3.5 py-1.5 rounded-lg bg-[#007A6E] text-white text-xs font-semibold hover:bg-[#00635A] cursor-pointer disabled:opacity-60"
              >
                {savingPin ? 'Saving...' : 'Save PIN'}
              </button>
              {pinSavedMessage && (
                <span className="text-xs font-medium text-[#007A6E] inline-flex items-center gap-1">
                  <Check className="w-3.5 h-3.5" aria-hidden="true" />
                  {pinSavedMessage}
                </span>
              )}
            </form>
          )}

          {/* KPI Summary Strip */}
          <div className="px-5 sm:px-6 pt-4 pb-3 grid grid-cols-2 lg:grid-cols-4 gap-3 shrink-0">
            <div className="p-3.5 rounded-xl bg-white border border-[#171918]/10">
              <p className="text-[11px] font-medium text-[#5C6360]">Total Revenue</p>
              <p className="mt-1 font-mono text-lg sm:text-xl font-bold text-[#171918] tabular-nums">
                {formatINR(metrics.totalRevenue)}
              </p>
            </div>
            <div className="p-3.5 rounded-xl bg-white border border-[#171918]/10">
              <p className="text-[11px] font-medium text-[#5C6360]">Placed Orders</p>
              <p className="mt-1 font-mono text-lg sm:text-xl font-bold text-[#171918] tabular-nums">
                {metrics.totalOrders}
                <span className="ml-2 text-[11px] font-sans font-normal text-[#5C6360]">
                  ({metrics.prepaidOrders} Prepaid · {metrics.codOrders} COD)
                </span>
              </p>
            </div>
            <div className="p-3.5 rounded-xl bg-white border border-[#171918]/10">
              <p className="text-[11px] font-medium text-[#5C6360]">Registered Customers</p>
              <p className="mt-1 font-mono text-lg sm:text-xl font-bold text-[#171918] tabular-nums">
                {metrics.totalCustomers}
              </p>
            </div>
            <div className="p-3.5 rounded-xl bg-white border border-[#171918]/10">
              <p className="text-[11px] font-medium text-[#5C6360]">Item Packs Ordered</p>
              <p className="mt-1 font-mono text-lg sm:text-xl font-bold text-[#171918] tabular-nums">
                {metrics.totalPacksSold}
              </p>
            </div>
          </div>

          {/* Navigation Tabs */}
          <div className="px-5 sm:px-6 border-b border-[#171918]/10 flex items-center gap-2 shrink-0 overflow-x-auto">
            <button
              type="button"
              onClick={() => setActiveTab('orders')}
              className={`inline-flex items-center gap-2 px-4 py-2.5 text-xs sm:text-sm font-semibold border-b-2 transition-colors whitespace-nowrap cursor-pointer ${
                activeTab === 'orders'
                  ? 'border-[#007A6E] text-[#007A6E]'
                  : 'border-transparent text-[#5C6360] hover:text-[#171918]'
              }`}
            >
              <ShoppingBag className="w-4 h-4" aria-hidden="true" />
              <span>Placed Orders ({orders.length})</span>
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('customers')}
              className={`inline-flex items-center gap-2 px-4 py-2.5 text-xs sm:text-sm font-semibold border-b-2 transition-colors whitespace-nowrap cursor-pointer ${
                activeTab === 'customers'
                  ? 'border-[#007A6E] text-[#007A6E]'
                  : 'border-transparent text-[#5C6360] hover:text-[#171918]'
              }`}
            >
              <Users className="w-4 h-4" aria-hidden="true" />
              <span>Customers ({customers.length})</span>
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('items')}
              className={`inline-flex items-center gap-2 px-4 py-2.5 text-xs sm:text-sm font-semibold border-b-2 transition-colors whitespace-nowrap cursor-pointer ${
                activeTab === 'items'
                  ? 'border-[#007A6E] text-[#007A6E]'
                  : 'border-transparent text-[#5C6360] hover:text-[#171918]'
              }`}
            >
              <Package className="w-4 h-4" aria-hidden="true" />
              <span>Items &amp; Catalog ({SNACKERGY_PRODUCTS.length})</span>
            </button>
          </div>

          {/* Main Scrollable Content */}
          <div className="flex-1 overflow-y-auto px-5 sm:px-6 py-4 space-y-4">
            {dataError && (
              <div className="p-3.5 rounded-xl bg-[#FEF2F2] border border-[#FECACA] text-xs text-[#991B1B]">
                {dataError}
              </div>
            )}

            {/* TAB 1: PLACED ORDERS */}
            {activeTab === 'orders' && (
              <div className="space-y-4">
                <div className="flex flex-col sm:flex-row gap-2.5">
                  <div className="relative flex-1">
                    <Search className="w-4 h-4 text-[#787F7C] absolute left-3 top-1/2 -translate-y-1/2" aria-hidden="true" />
                    <input
                      type="text"
                      value={orderSearch}
                      onChange={(e) => setOrderSearch(e.target.value)}
                      placeholder="Search order ID, customer name, phone, city, or item..."
                      className="w-full pl-9 pr-3.5 py-2 text-xs sm:text-sm bg-white border border-[#171918]/15 rounded-lg text-[#171918] focus:outline-none focus:border-[#007A6E]"
                    />
                  </div>
                  <select
                    value={statusFilter}
                    onChange={(e) => setStatusFilter(e.target.value as 'all' | OrderStatus)}
                    aria-label="Filter orders by status"
                    className="px-3 py-2 text-xs sm:text-sm bg-white border border-[#171918]/15 rounded-lg text-[#171918] focus:outline-none focus:border-[#007A6E]"
                  >
                    <option value="all">All Statuses</option>
                    {ORDER_STATUS_OPTIONS.map((status) => (
                      <option key={status} value={status}>
                        {status}
                      </option>
                    ))}
                  </select>
                </div>

                {loadingData && orders.length === 0 ? (
                  <p className="text-sm text-[#5C6360] py-10 text-center">Loading placed orders...</p>
                ) : filteredOrders.length === 0 ? (
                  <div className="py-12 text-center bg-white rounded-xl border border-[#171918]/10">
                    <ShoppingBag className="w-8 h-8 mx-auto text-[#9CA3AF] mb-2" aria-hidden="true" />
                    <p className="text-sm font-semibold text-[#171918]">No matching orders found</p>
                    <p className="text-xs text-[#5C6360] mt-1">
                      Orders placed by customers will appear here automatically.
                    </p>
                  </div>
                ) : (
                  <div className="space-y-3">
                    {filteredOrders.map((order) => (
                      <div
                        key={order.orderId}
                        className="p-4 sm:p-5 rounded-xl bg-white border border-[#171918]/10 space-y-3.5"
                      >
                        {/* Order Header Row */}
                        <div className="flex flex-wrap items-start justify-between gap-3 pb-3 border-b border-[#171918]/8">
                          <div>
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="font-mono text-sm font-bold text-[#007A6E]">
                                #{order.orderId}
                              </span>
                              <span className="text-xs text-[#5C6360] tabular-nums">
                                {formatDateTime(order.createdAt)}
                              </span>
                              <span className="text-[11px] font-medium px-2 py-0.5 rounded bg-[#EFECE5] text-[#171918]">
                                {order.paymentMethod === 'cod' ? 'Cash on Delivery' : 'UPI / Card'}
                              </span>
                            </div>
                            <p className="mt-1 text-xs text-[#4A504D]">
                              <strong className="text-[#171918]">{order.shipping.fullName}</strong> ·{' '}
                              <span className="font-mono">+91 {order.shipping.phone}</span>
                              {order.customerEmail ? ` · ${order.customerEmail}` : ''}
                            </p>
                            <p className="mt-0.5 text-xs text-[#5C6360] flex items-center gap-1">
                              <MapPin className="w-3 h-3 text-[#007A6E] shrink-0" aria-hidden="true" />
                              <span>
                                {order.shipping.address}, {order.shipping.city} —{' '}
                                <span className="font-mono">{order.shipping.pinCode}</span>
                              </span>
                            </p>
                          </div>

                          <div className="flex flex-wrap items-center gap-2">
                            <select
                              value={order.status}
                              disabled={updatingOrderId === order.orderId}
                              onChange={(e) => {
                                void handleStatusUpdate(order.orderId, e.target.value as OrderStatus);
                              }}
                              aria-label={`Order status for ${order.orderId}`}
                              className="px-2.5 py-1.5 text-xs font-medium bg-[#FAF9F6] border border-[#171918]/15 rounded-lg text-[#171918] focus:outline-none focus:border-[#007A6E] cursor-pointer disabled:opacity-50"
                            >
                              {ORDER_STATUS_OPTIONS.map((status) => (
                                <option key={status} value={status}>
                                  {status}
                                </option>
                              ))}
                            </select>

                            <button
                              type="button"
                              onClick={() => onOpenInvoice(order)}
                              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#007A6E] text-[#007A6E] text-xs font-semibold hover:bg-[#007A6E]/8 transition-colors cursor-pointer"
                            >
                              <Printer className="w-3.5 h-3.5" aria-hidden="true" />
                              <span>Invoice</span>
                            </button>

                            <span className="font-mono text-base font-bold text-[#171918] tabular-nums pl-1">
                              {formatINR(order.total)}
                            </span>
                          </div>
                        </div>

                        {/* Ordered Items Table */}
                        <div className="space-y-1.5">
                          <p className="text-[11px] font-semibold uppercase tracking-[0.06em] text-[#5C6360]">
                            Ordered Items ({order.items.reduce((s, i) => s + i.quantity, 0)})
                          </p>
                          <div className="divide-y divide-[#171918]/8 rounded-lg border border-[#171918]/8 bg-[#FAF9F6]">
                            {order.items.map((item) => (
                              <div
                                key={item.lineId}
                                className="px-3 py-2 flex items-start justify-between gap-3 text-xs"
                              >
                                <div className="min-w-0">
                                  <p className="font-semibold text-[#171918]">
                                    {item.quantity}× {item.name}{' '}
                                    <span className="font-normal text-[#5C6360]">
                                      ({item.packLabel})
                                    </span>
                                  </p>
                                  {item.customMixSummary && (
                                    <p className="text-[11px] text-[#007A6E] mt-0.5">
                                      Mix: {item.customMixSummary}
                                    </p>
                                  )}
                                </div>
                                <span className="font-mono tabular-nums font-medium text-[#171918] shrink-0">
                                  {formatINR(item.unitPrice * item.quantity)}
                                </span>
                              </div>
                            ))}
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}

            {/* TAB 2: CUSTOMERS */}
            {activeTab === 'customers' && (
              <div className="space-y-4">
                <div className="relative">
                  <Search className="w-4 h-4 text-[#787F7C] absolute left-3 top-1/2 -translate-y-1/2" aria-hidden="true" />
                  <input
                    type="text"
                    value={customerSearch}
                    onChange={(e) => setCustomerSearch(e.target.value)}
                    placeholder="Search customer name, Gmail, mobile number, city, or PIN..."
                    className="w-full pl-9 pr-3.5 py-2 text-xs sm:text-sm bg-white border border-[#171918]/15 rounded-lg text-[#171918] focus:outline-none focus:border-[#007A6E]"
                  />
                </div>

                {loadingData && customers.length === 0 ? (
                  <p className="text-sm text-[#5C6360] py-10 text-center">Loading customers...</p>
                ) : filteredCustomers.length === 0 ? (
                  <div className="py-12 text-center bg-white rounded-xl border border-[#171918]/10">
                    <Users className="w-8 h-8 mx-auto text-[#9CA3AF] mb-2" aria-hidden="true" />
                    <p className="text-sm font-semibold text-[#171918]">No customers found</p>
                  </div>
                ) : (
                  <div className="overflow-x-auto bg-white rounded-xl border border-[#171918]/10">
                    <table className="w-full text-left border-collapse text-xs">
                      <thead>
                        <tr className="border-b border-[#171918]/10 bg-[#FAF9F6] text-[11px] uppercase tracking-[0.06em] text-[#5C6360]">
                          <th className="py-3 px-4 font-semibold">Customer</th>
                          <th className="py-3 px-4 font-semibold">Contact</th>
                          <th className="py-3 px-4 font-semibold">Saved Delivery Address</th>
                          <th className="py-3 px-4 font-semibold text-right">Orders</th>
                          <th className="py-3 px-4 font-semibold text-right">Total Spent</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#171918]/8">
                        {filteredCustomers.map((customer) => {
                          const stats = customerOrderStats.get(customer.uid);
                          const displayPhone = customer.savedShipping?.phone || customer.phone;
                          return (
                            <tr key={customer.uid} className="hover:bg-[#FAF9F6]/70">
                              <td className="py-3.5 px-4 align-top">
                                <p className="font-semibold text-[#171918]">
                                  {customer.savedShipping?.fullName || customer.displayName}
                                </p>
                                <p className="text-[11px] text-[#5C6360] mt-0.5 capitalize">
                                  {customer.authProvider} login · Joined {formatDateTime(customer.createdAt)}
                                </p>
                              </td>
                              <td className="py-3.5 px-4 align-top space-y-0.5">
                                {customer.email && (
                                  <p className="text-[#171918] break-all">{customer.email}</p>
                                )}
                                {displayPhone ? (
                                  <p className="font-mono text-[#4A504D]">+91 {displayPhone}</p>
                                ) : (
                                  <p className="text-[#787F7C]">No phone saved</p>
                                )}
                              </td>
                              <td className="py-3.5 px-4 align-top max-w-xs">
                                {customer.savedShipping ? (
                                  <p className="text-[#4A504D] leading-relaxed">
                                    {customer.savedShipping.address}, {customer.savedShipping.city} —{' '}
                                    <span className="font-mono text-[#171918]">
                                      {customer.savedShipping.pinCode}
                                    </span>
                                  </p>
                                ) : (
                                  <span className="text-[#787F7C]">Not registered yet</span>
                                )}
                              </td>
                              <td className="py-3.5 px-4 align-top text-right font-mono tabular-nums font-semibold text-[#171918]">
                                {stats?.orderCount ?? 0}
                              </td>
                              <td className="py-3.5 px-4 align-top text-right font-mono tabular-nums font-semibold text-[#007A6E]">
                                {formatINR(stats?.totalSpent ?? 0)}
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            )}

            {/* TAB 3: ITEMS & CATALOG DETAILS */}
            {activeTab === 'items' && (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
                {SNACKERGY_PRODUCTS.map((product) => {
                  const sales = itemSalesMap.get(product.id);
                  return (
                    <div
                      key={product.id}
                      className="p-4 rounded-xl bg-white border border-[#171918]/10 flex flex-col justify-between gap-3"
                    >
                      <div className="flex items-start gap-3.5">
                        <div className="w-16 h-16 rounded-xl overflow-hidden bg-[#ECE8DF] border border-[#171918]/8 shrink-0 flex items-center justify-center">
                          {product.image ? (
                            <img
                              src={product.image}
                              alt={product.name}
                              className="w-full h-full object-cover"
                            />
                          ) : (
                            <span className="font-mono text-xs font-bold text-[#007A6E]">12×</span>
                          )}
                        </div>
                        <div className="min-w-0 flex-1">
                          <div className="flex items-start justify-between gap-2">
                            <h3 className="text-sm font-bold text-[#171918] leading-snug">
                              {product.name}
                            </h3>
                            <span className="font-mono text-xs font-semibold text-[#007A6E] shrink-0">
                              {formatINR(product.price)}
                            </span>
                          </div>
                          <p className="text-[11px] text-[#5C6360] mt-0.5">
                            {product.nutrition.protein}g protein · {product.nutrition.calories} kcal ·{' '}
                            {product.nutrition.addedSugar}g added sugar · {product.nutrition.servingSize} · Stock:{' '}
                            <span className="font-mono text-[#171918]">{product.stock}</span>
                          </p>
                          <div className="mt-2 flex flex-wrap gap-1.5">
                            {product.packOptions.map((pack) => (
                              <span
                                key={pack.id}
                                className="text-[11px] font-mono px-2 py-0.5 rounded bg-[#FAF9F6] border border-[#171918]/10 text-[#171918]"
                              >
                                {pack.label}: {formatINR(pack.price)}
                              </span>
                            ))}
                          </div>
                        </div>
                      </div>

                      <div className="pt-3 border-t border-[#171918]/8 flex flex-wrap items-center justify-between gap-2 text-xs">
                        <div className="text-[#5C6360]">
                          Packs sold:{' '}
                          <strong className="font-mono text-[#171918] tabular-nums">
                            {sales?.unitsSold ?? 0}
                          </strong>
                          {sales && sales.packBreakdown.size > 0 && (
                            <span className="ml-1.5 text-[11px]">
                              (
                              {Array.from(sales.packBreakdown.entries())
                                .map(([label, qty]) => `${qty}× ${label}`)
                                .join(', ')}
                              )
                            </span>
                          )}
                        </div>
                        <span className="font-mono font-bold text-[#007A6E] tabular-nums">
                          {formatINR(sales?.revenue ?? 0)}
                        </span>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
