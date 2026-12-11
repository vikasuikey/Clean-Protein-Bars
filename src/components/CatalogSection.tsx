import { useEffect, useMemo, useState, type FormEvent } from 'react';
import {
  Clock,
  LocateFixed,
  MapPin,
  Minus,
  Plus,
  Search,
  SlidersHorizontal,
  Star,
  Truck,
} from 'lucide-react';
import { formatINR, type Product, type ProductCategory } from '../data/products';
import {
  DEFAULT_WAREHOUSES,
  estimateDeliveryForPin,
  formatWarehouseRankLabel,
  getWarehouseProductStock,
  isValidIndianPinCode,
  resolveProductAvailabilityForPin,
  type WarehouseLocation,
} from '../lib/deliveryEstimator';
import type { CartItem } from '../types/cart';
import { ProductArtwork } from './ProductArtwork';

interface CatalogSectionProps {
  products: Product[];
  cartItems: CartItem[];
  warehouses: WarehouseLocation[];
  crossWhFallback: boolean;
  deliveryPinCode: string;
  pinDetecting: boolean;
  pinDetectionSource: 'auto-gps' | 'auto-ip' | 'manual' | 'profile' | null;
  onChangeDeliveryPinCode: (pin: string) => void;
  onDetectLocationPin: () => void;
  onSelectProduct: (product: Product) => void;
  onQuickAdd: (product: Product) => void;
  onUpdateQuantity: (lineId: string, delta: number) => void;
}

type FilterOption = 'all' | ProductCategory | 'bundles-sub';
type SortOption = 'featured' | 'price-asc' | 'price-desc' | 'rating';

const FILTER_TABS: { id: FilterOption; label: string }[] = [
  { id: 'all', label: 'All Products' },
  { id: 'protein-bars', label: 'Protein Bars' },
  { id: 'energy-bars', label: 'Energy Bars' },
  { id: 'bundles-sub', label: 'Bundles & Subscribe' },
];

