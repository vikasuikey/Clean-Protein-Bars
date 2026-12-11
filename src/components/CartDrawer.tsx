import { useEffect, useState, type FormEvent } from 'react';
import type { User } from 'firebase/auth';
import {
  ArrowLeft,
  CheckCircle2,
  Clock,
  LogOut,
  MapPin,
  Minus,
  Pencil,
  Plus,
  Printer,
  ShoppingBag,
  Trash2,
  Truck,
  UserCheck,
  X,
} from 'lucide-react';
import {
  FREE_SHIPPING_THRESHOLD,
  NEW_CUSTOMER_PROMO_CODE,
  STANDARD_SHIPPING_FEE,
  formatINR,
  type Product,
  type PromoOffer,
} from '../data/products';
import {
  buildOrderShipmentsForPin,
  estimateCartDeliveryForPin,
  inferCityFromPinCode,
  isValidIndianPinCode,
  resolveProductAvailabilityForPin,
  type WarehouseLocation,
} from '../lib/deliveryEstimator';
import {
  generateSandboxTransactionId,
  getRazorpayKeyStatus,
  launchRazorpayCheckout,
} from '../lib/paymentGateway';
import type {
  CartItem,
  OrderRecord,
  OrderShipment,
  PaymentGatewayConfig,
  PaymentMethod,
  PaymentVerificationResult,
  ShippingDetails,
} from '../types/cart';
import { PaymentGatewayModal } from './PaymentGatewayModal';

interface CartDrawerProps {
  isOpen: boolean;
  isAuthModalOpen: boolean;
  items: CartItem[];
  catalogProducts: Product[];
  promoCode: string | null;
  promoOffers: PromoOffer[];
  paymentGatewayConfig: PaymentGatewayConfig;
  warehouses: WarehouseLocation[];
  crossWhFallback: boolean;
  deliveryPinCode: string;
  onChangeDeliveryPinCode: (pin: string) => void;
  isNewCustomer: boolean;
  user: User | null;
  savedCustomerShipping: ShippingDetails | null;
  customerProfileFallback: { fullName: string; phone: string } | null;
  customerProfileLoading: boolean;
  autoAdvanceCheckout: boolean;
  onAutoAdvanceConsumed: () => void;
  onRequestCheckoutAuth: (orderTotal: number, itemCount: number) => void;
  onSignOut: () => void;
  onSaveCustomerDetails: (shipping: ShippingDetails) => Promise<ShippingDetails>;
  onClose: () => void;
  onUpdateQuantity: (lineId: string, delta: number) => void;
  onRemoveItem: (lineId: string) => void;
  onApplyPromo: (code: string | null) => void;
  onPlaceOrder: (order: OrderRecord) => Promise<void>;
  onOpenInvoice: (order: OrderRecord) => void;
}

type DrawerStep = 'bag' | 'checkout' | 'confirmed';

