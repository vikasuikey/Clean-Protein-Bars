import { useEffect, useState } from 'react';
import { Package } from 'lucide-react';
import type { Product } from '../data/products';

interface ProductArtworkProps {
  product: Product;
  className?: string;
}

export function MonthlyBoxVisual({ className = '' }: { className?: string }) {
  return (
    <div
      className={`relative w-full h-full bg-[#ECE8DF] flex items-center justify-center overflow-hidden p-6 ${className}`}
      role="img"
      aria-label="Snackergy Custom Monthly 12-Bar Box illustration"
    >
      {/* Subtle architectural travertine light gradient */}
      <div
        className="absolute inset-0 opacity-80"
        style={{
          background:
            'radial-gradient(circle at 25% 20%, rgba(255,255,255,0.75) 0%, rgba(236,232,223,0.2) 55%, rgba(214,207,194,0.45) 100%)',
        }}
      />

      {/* Minimalist collector box architectural SVG */}
      <div className="relative z-10 w-full max-w-[270px] aspect-[4/3] rounded-xl bg-[#006B60] shadow-[0_22px_36px_-14px_rgba(23,25,24,0.38)] border border-[#00574E] p-4 flex flex-col justify-between text-[#FAF9F6]">
        <div className="flex items-start justify-between gap-2">
          <div>
            <p className="text-[10px] font-mono tracking-[0.14em] text-[#B7E4DD]">SNACKERGY CLUB</p>
            <p className="font-display text-lg font-semibold leading-tight mt-0.5">
              Custom 12-Bar Box
            </p>
          </div>
          <span className="font-mono text-[11px] text-[#FAF9F6]/85 tabular-nums">12×</span>
        </div>

        {/* 12 bar slots representing customizable flavors */}
        <div className="grid grid-cols-6 gap-1.5 my-2" aria-hidden="true">
          {[
            '#3B2820',
            '#3B2820',
            '#3B2820',
            '#9C5E23',
            '#9C5E23',
            '#9C5E23',
            '#2E2B2A',
            '#2E2B2A',
            '#2E2B2A',
            '#8F2D46',
            '#8F2D46',
            '#8F2D46',
          ].map((color, idx) => (
            <div
              key={idx}
              className="h-9 rounded-[4px] border border-white/15 shadow-inner flex flex-col justify-end p-1"
              style={{ backgroundColor: color }}
            >
              <div className="h-[2px] w-full bg-white/35 rounded-full" />
            </div>
          ))}
        </div>

        <div className="flex items-center justify-between pt-2 border-t border-white/15 text-[11px] text-[#D8F1EC]">
          <span>4 flavors · Your ratio</span>
          <span className="font-mono tabular-nums">Save 33%</span>
        </div>
      </div>
    </div>
  );
}

export function ProductArtwork({ product, className = '' }: ProductArtworkProps) {
  const [hasError, setHasError] = useState(false);

  useEffect(() => {
    setHasError(false);
  }, [product.image]);

  if (product.customVisual === 'monthly-box') {
    return <MonthlyBoxVisual className={className} />;
  }

  if (!product.image || hasError) {
    return (
      <div
        className={`w-full h-full bg-[#ECE8DF] flex flex-col items-center justify-center p-6 text-center text-[#5C6360] ${className}`}
      >
        <Package className="w-8 h-8 mb-2 text-[#007A6E]" aria-hidden="true" />
        <span className="font-display text-sm font-semibold text-[#171918]">{product.shortName}</span>
        <span className="text-xs mt-1">{product.nutrition.protein}g Protein</span>
      </div>
    );
  }

  return (
    <img
      src={product.image}
      alt={product.imageAlt}
      referrerPolicy="no-referrer"
      onError={() => setHasError(true)}
      className={`w-full h-full object-cover object-center ${className}`}
    />
  );
}
