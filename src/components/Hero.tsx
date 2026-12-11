import { useState } from 'react';
import { ArrowRight } from 'lucide-react';
import { HERO_IMAGE } from '../data/products';

interface HeroProps {
  onShopNow: () => void;
  onExploreCustomBox: () => void;
}

interface ProofMetric {
  value?: string;
  label: string;
  sublabel: string;
}

const PROOF_METRICS: ProofMetric[] = [
  { value: '20g', label: 'Clean Protein', sublabel: 'Pea & cold-filtered whey isolate' },
  { value: 'Zero', label: 'Added Sugar', sublabel: 'Sweetened only with dates & monk fruit' },
  { label: 'Real Ingredients', sublabel: 'Whole roasted nuts, cocoa & berries' },
  { value: '7 Days', label: 'Small-Batch Fresh', sublabel: 'Pressed & shipped from Bengaluru' },
];

export function Hero({ onShopNow, onExploreCustomBox }: HeroProps) {
  const [imgError, setImgError] = useState(false);

  return (
    <section id="top" className="border-b border-[#171918]/10">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10 sm:py-14 lg:py-16">
        {/* Balanced 2-Column Editorial Hero Split */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-stretch">
          <div className="lg:col-span-5 flex flex-col justify-center py-2">
            <p className="text-xs font-medium tracking-wide text-[#007A6E] mb-4">
              Small-Batch Clean Nutrition · Crafted in India
            </p>
            <h1 className="font-display text-[clamp(2.5rem,4.4vw,3.9rem)] font-bold tracking-[-0.03em] leading-[1.04] text-[#171918] text-balance">
              Real food protein bars with honest crunch.
            </h1>
            <p className="mt-5 text-base leading-relaxed text-[#4A504D] max-w-[46ch]">
              20g clean protein, whole roasted almonds and peanuts, 70% dark chocolate, and zero
              artificial sweeteners. Made for Indian workouts, workdays, and guilt-free cravings.
            </p>

            <div className="mt-8 flex flex-wrap items-center gap-4">
              <button
                type="button"
                onClick={onShopNow}
                className="inline-flex items-center justify-center gap-2.5 px-6 py-3.5 min-h-[48px] rounded-lg bg-[#007A6E] text-white text-sm font-semibold hover:bg-[#00635A] active:scale-[0.98] transition-all whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#007A6E]"
              >
                <span>Shop the Collection</span>
                <ArrowRight className="w-4 h-4" aria-hidden="true" />
              </button>

              <button
                type="button"
                onClick={onExploreCustomBox}
                className="inline-flex items-center justify-center gap-1.5 px-4 py-3.5 min-h-[48px] rounded-lg text-sm font-semibold text-[#171918] hover:text-[#007A6E] underline underline-offset-4 decoration-[#171918]/25 hover:decoration-[#007A6E] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                Build a 12-Bar Box (Save 33%)
              </button>
            </div>

            <div className="mt-8 pt-6 border-t border-[#171918]/10 flex flex-wrap items-center gap-x-4 gap-y-2 text-xs text-[#5C6360]">
              <span>4.9 / 5 from 1,400+ verified buyers</span>
              <span aria-hidden="true">·</span>
              <span>Cash on Delivery &amp; UPI available</span>
              <span aria-hidden="true">·</span>
              <span>FSSAI Certified</span>
            </div>
          </div>

          <div className="lg:col-span-7">
            <div className="relative w-full aspect-[16/10] lg:aspect-auto lg:h-full min-h-[300px] sm:min-h-[380px] lg:min-h-[460px] rounded-2xl overflow-hidden bg-[#EAE6DD] border border-[#171918]/8">
              {!imgError ? (
                <img
                  src={HERO_IMAGE}
                  alt="Snackergy Dark Chocolate and Peanut Butter protein bars broken open on warm travertine stone surrounded by whole almonds and dates"
                  referrerPolicy="no-referrer"
                  onError={() => setImgError(true)}
                  className="w-full h-full object-cover object-center"
                />
              ) : (
                <div className="w-full h-full flex items-center justify-center p-8 text-center text-[#5C6360]">
                  <span className="font-display text-lg font-semibold text-[#171918]">
                    Snackergy Artisanal Protein Bars
                  </span>
                </div>
              )}
              <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-[#151B19]/75 via-[#151B19]/25 to-transparent p-5 sm:p-6 flex items-end justify-between gap-4 text-[#FAF9F6]">
                <p className="text-xs sm:text-sm font-medium">
                  Dark Chocolate Almond &amp; Peanut Butter Crunch — Pressed Weekly
                </p>
                <span className="font-mono text-xs text-[#FAF9F6]/85 whitespace-nowrap shrink-0 tabular-nums">
                  20g Protein · 60g Bar
                </span>
              </div>
            </div>
          </div>
        </div>

        {/* Full-Width 4-Column Proof Strip */}
        <div className="mt-10 sm:mt-12 pt-8 border-t border-[#171918]/10 grid grid-cols-2 lg:grid-cols-4 gap-6 sm:gap-8">
          {PROOF_METRICS.map((metric) => (
            <div key={metric.label} className="min-w-0">
              {metric.value ? (
                <>
                  <p className="font-display text-2xl sm:text-3xl font-bold text-[#171918] tabular-nums">
                    {metric.value}
                  </p>
                  <p className="mt-1 text-sm font-semibold text-[#171918]">{metric.label}</p>
                  <p className="mt-0.5 text-xs text-[#5C6360] leading-relaxed">{metric.sublabel}</p>
                </>
              ) : (
                <>
                  <p className="font-display text-2xl sm:text-3xl font-bold text-[#171918] leading-tight">
                    {metric.label}
                  </p>
                  <p className="mt-1.5 text-xs text-[#5C6360] leading-relaxed">{metric.sublabel}</p>
                </>
              )}
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
