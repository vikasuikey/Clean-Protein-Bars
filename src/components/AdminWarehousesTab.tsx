import { useMemo, useState, type FormEvent } from 'react';
import { Check, MapPin, Plus, Trash2, Truck, Warehouse } from 'lucide-react';
import {
  DEFAULT_WAREHOUSES,
  estimateDeliveryForPin,
  inferCityFromPinCode,
  isValidIndianPinCode,
  type WarehouseLocation,
} from '../lib/deliveryEstimator';

interface AdminWarehousesTabProps {
  warehouses: WarehouseLocation[];
  isVerifiedAdmin: boolean;
  onSaveWarehouses: (warehouses: WarehouseLocation[]) => Promise<void>;
}

export function AdminWarehousesTab({
  warehouses,
  isVerifiedAdmin,
  onSaveWarehouses,
}: AdminWarehousesTabProps) {
  const [name, setName] = useState('');
  const [city, setCity] = useState('');
  const [pinCode, setPinCode] = useState('');
  const [cutoffHour, setCutoffHour] = useState('18');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [savedNotice, setSavedNotice] = useState<string | null>(null);

  // Live ETA test simulator for store owner
  const [testPin, setTestPin] = useState('400001');
  const simulatedEta = useMemo(
    () => estimateDeliveryForPin(testPin, warehouses),
    [testPin, warehouses]
  );

  const persistList = async (nextList: WarehouseLocation[], successText: string) => {
    setError(null);
    setSavedNotice(null);
    if (!isVerifiedAdmin) {
      setError(
        'Click "Connect Cloud Sync (Google)" at the top first so your owner account can save Warehouse PIN codes.'
      );
      return;
    }
    if (nextList.length === 0) {
      setError('Keep at least one active Warehouse (WH) PIN code.');
      return;
    }
    setSaving(true);
    try {
      await onSaveWarehouses(nextList);
      setSavedNotice(successText);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save warehouse PIN codes.');
    } finally {
      setSaving(false);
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
    };

    const nextList = [...warehouses, newWh].slice(0, 20);
    await persistList(nextList, `Added ${cleanName} (WH ${cleanPin}) to live storefront.`);
    if (isVerifiedAdmin) {
      setName('');
      setCity('');
      setPinCode('');
      setCutoffHour('18');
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
    await persistList(
      nextList,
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
    await persistList(remaining, 'Warehouse hub removed.');
  };

  const handleResetDefaults = async () => {
    await persistList(DEFAULT_WAREHOUSES, 'Reset to default Bengaluru Kitchen & WH (560038).');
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

      {/* Active Warehouse (WH) PIN Hubs */}
      <div className="p-4 sm:p-5 rounded-xl bg-white border border-[#171918]/10 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-sm font-bold text-[#171918] flex items-center gap-2">
              <Warehouse className="w-4 h-4 text-[#007A6E]" aria-hidden="true" />
              <span>Warehouse (WH) Dispatch PIN Codes ({warehouses.length})</span>
            </h3>
            <p className="text-xs text-[#5C6360] mt-0.5">
              Storefront delivery days &amp; hours are calculated live against the nearest active WH PIN code.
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

        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          {warehouses.map((wh) => (
            <div
              key={wh.id}
              className={`p-3.5 rounded-xl border flex items-start justify-between gap-3 ${
                wh.active
                  ? 'bg-[#FAF9F6] border-[#007A6E]/25'
                  : 'bg-[#F5F4F0] border-[#171918]/10 opacity-70'
              }`}
            >
              <div className="min-w-0 space-y-1">
                <div className="flex items-center gap-2 flex-wrap">
                  <p className="text-xs sm:text-sm font-semibold text-[#171918] truncate">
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
                </div>
                <p className="text-xs text-[#4A504D] flex items-center gap-1.5">
                  <MapPin className="w-3.5 h-3.5 text-[#007A6E] shrink-0" aria-hidden="true" />
                  <span>{wh.city}</span>
                  <span>·</span>
                  <span className="font-mono font-semibold text-[#171918]">WH {wh.pinCode}</span>
                </p>
                <p className="text-[11px] text-[#5C6360]">
                  Same-day dispatch cutoff: <span className="font-mono">{wh.cutoffHour}:00 IST</span>
                </p>
              </div>

              <div className="flex items-center gap-1.5 shrink-0">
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
          ))}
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

      {/* Live Delivery ETA Simulator */}
      <div className="p-4 sm:p-5 rounded-xl bg-white border border-[#171918]/10 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h4 className="text-xs font-bold uppercase tracking-wider text-[#5C6360]">
              Live Customer PIN Delivery Preview
            </h4>
            <p className="text-xs text-[#5C6360] mt-0.5">
              Enter any customer PIN code to preview the days &amp; hours shown on the storefront.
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
          <div className="p-3.5 rounded-xl bg-[#007A6E]/[0.07] border border-[#007A6E]/20 flex flex-wrap items-center justify-between gap-2 text-xs">
            <div className="flex items-center gap-2">
              <Truck className="w-4 h-4 text-[#007A6E] shrink-0" aria-hidden="true" />
              <span className="font-semibold text-[#171918]">
                Delivery in {simulatedEta.formattedEta}
              </span>
              <span className="text-[#4A504D]">({simulatedEta.expectedDateLabel})</span>
            </div>
            <span className="text-[#5C6360]">
              Matched <strong className="text-[#171918]">{simulatedEta.nearestWarehouse.name}</strong>{' '}
              (WH <span className="font-mono">{simulatedEta.nearestWarehouse.pinCode}</span> · ~
              {simulatedEta.distanceKm} km)
            </span>
          </div>
        ) : (
          <p className="text-xs text-[#5C6360]">Enter a valid 6-digit Indian PIN code to test.</p>
        )}
      </div>
    </div>
  );
}
