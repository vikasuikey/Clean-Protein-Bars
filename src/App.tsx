import { useCallback, useEffect, useMemo, useState } from 'react';
import { onAuthStateChanged, signOut, type User } from 'firebase/auth';
import { Check } from 'lucide-react';
import { ADMIN_REOPEN_STORAGE_KEY, AdminPortalModal } from './components/AdminPortalModal';
import { CatalogSection } from './components/CatalogSection';
import { CartDrawer } from './components/CartDrawer';
import { CheckoutAuthModal } from './components/CheckoutAuthModal';
import { CraftAndMacrosSection } from './components/CraftAndMacrosSection';
import { Footer } from './components/Footer';
import { Header } from './components/Header';
import { Hero } from './components/Hero';
import { InvoicePreviewModal } from './components/InvoicePreviewModal';
import { MobileBottomNav } from './components/MobileBottomNav';
import { OfflineIndicator } from './components/OfflineIndicator';
import { OrderTrackerModal } from './components/OrderTrackerModal';
import { ProductDetailModal } from './components/ProductDetailModal';
import { PWAInstallSection } from './components/PWAInstallSection';
import { ReviewsAndNewsletter } from './components/ReviewsAndNewsletter';
import {
  DEFAULT_PROMO_OFFERS,
  NEW_CUSTOMER_PROMO_CODE,
  SNACKERGY_PRODUCTS,
  resolveProductImage,
  type PackOption,
  type Product,
  type PromoOffer,
} from './data/products';
import {
  DEFAULT_PAYMENT_GATEWAY_CONFIG,
  auth,
  deleteCatalogProductAdmin,
  deletePromoOfferAdmin,
  fetchCatalogOverrides,
  fetchPaymentGatewayConfig,
  fetchPromoOffers,
  fetchUserOrders,
  fetchUserProfile,
  isCompleteShippingDetails,
  mergeCatalogProducts,
  mergePromoOffers,
  saveCatalogProductAdmin,
  saveCustomerShippingDetails,
  saveOrderToFirestore,
  savePaymentGatewayConfigAdmin,
  savePromoOfferAdmin,
  syncUserProfile,
} from './lib/firebase';
import type {
  CartItem,
  OrderRecord,
  OrderStatus,
  PaymentGatewayConfig,
  ShippingDetails,
} from './types/cart';

const CART_STORAGE_KEY = 'snackergy_cart_v1';
const ORDERS_STORAGE_KEY = 'snackergy_orders_v1';

