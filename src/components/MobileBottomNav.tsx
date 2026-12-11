import { Package, ShoppingBag, SlidersHorizontal, Store } from 'lucide-react';

interface MobileBottomNavProps {
  cartCount: number;
  onShop: () => void;
  onBuildBox: () => void;
  onOrders: () => void;
  onOpenBag: () => void;
}

export function MobileBottomNav({
  cartCount,
  onShop,
  onBuildBox,
  onOrders,
  onOpenBag,
}: MobileBottomNavProps) {
  return (
    <nav
      aria-label="Mobile quick navigation"
      className="md:hidden fixed bottom-0 inset-x-0 z-40 h-14 bg-[#FAF9F6]/95 backdrop-blur-md border-t border-[#171918]/10 grid grid-cols-4 items-center"
    >
      <button
        type="button"
        onClick={onShop}
        className="h-full min-h-[44px] flex flex-col items-center justify-center gap-0.5 text-[#171918] active:text-[#007A6E] cursor-pointer"
      >
        <Store className="w-5 h-5" aria-hidden="true" />
        <span className="text-[10px] font-semibold tracking-tight">Shop</span>
      </button>

      <button
        type="button"
        onClick={onBuildBox}
        className="h-full min-h-[44px] flex flex-col items-center justify-center gap-0.5 text-[#5C6360] active:text-[#007A6E] cursor-pointer"
      >
        <SlidersHorizontal className="w-5 h-5" aria-hidden="true" />
        <span className="text-[10px] font-medium tracking-tight">12-Box</span>
      </button>

      <button
        type="button"
        onClick={onOrders}
        className="h-full min-h-[44px] flex flex-col items-center justify-center gap-0.5 text-[#5C6360] active:text-[#007A6E] cursor-pointer"
      >
        <Package className="w-5 h-5" aria-hidden="true" />
        <span className="text-[10px] font-medium tracking-tight">Orders</span>
      </button>

      <button
        type="button"
        onClick={onOpenBag}
        aria-label={`Open shopping bag, ${cartCount} items`}
        className="h-full min-h-[44px] flex flex-col items-center justify-center gap-0.5 text-[#007A6E] cursor-pointer relative"
      >
        <div className="relative">
          <ShoppingBag className="w-5 h-5" aria-hidden="true" />
          {cartCount > 0 && (
            <span className="absolute -top-1.5 -right-2.5 min-w-[16px] h-4 px-1 rounded-full bg-[#007A6E] text-white font-mono text-[10px] font-semibold flex items-center justify-center tabular-nums">
              {cartCount}
            </span>
          )}
        </div>
        <span className="text-[10px] font-semibold tracking-tight">Bag</span>
      </button>
    </nav>
  );
}
