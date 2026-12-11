import { useState, type FormEvent } from 'react';
import {
  ArrowLeft,
  Check,
  Eye,
  EyeOff,
  Pencil,
  Plus,
  RotateCcw,
  Tag,
  Trash2,
} from 'lucide-react';
import {
  DEFAULT_PROMO_OFFERS,
  PRESET_PRODUCT_IMAGES,
  SNACKERGY_PRODUCTS,
  formatINR,
  resolveProductImage,
  type PackOption,
  type Product,
  type ProductCategory,
  type PromoOffer,
} from '../data/products';

export interface ItemSalesStats {
  unitsSold: number;
  revenue: number;
  orderCount: number;
  packBreakdown: Map<string, number>;
}

const CATEGORY_OPTIONS: { value: ProductCategory; label: string }[] = [
  { value: 'protein-bars', label: 'Protein Bar' },
  { value: 'energy-bars', label: 'Energy Bar' },
  { value: 'bundles', label: 'Value Bundle' },
  { value: 'subscription', label: 'Monthly Box' },
];

const BUILTIN_PRODUCT_IDS = new Set(SNACKERGY_PRODUCTS.map((p) => p.id));
const BUILTIN_PROMO_CODES = new Set(DEFAULT_PROMO_OFFERS.map((p) => p.code));

function slugifyProductId(name: string): string {
  const base = name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 48);
  const suffix = Math.floor(100 + Math.random() * 900);
  return `${base || 'snackergy-item'}-${suffix}`;
}

function createBlankProduct(): Product {
  return {
    id: '',
    name: '',
    shortName: '',
    category: 'protein-bars',
    categoryLabel: 'Protein Bar',
    tagline: '',
    description: '',
    longDescription: '',
    price: 249,
    originalPrice: 299,
    image: PRESET_PRODUCT_IMAGES[0].path,
    imageAlt: 'Snackergy clean protein bar',
    accentColor: '#007A6E',
    highlightNote: 'New Arrival',
    rating: 4.9,
    reviewCount: 1,
    stock: 40,
    nutrition: {
      servingSize: '60g',
      calories: 220,
      protein: 20,
      carbs: 18,
      netCarbs: 4,
      fiber: 6,
      sugar: 2,
      addedSugar: 0,
      fat: 10,
    },
    ingredients: [
      'Pea protein isolate',
      'Whole roasted nuts',
      'Medjool dates',
      'Chicory root prebiotic fiber',
      'Monk fruit extract',
    ],
    allergens: ['Crafted in a facility that handles nuts and dairy.'],
    dietary: ['100% Plant-Based', 'Gluten-Free', 'Zero Added Sugar'],
    packOptions: [
      { id: 'single', label: 'Single Bar (60g)', barsCount: 1, price: 249, originalPrice: 299 },
      { id: 'box-6', label: 'Box of 6', barsCount: 6, price: 1299, originalPrice: 1794, note: 'Save 28%' },
      { id: 'box-12', label: 'Box of 12', barsCount: 12, price: 2399, originalPrice: 3588, note: 'Save 33%' },
    ],
    isHidden: false,
    isCustom: true,
  };
}

interface AdminItemsTabProps {
  products: Product[];
  itemSalesMap: Map<string, ItemSalesStats>;
  isVerifiedAdmin: boolean;
  onSaveProduct: (product: Product) => Promise<void>;
  onDeleteOrResetProduct: (product: Product) => Promise<void>;
}