function readStorage<T>(key: string, fallback: T): T {
  try {
    const raw = window.localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

export default function App() {
  const [cartItems, setCartItems] = useState<CartItem[]>(() =>
    readStorage<CartItem[]>(CART_STORAGE_KEY, [])
  );
  const [orders, setOrders] = useState<OrderRecord[]>(() =>
    readStorage<OrderRecord[]>(ORDERS_STORAGE_KEY, [])
  );
  const [catalogProducts, setCatalogProducts] = useState<Product[]>(SNACKERGY_PRODUCTS);
  const [promoOffers, setPromoOffers] = useState<PromoOffer[]>(DEFAULT_PROMO_OFFERS);
  const [paymentGatewayConfig, setPaymentGatewayConfig] = useState<PaymentGatewayConfig>(
    DEFAULT_PAYMENT_GATEWAY_CONFIG
  );
  const [promoCode, setPromoCode] = useState<string | null>(null);
  const [selectedProduct, setSelectedProduct] = useState<Product | null>(null);
  const [cartOpen, setCartOpen] = useState(false);
  const [trackerOpen, setTrackerOpen] = useState(false);
  const [installGuideOpen, setInstallGuideOpen] = useState(false);
  const [adminOpen, setAdminOpen] = useState(false);
  const [invoiceOrder, setInvoiceOrder] = useState<OrderRecord | null>(null);
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  // Firebase Authentication readiness & user state
  const [authReady, setAuthReady] = useState(false);
  const [user, setUser] = useState<User | null>(null);
  const [savedCustomerShipping, setSavedCustomerShipping] = useState<ShippingDetails | null>(null);
  const [customerProfileLoading, setCustomerProfileLoading] = useState(false);
  const [isNewCustomer, setIsNewCustomer] = useState(false);
  const [userDismissedAutoPromo, setUserDismissedAutoPromo] = useState(false);

  // Instant checkout login modal state
  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [pendingCheckoutSummary, setPendingCheckoutSummary] = useState({
    total: 0,
    itemCount: 0,
  });
  const [autoAdvanceCheckout, setAutoAdvanceCheckout] = useState(false);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (firebaseUser) => {
      setUser(firebaseUser);
      setAuthReady(true);
    });
    return unsubscribe;
  }, []);

  // Reopen Admin Console automatically if returning from mobile/strict-browser Google redirect
  useEffect(() => {
    try {
      if (window.sessionStorage.getItem(ADMIN_REOPEN_STORAGE_KEY) === '1') {
        window.sessionStorage.removeItem(ADMIN_REOPEN_STORAGE_KEY);
        setAdminOpen(true);
      }
    } catch {
      // ignore storage errors
    }
  }, []);

  // Load live catalog overrides, promo offers & payment gateway settings from Firestore for all shoppers
  useEffect(() => {
    let cancelled = false;
    const loadStorefrontConfig = async () => {
      const [catalogRes, promosRes, paymentRes] = await Promise.allSettled([
        fetchCatalogOverrides(),
        fetchPromoOffers(),
        fetchPaymentGatewayConfig(),
      ]);
      if (cancelled) return;

      if (catalogRes.status === 'fulfilled' && catalogRes.value.length > 0) {
        setCatalogProducts(mergeCatalogProducts(SNACKERGY_PRODUCTS, catalogRes.value));
      }
      if (promosRes.status === 'fulfilled' && promosRes.value.length > 0) {
        setPromoOffers(mergePromoOffers(DEFAULT_PROMO_OFFERS, promosRes.value));
      }
      if (paymentRes.status === 'fulfilled') {
        setPaymentGatewayConfig(paymentRes.value);
      }
    };
    void loadStorefrontConfig();
    return () => {
      cancelled = true;
    };
  }, []);

  // Load persisted Firestore customer profile & orders once authenticated
  const userId = user?.uid;
  useEffect(() => {
    if (!authReady) return;
    if (!user || !userId) {
      setSavedCustomerShipping(null);
      setCustomerProfileLoading(false);
      setIsNewCustomer(false);
      setUserDismissedAutoPromo(false);
      setPromoCode((current) => (current === NEW_CUSTOMER_PROMO_CODE ? null : current));
      return;
    }

    let cancelled = false;
    setCustomerProfileLoading(true);
    setUserDismissedAutoPromo(false);

    const loadCustomerData = async () => {
      try {
        const [profileRes, ordersRes] = await Promise.allSettled([
          fetchUserProfile(userId),
          fetchUserOrders(userId),
        ]);
        if (cancelled) return;

        const cloudOrders =
          ordersRes.status === 'fulfilled' ? ordersRes.value : [];

        const hasPriorOrders = cloudOrders.length > 0;
        setIsNewCustomer(!hasPriorOrders);

        if (cloudOrders.length > 0) {
          setOrders((localOrders) => {
            const seen = new Set(cloudOrders.map((o) => o.orderId));
            const merged = [
              ...cloudOrders,
              ...localOrders.filter((o) => !seen.has(o.orderId)),
            ];
            return merged.sort(
              (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
            );
          });
        }

        const profile = profileRes.status === 'fulfilled' ? profileRes.value : null;
        if (profile?.savedShipping && isCompleteShippingDetails(profile.savedShipping)) {
          setSavedCustomerShipping(profile.savedShipping);
        } else if (
          cloudOrders.length > 0 &&
          isCompleteShippingDetails(cloudOrders[0].shipping)
        ) {
          const latestShipping = cloudOrders[0].shipping;
          setSavedCustomerShipping(latestShipping);
          void saveCustomerShippingDetails(user, latestShipping).catch(() => undefined);
        } else {
          setSavedCustomerShipping(null);
        }
      } finally {
        if (!cancelled) {
          setCustomerProfileLoading(false);
        }
      }
    };

    void loadCustomerData();
    return () => {
      cancelled = true;
    };
  }, [authReady, user, userId]);

  // Automatically apply 20% off (WELCOME20) for newly registered customers on their first order
  useEffect(() => {
    if (!user || customerProfileLoading || !isNewCustomer || userDismissedAutoPromo) return;
    if (promoCode) return;
    const welcomeOffer = promoOffers.find(
      (p) => p.code.toUpperCase() === NEW_CUSTOMER_PROMO_CODE && p.active
    );
    if (welcomeOffer) {
      setPromoCode(welcomeOffer.code);
    }
  }, [
    user,
    customerProfileLoading,
    isNewCustomer,
    userDismissedAutoPromo,
    promoCode,
    promoOffers,
  ]);

  useEffect(() => {
    try {
      window.localStorage.setItem(CART_STORAGE_KEY, JSON.stringify(cartItems));
    } catch {
      // ignore storage quota errors
    }
  }, [cartItems]);

  useEffect(() => {
    try {
      window.localStorage.setItem(ORDERS_STORAGE_KEY, JSON.stringify(orders));
    } catch {
      // ignore storage quota errors
    }
  }, [orders]);

  useEffect(() => {
    if (!toastMessage) return;
    const timer = window.setTimeout(() => setToastMessage(null), 2600);
    return () => window.clearTimeout(timer);
  }, [toastMessage]);

  const visibleCatalogProducts = useMemo(
    () => catalogProducts.filter((p) => !p.isHidden),
    [catalogProducts]
  );

  const singleBarFlavors = useMemo(
    () =>
      visibleCatalogProducts.filter(
        (p) => p.category === 'protein-bars' || p.category === 'energy-bars'
      ),
    [visibleCatalogProducts]
  );

  const customMonthlyBoxProduct = useMemo(
    () =>
      visibleCatalogProducts.find((p) => p.isCustomizableBox) ??
      visibleCatalogProducts[0] ??
      SNACKERGY_PRODUCTS[0],
    [visibleCatalogProducts]
  );

  const totalBagCount = useMemo(
    () => cartItems.reduce((sum, item) => sum + item.quantity, 0),
    [cartItems]
  );

  const handleAddToCart = ({
    product,
    pack,
    quantity,
    customMixSummary,
  }: {
    product: Product;
    pack: PackOption;
    quantity: number;
    customMixSummary?: string;
  }) => {
    const lineId = `${product.id}__${pack.id}__${customMixSummary ?? 'std'}`;

    setCartItems((prev) => {
      const existing = prev.find((item) => item.lineId === lineId);
      if (existing) {
        return prev.map((item) =>
          item.lineId === lineId
            ? { ...item, quantity: Math.min(50, item.quantity + quantity) }
            : item
        );
      }
      return [
        ...prev,
        {
          lineId,
          productId: product.id,
          name: product.name,
          shortName: product.shortName,
          packId: pack.id,
          packLabel: pack.label,
          unitPrice: pack.price,
          originalUnitPrice: pack.originalPrice,
          quantity: Math.min(50, Math.max(1, quantity)),
          image: product.image,
          customVisual: product.customVisual,
          customMixSummary,
        },
      ];
    });

    setToastMessage(`Added ${product.shortName} (${pack.label}) to bag`);
  };

  const handleQuickAdd = (product: Product) => {
    handleAddToCart({
      product,
      pack: product.packOptions[0],
      quantity: 1,
    });
  };

  const handleUpdateQuantity = (lineId: string, delta: number) => {
    setCartItems((prev) =>
      prev
        .map((item) =>
          item.lineId === lineId
            ? { ...item, quantity: Math.min(50, item.quantity + delta) }
            : item
        )
        .filter((item) => item.quantity > 0)
    );
  };

  const handleRemoveItem = (lineId: string) => {
    setCartItems((prev) => prev.filter((item) => item.lineId !== lineId));
  };

  const handleRequestCheckoutAuth = (orderTotal: number, itemCount: number) => {
    setPendingCheckoutSummary({ total: orderTotal, itemCount });
    setAuthModalOpen(true);
  };

  const handleRequestTrackerAuth = () => {
    setPendingCheckoutSummary({ total: 0, itemCount: 0 });
    setAuthModalOpen(true);
  };

  const handleOrderSynced = useCallback((syncedOrder: OrderRecord) => {
    setOrders((prev) => {
      const exists = prev.some((o) => o.orderId === syncedOrder.orderId);
      if (exists) {
        return prev.map((o) => (o.orderId === syncedOrder.orderId ? syncedOrder : o));
      }
      return [syncedOrder, ...prev].sort(
        (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
      );
    });
  }, []);

  const handleAuthSuccess = (signedInUser: User) => {
    setUser(signedInUser);
    setAuthModalOpen(false);
    if (cartOpen) {
      setAutoAdvanceCheckout(true);
    }
    setToastMessage(
      `Signed in as ${signedInUser.email || signedInUser.phoneNumber || 'Customer'}`
    );
  };

  const handleAutoAdvanceConsumed = useCallback(() => {
    setAutoAdvanceCheckout(false);
  }, []);

  const handleSignOut = async () => {
    try {
      await signOut(auth);
      setSavedCustomerShipping(null);
      setToastMessage('Signed out');
    } catch {
      // ignore sign-out errors
    }
  };

  const handleSaveCustomerDetails = async (
    shippingDetails: ShippingDetails
  ): Promise<ShippingDetails> => {
    if (!user) {
      throw new Error('Please sign in first to save customer details.');
    }
    const saved = await saveCustomerShippingDetails(user, shippingDetails);
    setSavedCustomerShipping(saved);

    const welcomeOffer = promoOffers.find(
      (p) => p.code.toUpperCase() === NEW_CUSTOMER_PROMO_CODE && p.active
    );
    if (isNewCustomer && welcomeOffer && !promoCode && !userDismissedAutoPromo) {
      setPromoCode(welcomeOffer.code);
      setToastMessage(`Registered! ${welcomeOffer.discountPercent}% off (${welcomeOffer.code}) applied`);
    } else {
      setToastMessage('Customer details saved for faster checkout');
    }
    return saved;
  };

  const handleApplyPromoChange = (code: string | null) => {
    if (code === null && promoCode === NEW_CUSTOMER_PROMO_CODE) {
      setUserDismissedAutoPromo(true);
    } else if (code !== null) {
      setUserDismissedAutoPromo(false);
    }
    setPromoCode(code);
  };

  const handlePlaceOrder = async (newOrder: OrderRecord) => {
    if (user) {
      const saved = await saveCustomerShippingDetails(user, newOrder.shipping).catch(
        async () => {
          await syncUserProfile(user).catch(() => undefined);
          return null;
        }
      );
      if (saved) {
        setSavedCustomerShipping(saved);
      }
      await saveOrderToFirestore(newOrder, user);
    }
    setOrders((prev) => [newOrder, ...prev]);
    setIsNewCustomer(false);
    setCartItems([]);
    setPromoCode(null);
    setInvoiceOrder(newOrder);
  };

  const handleApplyWelcomePromo = (code: string) => {
    setPromoCode(code);
    setCartOpen(true);
    setToastMessage(`Promo code ${code} applied to your bag`);
  };

  const handleSaveCatalogProduct = async (product: Product) => {
    await saveCatalogProductAdmin(product);
    const resolvedProduct: Product = {
      ...product,
      image: resolveProductImage(product.image),
    };
    setCatalogProducts((prev) => {
      const exists = prev.some((p) => p.id === resolvedProduct.id);
      if (exists) {
        return prev.map((p) => (p.id === resolvedProduct.id ? resolvedProduct : p));
      }
      return [...prev, resolvedProduct];
    });
    setToastMessage(`Saved "${product.shortName || product.name}" to live storefront`);
  };

  const handleDeleteOrResetCatalogProduct = async (product: Product) => {
    await deleteCatalogProductAdmin(product.id);
    const defaultMatch = SNACKERGY_PRODUCTS.find((p) => p.id === product.id);
    setCatalogProducts((prev) => {
      if (defaultMatch) {
        return prev.map((p) => (p.id === product.id ? defaultMatch : p));
      }
      return prev.filter((p) => p.id !== product.id);
    });
    setToastMessage(
      defaultMatch
        ? `Reset "${defaultMatch.shortName}" to default pricing`
        : `Deleted "${product.shortName}" from catalog`
    );
  };

  const handleSavePromoOffer = async (offer: PromoOffer) => {
    const saved = await savePromoOfferAdmin(offer);
    setPromoOffers((prev) => {
      const exists = prev.some((p) => p.code.toUpperCase() === saved.code.toUpperCase());
      if (exists) {
        return prev.map((p) =>
          p.code.toUpperCase() === saved.code.toUpperCase() ? saved : p
        );
      }
      return [...prev, saved];
    });
    setToastMessage(`Saved promo offer ${saved.code}`);
  };

  const handleDeletePromoOffer = async (code: string) => {
    const upper = code.toUpperCase();
    await deletePromoOfferAdmin(upper);
    const defaultMatch = DEFAULT_PROMO_OFFERS.find((p) => p.code === upper);
    setPromoOffers((prev) => {
      if (defaultMatch) {
        return prev.map((p) => (p.code === upper ? defaultMatch : p));
      }
      return prev.filter((p) => p.code !== upper);
    });
    setToastMessage(
      defaultMatch ? `Reset ${upper} to default offer` : `Removed promo code ${upper}`
    );
  };

  const handleSavePaymentGatewayConfig = async (config: PaymentGatewayConfig) => {
    const saved = await savePaymentGatewayConfigAdmin(config);
    setPaymentGatewayConfig(saved);
    setToastMessage('Payment gateway settings updated');
  };

  const scrollToShop = () => {
    document.getElementById('shop')?.scrollIntoView({ behavior: 'smooth' });
  };

  return (
    <div className="min-h-screen flex flex-col bg-[#FAF9F6] text-[#171918]">
      <Header
        cartCount={totalBagCount}
        onOpenCart={() => setCartOpen(true)}
        onOpenOrderTracker={() => setTrackerOpen(true)}
      />

      <main className="flex-1">
        <Hero
          onShopNow={scrollToShop}
          onExploreCustomBox={() => setSelectedProduct(customMonthlyBoxProduct)}
        />

        <CatalogSection
          products={visibleCatalogProducts}
          cartItems={cartItems}
          onSelectProduct={setSelectedProduct}
          onQuickAdd={handleQuickAdd}
          onUpdateQuantity={handleUpdateQuantity}
        />

        <CraftAndMacrosSection
          barProducts={singleBarFlavors}
          onSelectProduct={setSelectedProduct}
        />

        <ReviewsAndNewsletter onApplyWelcomePromo={handleApplyWelcomePromo} />

        <PWAInstallSection
          externalGuideOpen={installGuideOpen}
          onCloseExternalGuide={() => setInstallGuideOpen(false)}
        />
      </main>

      <Footer
        onOpenOrderTracker={() => setTrackerOpen(true)}
        onOpenCustomBox={() => setSelectedProduct(customMonthlyBoxProduct)}
        onOpenInstallGuide={() => setInstallGuideOpen(true)}
        onOpenAdmin={() => setAdminOpen(true)}
      />

      <MobileBottomNav
        cartCount={totalBagCount}
        onShop={scrollToShop}
        onBuildBox={() => setSelectedProduct(customMonthlyBoxProduct)}
        onOrders={() => setTrackerOpen(true)}
        onOpenBag={() => setCartOpen(true)}
      />

      <OfflineIndicator />

      {/* Interactive Product Detail & 12-Bar Box Builder Modal */}
      <ProductDetailModal
        product={selectedProduct}
        flavorOptions={singleBarFlavors}
        onClose={() => setSelectedProduct(null)}
        onAddToCart={handleAddToCart}
      />

      {/* Slide-Over Cart & Checkout Drawer */}
      <CartDrawer
        isOpen={cartOpen}
        isAuthModalOpen={authModalOpen}
        items={cartItems}
        promoCode={promoCode}
        promoOffers={promoOffers}
        paymentGatewayConfig={paymentGatewayConfig}
        isNewCustomer={isNewCustomer}
        user={user}
        savedCustomerShipping={savedCustomerShipping}
        customerProfileLoading={customerProfileLoading}
        autoAdvanceCheckout={autoAdvanceCheckout}
        onAutoAdvanceConsumed={handleAutoAdvanceConsumed}
        onRequestCheckoutAuth={handleRequestCheckoutAuth}
        onSignOut={handleSignOut}
        onSaveCustomerDetails={handleSaveCustomerDetails}
        onClose={() => setCartOpen(false)}
        onUpdateQuantity={handleUpdateQuantity}
        onRemoveItem={handleRemoveItem}
        onApplyPromo={handleApplyPromoChange}
        onPlaceOrder={handlePlaceOrder}
        onOpenInvoice={setInvoiceOrder}
      />

      {/* Instant Checkout Login Modal (Google Gmail + Phone OTP) */}
      <CheckoutAuthModal
        isOpen={authModalOpen}
        orderTotal={pendingCheckoutSummary.total}
        itemCount={pendingCheckoutSummary.itemCount}
        onClose={() => setAuthModalOpen(false)}
        onAuthSuccess={handleAuthSuccess}
      />

      {/* Order Tracking Modal */}
      <OrderTrackerModal
        isOpen={trackerOpen}
        isAuthModalOpen={authModalOpen}
        orders={orders}
        user={user}
        onClose={() => setTrackerOpen(false)}
        onOpenInvoice={setInvoiceOrder}
        onRequestSignIn={handleRequestTrackerAuth}
        onOrderSynced={handleOrderSynced}
      />

      {/* Printable Tax Invoice Preview Modal */}
      <InvoicePreviewModal
        order={invoiceOrder}
        customerEmail={invoiceOrder?.customerEmail ?? user?.email}
        onClose={() => setInvoiceOrder(null)}
      />

      {/* PIN-Protected Store Admin Console */}
      <AdminPortalModal
        isOpen={adminOpen}
        user={user}
        localOrders={orders}
        catalogProducts={catalogProducts}
        promoOffers={promoOffers}
        paymentGatewayConfig={paymentGatewayConfig}
        onSaveCatalogProduct={handleSaveCatalogProduct}
        onDeleteOrResetCatalogProduct={handleDeleteOrResetCatalogProduct}
        onSavePromoOffer={handleSavePromoOffer}
        onDeletePromoOffer={handleDeletePromoOffer}
        onSavePaymentGatewayConfig={handleSavePaymentGatewayConfig}
        onClose={() => setAdminOpen(false)}
        onOpenInvoice={setInvoiceOrder}
        onOrderStatusChanged={(orderId: string, status: OrderStatus) => {
          setOrders((prev) =>
            prev.map((o) => (o.orderId === orderId ? { ...o, status } : o))
          );
          setToastMessage(`Order #${orderId} marked as ${status}`);
        }}
      />

      {/* Subtle Feedback Toast */}
      {toastMessage && (
        <div
          role="status"
          aria-live="polite"
          className="fixed bottom-18 md:bottom-5 right-4 md:right-5 z-50 flex items-center gap-2.5 px-4 py-3 rounded-xl bg-[#151B19] text-[#FAF9F6] text-xs sm:text-sm font-medium shadow-xl border border-white/10"
        >
          <Check className="w-4 h-4 text-[#7FE0D4] shrink-0" aria-hidden="true" />
          <span>{toastMessage}</span>
          {!cartOpen && (
            <button
              type="button"
              onClick={() => {
                setToastMessage(null);
                setCartOpen(true);
              }}
              className="ml-2 text-[#7FE0D4] hover:underline font-semibold whitespace-nowrap cursor-pointer"
            >
              View Bag
            </button>
          )}
        </div>
      )}
    </div>
  );
}
