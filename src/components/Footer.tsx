import { Lock } from 'lucide-react';

interface FooterProps {
  onOpenOrderTracker: () => void;
  onOpenCustomBox: () => void;
  onOpenInstallGuide: () => void;
  onOpenAdmin: () => void;
}

export function Footer({
  onOpenOrderTracker,
  onOpenCustomBox,
  onOpenInstallGuide,
  onOpenAdmin,
}: FooterProps) {
  return (
    <footer id="contact" className="bg-[#FAF9F6] pt-14 pb-24 md:pb-10">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="grid grid-cols-1 md:grid-cols-12 gap-10 pb-12 border-b border-[#171918]/10">
          <div className="md:col-span-5">
            <a
              href="#top"
              className="font-display text-xl font-bold tracking-tight text-[#171918] inline-flex items-center gap-2"
            >
              <svg viewBox="0 0 28 28" className="w-6 h-6 shrink-0" aria-hidden="true">
                <rect x="2" y="2" width="24" height="24" rx="6" fill="#007A6E" />
                <path
                  d="M15.8 6.5L9.5 15h4.8l-1.9 6.5L19 12.8h-4.8l1.6-6.3z"
                  fill="#FAF9F6"
                />
              </svg>
              Snackergy
            </a>
            <p className="mt-3 text-sm text-[#5C6360] max-w-[36ch] leading-relaxed">
              Real food protein bars pressed weekly in small batches in Bengaluru, India. Honest
              macros, whole roasted nuts, zero artificial sweeteners.
            </p>
            <p className="mt-4 text-xs text-[#5C6360]">
              Support: <a href="mailto:hello@snackergy.in" className="text-[#171918] hover:underline">hello@snackergy.in</a> · Mon–Sat, 9 AM–6 PM IST
            </p>
          </div>

          <div className="md:col-span-2">
            <h3 className="text-xs font-semibold text-[#171918] mb-3.5">Shop</h3>
            <ul className="space-y-2.5 text-sm text-[#5C6360]">
              <li>
                <a href="#shop" className="hover:text-[#171918] transition-colors">
                  All Protein Bars
                </a>
              </li>
              <li>
                <a href="#shop" className="hover:text-[#171918] transition-colors">
                  Energy Boost Bars
                </a>
              </li>
              <li>
                <a href="#shop" className="hover:text-[#171918] transition-colors">
                  Variety 8-Pack
                </a>
              </li>
              <li>
                <button
                  type="button"
                  onClick={onOpenCustomBox}
                  className="hover:text-[#171918] transition-colors cursor-pointer text-left"
                >
                  Monthly 12-Bar Box
                </button>
              </li>
            </ul>
          </div>

          <div className="md:col-span-2">
            <h3 className="text-xs font-semibold text-[#171918] mb-3.5">Company</h3>
            <ul className="space-y-2.5 text-sm text-[#5C6360]">
              <li>
                <a href="#story" className="hover:text-[#171918] transition-colors">
                  Our Promise
                </a>
              </li>
              <li>
                <a href="#macros" className="hover:text-[#171918] transition-colors">
                  Macro Transparency
                </a>
              </li>
              <li>
                <a href="#reviews" className="hover:text-[#171918] transition-colors">
                  Customer Reviews
                </a>
              </li>
              <li>
                <button
                  type="button"
                  onClick={onOpenInstallGuide}
                  className="hover:text-[#171918] transition-colors cursor-pointer text-left text-[#007A6E] font-medium"
                >
                  Install Mobile App
                </button>
              </li>
            </ul>
          </div>

          <div className="md:col-span-3">
            <h3 className="text-xs font-semibold text-[#171918] mb-3.5">Orders &amp; Delivery</h3>
            <ul className="space-y-2.5 text-sm text-[#5C6360]">
              <li>
                <button
                  type="button"
                  onClick={onOpenOrderTracker}
                  className="hover:text-[#171918] transition-colors cursor-pointer text-left"
                >
                  Track Your Order
                </button>
              </li>
              <li>Free pan-India shipping above ₹999</li>
              <li>Cash on Delivery &amp; UPI accepted</li>
              <li>FSSAI Lic. No. 11224334001982</li>
            </ul>
          </div>
        </div>

        <div className="pt-7 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 text-xs text-[#5C6360]">
          <p>© {new Date().getFullYear()} Snackergy Foods Pvt. Ltd. Made with intention in India.</p>
          <div className="flex flex-wrap items-center gap-4">
            <p>Secure payments via UPI · Cards · Razorpay · Cash on Delivery</p>
            <button
              type="button"
              onClick={onOpenAdmin}
              className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md border border-[#171918]/12 text-[#5C6360] hover:text-[#171918] hover:border-[#171918]/30 transition-colors cursor-pointer"
            >
              <Lock className="w-3 h-3" aria-hidden="true" />
              <span>Admin</span>
            </button>
          </div>
        </div>
      </div>
    </footer>
  );
}
