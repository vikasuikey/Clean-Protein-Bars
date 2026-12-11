import { useMemo, useState, type FormEvent } from 'react';
import {
  Check,
  ChevronDown,
  ChevronUp,
  MapPin,
  Package,
  Plus,
  Trash2,
  Truck,
  Warehouse,
} from 'lucide-react';
import type { Product } from '../data/products';
import {
  DEFAULT_WAREHOUSE_SETTINGS,
  estimateDeliveryForPin,
  formatWarehouseRankLabel,
  getWarehouseProductStock,
  inferCityFromPinCode,
  isValidIndianPinCode,
  resolveProductAvailabilityForPin,
  type WarehouseLocation,
  type WarehouseSettingsConfig,
} from '../lib/deliveryEstimator';

interface AdminWarehousesTabProps {
  settings: WarehouseSettingsConfig;
  catalogProducts: Product[];
  isVerifiedAdmin: boolean;
  onSaveSettings: (settings: WarehouseSettingsConfig) => Promise<void>;
}

export function AdminWarehousesTab({
  settings,
  catalogProducts,
  isVerifiedAdmin,
  onSaveSettings,
}: AdminWarehousesTabProps) {
  const { warehouses, crossWhFallback } = settings;

  const [name, setName] = useState('');
  const [city, setCity] = useState('');
  const [pinCode, setPinCode] = useState('');
  const [cutoffHour, setCutoffHour] = useState('18');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [savedNotice, setSavedNotice] = useState<string | null>(null);

  // Per-WH expanded item availability editor state
  const [expandedWhId, setExpandedWhId] = useState<string | null>(
    warehouses[0]?.id ?? null
  );
  const [draftInventoryByWh, setDraftInventoryByWh] = useState<
    Record<string, Record<string, number>>
  >({});

  // Live ETA + item availability simulator for store owner
  const [testPin, setTestPin] = useState('560038');
  const simulatedEta = useMemo(
    () => estimateDeliveryForPin(testPin, warehouses),
    [testPin, warehouses]
  );
  const simulatedAvailability = useMemo(
    () =>
      catalogProducts
        .filter((p) => !p.isHidden)
        .map((product) => ({
          product,
          availability: resolveProductAvailabilityForPin(
            product,
            testPin,
            warehouses,
            crossWhFallback
          ),
        })),
    [catalogProducts, testPin, warehouses, crossWhFallback]
  );

  const visibleProducts = useMemo(
    () => catalogProducts.filter((p) => !p.isHidden),
    [catalogProducts]
  );

  const persistSettings = async (
    nextSettings: WarehouseSettingsConfig,
    successText: string
  ): Promise<boolean> => {
    setError(null);
    setSavedNotice(null);
    if (!isVerifiedAdmin) {
      setError(
        'Click "Connect Cloud Sync (Google)" at the top first so your owner account can save Warehouse PIN & item availability changes.'
      );
      return false;
    }
    if (nextSettings.warehouses.length === 0) {
      setError('Keep at least one active Warehouse (WH) PIN code.');
      return false;
    }
    setSaving(true);
    try {
      await onSaveSettings(nextSettings);
      setSavedNotice(successText);
      return true;
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save warehouse settings.');
      return false;
    } finally {
      setSaving(false);
    }
  };

  const getDraftStock = (wh: WarehouseLocation, product: Product): number => {
    const whDraft = draftInventoryByWh[wh.id];
    if (whDraft && Object.prototype.hasOwnProperty.call(whDraft, product.id)) {
      return whDraft[product.id];
    }
    return getWarehouseProductStock(wh, product);
  };

  const updateDraftStock = (whId: string, productId: string, nextQty: number) => {
    const safeQty = Math.max(0, Math.min(100000, Math.round(nextQty)));
    setDraftInventoryByWh((prev) => ({
      ...prev,
      [whId]: {
        ...(prev[whId] ?? {}),
        [productId]: safeQty,
      },
    }));
  };

  const handleSaveWhInventory = async (wh: WarehouseLocation) => {
    const mergedInventory: Record<string, number> = { ...(wh.inventory ?? {}) };
    for (const product of visibleProducts) {
      mergedInventory[product.id] = getDraftStock(wh, product);
    }
    const nextWarehouses = warehouses.map((item) =>
      item.id === wh.id ? { ...item, inventory: mergedInventory } : item
    );
    const ok = await persistSettings(
      { ...settings, warehouses: nextWarehouses },
      `Saved item availability & stock for ${wh.name} (WH ${wh.pinCode}).`
    );
    if (ok) {
      setDraftInventoryByWh((prev) => {
        const copy = { ...prev };
        delete copy[wh.id];
        return copy;
      });
    }
  };

  const handleAddWarehouse = async (e: FormEvent) => {
    e.preventDefault();
    const cleanPin = pinCode.replace(/\D/g, '').slice(0, 6);
    if (!isValidIndianPinCode(cleanPin)) {
      setError('Enter a valid 6-digit Indian Warehouse PIN code (e.g., 400001).');
      return;
    }
    const cleanCity = city.trim() || inferCityFromPinCode(cleanPin) || 'India';
    const cleanName = name.trim() || `${cleanCity} Fulfillment WH`;
    const parsedCutoff = Math.max(0, Math.min(23, Math.round(Number(cutoffHour) || 18)));

    const newWh: WarehouseLocation = {
      id: `wh-${cleanPin}-${Date.now().toString(36).slice(-4)}`,
      name: cleanName,
      city: cleanCity,
      pinCode: cleanPin,
      cutoffHour: parsedCutoff,
      active: true,
      inventory: {},
    };

    const nextList = [...warehouses, newWh].slice(0, 20);
    const ok = await persistSettings(
      { ...settings, warehouses: nextList },
      `Added ${cleanName} (WH ${cleanPin}) to live storefront.`
    );
    if (ok) {
      setName('');
      setCity('');
      setPinCode('');
      setCutoffHour('18');
      setExpandedWhId(newWh.id);
    }
  };

  const handleToggleActive = async (id: string) => {
    const target = warehouses.find((wh) => wh.id === id);
    if (!target) return;
    const activeCount = warehouses.filter((wh) => wh.active).length;
    if (target.active && activeCount <= 1) {
      setError('At least one Warehouse (WH) must stay active to calculate delivery ETAs.');
      return;
    }
    const nextList = warehouses.map((wh) =>
      wh.id === id ? { ...wh, active: !wh.active } : wh
    );
    await persistSettings(
      { ...settings, warehouses: nextList },
      `${target.name} ${target.active ? 'paused' : 'activated'}.`
    );
  };

  const handleDelete = async (id: string) => {
    const remaining = warehouses.filter((wh) => wh.id !== id);
    if (remaining.length === 0) {
      setError('Cannot delete the last Warehouse PIN code.');
      return;
    }
    if (!remaining.some((wh) => wh.active)) {
      remaining[0] = { ...remaining[0], active: true };
    }
    await persistSettings({ ...settings, warehouses: remaining }, 'Warehouse hub removed.');
  };

  const handleToggleFallback = async () => {
    const nextFallback = !crossWhFallback;
    await persistSettings(
      { ...settings, crossWhFallback: nextFallback },
      nextFallback
        ? 'Cross-WH fallback enabled: out-of-stock items will route from the next-nearest WH.'
        : 'Strict nearest-WH availability enabled: items out of stock at nearest WH show as Unavailable.'
    );
  };

  const handleResetDefaults = async () => {
    await persistSettings(
      DEFAULT_WAREHOUSE_SETTINGS,
      'Reset to default Bengaluru Kitchen & WH (560038).'
    );
  };

  return (
    <div className="space-y-5">
      {error && (
        <div className="p-3.5 rounded-xl bg-[#FEF2F2] border border-[#FECACA] text-xs text-[#991B1B]">
          {error}
        </div>
      )}
      {savedNotice && (
        <div className="p-3.5 rounded-xl bg-[#ECFDF5] border border-[#A7F3D0] text-xs text-[#065F46] flex items-center gap-2">
          <Check className="w-4 h-4 shrink-0" aria-hidden="true" />
          <span>{savedNotice}</span>
        </div>
      )}

      {/* Cross-WH Routing Rule */}
      <div className="p-4 rounded-xl bg-white border border-[#171918]/10 flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-0 max-w-2xl">
          <p className="text-xs sm:text-sm font-semibold text-[#171918]">
            Earliest Delivery &amp; 2nd-Nearest WH Fallback
          </p>
          <p className="text-xs text-[#5C6360] mt-0.5 leading-relaxed">
            {crossWhFallback
              ? 'Active (Recommended): Always picks the earliest-delivery WH first. If an item is out of stock there, automatically shows the 2nd nearest WH that has stock (with updated days & hours).'
              : 'Strict Nearest WH Only: Only checks the single nearest WH PIN; items out of stock there show as Unavailable even if the 2nd nearest WH has stock.'}
          </p>
        </div>
        <button
          type="button"
          disabled={saving}
          onClick={() => {
            void handleToggleFallback();
          }}
          className={`px-3.5 py-2 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer disabled:opacity-50 ${
            crossWhFallback
              ? 'bg-[#007A6E] text-white hover:bg-[#00635A]'
              : 'bg-[#EFECE5] text-[#171918] hover:bg-[#E4E0D6]'
          }`}
        >
          {crossWhFallback ? 'Earliest + 2nd Nearest WH: ON' : 'Strict Nearest WH Only'}
        </button>
      </div>

      {/* Active Warehouse (WH) PIN Hubs + Per-WH Item Availability Matrix */}
      <div className="p-4 sm:p-5 rounded-xl bg-white border border-[#171918]/10 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-sm font-bold text-[#171918] flex items-center gap-2">
              <Warehouse className="w-4 h-4 text-[#007A6E]" aria-hidden="true" />
              <span>Warehouse (WH) PINs &amp; Item Availability ({warehouses.length})</span>
            </h3>
            <p className="text-xs text-[#5C6360] mt-0.5">
              Expand any warehouse below to toggle item availability or set exact stock per WH PIN code.
            </p>
          </div>
          <button
            type="button"
            disabled={saving}
            onClick={() => {
              void handleResetDefaults();
            }}
            className="text-xs font-medium text-[#5C6360] hover:text-[#171918] underline underline-offset-2 cursor-pointer disabled:opacity-50"
          >
            Reset Default WH
          </button>
        </div>

        <div className="space-y-3">
          {warehouses.map((wh) => {
            const isExpanded = expandedWhId === wh.id;
            const inStockCount = visibleProducts.filter(
              (p) => getDraftStock(wh, p) > 0
            ).length;
            const hasDraftChanges = Boolean(
              draftInventoryByWh[wh.id] && Object.keys(draftInventoryByWh[wh.id]).length > 0
            );

            return (
              <div
                key={wh.id}
                className={`rounded-xl border overflow-hidden ${
                  wh.active
                    ? 'bg-[#FAF9F6] border-[#007A6E]/25'
                    : 'bg-[#F5F4F0] border-[#171918]/10 opacity-80'
                }`}
              >
                <div className="p-3.5 sm:p-4 flex flex-wrap items-start justify-between gap-3">
                  <div className="min-w-0 space-y-1">
                    <div className="flex items-center gap-2 flex-wrap">
                      <p className="text-xs sm:text-sm font-semibold text-[#171918]">
                        {wh.name}
                      </p>
                      <span
                        className={`px-2 py-0.5 rounded text-[10px] font-semibold uppercase ${
                          wh.active
                            ? 'bg-[#007A6E]/12 text-[#00635A]'
                            : 'bg-[#171918]/10 text-[#5C6360]'
                        }`}
                      >
                        {wh.active ? 'Active' : 'Paused'}
                      </span>
                      <span className="px-2 py-0.5 rounded bg-white border border-[#171918]/10 text-[10px] font-medium text-[#4A504D] tabular-nums">
                        {inStockCount}/{visibleProducts.length} items available
                      </span>
                    </div>
                    <p className="text-xs text-[#4A504D] flex items-center gap-1.5 flex-wrap">
                      <MapPin className="w-3.5 h-3.5 text-[#007A6E] shrink-0" aria-hidden="true" />
                      <span>{wh.city}</span>
                      <span>·</span>
                      <span className="font-mono font-semibold text-[#171918]">
                        WH {wh.pinCode}
                      </span>
                      <span>·</span>
                      <span>
                        Cutoff: <span className="font-mono">{wh.cutoffHour}:00 IST</span>
                      </span>
                    </p>
                  </div>

                  <div className="flex items-center gap-1.5 flex-wrap shrink-0">
                    <button
                      type="button"
                      onClick={() => setExpandedWhId(isExpanded ? null : wh.id)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#007A6E]/35 bg-white text-[11px] font-semibold text-[#007A6E] hover:bg-[#007A6E]/5 cursor-pointer"
                    >
                      <Package className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>Item Stock</span>
                      {isExpanded ? (
                        <ChevronUp className="w-3.5 h-3.5" aria-hidden="true" />
                      ) : (
                        <ChevronDown className="w-3.5 h-3.5" aria-hidden="true" />
                      )}
                    </button>
                    <button
                      type="button"
                      disabled={saving}
                      onClick={() => {
                        void handleToggleActive(wh.id);
                      }}
                      className="px-2.5 py-1.5 rounded-lg border border-[#171918]/15 bg-white text-[11px] font-semibold text-[#171918] hover:border-[#007A6E] cursor-pointer disabled:opacity-50"
                    >
                      {wh.active ? 'Pause' : 'Enable'}
                    </button>
                    {warehouses.length > 1 && (
                      <button
                        type="button"
                        disabled={saving}
                        onClick={() => {
                          void handleDelete(wh.id);
                        }}
                        aria-label={`Delete ${wh.name}`}
                        className="p-1.5 rounded-lg text-[#991B1B] hover:bg-[#FEE2E2] transition-colors cursor-pointer disabled:opacity-50"
                      >
                        <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                      </button>
                    )}
                  </div>
                </div>

                {/* Per-WH Item Availability & Stock Controls */}
                {isExpanded && (
                  <div className="px-3.5 sm:px-4 pb-4 pt-3 border-t border-[#171918]/10 bg-white space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <p className="text-xs font-semibold text-[#171918]">
                        Item Availability at {wh.city} WH ({wh.pinCode})
                      </p>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => {
                            visibleProducts.forEach((p) =>
                              updateDraftStock(wh.id, p.id, Math.max(10, p.stock || 25))
                            );
                          }}
                          className="text-[11px] font-medium text-[#007A6E] hover:underline cursor-pointer"
                        >
                          Mark All In Stock
                        </button>
                        <span className="text-[#D1D5DB]">·</span>
                        <button
                          type="button"
                          onClick={() => {
                            visibleProducts.forEach((p) => updateDraftStock(wh.id, p.id, 0));
                          }}
                          className="text-[11px] font-medium text-[#B91C1C] hover:underline cursor-pointer"
                        >
                          Mark All Out
                        </button>
                      </div>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
                      {visibleProducts.map((product) => {
                        const qty = getDraftStock(wh, product);
                        const inStock = qty > 0;

                        return (
                          <div
                            key={`${wh.id}-${product.id}`}
                            className={`p-2.5 rounded-lg border flex items-center justify-between gap-2.5 ${
                              inStock
                                ? 'bg-[#FAF9F6] border-[#171918]/10'
                                : 'bg-[#FEF2F2]/60 border-[#FECACA]'
                            }`}
                          >
                            <div className="min-w-0">
                              <p className="text-xs font-semibold text-[#171918] truncate">
                                {product.shortName}
                              </p>
                              <p className="text-[11px] text-[#5C6360] truncate">
                                {inStock ? `In Stock (${qty} units)` : 'Out of Stock at this WH'}
                              </p>
                            </div>

                            <div className="flex items-center gap-2 shrink-0">
                              <input
                                type="number"
                                min={0}
                                max={100000}
                                value={qty}
                                onChange={(e) =>
                                  updateDraftStock(
                                    wh.id,
                                    product.id,
                                    Number(e.target.value || 0)
                                  )
                                }
                                aria-label={`${product.shortName} stock at ${wh.pinCode}`}
                                className="w-16 px-2 py-1 text-xs font-mono text-right bg-white border border-[#171918]/15 rounded-md text-[#171918] focus:outline-none focus:border-[#007A6E]"
                              />
                              <button
                                type="button"
                                onClick={() =>
                                  updateDraftStock(
                                    wh.id,
                                    product.id,
                                    inStock ? 0 : Math.max(10, product.stock || 25)
                                  )
                                }
                                className={`px-2.5 py-1 rounded-md text-[11px] font-semibold transition-colors cursor-pointer ${
                                  inStock
                                    ? 'bg-[#007A6E]/12 text-[#00635A] hover:bg-[#007A6E]/20'
                                    : 'bg-[#FEE2E2] text-[#B91C1C] hover:bg-[#FECACA]'
                                }`}
                              >
                                {inStock ? 'In Stock' : 'Out'}
                              </button>
                            </div>
                          </div>
                        );
                      })}
                    </div>

                    <div className="flex items-center justify-between gap-2 pt-1">
                      <span className="text-[11px] text-[#5C6360]">
                        {hasDraftChanges
                          ? 'Unsaved stock changes for this WH.'
                          : 'Set stock to 0 to mark an item unavailable for this WH PIN.'}
                      </span>
                      <button
                        type="button"
                        disabled={saving}
                        onClick={() => {
                          void handleSaveWhInventory(wh);
                        }}
                        className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#007A6E] text-white text-xs font-semibold hover:bg-[#00635A] disabled:opacity-50 transition-colors cursor-pointer"
                      >
                        <Check className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>{saving ? 'Saving...' : `Save WH ${wh.pinCode} Stock`}</span>
                      </button>
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>

      {/* Add New WH PIN Form */}
      <form
        onSubmit={(e) => {
          void handleAddWarehouse(e);
        }}
        className="p-4 sm:p-5 rounded-xl bg-white border border-[#171918]/10 space-y-3.5"
      >
        <h4 className="text-xs font-bold uppercase tracking-wider text-[#5C6360]">
          Add Warehouse (WH) PIN Code
        </h4>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          <div>
            <label htmlFor="wh-pin" className="block text-[11px] text-[#5C6360] mb-1">
              WH PIN Code *
            </label>
            <input
              id="wh-pin"
              type="text"
              inputMode="numeric"
              maxLength={6}
              required
              value={pinCode}
              onChange={(e) => {
                const nextPin = e.target.value.replace(/\D/g, '').slice(0, 6);
                setPinCode(nextPin);
                if (nextPin.length === 6) {
                  const guessed = inferCityFromPinCode(nextPin);
                  if (guessed && !city.trim()) {
                    setCity(guessed);
                  }
                }
              }}
              placeholder="e.g., 400001"
              className="w-full px-3 py-2 text-xs font-mono bg-[#FAF9F6] border border-[#171918]/15 rounded-lg text-[#171918] focus:outline-none focus:border-[#007A6E]"
            />
          </div>
          <div>
            <label htmlFor="wh-city" className="block text-[11px] text-[#5C6360] mb-1">
              City *
            </label>
            <input
              id="wh-city"
              type="text"
              required
              value={city}
              onChange={(e) => setCity(e.target.value)}
              placeholder="e.g., Mumbai"
              className="w-full px-3 py-2 text-xs bg-[#FAF9F6] border border-[#171918]/15 rounded-lg text-[#171918] focus:outline-none focus:border-[#007A6E]"
            />
          </div>
          <div>
            <label htmlFor="wh-name" className="block text-[11px] text-[#5C6360] mb-1">
              Warehouse Label
            </label>
            <input
              id="wh-name"
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g., Mumbai West WH"
              className="w-full px-3 py-2 text-xs bg-[#FAF9F6] border border-[#171918]/15 rounded-lg text-[#171918] focus:outline-none focus:border-[#007A6E]"
            />
          </div>
          <div>
            <label htmlFor="wh-cutoff" className="block text-[11px] text-[#5C6360] mb-1">
              Cutoff Hour (IST, 0–23)
            </label>
            <input
              id="wh-cutoff"
              type="number"
              min={0}
              max={23}
              value={cutoffHour}
              onChange={(e) => setCutoffHour(e.target.value)}
              className="w-full px-3 py-2 text-xs font-mono bg-[#FAF9F6] border border-[#171918]/15 rounded-lg text-[#171918] focus:outline-none focus:border-[#007A6E]"
            />
          </div>
        </div>
        <button
          type="submit"
          disabled={saving || pinCode.replace(/\D/g, '').length !== 6}
          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#007A6E] text-white text-xs font-semibold hover:bg-[#00635A] disabled:opacity-50 transition-colors cursor-pointer"
        >
          <Plus className="w-3.5 h-3.5" aria-hidden="true" />
          <span>{saving ? 'Saving...' : 'Add & Sync WH PIN'}</span>
        </button>
      </form>

      {/* Live Delivery ETA + Item Availability Simulator */}
      <div className="p-4 sm:p-5 rounded-xl bg-white border border-[#171918]/10 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h4 className="text-xs font-bold uppercase tracking-wider text-[#5C6360]">
              Live Customer PIN Preview (ETA + Item Availability)
            </h4>
            <p className="text-xs text-[#5C6360] mt-0.5">
              Test any 6-digit PIN to see exact delivery time and which items are available.
            </p>
          </div>
          <input
            type="text"
            inputMode="numeric"
            maxLength={6}
            value={testPin}
            onChange={(e) => setTestPin(e.target.value.replace(/\D/g, '').slice(0, 6))}
            placeholder="Customer PIN"
            aria-label="Test customer PIN code"
            className="w-36 px-3 py-2 text-xs font-mono bg-[#FAF9F6] border border-[#171918]/15 rounded-lg text-[#171918] focus:outline-none focus:border-[#007A6E]"
          />
        </div>

        {simulatedEta ? (
          <div className="space-y-3">
            <div className="p-3.5 rounded-xl bg-[#007A6E]/[0.07] border border-[#007A6E]/20 flex flex-wrap items-center justify-between gap-2 text-xs">
              <div className="flex items-center gap-2">
                <Truck className="w-4 h-4 text-[#007A6E] shrink-0" aria-hidden="true" />
                <span className="font-semibold text-[#171918]">
                  Nearest WH ETA: {simulatedEta.formattedEta}
                </span>
                <span className="text-[#4A504D]">({simulatedEta.expectedDateLabel})</span>
              </div>
              <span className="text-[#5C6360]">
                <strong className="text-[#171918]">{simulatedEta.nearestWarehouse.name}</strong>{' '}
                (WH <span className="font-mono">{simulatedEta.nearestWarehouse.pinCode}</span> · ~
                {simulatedEta.distanceKm} km)
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2 text-xs">
              {simulatedAvailability.map(({ product, availability }) => (
                <div
                  key={`sim-${product.id}`}
                  className={`px-3 py-2 rounded-lg border flex items-center justify-between gap-2 ${
                    availability.available
                      ? 'bg-[#FAF9F6] border-[#171918]/10'
                      : 'bg-[#FEF2F2] border-[#FECACA]'
                  }`}
                >
                  <span className="truncate font-medium text-[#171918]">{product.shortName}</span>
                  <span
                    className={`text-[11px] font-semibold whitespace-nowrap ${
                      availability.available ? 'text-[#007A6E]' : 'text-[#B91C1C]'
                    }`}
                  >
                    {availability.available
                      ? availability.servingEstimate
                        ? `${availability.routedFromAlternateWh ? `${formatWarehouseRankLabel(availability.fulfillmentRank)} · ` : 'Earliest · '}${availability.servingEstimate.shortEta} · WH ${availability.servingEstimate.nearestWarehouse.pinCode}`
                        : 'In Stock'
                      : 'Unavailable'}
                  </span>
                </div>
              ))}
            </div>
          </div>
        ) : (
          <p className="text-xs text-[#5C6360]">Enter a valid 6-digit Indian PIN code to test.</p>
        )}
      </div>
    </div>
  );
}