export function AdminItemsTab({
  products,
  itemSalesMap,
  isVerifiedAdmin,
  onSaveProduct,
  onDeleteOrResetProduct,
}: AdminItemsTabProps) {
  const [draft, setDraft] = useState<Product | null>(null);
  const [isCreatingNew, setIsCreatingNew] = useState(false);
  const [saving, setSaving] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [statusNote, setStatusNote] = useState<string | null>(null);

  const openNewEditor = () => {
    setError(null);
    setStatusNote(null);
    setIsCreatingNew(true);
    setDraft(createBlankProduct());
  };

  const openEditEditor = (product: Product) => {
    setError(null);
    setStatusNote(null);
    setIsCreatingNew(false);
    setDraft({
      ...product,
      nutrition: { ...product.nutrition },
      packOptions: product.packOptions.map((p) => ({ ...p })),
      ingredients: [...product.ingredients],
      allergens: [...product.allergens],
      dietary: [...product.dietary],
    });
  };

  const updatePack = (index: number, patch: Partial<PackOption>) => {
    setDraft((prev) => {
      if (!prev) return prev;
      const nextPacks = prev.packOptions.map((pack, i) =>
        i === index ? { ...pack, ...patch } : pack
      );
      return {
        ...prev,
        packOptions: nextPacks,
        ...(index === 0 && patch.price !== undefined ? { price: patch.price } : {}),
        ...(index === 0 && patch.originalPrice !== undefined
          ? { originalPrice: patch.originalPrice }
          : {}),
      };
    });
  };

  const addPackRow = () => {
    setDraft((prev) => {
      if (!prev || prev.packOptions.length >= 8) return prev;
      const idx = prev.packOptions.length + 1;
      return {
        ...prev,
        packOptions: [
          ...prev.packOptions,
          {
            id: `pack-${idx}`,
            label: `Pack of ${idx * 3}`,
            barsCount: idx * 3,
            price: prev.price * idx * 2,
            originalPrice: prev.originalPrice * idx * 2,
          },
        ],
      };
    });
  };

  const removePackRow = (index: number) => {
    setDraft((prev) => {
      if (!prev || prev.packOptions.length <= 1) return prev;
      const nextPacks = prev.packOptions.filter((_, i) => i !== index);
      return {
        ...prev,
        packOptions: nextPacks,
        price: nextPacks[0].price,
        originalPrice: nextPacks[0].originalPrice,
      };
    });
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!draft) return;
    setError(null);

    if (!isVerifiedAdmin) {
      setError('Click "Connect Cloud Sync (Google)" at the top first to save catalog changes.');
      return;
    }

    const cleanName = draft.name.trim();
    if (!cleanName) {
      setError('Please enter a product name.');
      return;
    }
    if (draft.packOptions.length === 0) {
      setError('Add at least one pack option.');
      return;
    }
    if (draft.price < 1 || draft.packOptions.some((p) => p.price < 1)) {
      setError('All prices must be at least ₹1.');
      return;
    }

    const finalId = isCreatingNew ? slugifyProductId(cleanName) : draft.id;
    const categoryOption = CATEGORY_OPTIONS.find((c) => c.value === draft.category);
    const productToSave: Product = {
      ...draft,
      id: finalId,
      name: cleanName,
      shortName: draft.shortName.trim() || cleanName.slice(0, 40),
      categoryLabel: categoryOption?.label ?? draft.categoryLabel,
      tagline: draft.tagline.trim() || 'Clean plant protein · zero added sugar',
      description:
        draft.description.trim() ||
        'Small-batch protein bar crafted with whole roasted nuts and clean plant protein.',
      longDescription:
        draft.longDescription.trim() ||
        draft.description.trim() ||
        'Small-batch protein bar crafted with whole roasted nuts and clean plant protein.',
      price: draft.packOptions[0].price,
      originalPrice: Math.max(draft.packOptions[0].price, draft.packOptions[0].originalPrice),
      imageAlt: draft.imageAlt.trim() || cleanName,
      isCustom: !BUILTIN_PRODUCT_IDS.has(finalId),
    };

    setSaving(true);
    try {
      await onSaveProduct(productToSave);
      setStatusNote(
        isCreatingNew
          ? `"${productToSave.name}" added to the live storefront.`
          : `"${productToSave.name}" updated on the live storefront.`
      );
      setDraft(null);
      setIsCreatingNew(false);
    } catch {
      setError('Could not save item to Firestore. Check your admin connection and retry.');
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteOrReset = async () => {
    if (!draft || isCreatingNew) return;
    if (!isVerifiedAdmin) {
      setError('Click "Connect Cloud Sync (Google)" at the top first to delete or reset items.');
      return;
    }
    setDeleting(true);
    setError(null);
    try {
      await onDeleteOrResetProduct(draft);
      setStatusNote(
        BUILTIN_PRODUCT_IDS.has(draft.id)
          ? `"${draft.name}" reset to original default pricing.`
          : `"${draft.name}" removed from catalog.`
      );
      setDraft(null);
    } catch {
      setError('Could not remove/reset this item right now.');
    } finally {
      setDeleting(false);
    }
  };

  if (draft) {
    const previewImg = resolveProductImage(draft.image);
    const isBuiltIn = !isCreatingNew && BUILTIN_PRODUCT_IDS.has(draft.id);

    return (
      <form onSubmit={handleSubmit} className="space-y-5 bg-white rounded-xl border border-[#171918]/10 p-5">
        <div className="flex flex-wrap items-center justify-between gap-3 pb-3.5 border-b border-[#171918]/10">
          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={() => {
                setDraft(null);
                setError(null);
              }}
              className="p-1.5 rounded-lg border border-[#171918]/12 text-[#171918] hover:bg-[#FAF9F6] cursor-pointer"
              aria-label="Back to catalog list"
            >
              <ArrowLeft className="w-4 h-4" />
            </button>
            <div>
              <h3 className="font-display text-base font-bold text-[#171918]">
                {isCreatingNew ? 'Add New Catalog Item' : `Edit Item · ${draft.shortName || draft.name}`}
              </h3>
              <p className="text-[11px] text-[#5C6360]">
                Saved changes update prices and availability across the live storefront immediately.
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => setDraft((prev) => (prev ? { ...prev, isHidden: !prev.isHidden } : prev))}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold border cursor-pointer transition-colors ${
              draft.isHidden
                ? 'border-[#B91C1C]/30 bg-[#FEF2F2] text-[#991B1B]'
                : 'border-[#007A6E]/30 bg-[#007A6E]/8 text-[#00635A]'
            }`}
          >
            {draft.isHidden ? (
              <>
                <EyeOff className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Hidden from Shop</span>
              </>
            ) : (
              <>
                <Eye className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Visible on Shop</span>
              </>
            )}
          </button>
        </div>

        {/* Core Product Fields */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5 text-xs">
          <div className="sm:col-span-2">
            <label className="block font-semibold text-[#171918] mb-1">Full Product Name</label>
            <input
              type="text"
              required
              value={draft.name}
              onChange={(e) => setDraft({ ...draft, name: e.target.value })}
              placeholder="e.g., Protein Crunch — Espresso Hazelnut"
              className="w-full px-3 py-2 bg-[#FAF9F6] border border-[#171918]/15 rounded-lg text-sm text-[#171918] focus:outline-none focus:border-[#007A6E]"
            />
          </div>

          <div>
            <label className="block font-semibold text-[#171918] mb-1">Short Label</label>
            <input
              type="text"
              required
              value={draft.shortName}
              onChange={(e) => setDraft({ ...draft, shortName: e.target.value })}
              placeholder="e.g., Espresso Hazelnut"
              className="w-full px-3 py-2 bg-[#FAF9F6] border border-[#171918]/15 rounded-lg text-sm text-[#171918] focus:outline-none focus:border-[#007A6E]"
            />
          </div>

          <div>
            <label className="block font-semibold text-[#171918] mb-1">Category</label>
            <select
              value={draft.category}
              onChange={(e) => {
                const cat = e.target.value as ProductCategory;
                const label = CATEGORY_OPTIONS.find((c) => c.value === cat)?.label ?? 'Protein Bar';
                setDraft({ ...draft, category: cat, categoryLabel: label });
              }}
              className="w-full px-3 py-2 bg-[#FAF9F6] border border-[#171918]/15 rounded-lg text-sm text-[#171918] focus:outline-none focus:border-[#007A6E]"
            >
              {CATEGORY_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block font-semibold text-[#171918] mb-1">Stock Available</label>
            <input
              type="number"
              min={0}
              max={100000}
              value={draft.stock}
              onChange={(e) =>
                setDraft({ ...draft, stock: Math.max(0, Number(e.target.value) || 0) })
              }
              className="w-full px-3 py-2 bg-[#FAF9F6] border border-[#171918]/15 rounded-lg text-sm font-mono text-[#171918] focus:outline-none focus:border-[#007A6E]"
            />
          </div>

          <div>
            <label className="block font-semibold text-[#171918] mb-1">
              Highlight Tag <span className="font-normal text-[#5C6360]">(optional)</span>
            </label>
            <input
              type="text"
              value={draft.highlightNote ?? ''}
              onChange={(e) => setDraft({ ...draft, highlightNote: e.target.value })}
              placeholder="e.g., Bestseller, New Arrival"
              className="w-full px-3 py-2 bg-[#FAF9F6] border border-[#171918]/15 rounded-lg text-sm text-[#171918] focus:outline-none focus:border-[#007A6E]"
            />
          </div>

          <div className="sm:col-span-2 lg:col-span-3">
            <label className="block font-semibold text-[#171918] mb-1">Tagline</label>
            <input
              type="text"
              value={draft.tagline}
              onChange={(e) => setDraft({ ...draft, tagline: e.target.value })}
              placeholder="e.g., Roasted Arabica coffee, toasted hazelnuts, 20g plant protein"
              className="w-full px-3 py-2 bg-[#FAF9F6] border border-[#171918]/15 rounded-lg text-sm text-[#171918] focus:outline-none focus:border-[#007A6E]"
            />
          </div>

          <div className="sm:col-span-2 lg:col-span-3">
            <label className="block font-semibold text-[#171918] mb-1">Description</label>
            <textarea
              rows={2}
              value={draft.description}
              onChange={(e) =>
                setDraft({
                  ...draft,
                  description: e.target.value,
                  longDescription: e.target.value,
                })
              }
              placeholder="Short customer-facing product description..."
              className="w-full px-3 py-2 bg-[#FAF9F6] border border-[#171918]/15 rounded-lg text-sm text-[#171918] focus:outline-none focus:border-[#007A6E] resize-none"
            />
          </div>
        </div>

        {/* Pack Options & Pricing */}
        <div className="space-y-2.5 pt-2 border-t border-[#171918]/10">
          <div className="flex items-center justify-between gap-2">
            <div>
              <p className="text-xs font-bold text-[#171918]">Pack Options &amp; Pricing (₹)</p>
              <p className="text-[11px] text-[#5C6360]">
                The first pack price is displayed as the starting card price in the shop.
              </p>
            </div>
            {draft.packOptions.length < 8 && (
              <button
                type="button"
                onClick={addPackRow}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-[#007A6E] text-[#007A6E] text-xs font-semibold hover:bg-[#007A6E]/8 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Add Pack</span>
              </button>
            )}
          </div>

          <div className="space-y-2">
            {draft.packOptions.map((pack, idx) => (
              <div
                key={`${pack.id}-${idx}`}
                className="grid grid-cols-12 gap-2 items-center p-2.5 rounded-lg bg-[#FAF9F6] border border-[#171918]/10 text-xs"
              >
                <div className="col-span-12 sm:col-span-4">
                  <label className="block text-[10px] text-[#5C6360] mb-0.5">Pack Label</label>
                  <input
                    type="text"
                    required
                    value={pack.label}
                    onChange={(e) => updatePack(idx, { label: e.target.value })}
                    className="w-full px-2.5 py-1.5 bg-white border border-[#171918]/15 rounded text-xs text-[#171918]"
                  />
                </div>
                <div className="col-span-4 sm:col-span-2">
                  <label className="block text-[10px] text-[#5C6360] mb-0.5">Bars</label>
                  <input
                    type="number"
                    min={1}
                    max={100}
                    required
                    value={pack.barsCount}
                    onChange={(e) =>
                      updatePack(idx, { barsCount: Math.max(1, Number(e.target.value) || 1) })
                    }
                    className="w-full px-2.5 py-1.5 bg-white border border-[#171918]/15 rounded text-xs font-mono text-[#171918]"
                  />
                </div>
                <div className="col-span-4 sm:col-span-2">
                  <label className="block text-[10px] text-[#5C6360] mb-0.5">Price (₹)</label>
                  <input
                    type="number"
                    min={1}
                    max={100000}
                    required
                    value={pack.price}
                    onChange={(e) =>
                      updatePack(idx, { price: Math.max(1, Number(e.target.value) || 1) })
                    }
                    className="w-full px-2.5 py-1.5 bg-white border border-[#171918]/15 rounded text-xs font-mono font-semibold text-[#007A6E]"
                  />
                </div>
                <div className="col-span-4 sm:col-span-2">
                  <label className="block text-[10px] text-[#5C6360] mb-0.5">MRP (₹)</label>
                  <input
                    type="number"
                    min={1}
                    max={100000}
                    required
                    value={pack.originalPrice}
                    onChange={(e) =>
                      updatePack(idx, {
                        originalPrice: Math.max(1, Number(e.target.value) || 1),
                      })
                    }
                    className="w-full px-2.5 py-1.5 bg-white border border-[#171918]/15 rounded text-xs font-mono text-[#5C6360]"
                  />
                </div>
                <div className="col-span-10 sm:col-span-1">
                  <label className="block text-[10px] text-[#5C6360] mb-0.5">Note</label>
                  <input
                    type="text"
                    value={pack.note ?? ''}
                    onChange={(e) => updatePack(idx, { note: e.target.value })}
                    placeholder="Save"
                    className="w-full px-2 py-1.5 bg-white border border-[#171918]/15 rounded text-xs text-[#171918]"
                  />
                </div>
                <div className="col-span-2 sm:col-span-1 flex justify-end pt-4">
                  {draft.packOptions.length > 1 && (
                    <button
                      type="button"
                      onClick={() => removePackRow(idx)}
                      aria-label="Remove pack option"
                      className="p-1.5 rounded text-[#787F7C] hover:text-[#B91C1C] cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Nutrition & Image Selection */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 pt-2 border-t border-[#171918]/10 text-xs">
          <div className="space-y-2">
            <p className="font-bold text-[#171918]">Nutrition Snapshot</p>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              <div>
                <label className="block text-[10px] text-[#5C6360] mb-0.5">Protein (g)</label>
                <input
                  type="number"
                  min={0}
                  value={draft.nutrition.protein}
                  onChange={(e) =>
                    setDraft({
                      ...draft,
                      nutrition: { ...draft.nutrition, protein: Number(e.target.value) || 0 },
                    })
                  }
                  className="w-full px-2.5 py-1.5 bg-[#FAF9F6] border border-[#171918]/15 rounded font-mono text-[#171918]"
                />
              </div>
              <div>
                <label className="block text-[10px] text-[#5C6360] mb-0.5">Calories</label>
                <input
                  type="number"
                  min={0}
                  value={draft.nutrition.calories}
                  onChange={(e) =>
                    setDraft({
                      ...draft,
                      nutrition: { ...draft.nutrition, calories: Number(e.target.value) || 0 },
                    })
                  }
                  className="w-full px-2.5 py-1.5 bg-[#FAF9F6] border border-[#171918]/15 rounded font-mono text-[#171918]"
                />
              </div>
              <div>
                <label className="block text-[10px] text-[#5C6360] mb-0.5">Added Sugar (g)</label>
                <input
                  type="number"
                  min={0}
                  value={draft.nutrition.addedSugar}
                  onChange={(e) =>
                    setDraft({
                      ...draft,
                      nutrition: { ...draft.nutrition, addedSugar: Number(e.target.value) || 0 },
                    })
                  }
                  className="w-full px-2.5 py-1.5 bg-[#FAF9F6] border border-[#171918]/15 rounded font-mono text-[#171918]"
                />
              </div>
              <div>
                <label className="block text-[10px] text-[#5C6360] mb-0.5">Serving</label>
                <input
                  type="text"
                  value={draft.nutrition.servingSize}
                  onChange={(e) =>
                    setDraft({
                      ...draft,
                      nutrition: { ...draft.nutrition, servingSize: e.target.value },
                    })
                  }
                  className="w-full px-2.5 py-1.5 bg-[#FAF9F6] border border-[#171918]/15 rounded font-mono text-[#171918]"
                />
              </div>
            </div>
          </div>

          <div className="space-y-2">
            <p className="font-bold text-[#171918]">Product Photo</p>
            <div className="flex items-start gap-3">
              <div className="w-14 h-14 rounded-lg overflow-hidden bg-[#ECE8DF] border border-[#171918]/12 shrink-0 flex items-center justify-center">
                {previewImg ? (
                  <img src={previewImg} alt={draft.name || 'Preview'} className="w-full h-full object-cover" />
                ) : (
                  <span className="text-[10px] font-mono text-[#5C6360]">Box</span>
                )}
              </div>
              <div className="flex-1 space-y-1.5">
                <div className="flex flex-wrap gap-1.5">
                  {PRESET_PRODUCT_IMAGES.map((preset) => (
                    <button
                      key={preset.path}
                      type="button"
                      onClick={() => setDraft({ ...draft, image: preset.path })}
                      className="px-2 py-1 rounded border border-[#171918]/12 bg-[#FAF9F6] hover:border-[#007A6E] text-[10px] font-medium text-[#171918] cursor-pointer"
                    >
                      {preset.label}
                    </button>
                  ))}
                </div>
                <input
                  type="text"
                  value={draft.image ?? ''}
                  onChange={(e) => setDraft({ ...draft, image: e.target.value })}
                  placeholder="Or paste https://... image URL"
                  className="w-full px-2.5 py-1.5 bg-[#FAF9F6] border border-[#171918]/15 rounded text-xs text-[#171918]"
                />
              </div>
            </div>
          </div>
        </div>

        {error && (
          <p className="text-xs text-[#991B1B] bg-[#FEF2F2] border border-[#FECACA] px-3 py-2 rounded-lg">
            {error}
          </p>
        )}

        <div className="pt-3 border-t border-[#171918]/10 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <button
              type="submit"
              disabled={saving}
              className="px-5 py-2.5 rounded-lg bg-[#007A6E] text-white text-xs font-semibold hover:bg-[#00635A] cursor-pointer disabled:opacity-60"
            >
              {saving
                ? 'Saving to Store...'
                : isCreatingNew
                  ? 'Add Item to Storefront'
                  : 'Save Price & Details'}
            </button>
            <button
              type="button"
              onClick={() => {
                setDraft(null);
                setError(null);
              }}
              className="px-4 py-2.5 rounded-lg border border-[#171918]/15 text-xs font-semibold text-[#171918] hover:bg-[#FAF9F6] cursor-pointer"
            >
              Cancel
            </button>
          </div>

          {!isCreatingNew && (
            <button
              type="button"
              disabled={deleting}
              onClick={() => {
                void handleDeleteOrReset();
              }}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-semibold text-[#B91C1C] hover:bg-[#FEF2F2] cursor-pointer disabled:opacity-50"
            >
              {isBuiltIn ? (
                <>
                  <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>{deleting ? 'Resetting...' : 'Reset to Default'}</span>
                </>
              ) : (
                <>
                  <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>{deleting ? 'Deleting...' : 'Delete Item'}</span>
                </>
              )}
            </button>
          )}
        </div>
      </form>
    );
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="text-xs font-semibold text-[#171918]">
            Manage Storefront Items &amp; Pricing
          </p>
          <p className="text-[11px] text-[#5C6360]">
            Click Edit on any bar or box to update selling price, pack tiers, stock, or add a new item.
          </p>
        </div>
        <button
          type="button"
          onClick={openNewEditor}
          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#007A6E] text-white text-xs font-semibold hover:bg-[#00635A] transition-colors cursor-pointer"
        >
          <Plus className="w-3.5 h-3.5" aria-hidden="true" />
          <span>Add New Item</span>
        </button>
      </div>

      {statusNote && (
        <div className="px-3.5 py-2.5 rounded-xl bg-[#007A6E]/10 border border-[#007A6E]/25 text-xs font-medium text-[#00635A] flex items-center gap-2">
          <Check className="w-4 h-4 shrink-0" aria-hidden="true" />
          <span>{statusNote}</span>
        </div>
      )}

      <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
        {products.map((product) => {
          const sales = itemSalesMap.get(product.id);
          return (
            <div
              key={product.id}
              className={`p-4 rounded-xl bg-white border flex flex-col justify-between gap-3 ${
                product.isHidden ? 'border-[#171918]/10 opacity-70' : 'border-[#171918]/10'
              }`}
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
                    <div className="min-w-0">
                      <h3 className="text-sm font-bold text-[#171918] leading-snug">
                        {product.name}
                      </h3>
                      {product.isHidden && (
                        <span className="inline-block mt-0.5 text-[10px] font-semibold uppercase tracking-wider text-[#991B1B]">
                          Hidden from storefront
                        </span>
                      )}
                    </div>
                    <button
                      type="button"
                      onClick={() => openEditEditor(product)}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-[#007A6E] text-[#007A6E] text-xs font-semibold hover:bg-[#007A6E]/8 transition-colors shrink-0 cursor-pointer"
                    >
                      <Pencil className="w-3 h-3" aria-hidden="true" />
                      <span>Edit</span>
                    </button>
                  </div>

                  <p className="text-[11px] text-[#5C6360] mt-1">
                    {product.nutrition.protein}g protein · {product.nutrition.calories} kcal ·{' '}
                    {product.nutrition.addedSugar}g added sugar · Stock:{' '}
                    <span className="font-mono text-[#171918]">{product.stock}</span>
                  </p>

                  <div className="mt-2 flex flex-wrap gap-1.5">
                    {product.packOptions.map((pack) => (
                      <span
                        key={pack.id}
                        className="text-[11px] font-mono px-2 py-0.5 rounded bg-[#FAF9F6] border border-[#171918]/10 text-[#171918]"
                      >
                        {pack.label}: <strong>{formatINR(pack.price)}</strong>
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
    </div>
  );
}

interface AdminPromosTabProps {
  promos: PromoOffer[];
  isVerifiedAdmin: boolean;
  onSavePromo: (offer: PromoOffer) => Promise<void>;
  onDeletePromo: (code: string) => Promise<void>;
}

export function AdminPromosTab({
  promos,
  isVerifiedAdmin,
  onSavePromo,
  onDeletePromo,
}: AdminPromosTabProps) {
  const [editingCode, setEditingCode] = useState<string | null>(null);
  const [codeInput, setCodeInput] = useState('');
  const [discountPercent, setDiscountPercent] = useState(15);
  const [minOrder, setMinOrder] = useState(0);
  const [label, setLabel] = useState('');
  const [active, setActive] = useState(true);
  const [saving, setSaving] = useState(false);
  const [busyCode, setBusyCode] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [note, setNote] = useState<string | null>(null);

  const resetForm = () => {
    setEditingCode(null);
    setCodeInput('');
    setDiscountPercent(15);
    setMinOrder(0);
    setLabel('');
    setActive(true);
    setError(null);
  };

  const startEdit = (offer: PromoOffer) => {
    setError(null);
    setNote(null);
    setEditingCode(offer.code);
    setCodeInput(offer.code);
    setDiscountPercent(offer.discountPercent);
    setMinOrder(offer.minOrder);
    setLabel(offer.label);
    setActive(offer.active);
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setNote(null);

    if (!isVerifiedAdmin) {
      setError('Click "Connect Cloud Sync (Google)" at the top first to save promo offers.');
      return;
    }

    const cleanCode = codeInput
      .trim()
      .toUpperCase()
      .replace(/[^A-Z0-9_-]/g, '');

    if (cleanCode.length < 2 || cleanCode.length > 24) {
      setError('Promo code must be 2–24 letters or numbers (e.g., WELCOME15).');
      return;
    }
    if (discountPercent < 1 || discountPercent > 90) {
      setError('Discount percentage must be between 1% and 90%.');
      return;
    }

    const cleanLabel =
      label.trim() ||
      (minOrder > 0
        ? `${discountPercent}% off orders above ${formatINR(minOrder)}`
        : `${discountPercent}% instant discount`);

    setSaving(true);
    try {
      await onSavePromo({
        code: cleanCode,
        discountPercent: Math.round(discountPercent),
        minOrder: Math.max(0, Math.round(minOrder)),
        label: cleanLabel,
        active,
      });
      setNote(`Promo code ${cleanCode} saved and active in checkout.`);
      resetForm();
    } catch {
      setError('Could not save promo offer to Firestore. Please retry.');
    } finally {
      setSaving(false);
    }
  };

  const handleToggleActive = async (offer: PromoOffer) => {
    if (!isVerifiedAdmin) {
      setError('Click "Connect Cloud Sync (Google)" at the top first to pause or activate offers.');
      return;
    }
    setBusyCode(offer.code);
    setError(null);
    setNote(null);
    try {
      await onSavePromo({ ...offer, active: !offer.active });
      setNote(`${offer.code} is now ${!offer.active ? 'active' : 'paused'}.`);
    } catch {
      setError(`Could not update ${offer.code}.`);
    } finally {
      setBusyCode(null);
    }
  };

  const handleDelete = async (code: string) => {
    if (!isVerifiedAdmin) {
      setError('Click "Connect Cloud Sync (Google)" at the top first to delete or reset offers.');
      return;
    }
    setBusyCode(code);
    setError(null);
    setNote(null);
    try {
      await onDeletePromo(code);
      if (editingCode === code) resetForm();
      setNote(
        BUILTIN_PROMO_CODES.has(code)
          ? `${code} reset to default offer.`
          : `Promo code ${code} deleted.`
      );
    } catch {
      setError(`Could not delete ${code}.`);
    } finally {
      setBusyCode(null);
    }
  };

  return (
    <div className="space-y-5">
      {/* Add / Edit Promo Form */}
      <form
        onSubmit={handleSubmit}
        className="p-4 sm:p-5 rounded-xl bg-white border border-[#171918]/10 space-y-3.5"
      >
        <div className="flex items-center justify-between gap-2">
          <div>
            <h3 className="text-sm font-bold text-[#171918]">
              {editingCode ? `Edit Promo Offer · ${editingCode}` : 'Add New Promo Offer'}
            </h3>
            <p className="text-[11px] text-[#5C6360]">
              Active promo codes work instantly in the customer shopping bag and checkout.
            </p>
          </div>
          {editingCode && (
            <button
              type="button"
              onClick={resetForm}
              className="text-xs font-medium text-[#5C6360] hover:text-[#171918] cursor-pointer"
            >
              Cancel Edit
            </button>
          )}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-12 gap-3 text-xs">
          <div className="sm:col-span-3">
            <label className="block font-semibold text-[#171918] mb-1">Promo Code</label>
            <input
              type="text"
              required
              disabled={Boolean(editingCode)}
              value={codeInput}
              onChange={(e) =>
                setCodeInput(e.target.value.toUpperCase().replace(/[^A-Z0-9_-]/g, '').slice(0, 24))
              }
              placeholder="e.g., SAVE15"
              className="w-full px-3 py-2 bg-[#FAF9F6] border border-[#171918]/15 rounded-lg font-mono uppercase text-sm text-[#171918] focus:outline-none focus:border-[#007A6E] disabled:opacity-60"
            />
          </div>

          <div className="sm:col-span-2">
            <label className="block font-semibold text-[#171918] mb-1">Discount (%)</label>
            <input
              type="number"
              min={1}
              max={90}
              required
              value={discountPercent}
              onChange={(e) => setDiscountPercent(Number(e.target.value) || 0)}
              className="w-full px-3 py-2 bg-[#FAF9F6] border border-[#171918]/15 rounded-lg font-mono text-sm text-[#171918] focus:outline-none focus:border-[#007A6E]"
            />
          </div>

          <div className="sm:col-span-3">
            <label className="block font-semibold text-[#171918] mb-1">Min. Order (₹)</label>
            <input
              type="number"
              min={0}
              max={500000}
              required
              value={minOrder}
              onChange={(e) => setMinOrder(Math.max(0, Number(e.target.value) || 0))}
              placeholder="0 for no minimum"
              className="w-full px-3 py-2 bg-[#FAF9F6] border border-[#171918]/15 rounded-lg font-mono text-sm text-[#171918] focus:outline-none focus:border-[#007A6E]"
            />
          </div>

          <div className="sm:col-span-4">
            <label className="block font-semibold text-[#171918] mb-1">Offer Description</label>
            <input
              type="text"
              value={label}
              onChange={(e) => setLabel(e.target.value)}
              placeholder="e.g., 15% festive discount"
              className="w-full px-3 py-2 bg-[#FAF9F6] border border-[#171918]/15 rounded-lg text-sm text-[#171918] focus:outline-none focus:border-[#007A6E]"
            />
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
          <label className="inline-flex items-center gap-2 text-xs font-medium text-[#171918] cursor-pointer">
            <input
              type="checkbox"
              checked={active}
              onChange={(e) => setActive(e.target.checked)}
              className="w-4 h-4 accent-[#007A6E] rounded cursor-pointer"
            />
            <span>Active immediately for shoppers</span>
          </label>

          <button
            type="submit"
            disabled={saving}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#007A6E] text-white text-xs font-semibold hover:bg-[#00635A] transition-colors cursor-pointer disabled:opacity-60"
          >
            <Plus className="w-3.5 h-3.5" aria-hidden="true" />
            <span>{saving ? 'Saving Offer...' : editingCode ? 'Update Offer' : 'Save Promo Offer'}</span>
          </button>
        </div>

        {error && (
          <p className="text-xs text-[#991B1B] bg-[#FEF2F2] border border-[#FECACA] px-3 py-2 rounded-lg">
            {error}
          </p>
        )}
        {note && (
          <p className="text-xs text-[#00635A] bg-[#007A6E]/10 border border-[#007A6E]/25 px-3 py-2 rounded-lg flex items-center gap-1.5">
            <Check className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
            <span>{note}</span>
          </p>
        )}
      </form>

      {/* Existing Promo Offers List */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
        {promos.map((offer) => (
          <div
            key={offer.code}
            className={`p-4 rounded-xl bg-white border flex flex-col justify-between gap-3 ${
              offer.active ? 'border-[#007A6E]/25' : 'border-[#171918]/10 opacity-75'
            }`}
          >
            <div className="flex items-start justify-between gap-3">
              <div className="space-y-1">
                <div className="flex items-center gap-2">
                  <Tag className="w-3.5 h-3.5 text-[#007A6E]" aria-hidden="true" />
                  <span className="font-mono text-sm font-bold text-[#171918]">{offer.code}</span>
                  <span className="font-mono text-xs font-semibold text-[#007A6E]">
                    {offer.discountPercent}% OFF
                  </span>
                </div>
                <p className="text-xs text-[#4A504D]">{offer.label}</p>
                <p className="text-[11px] text-[#5C6360] font-mono">
                  {offer.minOrder > 0 ? `Min. order: ${formatINR(offer.minOrder)}` : 'No minimum order'}
                </p>
              </div>

              <button
                type="button"
                disabled={busyCode === offer.code}
                onClick={() => {
                  void handleToggleActive(offer);
                }}
                className={`px-2.5 py-1 rounded-md text-[11px] font-semibold border cursor-pointer transition-colors disabled:opacity-50 ${
                  offer.active
                    ? 'border-[#007A6E]/30 bg-[#007A6E]/10 text-[#00635A]'
                    : 'border-[#171918]/15 bg-[#FAF9F6] text-[#5C6360]'
                }`}
              >
                {offer.active ? 'Active' : 'Paused'}
              </button>
            </div>

            <div className="pt-2.5 border-t border-[#171918]/8 flex items-center justify-between gap-2">
              <button
                type="button"
                onClick={() => startEdit(offer)}
                className="inline-flex items-center gap-1 text-xs font-semibold text-[#007A6E] hover:underline cursor-pointer"
              >
                <Pencil className="w-3 h-3" aria-hidden="true" />
                <span>Edit Offer</span>
              </button>

              <button
                type="button"
                disabled={busyCode === offer.code}
                onClick={() => {
                  void handleDelete(offer.code);
                }}
                className="inline-flex items-center gap-1 text-xs font-medium text-[#787F7C] hover:text-[#B91C1C] cursor-pointer disabled:opacity-50"
              >
                {BUILTIN_PROMO_CODES.has(offer.code) ? (
                  <>
                    <RotateCcw className="w-3 h-3" aria-hidden="true" />
                    <span>Reset</span>
                  </>
                ) : (
                  <>
                    <Trash2 className="w-3 h-3" aria-hidden="true" />
                    <span>Delete</span>
                  </>
                )}
              </button>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