export function CartDrawer({
  isOpen,
  isAuthModalOpen,
  items,
  catalogProducts,
  promoCode,
  promoOffers,
  paymentGatewayConfig,
  warehouses,
  crossWhFallback,
  deliveryPinCode,
  onChangeDeliveryPinCode,
  isNewCustomer,
  user,
  savedCustomerShipping,
  customerProfileFallback,
  customerProfileLoading,
  autoAdvanceCheckout,
  onAutoAdvanceConsumed,
  onRequestCheckoutAuth,
  onSignOut,
  onSaveCustomerDetails,
  onClose,
  onUpdateQuantity,
  onRemoveItem,
  onApplyPromo,
  onPlaceOrder,
  onOpenInvoice,
}: CartDrawerProps) {
  const [step, setStep] = useState<DrawerStep>('bag');
  const [promoInput, setPromoInput] = useState('');
  const [promoError, setPromoError] = useState<string | null>(null);
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('upi-card');
  const [shipping, setShipping] = useState<ShippingDetails>({
    fullName: '',
    phone: '',
    address: '',
    city: '',
    pinCode: '',
  });
  const [isEditingDelivery, setIsEditingDelivery] = useState(false);
  const [savingCustomerDetails, setSavingCustomerDetails] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [submittingOrder, setSubmittingOrder] = useState(false);
  const [confirmedOrder, setConfirmedOrder] = useState<OrderRecord | null>(null);
  const [pendingSandboxPayment, setPendingSandboxPayment] = useState<{
    orderId: string;
    shipping: ShippingDetails;
    fallbackNotice?: string | null;
  } | null>(null);
  const [failedOrderSave, setFailedOrderSave] = useState<{
    orderId: string;
    shipping: ShippingDetails;
    paymentResult: PaymentVerificationResult;
  } | null>(null);

  const razorpayStatus = getRazorpayKeyStatus();
  const isRazorpayActive =
    paymentGatewayConfig.provider === 'razorpay' && razorpayStatus.configured;

  useEffect(() => {
    if (!paymentGatewayConfig.onlineEnabled && paymentGatewayConfig.codEnabled) {
      setPaymentMethod('cod');
    } else if (paymentGatewayConfig.onlineEnabled && !paymentGatewayConfig.codEnabled) {
      setPaymentMethod('upi-card');
    }
  }, [paymentGatewayConfig.onlineEnabled, paymentGatewayConfig.codEnabled]);

  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      if (
        pendingSandboxPayment ||
        isAuthModalOpen ||
        document.body.classList.contains('invoice-preview-open')
      ) {
        return;
      }
      onClose();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose, pendingSandboxPayment, isAuthModalOpen]);

  useEffect(() => {
    if (!isOpen && step === 'confirmed') {
      setStep('bag');
      setConfirmedOrder(null);
    }
  }, [isOpen, step]);

  // Automatically jump into checkout immediately after Google / Phone OTP login completes
  useEffect(() => {
    if (isOpen && user && autoAdvanceCheckout && items.length > 0) {
      setStep('checkout');
      onAutoAdvanceConsumed();
    }
  }, [isOpen, user, autoAdvanceCheckout, items.length, onAutoAdvanceConsumed]);

  // Auto-fill from saved Firestore/local customer profile, Gmail/Phone auth info, and storefront PIN code
  useEffect(() => {
    if (!user) {
      setShipping({
        fullName: '',
        phone: '',
        address: '',
        city: '',
        pinCode: '',
      });
      setIsEditingDelivery(false);
      setFormError(null);
      setFailedOrderSave(null);
      return;
    }

    if (savedCustomerShipping) {
      setShipping({ ...savedCustomerShipping });
      setIsEditingDelivery(false);
      setFormError(null);
      return;
    }

    // Format a clean fallback name from Gmail address if displayName is empty
    const emailDerivedName = user.email
      ? user.email
          .split('@')[0]
          .replace(/[._-]+/g, ' ')
          .replace(/\d+$/g, '')
          .trim()
          .replace(/\b\w/g, (c) => c.toUpperCase())
      : '';
    const resolvedName =
      customerProfileFallback?.fullName?.trim() ||
      user.displayName?.trim() ||
      emailDerivedName;
    const resolvedPhone =
      customerProfileFallback?.phone?.replace(/\D/g, '').slice(-10) ||
      (user.phoneNumber ? user.phoneNumber.replace(/\D/g, '').slice(-10) : '');
    const resolvedPin = isValidIndianPinCode(deliveryPinCode) ? deliveryPinCode : '';
    const resolvedCity = resolvedPin ? inferCityFromPinCode(resolvedPin) || '' : '';

    setShipping((prev) => ({
      fullName: prev.fullName || resolvedName,
      phone: prev.phone || resolvedPhone,
      address: prev.address,
      city: prev.city || resolvedCity,
      pinCode: prev.pinCode || resolvedPin,
    }));
  }, [
    user,
    savedCustomerShipping,
    customerProfileFallback,
    customerProfileLoading,
    deliveryPinCode,
  ]);

  // If user signs out or bag becomes empty while on checkout step, return to bag
  useEffect(() => {
    if ((!user || items.length === 0) && step === 'checkout') {
      setStep('bag');
    }
  }, [user, items.length, step]);

  if (!isOpen) return null;

  const activePromos = promoOffers.filter((p) => p.active);
  const subtotal = items.reduce((sum, item) => sum + item.unitPrice * item.quantity, 0);
  const totalItemCount = items.reduce((acc, i) => acc + i.quantity, 0);
  const promoRule = promoCode
    ? activePromos.find((p) => p.code.toUpperCase() === promoCode.toUpperCase())
    : undefined;
  const promoApplicable = Boolean(promoRule && subtotal >= promoRule.minOrder);
  const discount = promoApplicable && promoRule ? Math.round((subtotal * promoRule.discountPercent) / 100) : 0;
  const discountedSubtotal = Math.max(0, subtotal - discount);
  const qualifiesFreeShipping =
    discountedSubtotal >= FREE_SHIPPING_THRESHOLD ||
    items.some((item) => item.productId === 'variety-pack-8' || item.productId === 'monthly-club-12');
  const shippingFee = items.length === 0 || qualifiesFreeShipping ? 0 : STANDARD_SHIPPING_FEE;
  const total = discountedSubtotal + shippingFee;
  const amountToFreeShipping = Math.max(0, FREE_SHIPPING_THRESHOLD - discountedSubtotal);
  const activeCheckoutPin =
    savedCustomerShipping && !isEditingDelivery
      ? savedCustomerShipping.pinCode
      : shipping.pinCode || deliveryPinCode;
  const cartProductsForEta = items
    .map((item) => catalogProducts.find((p) => p.id === item.productId))
    .filter((p): p is Product => Boolean(p));
  const cartDeliverySummary = estimateCartDeliveryForPin(
    cartProductsForEta,
    activeCheckoutPin,
    warehouses,
    crossWhFallback
  );
  const checkoutDeliveryEta = cartDeliverySummary?.estimate ?? null;
  const plannedShipments = isValidIndianPinCode(activeCheckoutPin)
    ? buildOrderShipmentsForPin(
        'PREVIEW',
        items,
        catalogProducts,
        activeCheckoutPin,
        warehouses,
        crossWhFallback
      )
    : [];
  const unavailableCartItems = isValidIndianPinCode(activeCheckoutPin)
    ? items.filter((item) => {
        const prod = catalogProducts.find((p) => p.id === item.productId);
        if (!prod) return false;
        const avail = resolveProductAvailabilityForPin(
          prod,
          activeCheckoutPin,
          warehouses,
          crossWhFallback
        );
        return !avail.available;
      })
    : [];

  const handleProceedToCheckout = () => {
    if (!user) {
      onRequestCheckoutAuth(total, totalItemCount);
      return;
    }
    setStep('checkout');
  };

  const handlePromoSubmit = (e: FormEvent) => {
    e.preventDefault();
    const normalized = promoInput.trim().toUpperCase();
    setPromoError(null);

    if (!normalized) return;
    const rule = activePromos.find((p) => p.code.toUpperCase() === normalized);
    if (!rule) {
      const sampleCodes = activePromos
        .slice(0, 2)
        .map((p) => p.code)
        .join(' or ');
      setPromoError(
        sampleCodes
          ? `Code not active or recognized. Try ${sampleCodes}.`
          : 'Promo code is not active right now.'
      );
      return;
    }
    if (subtotal < rule.minOrder) {
      setPromoError(`Add ${formatINR(rule.minOrder - subtotal)} more to use ${normalized}.`);
      return;
    }
    onApplyPromo(normalized);
    setPromoInput('');
  };

  const validateShipping = (details: ShippingDetails): ShippingDetails | null => {
    const digitsOnlyPhone = details.phone.replace(/\D/g, '');
    const digitsOnlyPin = details.pinCode.replace(/\D/g, '');

    if (!details.fullName.trim() || !details.address.trim() || !details.city.trim()) {
      setFormError('Please fill in your name, delivery address, and city.');
      return null;
    }
    if (details.address.trim().length < 3) {
      setFormError('Please enter a complete street address / flat & landmark.');
      return null;
    }
    if (digitsOnlyPhone.length < 10) {
      setFormError('Please enter a valid 10-digit Indian mobile number.');
      return null;
    }
    if (digitsOnlyPin.length !== 6) {
      setFormError('Please enter a valid 6-digit Indian PIN code.');
      return null;
    }

    return {
      fullName: details.fullName.trim(),
      phone: digitsOnlyPhone.slice(-10),
      address: details.address.trim(),
      city: details.city.trim(),
      pinCode: digitsOnlyPin,
    };
  };

  const handleSaveCustomerClick = async () => {
    setFormError(null);
    if (!user) {
      onRequestCheckoutAuth(total, totalItemCount);
      return;
    }
    const validated = validateShipping(shipping);
    if (!validated) return;

    setSavingCustomerDetails(true);
    try {
      const saved = await onSaveCustomerDetails(validated);
      setShipping(saved);
      setIsEditingDelivery(false);
    } catch {
      setFormError('Could not save your customer details right now. Please try again.');
    } finally {
      setSavingCustomerDetails(false);
    }
  };

  const finalizeOrderPlacement = async (
    orderId: string,
    validatedShipping: ShippingDetails,
    paymentResult: PaymentVerificationResult
  ) => {
    const orderShipments: OrderShipment[] = buildOrderShipmentsForPin(
      orderId,
      items,
      catalogProducts,
      validatedShipping.pinCode,
      warehouses,
      crossWhFallback
    ).map((sh) => ({
      shipmentId: sh.shipmentId,
      warehouseId: sh.warehouseId,
      warehouseName: sh.warehouseName,
      warehouseCity: sh.warehouseCity,
      warehousePinCode: sh.warehousePinCode,
      etaLabel: sh.etaLabel,
      expectedDateLabel: sh.expectedDateLabel,
      status: sh.status,
      itemLineIds: sh.itemLineIds,
      itemsSummary: sh.itemsSummary,
    }));

    const newOrder: OrderRecord = {
      orderId,
      userId: user?.uid,
      customerEmail: user?.email || undefined,
      createdAt: new Date().toISOString(),
      status: 'Confirmed — Preparing Shipment',
      paymentMethod,
      paymentStatus: paymentResult.paymentStatus,
      paymentGateway: paymentResult.paymentGateway,
      paymentMode: paymentResult.paymentMode,
      paymentTransactionId: paymentResult.paymentTransactionId,
      paymentInstrument: paymentResult.paymentInstrument,
      items: [...items],
      shipments: orderShipments.length > 0 ? orderShipments : undefined,
      subtotal,
      discount,
      promoCode: promoApplicable ? promoCode : null,
      shippingFee,
      total,
      shipping: validatedShipping,
    };

    setSubmittingOrder(true);
    setFormError(null);
    try {
      await onPlaceOrder(newOrder);
      setFailedOrderSave(null);
      setIsEditingDelivery(false);
      setConfirmedOrder(newOrder);
      setStep('confirmed');
    } catch (err) {
      setFailedOrderSave({
        orderId,
        shipping: validatedShipping,
        paymentResult,
      });
      let detail = '';
      let diagNote = '';
      if (err instanceof Error && err.message) {
        try {
          const parsed = JSON.parse(err.message) as {
            error?: string;
            path?: string;
            authInfo?: { emailVerified?: boolean | null; providerInfo?: { providerId?: string }[] };
          };
          detail = parsed.error || err.message;
          const provider = parsed.authInfo?.providerInfo?.[0]?.providerId ?? 'none';
          diagNote = ` (${parsed.path ?? 'orders'} · ${provider} · verified:${String(parsed.authInfo?.emailVerified ?? false)})`;
        } catch {
          detail = err.message;
        }
      }
      const lower = detail.toLowerCase();
      if (lower.includes('quota')) {
        setFormError(
          'Daily database write quota exceeded. Your payment was captured — please retry after quota resets.'
        );
      } else if (lower.includes('permission')) {
        setFormError(
          `Payment succeeded, but saving was blocked by session/permissions${diagNote}. Click Retry Saving Order below.`
        );
      } else {
        setFormError(
          `Payment succeeded, but saving the order hit a network issue${diagNote}. Click Retry Saving Order below (no re-payment needed).`
        );
      }
    } finally {
      setPendingSandboxPayment(null);
      setSubmittingOrder(false);
    }
  };

  const handleCheckoutSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setFormError(null);

    if (!user) {
      onRequestCheckoutAuth(total, totalItemCount);
      return;
    }

    const activeShipping =
      savedCustomerShipping && !isEditingDelivery ? savedCustomerShipping : shipping;
    const validated = validateShipping(activeShipping);
    if (!validated) return;

    const blockedItems = items.filter((item) => {
      const prod = catalogProducts.find((p) => p.id === item.productId);
      if (!prod) return false;
      const avail = resolveProductAvailabilityForPin(
        prod,
        validated.pinCode,
        warehouses,
        crossWhFallback
      );
      return !avail.available;
    });
    if (blockedItems.length > 0) {
      setFormError(
        `${blockedItems.map((i) => i.shortName).join(', ')} is currently out of stock for PIN ${validated.pinCode}. Remove the item or choose another delivery PIN.`
      );
      return;
    }

    const randomCode = Math.floor(100000 + Math.random() * 900000);
    const orderId = `SNK-${randomCode}`;

    if (paymentMethod === 'cod') {
      await finalizeOrderPlacement(orderId, validated, {
        paymentStatus: 'cod_pending',
        paymentGateway: 'cod',
        paymentMode: 'test',
        paymentTransactionId: generateSandboxTransactionId('cod_ref'),
        paymentInstrument: 'Cash on Delivery',
      });
      return;
    }

    // Online payment via Razorpay Test/Live SDK when configured and enabled
    if (isRazorpayActive) {
      setSubmittingOrder(true);
      try {
        const paymentResult = await launchRazorpayCheckout({
          orderId,
          amountInr: total,
          customerName: validated.fullName,
          customerPhone: validated.phone,
          customerEmail: user.email,
          config: paymentGatewayConfig,
        });
        await finalizeOrderPlacement(orderId, validated, paymentResult);
      } catch (error) {
        const message = error instanceof Error ? error.message : 'Payment failed.';
        if (message === 'PAYMENT_CANCELLED') {
          setFormError('Payment window was closed before completion. You can retry anytime.');
        } else {
          setFormError(message);
        }
      } finally {
        setSubmittingOrder(false);
      }
      return;
    }

    // Default: Built-in Free Sandbox Payment Gateway (works instantly with zero API keys)
    const fallbackNotice =
      paymentGatewayConfig.provider === 'razorpay' && !razorpayStatus.configured
        ? 'Razorpay key not set in environment yet — running built-in Free Sandbox Gateway.'
        : null;

    setPendingSandboxPayment({
      orderId,
      shipping: validated,
      fallbackNotice,
    });
  };

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-[#151B19]/55 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-label="Shopping bag and checkout"
      onClick={onClose}
    >
      <div
        className="w-full max-w-md bg-[#FAF9F6] h-full shadow-2xl border-l border-[#171918]/12 flex flex-col"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Drawer Header */}
        <div className="px-6 h-16 border-b border-[#171918]/10 flex items-center justify-between gap-4 shrink-0">
          <div className="flex items-center gap-2.5">
            {step === 'checkout' && (
              <button
                type="button"
                onClick={() => setStep('bag')}
                aria-label="Back to bag"
                className="p-1.5 -ml-1.5 rounded-md text-[#171918] hover:bg-[#171918]/5 cursor-pointer"
              >
                <ArrowLeft className="w-4 h-4" />
              </button>
            )}
            <h2 className="font-display text-lg font-bold text-[#171918]">
              {step === 'bag' && `Your Bag (${items.reduce((acc, i) => acc + i.quantity, 0)})`}
              {step === 'checkout' && 'Delivery & Payment'}
              {step === 'confirmed' && 'Order Confirmed'}
            </h2>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close shopping bag"
            className="p-2 rounded-lg text-[#5C6360] hover:text-[#171918] hover:bg-[#171918]/5 transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* STEP 1: SHOPPING BAG */}
        {step === 'bag' && (
          <>
            {items.length > 0 && (
              <div className="px-6 py-3 bg-[#EFECE5] border-b border-[#171918]/8 text-xs">
                <div className="flex items-center justify-between gap-2 text-[#171918] font-medium">
                  <span>
                    {qualifiesFreeShipping
                      ? 'Unlocked: Free pan-India express shipping'
                      : `Add ${formatINR(amountToFreeShipping)} more for free shipping`}
                  </span>
                  <span className="font-mono tabular-nums text-[#007A6E]">
                    {qualifiesFreeShipping
                      ? '100%'
                      : `${Math.min(100, Math.round((discountedSubtotal / FREE_SHIPPING_THRESHOLD) * 100))}%`}
                  </span>
                </div>
                <div className="mt-2 h-1.5 w-full rounded-full bg-[#171918]/10 overflow-hidden">
                  <div
                    className="h-full bg-[#007A6E] transition-all duration-300"
                    style={{
                      width: `${
                        qualifiesFreeShipping
                          ? 100
                          : Math.min(100, (discountedSubtotal / FREE_SHIPPING_THRESHOLD) * 100)
                      }%`,
                    }}
                  />
                </div>
              </div>
            )}

            <div className="flex-1 overflow-y-auto px-6 py-5">
              {items.length === 0 ? (
                <div className="h-full flex flex-col items-center justify-center text-center py-12">
                  <ShoppingBag className="w-10 h-10 text-[#9CA3AF] mb-3" aria-hidden="true" />
                  <p className="font-display text-lg font-semibold text-[#171918]">
                    Your bag is empty
                  </p>
                  <p className="mt-1 text-sm text-[#5C6360] max-w-[26ch]">
                    Start with a single protein bar or build a 12-bar box to save 33%.
                  </p>
                  <button
                    type="button"
                    onClick={onClose}
                    className="mt-6 px-5 py-2.5 rounded-lg bg-[#007A6E] text-white text-sm font-semibold hover:bg-[#00635A] transition-colors cursor-pointer"
                  >
                    Explore Flavors
                  </button>
                </div>
              ) : (
                <ul className="divide-y divide-[#171918]/10">
                  {items.map((item) => (
                    <li key={item.lineId} className="py-4 first:pt-0 flex gap-4">
                      <div className="w-20 h-20 rounded-xl overflow-hidden bg-[#ECE8DF] border border-[#171918]/8 shrink-0 flex items-center justify-center">
                        {item.image ? (
                          <img
                            src={item.image}
                            alt={item.name}
                            referrerPolicy="no-referrer"
                            className="w-full h-full object-cover"
                          />
                        ) : (
                          <div className="w-full h-full bg-[#006B60] text-[#FAF9F6] flex flex-col items-center justify-center p-2 text-center">
                            <span className="font-mono text-[10px]">12×</span>
                            <span className="text-[10px] font-semibold leading-tight mt-0.5">
                              Custom Box
                            </span>
                          </div>
                        )}
                      </div>

                      <div className="flex-1 min-w-0">
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <h3 className="text-sm font-semibold text-[#171918] leading-snug">
                              {item.name}
                            </h3>
                            <p className="text-xs text-[#5C6360] mt-0.5">{item.packLabel}</p>
                            {item.customMixSummary && (
                              <p className="text-[11px] text-[#007A6E] mt-1 leading-snug">
                                {item.customMixSummary}
                              </p>
                            )}
                          </div>
                          <button
                            type="button"
                            onClick={() => onRemoveItem(item.lineId)}
                            aria-label={`Remove ${item.name}`}
                            className="p-1 text-[#787F7C] hover:text-[#B91C1C] transition-colors cursor-pointer"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>

                        <div className="mt-3 flex items-center justify-between gap-2">
                          <div className="inline-flex items-center border border-[#171918]/15 rounded-md bg-white">
                            <button
                              type="button"
                              onClick={() => onUpdateQuantity(item.lineId, -1)}
                              aria-label={`Decrease quantity of ${item.name}`}
                              className="w-7 h-7 flex items-center justify-center text-[#171918] hover:bg-[#171918]/5 cursor-pointer"
                            >
                              <Minus className="w-3 h-3" />
                            </button>
                            <span className="w-7 text-center font-mono text-xs font-medium tabular-nums">
                              {item.quantity}
                            </span>
                            <button
                              type="button"
                              onClick={() => onUpdateQuantity(item.lineId, 1)}
                              aria-label={`Increase quantity of ${item.name}`}
                              className="w-7 h-7 flex items-center justify-center text-[#171918] hover:bg-[#171918]/5 cursor-pointer"
                            >
                              <Plus className="w-3 h-3" />
                            </button>
                          </div>

                          <span className="font-mono text-sm font-semibold text-[#171918] tabular-nums">
                            {formatINR(item.unitPrice * item.quantity)}
                          </span>
                        </div>
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </div>

            {items.length > 0 && (
              <div className="p-6 border-t border-[#171918]/10 bg-white space-y-4 shrink-0">
                {/* Promo Code Input */}
                <div>
                  {promoCode && promoApplicable && promoRule ? (
                    <div className="flex items-center justify-between px-3 py-2 rounded-lg bg-[#007A6E]/8 text-xs">
                      <span className="text-[#00635A] font-medium">
                        Promo <strong className="font-mono">{promoCode}</strong> applied (
                        {promoRule.label})
                      </span>
                      <button
                        type="button"
                        onClick={() => onApplyPromo(null)}
                        className="text-[#5C6360] hover:text-[#171918] underline cursor-pointer"
                      >
                        Remove
                      </button>
                    </div>
                  ) : (
                    <form onSubmit={handlePromoSubmit} className="flex gap-2">
                      <input
                        type="text"
                        value={promoInput}
                        onChange={(e) => setPromoInput(e.target.value)}
                        placeholder={
                          activePromos[0]
                            ? `Promo code (try ${activePromos[0].code})`
                            : 'Enter promo code'
                        }
                        aria-label="Promo code"
                        className="flex-1 px-3 py-2 text-xs bg-[#FAF9F6] border border-[#171918]/15 rounded-lg text-[#171918] uppercase placeholder:normal-case focus:outline-none focus:border-[#007A6E]"
                      />
                      <button
                        type="submit"
                        className="px-3.5 py-2 text-xs font-semibold rounded-lg border border-[#171918]/20 text-[#171918] hover:bg-[#171918] hover:text-white transition-colors cursor-pointer"
                      >
                        Apply
                      </button>
                    </form>
                  )}
                  {promoError && <p className="mt-1.5 text-xs text-[#B91C1C]">{promoError}</p>}
                </div>

                {/* Totals */}
                <div className="space-y-2 text-sm pt-1">
                  <div className="flex justify-between text-[#5C6360]">
                    <span>Subtotal</span>
                    <span className="font-mono tabular-nums text-[#171918]">{formatINR(subtotal)}</span>
                  </div>
                  {discount > 0 && (
                    <div className="flex justify-between text-[#007A6E]">
                      <span>Discount ({promoCode})</span>
                      <span className="font-mono tabular-nums">−{formatINR(discount)}</span>
                    </div>
                  )}
                  <div className="flex justify-between text-[#5C6360]">
                    <span>Shipping</span>
                    <span className="font-mono tabular-nums text-[#171918]">
                      {shippingFee === 0 ? 'Free' : formatINR(shippingFee)}
                    </span>
                  </div>
                  <div className="flex justify-between pt-2.5 border-t border-[#171918]/10 text-base font-bold text-[#171918]">
                    <span>Total</span>
                    <span className="font-mono tabular-nums">{formatINR(total)}</span>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={handleProceedToCheckout}
                  className="w-full h-12 rounded-lg bg-[#007A6E] text-white text-sm font-semibold hover:bg-[#00635A] active:scale-[0.99] transition-all cursor-pointer"
                >
                  Proceed to Checkout · {formatINR(total)}
                </button>
                {!user && (
                  <p className="text-[11px] text-center text-[#5C6360]">
                    New customers automatically get 20% off ({NEW_CUSTOMER_PROMO_CODE}) after signing in
                  </p>
                )}
              </div>
            )}
          </>
        )}

        {/* STEP 2: CHECKOUT FORM (UPI/CARD OR COD) */}
        {step === 'checkout' && (
          <form onSubmit={handleCheckoutSubmit} className="flex-1 flex flex-col overflow-hidden">
            <div className="flex-1 overflow-y-auto px-6 py-5 space-y-5">
              {user && (
                <div className="px-3.5 py-2.5 rounded-xl bg-white border border-[#171918]/10 flex items-center justify-between gap-2 text-xs">
                  <div className="min-w-0">
                    <p className="text-[#5C6360]">Signed in as</p>
                    <p className="font-semibold text-[#171918] truncate">
                      {user.email || user.phoneNumber || user.displayName || 'Verified Customer'}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={onSignOut}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md text-[#5C6360] hover:text-[#171918] hover:bg-[#171918]/5 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    <LogOut className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Switch</span>
                  </button>
                </div>
              )}

              <div>
                <div className="flex items-center justify-between gap-2 mb-2.5">
                  <p className="text-xs font-semibold text-[#171918]">Payment Method</p>
                  {paymentMethod === 'upi-card' && (
                    <span className="text-[10px] font-mono font-semibold px-2 py-0.5 rounded bg-[#FFFBEB] text-[#92400E] border border-[#FDE68A]">
                      {isRazorpayActive
                        ? razorpayStatus.mode === 'live'
                          ? 'RAZORPAY LIVE'
                          : 'RAZORPAY TEST'
                        : 'SANDBOX TEST MODE'}
                    </span>
                  )}
                </div>
                <div
                  className={`grid gap-2.5 ${
                    paymentGatewayConfig.onlineEnabled && paymentGatewayConfig.codEnabled
                      ? 'grid-cols-2'
                      : 'grid-cols-1'
                  }`}
                >
                  {paymentGatewayConfig.onlineEnabled && (
                    <button
                      type="button"
                      onClick={() => setPaymentMethod('upi-card')}
                      className={`p-3 rounded-xl border text-left transition-all cursor-pointer ${
                        paymentMethod === 'upi-card'
                          ? 'border-[#007A6E] bg-[#007A6E]/[0.06]'
                          : 'border-[#171918]/12 bg-white'
                      }`}
                    >
                      <p className="text-xs font-semibold text-[#171918]">UPI / Card / Netbanking</p>
                      <p className="text-[11px] text-[#5C6360] mt-0.5">
                        {isRazorpayActive
                          ? razorpayStatus.mode === 'live'
                            ? 'Razorpay · Instant'
                            : 'Razorpay · Free Test Mode'
                          : 'Free Sandbox · Test Mode'}
                      </p>
                    </button>
                  )}
                  {paymentGatewayConfig.codEnabled && (
                    <button
                      type="button"
                      onClick={() => setPaymentMethod('cod')}
                      className={`p-3 rounded-xl border text-left transition-all cursor-pointer ${
                        paymentMethod === 'cod'
                          ? 'border-[#007A6E] bg-[#007A6E]/[0.06]'
                          : 'border-[#171918]/12 bg-white'
                      }`}
                    >
                      <p className="text-xs font-semibold text-[#171918]">Cash on Delivery</p>
                      <p className="text-[11px] text-[#5C6360] mt-0.5">Pay at doorstep · ₹0 extra</p>
                    </button>
                  )}
                </div>
              </div>

              {/* DELIVERY DETAILS: Auto-filled & hidden when already registered; New Customer registration form otherwise */}
              {customerProfileLoading ? (
                <div className="p-4 rounded-xl bg-white border border-[#171918]/10 text-xs text-[#5C6360]">
                  Loading your saved customer details...
                </div>
              ) : savedCustomerShipping && !isEditingDelivery ? (
                <div className="p-4 rounded-xl bg-white border border-[#007A6E]/25 space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5 text-xs font-semibold text-[#007A6E]">
                      <UserCheck className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                      <span>Saved Customer Delivery Details</span>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        setShipping({ ...savedCustomerShipping });
                        setFormError(null);
                        setIsEditingDelivery(true);
                      }}
                      className="inline-flex items-center gap-1 text-xs font-medium text-[#5C6360] hover:text-[#171918] cursor-pointer"
                    >
                      <Pencil className="w-3 h-3" aria-hidden="true" />
                      <span>Edit</span>
                    </button>
                  </div>

                  <div className="text-xs text-[#171918] space-y-1">
                    <p className="font-semibold text-sm">{savedCustomerShipping.fullName}</p>
                    <p className="font-mono text-[#4A504D]">+91 {savedCustomerShipping.phone}</p>
                    <p className="text-[#4A504D] leading-relaxed flex items-start gap-1.5 pt-0.5">
                      <MapPin className="w-3.5 h-3.5 text-[#007A6E] shrink-0 mt-0.5" aria-hidden="true" />
                      <span>
                        {savedCustomerShipping.address}, {savedCustomerShipping.city} —{' '}
                        <span className="font-mono">{savedCustomerShipping.pinCode}</span>
                      </span>
                    </p>
                  </div>

                  {plannedShipments.length > 1 ? (
                    <div className="pt-2.5 border-t border-[#171918]/8 space-y-2">
                      <div className="flex items-center justify-between gap-2 text-[11px]">
                        <span className="inline-flex items-center gap-1.5 font-semibold text-[#007A6E]">
                          <Truck className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                          <span>
                            Split into {plannedShipments.length} Shipments (Fastest ETA per item)
                          </span>
                        </span>
                      </div>
                      <div className="space-y-2">
                        {plannedShipments.map((sh, idx) => (
                          <div
                            key={sh.warehouseId}
                            className="p-2.5 rounded-lg bg-[#FAF9F6] border border-[#007A6E]/20 space-y-1 text-[11px]"
                          >
                            <div className="flex items-center justify-between gap-2">
                              <span className="font-semibold text-[#171918]">
                                Shipment {idx + 1} of {plannedShipments.length}
                              </span>
                              <span className="font-semibold text-[#007A6E] whitespace-nowrap tabular-nums">
                                Delivery in {sh.etaLabel}
                              </span>
                            </div>
                            <p className="text-[10px] text-[#5C6360]">
                              {sh.expectedDateLabel} · {sh.itemsSummary.join(', ')}
                            </p>
                          </div>
                        ))}
                      </div>
                    </div>
                  ) : (
                    checkoutDeliveryEta &&
                    cartDeliverySummary && (
                      <div className="pt-2.5 border-t border-[#171918]/8 flex items-center justify-between gap-2 text-[11px]">
                        <span className="inline-flex items-center gap-1.5 font-semibold text-[#007A6E]">
                          <Truck className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                          Delivery in {checkoutDeliveryEta.formattedEta} (
                          {checkoutDeliveryEta.expectedDateLabel})
                        </span>
                      </div>
                    )
                  )}
                </div>
              ) : (
                <div className="space-y-3.5">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <p className="text-xs font-semibold text-[#171918]">
                        {savedCustomerShipping
                          ? 'Update Delivery Details'
                          : 'New Customer Registration · Delivery Details'}
                      </p>
                      <p className="text-[11px] text-[#5C6360] mt-0.5">
                        {savedCustomerShipping
                          ? 'Changes will be saved to your customer profile.'
                          : 'Fill in once — we save your details automatically for future orders.'}
                      </p>
                    </div>
                    {savedCustomerShipping && (
                      <button
                        type="button"
                        onClick={() => {
                          setShipping({ ...savedCustomerShipping });
                          setFormError(null);
                          setIsEditingDelivery(false);
                        }}
                        className="text-xs font-medium text-[#5C6360] hover:text-[#171918] shrink-0 cursor-pointer"
                      >
                        Cancel
                      </button>
                    )}
                  </div>

                  <div>
                    <label htmlFor="ship-name" className="block text-xs text-[#5C6360] mb-1">
                      Full Name
                    </label>
                    <input
                      id="ship-name"
                      name="name"
                      autoComplete="shipping name"
                      type="text"
                      required
                      value={shipping.fullName}
                      onChange={(e) => setShipping({ ...shipping, fullName: e.target.value })}
                      placeholder="e.g., Aarav Sharma"
                      className="w-full px-3.5 py-2.5 text-sm bg-white border border-[#171918]/15 rounded-lg text-[#171918] focus:outline-none focus:border-[#007A6E]"
                    />
                  </div>

                  <div>
                    <label htmlFor="ship-phone" className="block text-xs text-[#5C6360] mb-1">
                      Mobile Number (for delivery updates)
                    </label>
                    <input
                      id="ship-phone"
                      name="tel"
                      autoComplete="shipping tel"
                      type="tel"
                      inputMode="numeric"
                      required
                      value={shipping.phone}
                      onChange={(e) => setShipping({ ...shipping, phone: e.target.value })}
                      placeholder="98765 43210"
                      className="w-full px-3.5 py-2.5 text-sm bg-white border border-[#171918]/15 rounded-lg text-[#171918] focus:outline-none focus:border-[#007A6E]"
                    />
                  </div>

                  <div>
                    <label htmlFor="ship-address" className="block text-xs text-[#5C6360] mb-1">
                      Street Address / Flat &amp; Landmark
                    </label>
                    <textarea
                      id="ship-address"
                      name="street-address"
                      autoComplete="shipping street-address"
                      rows={2}
                      required
                      value={shipping.address}
                      onChange={(e) => setShipping({ ...shipping, address: e.target.value })}
                      placeholder="House / Flat no., Road, Area"
                      className="w-full px-3.5 py-2.5 text-sm bg-white border border-[#171918]/15 rounded-lg text-[#171918] focus:outline-none focus:border-[#007A6E] resize-none"
                    />
                  </div>

                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label htmlFor="ship-city" className="block text-xs text-[#5C6360] mb-1">
                        City
                      </label>
                      <input
                        id="ship-city"
                        name="address-level2"
                        autoComplete="shipping address-level2"
                        type="text"
                        required
                        value={shipping.city}
                        onChange={(e) => setShipping({ ...shipping, city: e.target.value })}
                        placeholder="Bengaluru"
                        className="w-full px-3.5 py-2.5 text-sm bg-white border border-[#171918]/15 rounded-lg text-[#171918] focus:outline-none focus:border-[#007A6E]"
                      />
                    </div>
                    <div>
                      <label htmlFor="ship-pin" className="block text-xs text-[#5C6360] mb-1">
                        PIN Code
                      </label>
                      <input
                        id="ship-pin"
                        name="postal-code"
                        autoComplete="shipping postal-code"
                        type="text"
                        inputMode="numeric"
                        maxLength={6}
                        required
                        value={shipping.pinCode}
                        onChange={(e) => {
                          const nextPin = e.target.value.replace(/\D/g, '').slice(0, 6);
                          const inferredCity =
                            nextPin.length === 6 ? inferCityFromPinCode(nextPin) : null;
                          setShipping((prev) => ({
                            ...prev,
                            pinCode: nextPin,
                            city: prev.city.trim() ? prev.city : inferredCity || prev.city,
                          }));
                          if (isValidIndianPinCode(nextPin)) {
                            onChangeDeliveryPinCode(nextPin);
                          }
                        }}
                        placeholder="560038"
                        className="w-full px-3.5 py-2.5 text-sm font-mono bg-white border border-[#171918]/15 rounded-lg text-[#171918] focus:outline-none focus:border-[#007A6E]"
                      />
                    </div>
                  </div>

                  {plannedShipments.length > 1 ? (
                    <div className="p-3 rounded-xl bg-[#007A6E]/[0.06] border border-[#007A6E]/20 space-y-2 text-xs">
                      <p className="font-semibold text-[#007A6E] flex items-center gap-1.5">
                        <Truck className="w-4 h-4 shrink-0" aria-hidden="true" />
                        <span>
                          {plannedShipments.length} Separate Shipments (Earliest ETA per item)
                        </span>
                      </p>
                      <div className="space-y-1.5">
                        {plannedShipments.map((sh, idx) => (
                          <div
                            key={sh.warehouseId}
                            className="p-2 rounded-lg bg-white border border-[#171918]/8 text-[11px]"
                          >
                            <div className="flex items-center justify-between gap-2">
                              <span className="font-semibold text-[#171918]">
                                Shipment {idx + 1} of {plannedShipments.length}
                              </span>
                              <span className="font-semibold text-[#007A6E] tabular-nums whitespace-nowrap">
                                Delivery in {sh.etaLabel}
                              </span>
                            </div>
                            <p className="text-[10px] text-[#5C6360] mt-0.5">
                              {sh.expectedDateLabel} · {sh.itemsSummary.join(', ')}
                            </p>
                          </div>
                        ))}
                      </div>
                    </div>
                  ) : (
                    checkoutDeliveryEta &&
                    cartDeliverySummary && (
                      <div className="p-3 rounded-xl bg-[#007A6E]/[0.07] border border-[#007A6E]/20 flex items-center justify-between gap-2 text-xs">
                        <div className="flex items-center gap-2 min-w-0">
                          <Clock className="w-4 h-4 text-[#007A6E] shrink-0" aria-hidden="true" />
                          <div className="min-w-0">
                            <p className="font-semibold text-[#171918]">
                              Delivery in {checkoutDeliveryEta.formattedEta}{' '}
                              <span className="font-normal text-[#4A504D]">
                                · {checkoutDeliveryEta.expectedDateLabel}
                              </span>
                            </p>
                          </div>
                        </div>
                      </div>
                    )
                  )}

                  <button
                    type="button"
                    onClick={() => {
                      void handleSaveCustomerClick();
                    }}
                    disabled={savingCustomerDetails}
                    className="w-full h-10 px-4 rounded-lg border border-[#007A6E] text-[#007A6E] text-xs font-semibold hover:bg-[#007A6E]/8 transition-colors cursor-pointer disabled:opacity-60"
                  >
                    {savingCustomerDetails
                      ? 'Saving Customer Details...'
                      : savedCustomerShipping
                        ? 'Save Updated Details'
                        : 'Save & Register Customer Details'}
                  </button>
                </div>
              )}

              {unavailableCartItems.length > 0 && (
                <div className="p-3.5 rounded-xl bg-[#FEF2F2] border border-[#FECACA] text-xs text-[#991B1B] space-y-1">
                  <p className="font-semibold">
                    Unavailable for PIN <span className="font-mono">{activeCheckoutPin}</span>:
                  </p>
                  <p>
                    {unavailableCartItems.map((i) => i.shortName).join(', ')} is currently
                    unavailable for this PIN. Remove it from your bag or update your delivery PIN.
                  </p>
                </div>
              )}

              {formError && (
                <div className="text-xs text-[#B91C1C] bg-[#FEE2E2] px-3 py-2.5 rounded-lg space-y-2">
                  <p>{formError}</p>
                  {failedOrderSave && (
                    <button
                      type="button"
                      disabled={submittingOrder}
                      onClick={() => {
                        void finalizeOrderPlacement(
                          failedOrderSave.orderId,
                          failedOrderSave.shipping,
                          failedOrderSave.paymentResult
                        );
                      }}
                      className="inline-flex items-center justify-center px-3 py-1.5 rounded-md bg-[#B91C1C] text-white font-semibold hover:bg-[#991B1B] transition-colors cursor-pointer disabled:opacity-60"
                    >
                      {submittingOrder
                        ? 'Retrying Order Save...'
                        : 'Retry Saving Order (No Re-Payment)'}
                    </button>
                  )}
                </div>
              )}

              <div className="p-4 rounded-xl bg-[#EFECE5] text-xs space-y-1.5">
                <div className="flex justify-between text-[#4A504D]">
                  <span>Items ({items.reduce((acc, i) => acc + i.quantity, 0)})</span>
                  <span className="font-mono tabular-nums">{formatINR(subtotal)}</span>
                </div>
                {discount > 0 && (
                  <div className="flex justify-between text-[#007A6E] font-medium">
                    <span>
                      {isNewCustomer && promoCode === NEW_CUSTOMER_PROMO_CODE
                        ? `New Customer 20% Off (${promoCode})`
                        : `Promo Savings (${promoCode})`}
                    </span>
                    <span className="font-mono tabular-nums">−{formatINR(discount)}</span>
                  </div>
                )}
                <div className="flex justify-between text-[#4A504D]">
                  <span>Shipping</span>
                  <span className="font-mono tabular-nums">
                    {shippingFee === 0 ? 'Free' : formatINR(shippingFee)}
                  </span>
                </div>
                <div className="flex justify-between pt-2 border-t border-[#171918]/10 text-sm font-bold text-[#171918]">
                  <span>{paymentMethod === 'cod' ? 'Payable on Delivery' : 'Total Payable'}</span>
                  <span className="font-mono tabular-nums">{formatINR(total)}</span>
                </div>
              </div>
            </div>

            <div className="p-6 border-t border-[#171918]/10 bg-white shrink-0">
              <button
                type="submit"
                disabled={submittingOrder}
                className="w-full h-12 rounded-lg bg-[#007A6E] text-white text-sm font-semibold hover:bg-[#00635A] disabled:opacity-60 active:scale-[0.99] transition-all cursor-pointer disabled:cursor-not-allowed"
              >
                {submittingOrder
                  ? 'Processing Order...'
                  : paymentMethod === 'cod'
                    ? `Confirm COD Order · ${formatINR(total)}`
                    : isRazorpayActive
                      ? `Pay via Razorpay · ${formatINR(total)}`
                      : `Pay via Sandbox Gateway · ${formatINR(total)}`}
              </button>
            </div>
          </form>
        )}

        {/* STEP 3: ORDER CONFIRMED RECEIPT */}
        {step === 'confirmed' && confirmedOrder && (
          <div className="flex-1 overflow-y-auto px-6 py-8 flex flex-col justify-between">
            <div>
              <CheckCircle2 className="w-11 h-11 text-[#007A6E] mb-4" aria-hidden="true" />
              <p className="font-mono text-xs text-[#007A6E] font-medium">
                Order #{confirmedOrder.orderId} · {confirmedOrder.status}
              </p>
              <h3 className="mt-2 font-display text-2xl font-bold text-[#171918]">
                Thank you, {confirmedOrder.shipping.fullName.split(' ')[0]}.
              </h3>
              <p className="mt-2 text-sm text-[#4A504D] leading-relaxed">
                {confirmedOrder.shipments && confirmedOrder.shipments.length > 1
                  ? `Created ${confirmedOrder.shipments.length} separate shipments so each item arrives at its earliest delivery timeline.`
                  : confirmedOrder.shipments && confirmedOrder.shipments.length === 1
                    ? `Estimated delivery in ${confirmedOrder.shipments[0].etaLabel} (${confirmedOrder.shipments[0].expectedDateLabel}).`
                    : 'Your Snackergy bars are queued for fresh batch packing. Estimated delivery in 2–4 business days.'}
              </p>

              {confirmedOrder.shipments && confirmedOrder.shipments.length > 1 && (
                <div className="mt-4 space-y-2">
                  {confirmedOrder.shipments.map((sh, idx) => (
                    <div
                      key={sh.shipmentId}
                      className="p-3 rounded-xl bg-[#007A6E]/[0.06] border border-[#007A6E]/20 text-xs space-y-1"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-semibold text-[#171918]">
                          Shipment {idx + 1} of {confirmedOrder.shipments!.length} ·{' '}
                          <span className="font-mono text-[#007A6E]">#{sh.shipmentId}</span>
                        </span>
                        <span className="font-semibold text-[#007A6E] tabular-nums whitespace-nowrap">
                          {sh.etaLabel}
                        </span>
                      </div>
                      <p className="text-[11px] text-[#4A504D]">{sh.expectedDateLabel}</p>
                      <p className="text-[11px] text-[#5C6360]">{sh.itemsSummary.join(', ')}</p>
                    </div>
                  ))}
                </div>
              )}

              <div className="mt-6 p-4 rounded-xl bg-white border border-[#171918]/10 space-y-3 text-xs">
                <div className="flex justify-between">
                  <span className="text-[#5C6360]">Delivering to</span>
                  <span className="text-right font-medium text-[#171918] max-w-[60%]">
                    {confirmedOrder.shipping.address}, {confirmedOrder.shipping.city} —{' '}
                    {confirmedOrder.shipping.pinCode}
                  </span>
                </div>
                <div className="flex justify-between gap-2">
                  <span className="text-[#5C6360]">Payment</span>
                  <span className="font-medium text-[#171918] text-right">
                    {confirmedOrder.paymentInstrument ||
                      (confirmedOrder.paymentMethod === 'cod'
                        ? 'Cash on Delivery'
                        : 'Paid via UPI / Card')}
                    {confirmedOrder.paymentMode === 'test' &&
                      confirmedOrder.paymentMethod !== 'cod' && (
                        <span className="ml-1.5 text-[10px] font-mono px-1.5 py-0.5 rounded bg-[#FFFBEB] text-[#92400E] border border-[#FDE68A]">
                          TEST
                        </span>
                      )}
                  </span>
                </div>
                {confirmedOrder.paymentTransactionId && (
                  <div className="flex justify-between gap-2">
                    <span className="text-[#5C6360]">Transaction ID</span>
                    <span className="font-mono text-[11px] text-[#007A6E] break-all text-right">
                      {confirmedOrder.paymentTransactionId}
                    </span>
                  </div>
                )}
                <div className="pt-2.5 border-t border-[#171918]/8 space-y-1.5">
                  {confirmedOrder.items.map((item) => (
                    <div key={item.lineId} className="flex justify-between gap-2 text-[#4A504D]">
                      <span className="truncate">
                        {item.quantity}× {item.shortName} ({item.packLabel})
                      </span>
                      <span className="font-mono tabular-nums shrink-0 text-[#171918]">
                        {formatINR(item.unitPrice * item.quantity)}
                      </span>
                    </div>
                  ))}
                </div>
                <div className="pt-2.5 border-t border-[#171918]/10 flex justify-between text-sm font-bold text-[#171918]">
                  <span>Total</span>
                  <span className="font-mono tabular-nums">{formatINR(confirmedOrder.total)}</span>
                </div>
              </div>
            </div>

            <div className="mt-8 space-y-2.5">
              <button
                type="button"
                onClick={() => onOpenInvoice(confirmedOrder)}
                className="w-full h-12 rounded-lg bg-[#007A6E] text-white text-sm font-semibold hover:bg-[#00635A] transition-colors flex items-center justify-center gap-2 cursor-pointer"
              >
                <Printer className="w-4 h-4" aria-hidden="true" />
                <span>Print / Preview Invoice</span>
              </button>
              <button
                type="button"
                onClick={onClose}
                className="w-full h-11 rounded-lg bg-[#171918] text-white text-sm font-semibold hover:bg-[#2C312F] transition-colors cursor-pointer"
              >
                Continue Shopping
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Built-in Free Sandbox Payment Gateway Modal */}
      {pendingSandboxPayment && (
        <PaymentGatewayModal
          isOpen={Boolean(pendingSandboxPayment)}
          orderId={pendingSandboxPayment.orderId}
          amount={total}
          customerName={pendingSandboxPayment.shipping.fullName}
          customerPhone={pendingSandboxPayment.shipping.phone}
          customerEmail={user?.email}
          config={paymentGatewayConfig}
          fallbackNotice={pendingSandboxPayment.fallbackNotice}
          onCancel={() => setPendingSandboxPayment(null)}
          onPaymentSuccess={(result) => {
            void finalizeOrderPlacement(
              pendingSandboxPayment.orderId,
              pendingSandboxPayment.shipping,
              result
            );
          }}
        />
      )}
    </div>
  );
}
