import { ArrowUpRight } from 'lucide-react';
import { CRAFT_PILLARS, formatINR, type Product } from '../data/products';

interface CraftAndMacrosSectionProps {
  barProducts: Product[];
  onSelectProduct: (product: Product) => void;
}

export function CraftAndMacrosSection({
  barProducts,
  onSelectProduct,
}: CraftAndMacrosSectionProps) {
  return (
    <section id="story" className="bg-[#151B19] text-[#FAF9F6] py-16 sm:py-20 lg:py-24">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        {/* Top Editorial Story Grid */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-14 pb-16 border-b border-white/12">
          <div className="lg:col-span-5">
            <p className="text-xs font-medium tracking-wide text-[#7FE0D4] mb-3">
              Our Promise &amp; Craft
            </p>
            <h2 className="font-display text-3xl sm:text-4xl lg:text-[2.75rem] font-bold tracking-tight leading-[1.08] text-balance">
              Ingredients that hold up in broad daylight.
            </h2>
            <p className="mt-5 text-base leading-relaxed text-[#FAF9F6]/75 max-w-[44ch]">
              We started Snackergy in India because every bar on the shelf either hid behind vague
              proprietary syrups or tasted like dry sawdust. Our rule is simple: whole roasted nuts,
              real cocoa, clean protein isolate, and nothing you cannot pronounce.
            </p>
          </div>

          <div className="lg:col-span-7 grid grid-cols-1 sm:grid-cols-2 gap-x-8 gap-y-10">
            {CRAFT_PILLARS.map((pillar) => (
              <div
                key={pillar.index}
                className="pt-5 border-t border-white/15 flex flex-col justify-between"
              >
                <div>
                  <span className="font-mono text-xs text-[#7FE0D4] tabular-nums">
                    {pillar.index}.
                  </span>
                  <h3 className="mt-2 font-display text-lg font-semibold text-white">
                    {pillar.title}
                  </h3>
                  <p className="mt-2 text-sm leading-relaxed text-[#FAF9F6]/72">
                    {pillar.description}
                  </p>
                </div>
                <p className="mt-4 font-mono text-xs text-[#B7E4DD]">{pillar.proof}</p>
              </div>
            ))}
          </div>
        </div>

        {/* Interactive Flavor & Macro Comparison Table */}
        <div id="macros" className="pt-16">
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-8">
            <div>
              <p className="text-xs font-medium tracking-wide text-[#7FE0D4] mb-2">
                Full Transparency
              </p>
              <h3 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-white">
                Compare macros across every bar
              </h3>
            </div>
            <p className="text-xs text-[#FAF9F6]/65">
              Per single bar · Select any flavor to view full ingredients
            </p>
          </div>

          <div className="overflow-x-auto -mx-4 px-4 sm:mx-0 sm:px-0">
            <table className="w-full min-w-[680px] text-left border-collapse">
              <thead>
                <tr className="border-b border-white/15 text-xs text-[#FAF9F6]/65 font-medium">
                  <th className="py-3.5 pr-4 font-medium">Flavor</th>
                  <th className="py-3.5 px-4 font-medium">Diet Profile</th>
                  <th className="py-3.5 px-4 font-medium text-right">Protein</th>
                  <th className="py-3.5 px-4 font-medium text-right">Calories</th>
                  <th className="py-3.5 px-4 font-medium text-right">Net Carbs</th>
                  <th className="py-3.5 px-4 font-medium text-right">Fiber</th>
                  <th className="py-3.5 px-4 font-medium text-right">Added Sugar</th>
                  <th className="py-3.5 pl-4 font-medium text-right">Bar Price</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/10 text-sm">
                {barProducts.map((bar) => (
                  <tr
                    key={bar.id}
                    onClick={() => onSelectProduct(bar)}
                    className="group hover:bg-white/[0.04] transition-colors cursor-pointer"
                  >
                    <td className="py-4 pr-4">
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          onSelectProduct(bar);
                        }}
                        className="inline-flex items-center gap-1.5 font-semibold text-white group-hover:text-[#7FE0D4] transition-colors text-left cursor-pointer"
                      >
                        <span>{bar.shortName}</span>
                        <ArrowUpRight
                          className="w-3.5 h-3.5 opacity-60 group-hover:opacity-100 transition-opacity"
                          aria-hidden="true"
                        />
                      </button>
                      <p className="text-xs text-[#FAF9F6]/60 mt-0.5">{bar.categoryLabel}</p>
                    </td>
                    <td className="py-4 px-4 text-xs text-[#FAF9F6]/75">
                      {bar.dietary.slice(0, 2).join(' · ')}
                    </td>
                    <td className="py-4 px-4 text-right font-mono font-medium text-[#7FE0D4] tabular-nums">
                      {bar.nutrition.protein}g
                    </td>
                    <td className="py-4 px-4 text-right font-mono text-[#FAF9F6]/90 tabular-nums">
                      {bar.nutrition.calories} kcal
                    </td>
                    <td className="py-4 px-4 text-right font-mono text-[#FAF9F6]/90 tabular-nums">
                      {bar.nutrition.netCarbs}g
                    </td>
                    <td className="py-4 px-4 text-right font-mono text-[#FAF9F6]/90 tabular-nums">
                      {bar.nutrition.fiber}g
                    </td>
                    <td className="py-4 px-4 text-right font-mono text-[#FAF9F6]/90 tabular-nums">
                      {bar.nutrition.addedSugar}g
                    </td>
                    <td className="py-4 pl-4 text-right font-mono font-medium text-white tabular-nums">
                      {formatINR(bar.price)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </section>
  );
}
