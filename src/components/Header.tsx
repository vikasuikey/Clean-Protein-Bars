import { useState } from 'react';
import { Menu, ShoppingBag, X } from 'lucide-react';

interface HeaderProps {
  cartCount: number;
  onOpenCart: () => void;
  onOpenOrderTracker: () => void;
}

export function Header({ cartCount, onOpenCart, onOpenOrderTracker }: HeaderProps) {
  const [bannerVisible, setBannerVisible] = useState(true);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  return (
    <>
      {bannerVisible && (
        <div className="bg-[#151B19] text-[#FAF9F6] h-9 px-4 flex items-center justify-center relative text-xs">
          <p className="truncate pr-6 text-[#FAF9F6]/90">
            Free pan-India shipping above ₹999 · New customers get automatic{' '}
            <span className="font-mono font-medium text-[#7FE0D4]">20% OFF (WELCOME20)</span> on their first order
          </p>
          <button
            type="button"
            onClick={() => setBannerVisible(false)}
            aria-label="Dismiss shipping announcement"
            className="absolute right-3 p-1 text-[#FAF9F6]/70 hover:text-white transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#7FE0D4]"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      <header className="sticky top-0 z-40 bg-[#FAF9F6]/95 backdrop-blur-md border-b border-[#171918]/10">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-14 md:h-16 flex items-center justify-between gap-8">
          {/* Zone 1: Single-line Brand Wordmark */}
          <a
            href="#top"
            className="font-display text-xl font-bold tracking-tight text-[#171918] whitespace-nowrap shrink-0 flex items-center gap-2 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#007A6E]"
          >
            <svg
              viewBox="0 0 28 28"
              className="w-6 h-6 shrink-0"
              aria-hidden="true"
            >
              <rect x="2" y="2" width="24" height="24" rx="6" fill="#007A6E" />
              <path
                d="M15.8 6.5L9.5 15h4.8l-1.9 6.5L19 12.8h-4.8l1.6-6.3z"
                fill="#FAF9F6"
              />
            </svg>
            Snackergy
          </a>

          {/* Zone 2: 5 concise single-line text navigation links */}
          <nav
            aria-label="Primary navigation"
            className="hidden md:flex items-center gap-7 text-sm font-medium text-[#4A504D]"
          >
            <a
              href="#shop"
              className="hover:text-[#171918] hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0"
            >
              Shop
            </a>
            <a
              href="#macros"
              className="hover:text-[#171918] hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0"
            >
              Flavors
            </a>
            <a
              href="#story"
              className="hover:text-[#171918] hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0"
            >
              Our Story
            </a>
            <a
              href="#reviews"
              className="hover:text-[#171918] hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0"
            >
              Reviews
            </a>
            <button
              type="button"
              onClick={onOpenOrderTracker}
              className="hover:text-[#171918] hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              Track Order
            </button>
          </nav>

          {/* Zone 3: 1 primary action (plus mobile menu trigger on small screens) */}
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={onOpenCart}
              aria-label={`Open shopping bag, ${cartCount} items`}
              className="inline-flex items-center gap-2 px-4 py-2.5 min-h-[40px] rounded-lg bg-[#007A6E] text-white text-sm font-semibold hover:bg-[#00635A] active:scale-[0.98] transition-all whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#007A6E]"
            >
              <ShoppingBag className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>Bag</span>
              <span className="font-mono text-xs tabular-nums bg-white/15 px-1.5 py-0.5 rounded">
                {cartCount}
              </span>
            </button>

            <button
              type="button"
              onClick={() => setMobileMenuOpen((prev) => !prev)}
              aria-label={mobileMenuOpen ? 'Close navigation menu' : 'Open navigation menu'}
              aria-expanded={mobileMenuOpen}
              className="md:hidden p-2.5 min-h-[44px] min-w-[44px] inline-flex items-center justify-center rounded-lg text-[#171918] hover:bg-[#171918]/5 transition-colors"
            >
              {mobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
            </button>
          </div>
        </div>

        {/* Mobile navigation drawer */}
        {mobileMenuOpen && (
          <nav
            aria-label="Mobile navigation"
            className="md:hidden border-t border-[#171918]/10 bg-[#FAF9F6] px-4 py-4 flex flex-col gap-1"
          >
            {[
              { label: 'Shop', href: '#shop' },
              { label: 'Flavors & Macros', href: '#macros' },
              { label: 'Our Story', href: '#story' },
              { label: 'Reviews', href: '#reviews' },
            ].map((item) => (
              <a
                key={item.href}
                href={item.href}
                onClick={() => setMobileMenuOpen(false)}
                className="px-3 py-3 text-base font-medium text-[#171918] rounded-lg hover:bg-[#171918]/5"
              >
                {item.label}
              </a>
            ))}
            <button
              type="button"
              onClick={() => {
                setMobileMenuOpen(false);
                onOpenOrderTracker();
              }}
              className="px-3 py-3 text-left text-base font-medium text-[#007A6E] rounded-lg hover:bg-[#007A6E]/5"
            >
              Track Order
            </button>
          </nav>
        )}
      </header>
    </>
  );
}
