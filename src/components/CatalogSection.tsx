import { useMemo, useState } from 'react';
import { Minus, Plus, Search, SlidersHorizontal, Star } from 'lucide-react';
import { formatINR, type Product, type ProductCategory } from '../data/products';
import type { CartItem } from '../types/cart';
import { ProductArtwork } from './ProductArtwork';

interface CatalogSectionProps {
  products: Product[];
  cartItems: CartItem[];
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
  onSelectProduct,
  onQuickAdd,
  onUpdateQuantity,
}: CatalogSectionProps) {
  const [activeFilter, setActiveFilter] = useState<FilterOption>('all');
  const [sortBy, setSortBy] = useState<SortOption>('featured');
  const [searchQuery, setSearchQuery] = useState('');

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

                      {!product.isCustomizableBox && inBagQty > 0 && decrementTarget ? (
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
                            disabled={inBagQty >= 50}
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
