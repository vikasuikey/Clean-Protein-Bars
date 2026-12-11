import { useEffect, useMemo, useState } from 'react';
import { Check, LocateFixed, MapPin, Minus, Plus, Star, Truck, X } from 'lucide-react';
import { formatINR, type PackOption, type Product } from '../data/products';
import {
  formatWarehouseRankLabel,
  isValidIndianPinCode,
  resolveProductAvailabilityForPin,
  type WarehouseLocation,
} from '../lib/deliveryEstimator';
import { ProductArtwork } from './ProductArtwork';

interface ProductDetailModalProps {
  product: Product | null;
  flavorOptions: Product[];
  warehouses: WarehouseLocation[];
  crossWhFallback: boolean;
  deliveryPinCode: string;
  pinDetecting: boolean;
  onChangeDeliveryPinCode: (pin: string) => void;
  onDetectLocationPin: () => void;
  onClose: () => void;
  onAddToCart: (params: {
    product: Product;
    pack: PackOption;
    quantity: number;
    customMixSummary?: string;
  }) => void;
}

type DetailTab = 'nutrition' | 'ingredients' | 'shipping';

const CUSTOM_BOX_TARGET = 12;

export function ProductDetailModal({
  product,
  flavorOptions,
  warehouses,
  crossWhFallback,
  deliveryPinCode,
  pinDetecting,
  onChangeDeliveryPinCode,
  onDetectLocationPin,
  onClose,
  onAddToCart,
}: ProductDetailModalProps) {
  const [selectedPackId, setSelectedPackId] = useState<string>('');
  const [quantity, setQuantity] = useState(1);
  const [activeTab, setActiveTab] = useState<DetailTab>('nutrition');
  const [customMix, setCustomMix] = useState<Record<string, number>>({});
  const [pinDraft, setPinDraft] = useState(deliveryPinCode);

  useEffect(() => {
    setPinDraft(deliveryPinCode);
  }, [deliveryPinCode]);

  const availability = useMemo(
    () =>
      product
        ? resolveProductAvailabilityForPin(product, deliveryPinCode, warehouses, crossWhFallback)
        : null,
    [product, deliveryPinCode, warehouses, crossWhFallback]
  );
  const deliveryEta = availability?.servingEstimate ?? null;

  const buildBalancedMix = (flavors: Product[]): Record<string, number> => {
    const mix: Record<string, number> = {};
    if (flavors.length === 0) return mix;
    const activeFlavors = flavors.slice(0, Math.min(flavors.length, CUSTOM_BOX_TARGET));
    const baseCount = Math.floor(CUSTOM_BOX_TARGET / activeFlavors.length);
    let remainder = CUSTOM_BOX_TARGET - baseCount * activeFlavors.length;
    flavors.forEach((f, idx) => {
      if (idx < activeFlavors.length) {
        const extra = remainder > 0 ? 1 : 0;
        if (remainder > 0) remainder -= 1;
        mix[f.id] = baseCount + extra;
      } else {
        mix[f.id] = 0;
      }
    });
    return mix;
  };

  useEffect(() => {
    if (!product) return;
    setSelectedPackId(product.packOptions[0]?.id ?? '');
    setQuantity(1);
    setActiveTab('nutrition');

    if (product.isCustomizableBox && flavorOptions.length > 0) {
      setCustomMix(buildBalancedMix(flavorOptions));
    }
  }, [product, flavorOptions]);

  useEffect(() => {
    if (!product) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [product, onClose]);

  if (!product) return null;

  const selectedPack =
    product.packOptions.find((p) => p.id === selectedPackId) ?? product.packOptions[0];

  const totalCustomBars = Object.values(customMix).reduce((sum, count) => sum + count, 0);
  const isCustomBoxValid = !product.isCustomizableBox || totalCustomBars === CUSTOM_BOX_TARGET;

  const adjustFlavorCount = (flavorId: string, delta: number) => {
    setCustomMix((prev) => {
      const prevTotal = Object.values(prev).reduce((sum, count) => sum + count, 0);
      const current = prev[flavorId] ?? 0;
      const nextVal = Math.max(0, current + delta);
      const nextTotal = prevTotal - current + nextVal;
      if (nextTotal > CUSTOM_BOX_TARGET) return prev;
      return { ...prev, [flavorId]: nextVal };
    });
  };

  const applyBalancedPreset = () => {
    setCustomMix(buildBalancedMix(flavorOptions));
  };

  const handleAdd = () => {
    if (!isCustomBoxValid) return;

    let customMixSummary: string | undefined;
    if (product.isCustomizableBox) {
      customMixSummary = flavorOptions
        .filter((f) => (customMix[f.id] ?? 0) > 0)
        .map((f) => `${customMix[f.id]}× ${f.shortName}`)
        .join(', ');
    }

    onAddToCart({
      product,
      pack: selectedPack,
      quantity,
      customMixSummary,
    });
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-0 sm:p-6 bg-[#151B19]/60 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-labelledby="pdp-title"
      onClick={onClose}
    >
      <div
        className="relative w-full max-w-5xl max-h-[100dvh] sm:max-h-[90vh] bg-[#FAF9F6] sm:rounded-2xl shadow-2xl border border-[#171918]/12 overflow-hidden flex flex-col lg:flex-row"
        onClick={(e) => e.stopPropagation()}
      >
        <button
          type="button"
          onClick={onClose}
          aria-label="Close product details"
          className="absolute top-4 right-4 z-20 p-2.5 min-h-[40px] min-w-[40px] rounded-lg bg-white/90 text-[#171918] border border-[#171918]/12 hover:bg-white transition-colors cursor-pointer"
        >
          <X className="w-4 h-4" />
        </button>

        {/* Left Column: Product Visual + Dietary Summary */}
        <div className="lg:w-[46%] bg-[#EFECE5] flex flex-col shrink-0">
          <div className="aspect-[4/3] lg:aspect-auto lg:flex-1 relative overflow-hidden">
            <ProductArtwork product={product} />
          </div>
          <div className="p-5 bg-[#F4F1EA] border-t border-[#171918]/8 flex flex-wrap items-center gap-x-3 gap-y-1.5 text-xs text-[#4A504D]">
            {product.dietary.map((item, idx) => (
              <span key={item} className="inline-flex items-center gap-1.5">
                {idx > 0 && <span aria-hidden="true">·</span>}
                <span>{item}</span>
              </span>
            ))}
          </div>
        </div>

        {/* Right Column: Contiguous Purchase Module */}
        <div className="lg:w-[54%] overflow-y-auto p-6 sm:p-8 flex flex-col">
          <div className="flex items-center gap-3 text-xs text-[#5C6360]">
            <span>{product.categoryLabel}</span>
            <span aria-hidden="true">·</span>
            <span className="inline-flex items-center gap-1 text-[#171918] font-medium tabular-nums">
              <Star className="w-3.5 h-3.5 fill-[#D9822B] text-[#D9822B]" aria-hidden="true" />
              {product.rating.toFixed(1)} ({product.reviewCount} reviews)
            </span>
            <span aria-hidden="true">·</span>
            <span
              className={`font-medium ${
                availability && !availability.available ? 'text-[#B91C1C]' : 'text-[#007A6E]'
              }`}
            >
              {availability && !availability.available
                ? 'Out of Stock'
                : availability?.routedFromAlternateWh
                  ? `In Stock (${formatWarehouseRankLabel(availability.fulfillmentRank)})`
                  : 'In Stock'}
            </span>
          </div>

          <h2
            id="pdp-title"
            className="mt-2 font-display text-2xl sm:text-3xl font-bold text-[#171918] leading-tight pr-8"
          >
            {product.name}
          </h2>

          <p className="mt-2.5 text-sm text-[#4A504D] leading-relaxed">{product.longDescription}</p>

          {/* Price Row */}
          <div className="mt-5 flex items-baseline gap-3">
            <span className="font-mono text-2xl font-semibold text-[#171918] tabular-nums">
              {formatINR(selectedPack.price * quantity)}
            </span>
            {selectedPack.originalPrice > selectedPack.price && (
              <>
                <span className="font-mono text-sm text-[#787F7C] line-through tabular-nums">
                  {formatINR(selectedPack.originalPrice * quantity)}
                </span>
                <span className="text-xs font-medium text-[#007A6E] tabular-nums">
                  Save {formatINR((selectedPack.originalPrice - selectedPack.price) * quantity)}
                </span>
              </>
            )}
          </div>

          {/* Pack Option Selector */}
          <div className="mt-6">
            <p className="text-xs font-semibold text-[#171918] mb-2.5">Select Pack Size</p>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              {product.packOptions.map((pack) => {
                const isSelected = pack.id === selectedPack.id;
                return (
                  <button
                    key={pack.id}
                    type="button"
                    onClick={() => setSelectedPackId(pack.id)}
                    className={`p-3 rounded-xl border text-left transition-all cursor-pointer ${
                      isSelected
                        ? 'border-[#007A6E] bg-[#007A6E]/[0.06]'
                        : 'border-[#171918]/12 bg-white hover:border-[#171918]/30'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-1">
                      <span className="text-xs font-semibold text-[#171918]">{pack.label}</span>
                      {isSelected && (
                        <Check className="w-3.5 h-3.5 text-[#007A6E] shrink-0" aria-hidden="true" />
                      )}
                    </div>
                    <div className="mt-1 flex items-baseline justify-between gap-1">
                      <span className="font-mono text-xs font-medium text-[#171918] tabular-nums">
                        {formatINR(pack.price)}
                      </span>
                      {pack.note && (
                        <span className="text-[11px] font-medium text-[#007A6E]">{pack.note}</span>
                      )}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Interactive 12-Bar Custom Mix Builder */}
          {product.isCustomizableBox && (
            <div className="mt-6 p-4 rounded-xl bg-white border border-[#171918]/12">
              <div className="flex items-center justify-between gap-2 mb-3">
                <div>
                  <p className="text-xs font-semibold text-[#171918]">
                    Build Your 12-Bar Mix
                  </p>
                  <p className="text-[11px] text-[#5C6360]">
                    Select exactly 12 bars across any flavors
                  </p>
                </div>
                <div className="flex items-center gap-3">
                  <button
                    type="button"
                    onClick={applyBalancedPreset}
                    className="text-xs font-medium text-[#007A6E] hover:underline cursor-pointer"
                  >
                    Even Split
                  </button>
                  <span
                    className={`font-mono text-xs font-semibold tabular-nums ${
                      isCustomBoxValid ? 'text-[#007A6E]' : 'text-[#B45309]'
                    }`}
                  >
                    {totalCustomBars} / {CUSTOM_BOX_TARGET}
                  </span>
                </div>
              </div>

              <div className="divide-y divide-[#171918]/8">
                {flavorOptions.map((flavor) => {
                  const count = customMix[flavor.id] ?? 0;
                  return (
                    <div
                      key={flavor.id}
                      className="py-2.5 flex items-center justify-between gap-3"
                    >
                      <div className="min-w-0">
                        <p className="text-sm font-medium text-[#171918] truncate">
                          {flavor.shortName}
                        </p>
                        <p className="text-[11px] text-[#5C6360] tabular-nums">
                          {flavor.nutrition.protein}g protein · {flavor.nutrition.calories} kcal
                        </p>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <button
                          type="button"
                          onClick={() => adjustFlavorCount(flavor.id, -1)}
                          disabled={count === 0}
                          aria-label={`Decrease ${flavor.shortName}`}
                          className="w-8 h-8 rounded-md border border-[#171918]/15 flex items-center justify-center text-[#171918] disabled:opacity-35 hover:bg-[#171918]/5 cursor-pointer disabled:cursor-not-allowed"
                        >
                          <Minus className="w-3.5 h-3.5" />
                        </button>
                        <span className="w-6 text-center font-mono text-sm font-medium tabular-nums">
                          {count}
                        </span>
                        <button
                          type="button"
                          onClick={() => adjustFlavorCount(flavor.id, 1)}
                          disabled={totalCustomBars >= CUSTOM_BOX_TARGET}
                          aria-label={`Increase ${flavor.shortName}`}
                          className="w-8 h-8 rounded-md border border-[#171918]/15 flex items-center justify-center text-[#171918] disabled:opacity-35 hover:bg-[#171918]/5 cursor-pointer disabled:cursor-not-allowed"
                        >
                          <Plus className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* Quantity + Primary Add to Bag CTA */}
          <div className="mt-6 flex items-center gap-3">
            <div className="inline-flex items-center border border-[#171918]/15 rounded-lg bg-white h-12">
              <button
                type="button"
                onClick={() => setQuantity((q) => Math.max(1, q - 1))}
                aria-label="Decrease quantity"
                className="px-3.5 h-full text-[#171918] hover:bg-[#171918]/5 transition-colors cursor-pointer"
              >
                <Minus className="w-4 h-4" />
              </button>
              <span className="w-8 text-center font-mono text-sm font-medium tabular-nums">
                {quantity}
              </span>
              <button
                type="button"
                onClick={() => setQuantity((q) => Math.min(10, q + 1))}
                aria-label="Increase quantity"
                className="px-3.5 h-full text-[#171918] hover:bg-[#171918]/5 transition-colors cursor-pointer"
              >
                <Plus className="w-4 h-4" />
              </button>
            </div>

            <button
              type="button"
              onClick={handleAdd}
              disabled={!isCustomBoxValid || (availability !== null && !availability.available)}
              className="flex-1 h-12 px-6 rounded-lg bg-[#007A6E] text-white text-sm font-semibold hover:bg-[#00635A] disabled:bg-[#9CA3AF] active:scale-[0.99] transition-all whitespace-nowrap cursor-pointer disabled:cursor-not-allowed"
            >
              {availability && !availability.available
                ? deliveryPinCode
                  ? `Unavailable for PIN ${deliveryPinCode}`
                  : 'Currently Out of Stock'
                : isCustomBoxValid
                  ? `Add to Bag — ${formatINR(selectedPack.price * quantity)}`
                  : `Select ${CUSTOM_BOX_TARGET - totalCustomBars} more bars`}
            </button>
          </div>

          {/* Live PIN Delivery Estimator & WH Stock Availability */}
          <div
            className={`mt-4 p-3.5 rounded-xl border space-y-2.5 ${
              availability && !availability.available
                ? 'bg-[#FEF2F2] border-[#FECACA]'
                : 'bg-white border-[#171918]/10'
            }`}
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-xs font-semibold text-[#171918]">
                <Truck
                  className={`w-4 h-4 shrink-0 ${
                    availability && !availability.available ? 'text-[#B91C1C]' : 'text-[#007A6E]'
                  }`}
                  aria-hidden="true"
                />
                <span>
                  {availability && !availability.available
                    ? crossWhFallback
                      ? 'Out of stock across all active warehouses'
                      : availability.nearestEstimate
                        ? `Out of stock at ${availability.nearestEstimate.nearestWarehouse.city} WH (${availability.nearestEstimate.nearestWarehouse.pinCode})`
                        : 'Currently out of stock at active warehouse'
                    : deliveryEta
                      ? availability?.routedFromAlternateWh
                        ? `${formatWarehouseRankLabel(availability.fulfillmentRank)} · ${deliveryEta.formattedEta} (${deliveryEta.expectedDateLabel})`
                        : `Earliest Delivery · ${deliveryEta.formattedEta} (${deliveryEta.expectedDateLabel})`
                      : 'Check availability & delivery time by PIN'}
                </span>
              </div>
              <div className="flex items-center gap-1.5">
                <div className="relative flex items-center">
                  <MapPin
                    className="w-3 h-3 text-[#5C6360] absolute left-2.5 pointer-events-none"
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
                      if (isValidIndianPinCode(next)) {
                        onChangeDeliveryPinCode(next);
                      }
                    }}
                    placeholder="6-digit PIN"
                    aria-label="Check delivery PIN code"
                    className="w-28 pl-7 pr-2 py-1.5 text-xs font-mono bg-[#FAF9F6] border border-[#171918]/15 rounded-lg text-[#171918] placeholder:font-sans focus:outline-none focus:border-[#007A6E]"
                  />
                </div>
                <button
                  type="button"
                  disabled={pinDetecting}
                  onClick={onDetectLocationPin}
                  aria-label="Auto-detect my location PIN code"
                  title="Auto-detect location PIN"
                  className="p-1.5 rounded-lg border border-[#007A6E]/35 bg-white text-[#007A6E] hover:bg-[#007A6E]/5 disabled:opacity-60 transition-colors cursor-pointer"
                >
                  <LocateFixed
                    className={`w-3.5 h-3.5 ${pinDetecting ? 'animate-spin' : ''}`}
                    aria-hidden="true"
                  />
                </button>
              </div>
            </div>
            {availability?.available && deliveryEta && (
              <p className="text-[11px] text-[#5C6360]">
                {availability.routedFromAlternateWh && availability.nearestEstimate ? (
                  <>
                    Out of stock at nearest WH{' '}
                    <span className="font-mono">
                      {availability.nearestEstimate.nearestWarehouse.pinCode}
                    </span>{' '}
                    — shipping from{' '}
                  </>
                ) : (
                  'From '
                )}
                <strong className="text-[#171918]">{deliveryEta.nearestWarehouse.name}</strong> (WH{' '}
                <span className="font-mono">{deliveryEta.nearestWarehouse.pinCode}</span>)
                {deliveryEta.distanceKm > 0 ? ` · ~${deliveryEta.distanceKm} km` : ' · Hyperlocal'}{' '}
                · {deliveryEta.zoneLabel}
                {availability.stockCount <= 5 && (
                  <span className="text-[#B45309] font-semibold">
                    {' '}
                    · Only {availability.stockCount} left in stock
                  </span>
                )}
              </p>
            )}
            {availability && availability.rankedOptions.length > 1 && (
              <div className="pt-2 border-t border-[#171918]/8 space-y-1">
                {availability.rankedOptions.slice(0, 3).map((opt) => (
                  <div
                    key={opt.warehouse.id}
                    className="flex items-center justify-between gap-2 text-[11px]"
                  >
                    <span className="truncate text-[#4A504D]">
                      <span className="font-mono text-[#171918]">#{opt.rank}</span>{' '}
                      {opt.warehouse.city} WH{' '}
                      <span className="font-mono">{opt.warehouse.pinCode}</span>
                    </span>
                    <span
                      className={`font-medium whitespace-nowrap tabular-nums ${
                        opt.selected
                          ? 'text-[#007A6E] font-semibold'
                          : opt.stock === 0
                            ? 'text-[#B91C1C]'
                            : 'text-[#5C6360]'
                      }`}
                    >
                      {opt.stock === 0
                        ? 'Out of stock'
                        : opt.selected
                          ? `${opt.estimate.formattedEta} · Selected`
                          : opt.estimate.formattedEta}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Tabbed Product Specs: Nutrition, Ingredients, Shipping */}
          <div className="mt-7 pt-6 border-t border-[#171918]/10">
            <div className="flex items-center gap-6 border-b border-[#171918]/10 text-xs font-semibold">
              {(
                [
                  { id: 'nutrition', label: 'Nutrition Facts' },
                  { id: 'ingredients', label: 'Ingredients' },
                  { id: 'shipping', label: 'Shipping & COD' },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setActiveTab(tab.id)}
                  className={`pb-3 border-b-2 transition-colors whitespace-nowrap cursor-pointer ${
                    activeTab === tab.id
                      ? 'border-[#007A6E] text-[#171918]'
                      : 'border-transparent text-[#5C6360] hover:text-[#171918]'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            {activeTab === 'nutrition' && (
              <div className="mt-4 grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
                {[
                  { label: 'Protein', value: `${product.nutrition.protein}g` },
                  { label: 'Calories', value: `${product.nutrition.calories} kcal` },
                  { label: 'Net Carbs', value: `${product.nutrition.netCarbs}g` },
                  { label: 'Dietary Fiber', value: `${product.nutrition.fiber}g` },
                  { label: 'Total Sugar', value: `${product.nutrition.sugar}g` },
                  { label: 'Added Sugar', value: `${product.nutrition.addedSugar}g` },
                  { label: 'Healthy Fats', value: `${product.nutrition.fat}g` },
                  { label: 'Serving', value: product.nutrition.servingSize },
                ].map((stat) => (
                  <div
                    key={stat.label}
                    className="p-3 rounded-lg bg-white border border-[#171918]/8"
                  >
                    <p className="text-[11px] text-[#5C6360]">{stat.label}</p>
                    <p className="mt-1 font-mono text-sm font-semibold text-[#171918] tabular-nums">
                      {stat.value}
                    </p>
                  </div>
                ))}
              </div>
            )}

            {activeTab === 'ingredients' && (
              <div className="mt-4 space-y-3 text-sm text-[#4A504D]">
                <p className="leading-relaxed">{product.ingredients.join(', ')}.</p>
                <p className="text-xs text-[#5C6360]">
                  <strong className="text-[#171918] font-semibold">Allergen note:</strong>{' '}
                  {product.allergens.join(' ')}
                </p>
              </div>
            )}

            {activeTab === 'shipping' && (
              <div className="mt-4 space-y-2 text-sm text-[#4A504D]">
                <p>Free express delivery across India on orders above ₹999 (₹79 flat fee below).</p>
                <p>Cash on Delivery (COD), UPI, and all major debit/credit cards accepted.</p>
                <p className="text-xs text-[#5C6360]">
                  Dispatched within 24 hours from our Bengaluru kitchen. Shelf life: 6 months from pressing date.
                </p>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