export function CatalogSection({
  products,
  cartItems,
  warehouses,
  crossWhFallback,
  deliveryPinCode,
  pinDetecting,
  pinDetectionSource,
  onChangeDeliveryPinCode,
  onDetectLocationPin,
  onSelectProduct,
  onQuickAdd,
  onUpdateQuantity,
}: CatalogSectionProps) {
  const [activeFilter, setActiveFilter] = useState<FilterOption>('all');
  const [sortBy, setSortBy] = useState<SortOption>('featured');
  const [searchQuery, setSearchQuery] = useState('');
  const [pinDraft, setPinDraft] = useState(deliveryPinCode);
  const [pinError, setPinError] = useState<string | null>(null);

  useEffect(() => {
    setPinDraft(deliveryPinCode);
  }, [deliveryPinCode]);

  const activeWarehouses = useMemo(
    () => warehouses.filter((wh) => wh.active && isValidIndianPinCode(wh.pinCode)),
    [warehouses]
  );
  const primaryWarehouse = activeWarehouses[0] ?? DEFAULT_WAREHOUSES[0];

  const deliveryEstimate = useMemo(
    () => estimateDeliveryForPin(deliveryPinCode, warehouses),
    [deliveryPinCode, warehouses]
  );

  // If the nearest WH has zero items in stock and cross-WH fallback is ON, surface the earliest WH that actually has stock
  const bannerEstimateInfo = useMemo(() => {
    if (!deliveryEstimate) return null;
    const nearestWh = deliveryEstimate.nearestWarehouse;
    const nearestHasAnyStock = products.some((p) => getWarehouseProductStock(nearestWh, p) > 0);
    if (nearestHasAnyStock || !crossWhFallback) {
      return {
        estimate: deliveryEstimate,
        usingBackupWh: false,
        skippedNearestPin: null as string | null,
      };
    }
    // Find the earliest serving WH across products
    let bestFallback = null as typeof deliveryEstimate | null;
    for (const p of products) {
      const avail = resolveProductAvailabilityForPin(p, deliveryPinCode, warehouses, true);
      if (avail.available && avail.servingEstimate) {
        if (
          !bestFallback ||
          avail.servingEstimate.totalHours < bestFallback.totalHours
        ) {
          bestFallback = avail.servingEstimate;
        }
      }
    }
    if (bestFallback) {
      return {
        estimate: bestFallback,
        usingBackupWh: bestFallback.nearestWarehouse.id !== nearestWh.id,
        skippedNearestPin: nearestWh.pinCode,
      };
    }
    return {
      estimate: deliveryEstimate,
      usingBackupWh: false,
      skippedNearestPin: null as string | null,
    };
  }, [deliveryEstimate, products, crossWhFallback, deliveryPinCode, warehouses]);

  const handleCheckPin = (e: FormEvent) => {
    e.preventDefault();
    const cleaned = pinDraft.replace(/\D/g, '').slice(0, 6);
    if (!isValidIndianPinCode(cleaned)) {
      setPinError('Enter a valid 6-digit Indian PIN code (e.g., 560038).');
      return;
    }
    setPinError(null);
    onChangeDeliveryPinCode(cleaned);
  };

  const filteredProducts = useMemo(() => {
    const query = searchQuery.trim().toLowerCase();

    const filtered = products.filter((product) => {
      const matchesFilter =
        activeFilter === 'all'
          ? true
          : activeFilter === 'bundles-sub'
            ? product.category === 'bundles' || product.category === 'subscription'
            : product.category === activeFilter;

      if (!matchesFilter) return false;
      if (!query) return true;

      return (
        product.name.toLowerCase().includes(query) ||
        product.tagline.toLowerCase().includes(query) ||
        product.description.toLowerCase().includes(query) ||
        product.dietary.some((d) => d.toLowerCase().includes(query))
      );
    });

    const sorted = [...filtered];
    if (sortBy === 'price-asc') {
      sorted.sort((a, b) => a.price - b.price);
    } else if (sortBy === 'price-desc') {
      sorted.sort((a, b) => b.price - a.price);
    } else if (sortBy === 'rating') {
      sorted.sort((a, b) => b.rating - a.rating || b.reviewCount - a.reviewCount);
    }
    return sorted;
  }, [products, activeFilter, sortBy, searchQuery]);

  return (
    <section id="shop" className="py-16 sm:py-20 lg:py-24">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        {/* Section Header & Controls */}
        <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-6 pb-8 border-b border-[#171918]/10">
          <div>
            <p className="text-xs font-medium text-[#007A6E] mb-2">Freshly Stocked</p>
            <h2 className="font-display text-3xl sm:text-4xl font-bold tracking-tight text-[#171918] text-balance">
              Shop the lineup
            </h2>
          </div>

          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3">
            {/* Search input */}
            <div className="relative">
              <Search
                className="w-4 h-4 text-[#5C6360] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
                aria-hidden="true"
              />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search flavors or vegan..."
                aria-label="Search products"
                className="w-full sm:w-56 pl-9 pr-3 py-2 min-h-[40px] text-sm bg-white border border-[#171918]/12 rounded-lg text-[#171918] placeholder:text-[#787F7C] focus:outline-none focus:border-[#007A6E]"
              />
            </div>

            {/* Sort selector */}
            <div className="relative flex items-center">
              <SlidersHorizontal
                className="w-3.5 h-3.5 text-[#5C6360] absolute left-3 pointer-events-none"
                aria-hidden="true"
              />
              <select
                value={sortBy}
                onChange={(e) => setSortBy(e.target.value as SortOption)}
                aria-label="Sort products"
                className="w-full sm:w-auto pl-8 pr-8 py-2 min-h-[40px] text-sm bg-white border border-[#171918]/12 rounded-lg text-[#171918] focus:outline-none focus:border-[#007A6E] cursor-pointer"
              >
                <option value="featured">Sort: Featured</option>
                <option value="price-asc">Price: Low to High</option>
                <option value="price-desc">Price: High to Low</option>
                <option value="rating">Top Rated</option>
              </select>
            </div>
          </div>
        </div>

        {/* Live PIN Code Delivery Estimator (Measured Against Nearest Warehouse WH PIN) */}
        <div className="mt-6 p-4 sm:p-5 rounded-2xl bg-white border border-[#171918]/10 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="flex items-start gap-3 min-w-0">
            <div className="w-10 h-10 rounded-xl bg-[#007A6E]/10 text-[#007A6E] flex items-center justify-center shrink-0">
              <Truck className="w-5 h-5" aria-hidden="true" />
            </div>
            <div className="min-w-0">
              {bannerEstimateInfo ? (
                <>
                  <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
                    <p className="text-sm sm:text-base font-bold text-[#171918]">
                      {bannerEstimateInfo.usingBackupWh ? 'Next-nearest delivery in ' : 'Earliest delivery in '}
                      <span className="text-[#007A6E] tabular-nums">
                        {bannerEstimateInfo.estimate.formattedEta}
                      </span>
                    </p>
                    <span className="text-xs font-medium text-[#5C6360]">
                      · {bannerEstimateInfo.estimate.expectedDateLabel}
                    </span>
                  </div>
                  <p className="mt-0.5 text-xs text-[#5C6360] leading-relaxed">
                    To PIN{' '}
                    <span className="font-mono font-semibold text-[#171918]">
                      {bannerEstimateInfo.estimate.customerPinCode}
                    </span>
                    {bannerEstimateInfo.estimate.customerCityHint
                      ? ` (${bannerEstimateInfo.estimate.customerCityHint})`
                      : ''}{' '}
                    ·{' '}
                    {bannerEstimateInfo.usingBackupWh && bannerEstimateInfo.skippedNearestPin ? (
                      <>
                        WH <span className="font-mono">{bannerEstimateInfo.skippedNearestPin}</span>{' '}
                        out of stock · Shipping from{' '}
                      </>
                    ) : (
                      'Dispatched from '
                    )}
                    <span className="font-medium text-[#171918]">
                      {bannerEstimateInfo.estimate.nearestWarehouse.city} WH
                    </span>{' '}
                    (
                    <span className="font-mono">
                      {bannerEstimateInfo.estimate.nearestWarehouse.pinCode}
                    </span>
                    )
                    {bannerEstimateInfo.estimate.distanceKm > 0 && (
                      <span className="tabular-nums">
                        {' '}
                        · ~{bannerEstimateInfo.estimate.distanceKm} km
                      </span>
                    )}
                    {(pinDetectionSource === 'auto-gps' || pinDetectionSource === 'auto-ip') && (
                      <span className="text-[#007A6E] font-medium"> · Auto-detected</span>
                    )}
                  </p>
                </>
              ) : (
                <>
                  <p className="text-sm font-semibold text-[#171918]">
                    {pinDetecting
                      ? 'Detecting your delivery PIN code automatically...'
                      : 'Check exact delivery in days & hours for your PIN code'}
                  </p>
                  <p className="mt-0.5 text-xs text-[#5C6360]">
                    Measured live from our nearest warehouse hub ({primaryWarehouse.city} WH{' '}
                    <span className="font-mono">{primaryWarehouse.pinCode}</span>
                    {activeWarehouses.length > 1 ? ` + ${activeWarehouses.length - 1} more WH` : ''})
                  </p>
                </>
              )}
              {pinError && (
                <p className="mt-1 text-xs text-[#B91C1C] font-medium">{pinError}</p>
              )}
            </div>
          </div>

          <form onSubmit={handleCheckPin} className="flex flex-wrap items-center gap-2 shrink-0">
            <div className="relative">
              <MapPin
                className="w-3.5 h-3.5 text-[#5C6360] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
                aria-hidden="true"
              />
              <input
                type="text"
                inputMode="numeric"
                maxLength={6}
                value={pinDraft}
                onChange={(e) => {
                  const next = e.target.value.replace(/\D/g, '').slice(0, 6);
                  setPinDraft(next);
                  setPinError(null);
                  if (next.length === 6 && isValidIndianPinCode(next)) {
                    onChangeDeliveryPinCode(next);
                  }
                }}
                placeholder="Enter 6-digit PIN"
                aria-label="Delivery PIN code"
                className="w-36 sm:w-40 pl-8 pr-3 py-2 min-h-[40px] text-sm font-mono bg-[#FAF9F6] border border-[#171918]/15 rounded-lg text-[#171918] placeholder:font-sans placeholder:text-[#787F7C] focus:outline-none focus:border-[#007A6E]"
              />
            </div>
            <button
              type="button"
              disabled={pinDetecting}
              onClick={() => {
                setPinError(null);
                onDetectLocationPin();
              }}
              title="Auto-detect exact location PIN code"
              className="inline-flex items-center gap-1.5 px-3 py-2 min-h-[40px] rounded-lg border border-[#007A6E]/35 bg-white text-[#007A6E] text-xs font-semibold hover:bg-[#007A6E]/5 disabled:opacity-60 transition-colors whitespace-nowrap cursor-pointer"
            >
              <LocateFixed
                className={`w-3.5 h-3.5 ${pinDetecting ? 'animate-spin' : ''}`}
                aria-hidden="true"
              />
              <span>{pinDetecting ? 'Detecting...' : 'Detect'}</span>
            </button>
            <button
              type="submit"
              className="px-4 py-2 min-h-[40px] rounded-lg bg-[#007A6E] text-white text-xs font-semibold hover:bg-[#00635A] transition-colors whitespace-nowrap cursor-pointer"
            >
              Check ETA
            </button>
          </form>
        </div>

        {/* Interactive Segmented Filter Bar */}
        <div className="mt-6 flex flex-wrap items-center justify-between gap-4">
          <div
            role="tablist"
            aria-label="Filter products by category"
            className="inline-flex flex-wrap items-center gap-1 p-1 bg-[#EFECE5] rounded-lg"
          >
            {FILTER_TABS.map((tab) => {
              const isActive = activeFilter === tab.id;
              return (
                <button
                  key={tab.id}
                  role="tab"
                  type="button"
                  aria-selected={isActive}
                  onClick={() => setActiveFilter(tab.id)}
                  className={`px-3.5 py-2 min-h-[36px] text-xs sm:text-sm font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    isActive
                      ? 'bg-white text-[#171918] shadow-xs'
                      : 'text-[#545A57] hover:text-[#171918]'
                  }`}
                >
                  {tab.label}
                </button>
              );
            })}
          </div>

          <p className="text-xs text-[#5C6360] tabular-nums">
            Showing {filteredProducts.length} of {products.length} items
          </p>
        </div>

        {/* Product Grid */}
        {filteredProducts.length === 0 ? (
          <div className="mt-10 py-16 px-6 text-center rounded-2xl bg-white border border-[#171918]/10">
            <p className="font-display text-lg font-semibold text-[#171918]">
              No matching bars found
            </p>
            <p className="mt-1 text-sm text-[#5C6360]">
              Try clearing your search or switching back to all categories.
            </p>
            <button
              type="button"
              onClick={() => {
                setActiveFilter('all');
                setSearchQuery('');
              }}
              className="mt-5 px-4 py-2.5 text-sm font-semibold text-white bg-[#007A6E] rounded-lg hover:bg-[#00635A] transition-colors cursor-pointer"
            >
              Reset Filters
            </button>
          </div>
        ) : (
          <div className="mt-8 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-7">
            {filteredProducts.map((product) => {
              const savingsPercent =
                product.originalPrice > product.price
                  ? Math.round(((product.originalPrice - product.price) / product.originalPrice) * 100)
                  : 0;
              const matchingItems = cartItems.filter((item) => item.productId === product.id);
              const inBagQty = matchingItems.reduce((sum, item) => sum + item.quantity, 0);
              const quickAddLineId = `${product.id}__${product.packOptions[0]?.id ?? 'std'}__std`;
              const quickAddItem = matchingItems.find((item) => item.lineId === quickAddLineId);
              const decrementTarget = quickAddItem ?? matchingItems[matchingItems.length - 1];
              const availability = resolveProductAvailabilityForPin(
                product,
                deliveryPinCode,
                warehouses,
                crossWhFallback
              );
              const maxAllowedQty = Math.min(50, Math.max(1, availability.stockCount));

              return (
                <article
                  key={product.id}
                  className="group bg-white rounded-2xl border border-[#171918]/10 overflow-hidden flex flex-col transition-all duration-200 hover:-translate-y-0.5 hover:shadow-[0_14px_34px_-16px_rgba(23,25,24,0.16)]"
                >
                  {/* 4:3 Uniform Studio Photography */}
                  <button
                    type="button"
                    onClick={() => onSelectProduct(product)}
                    className="relative aspect-[4/3] w-full overflow-hidden bg-[#ECE8DF] text-left cursor-pointer focus-visible:outline-2 focus-visible:outline-inset focus-visible:outline-[#007A6E]"
                    aria-label={`View details for ${product.name}`}
                  >
                    <ProductArtwork
                      product={product}
                      className="transition-transform duration-300 ease-out group-hover:scale-[1.03]"
                    />
                    <span className="absolute bottom-3 right-3 px-3 py-1.5 rounded-md bg-[#171918]/85 text-white text-xs font-medium opacity-0 translate-y-1 group-hover:opacity-100 group-hover:translate-y-0 transition-all duration-200 pointer-events-none">
                      {product.isCustomizableBox ? 'Customize Box' : 'Quick View'}
                    </span>
                  </button>

                  {/* Uniform Card Body */}
                  <div className="p-5 flex-1 flex flex-col">
                    {/* Clean Unboxed Metadata */}
                    <div className="flex items-center justify-between gap-2 text-xs text-[#5C6360]">
                      <span className="truncate">
                        {product.categoryLabel}
                        <span aria-hidden="true"> · </span>
                        <span className="tabular-nums">{product.nutrition.protein}g Protein</span>
                        {product.highlightNote && (
                          <>
                            <span aria-hidden="true"> · </span>
                            <span className="text-[#007A6E] font-medium">{product.highlightNote}</span>
                          </>
                        )}
                      </span>
                      <span className="inline-flex items-center gap-1 shrink-0 font-mono text-[11px] text-[#171918] tabular-nums">
                        <Star className="w-3 h-3 fill-[#D9822B] text-[#D9822B]" aria-hidden="true" />
                        {product.rating.toFixed(1)}
                      </span>
                    </div>

                    {/* Title */}
                    <h3 className="mt-2 font-display text-lg font-semibold text-[#171918] leading-snug">
                      <button
                        type="button"
                        onClick={() => onSelectProduct(product)}
                        className="text-left hover:text-[#007A6E] transition-colors cursor-pointer"
                      >
                        {product.name}
                      </button>
                    </h3>

                    <p className="mt-1.5 text-sm text-[#5C6360] leading-relaxed line-clamp-2">
                      {product.description}
                    </p>

                    {/* Live PIN-based WH Availability & Delivery ETA (Earliest WH, or 2nd Nearest WH if out of stock) */}
                    <div
                      className={`mt-3 space-y-0.5 text-[11px] font-medium ${
                        availability.available ? 'text-[#007A6E]' : 'text-[#B91C1C]'
                      }`}
                    >
                      <div className="flex items-center gap-1.5">
                        <Clock className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                        {!availability.available ? (
                          <span className="truncate">
                            {crossWhFallback
                              ? 'Out of stock across all warehouses'
                              : availability.nearestEstimate
                                ? `Out of stock at WH ${availability.nearestEstimate.nearestWarehouse.pinCode} (PIN ${deliveryPinCode})`
                                : `Out of stock at WH ${primaryWarehouse.pinCode}`}
                          </span>
                        ) : availability.servingEstimate ? (
                          <span className="truncate tabular-nums">
                            {availability.routedFromAlternateWh ? (
                              <>
                                <strong>{availability.servingEstimate.formattedEta}</strong> ·{' '}
                                {formatWarehouseRankLabel(availability.fulfillmentRank)}{' '}
                                {availability.servingEstimate.nearestWarehouse.pinCode}
                              </>
                            ) : (
                              <>
                                Earliest: <strong>{availability.servingEstimate.formattedEta}</strong>{' '}
                                · WH {availability.servingEstimate.nearestWarehouse.pinCode}
                              </>
                            )}
                            {availability.stockCount <= 5 && (
                              <span className="text-[#B45309]">
                                {' '}
                                · Only {availability.stockCount} left
                              </span>
                            )}
                          </span>
                        ) : (
                          <span className="truncate text-[#5C6360]">
                            In stock
                            {availability.routedFromAlternateWh
                              ? ` (${formatWarehouseRankLabel(availability.fulfillmentRank)})`
                              : ''}{' '}
                            · Enter PIN for ETA
                          </span>
                        )}
                      </div>
                      {availability.available &&
                        availability.routedFromAlternateWh &&
                        availability.nearestEstimate && (
                          <p className="pl-5 text-[10px] text-[#5C6360] truncate">
                            Out of stock at nearest WH{' '}
                            {availability.nearestEstimate.nearestWarehouse.pinCode} — shipping from{' '}
                            {availability.servingEstimate?.nearestWarehouse.city} WH
                          </p>
                        )}
                    </div>

                    {/* Aligned Footer Row: Pricing + Primary Quick Action */}
                    <div className="mt-auto pt-5 flex items-center justify-between gap-3 border-t border-[#171918]/8 mt-5">
                      <div className="min-w-0">
                        <div className="flex items-baseline gap-2">
                          <span className="font-mono text-base font-semibold text-[#171918] tabular-nums">
                            {formatINR(product.price)}
                          </span>
                          {product.originalPrice > product.price && (
                            <span className="font-mono text-xs text-[#787F7C] line-through tabular-nums">
                              {formatINR(product.originalPrice)}
                            </span>
                          )}
                        </div>
                        <p className="text-[11px] text-[#007A6E] font-medium tabular-nums">
                          {savingsPercent > 0
                            ? `Save ${savingsPercent}% · ${product.nutrition.servingSize}`
                            : product.nutrition.servingSize}
                        </p>
                      </div>

                      {!availability.available ? (
                        <button
                          type="button"
                          disabled
                          className="inline-flex items-center gap-1.5 px-3.5 py-2.5 min-h-[40px] rounded-lg bg-[#EFECE5] text-[#787F7C] text-xs font-semibold whitespace-nowrap shrink-0 cursor-not-allowed"
                        >
                          <span>Unavailable</span>
                        </button>
                      ) : !product.isCustomizableBox && inBagQty > 0 && decrementTarget ? (
                        <div
                          className="inline-flex items-center rounded-lg bg-[#007A6E] text-white min-h-[40px] shrink-0 overflow-hidden shadow-xs"
                          aria-label={`${product.shortName} quantity in bag: ${inBagQty}`}
                        >
                          <button
                            type="button"
                            onClick={() => onUpdateQuantity(decrementTarget.lineId, -1)}
                            aria-label={`Decrease ${product.shortName} quantity`}
                            className="px-2.5 min-h-[40px] inline-flex items-center justify-center hover:bg-[#00635A] active:scale-95 transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-inset focus-visible:outline-white"
                          >
                            <Minus className="w-3.5 h-3.5" aria-hidden="true" />
                          </button>
                          <span className="min-w-[2rem] px-1.5 text-center text-sm font-semibold tabular-nums whitespace-nowrap select-none">
                            {inBagQty}
                          </span>
                          <button
                            type="button"
                            onClick={() => onQuickAdd(product)}
                            disabled={inBagQty >= maxAllowedQty}
                            aria-label={`Add one more ${product.shortName}`}
                            className="px-2.5 min-h-[40px] inline-flex items-center justify-center hover:bg-[#00635A] active:scale-95 disabled:opacity-50 transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-inset focus-visible:outline-white"
                          >
                            <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={() =>
                            product.isCustomizableBox
                              ? onSelectProduct(product)
                              : onQuickAdd(product)
                          }
                          className={`inline-flex items-center gap-1.5 px-4 py-2.5 min-h-[40px] rounded-lg text-white text-xs font-semibold active:scale-[0.98] transition-all whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#007A6E] ${
                            product.isCustomizableBox && inBagQty > 0
                              ? 'bg-[#007A6E] hover:bg-[#00635A]'
                              : 'bg-[#171918] hover:bg-[#007A6E]'
                          }`}
                        >
                          <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                          <span>
                            {product.isCustomizableBox
                              ? inBagQty > 0
                                ? `Customize (${inBagQty})`
                                : 'Customize'
                              : 'Add to Bag'}
                          </span>
                        </button>
                      )}
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </div>
    </section>
  );
}
