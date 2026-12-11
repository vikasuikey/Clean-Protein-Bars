import { useState, type FormEvent } from 'react';
import { ArrowRight, Check, Star } from 'lucide-react';
import { VERIFIED_REVIEWS } from '../data/products';

interface ReviewsAndNewsletterProps {
  onApplyWelcomePromo: (code: string) => void;
}

export function ReviewsAndNewsletter({ onApplyWelcomePromo }: ReviewsAndNewsletterProps) {
  const [email, setEmail] = useState('');
  const [subscribed, setSubscribed] = useState(false);

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!email.trim() || !email.includes('@')) return;
    setSubscribed(true);
    setEmail('');
  };

  return (
    <>
      {/* Verified Community Reviews */}
      <section id="reviews" className="py-16 sm:py-20 lg:py-24 border-b border-[#171918]/10">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-8 border-b border-[#171918]/10">
            <div>
              <p className="text-xs font-medium text-[#007A6E] mb-2">Verified Community</p>
              <h2 className="font-display text-3xl sm:text-4xl font-bold tracking-tight text-[#171918] text-balance">
                Real athletes, busy days, real crunch.
              </h2>
            </div>
            <p className="text-sm text-[#5C6360] tabular-nums">
              4.9 average rating across 1,400+ orders in India
            </p>
          </div>

          <div className="mt-10 grid grid-cols-1 md:grid-cols-3 gap-7">
            {VERIFIED_REVIEWS.map((review) => (
              <figure
                key={review.id}
                className="bg-white rounded-2xl border border-[#171918]/10 p-6 flex flex-col justify-between"
              >
                <div>
                  <div className="flex items-center justify-between gap-2 text-xs text-[#5C6360]">
                    <div className="flex items-center gap-0.5" aria-label={`${review.rating} out of 5 stars`}>
                      {Array.from({ length: review.rating }).map((_, idx) => (
                        <Star
                          key={idx}
                          className="w-3.5 h-3.5 fill-[#D9822B] text-[#D9822B]"
                          aria-hidden="true"
                        />
                      ))}
                    </div>
                    <span className="truncate">{review.productPurchased}</span>
                  </div>

                  <blockquote className="mt-4 text-sm sm:text-[15px] leading-relaxed text-[#171918]">
                    “{review.quote}”
                  </blockquote>
                </div>

                <figcaption className="mt-6 pt-4 border-t border-[#171918]/8">
                  <p className="text-sm font-semibold text-[#171918]">{review.author}</p>
                  <p className="text-xs text-[#5C6360]">
                    {review.role} · {review.city}
                  </p>
                  <p className="mt-2 text-xs font-medium text-[#007A6E]">{review.outcome}</p>
                </figcaption>
              </figure>
            ))}
          </div>
        </div>
      </section>

      {/* Newsletter Crunch Club */}
      <section className="py-16 sm:py-20 bg-[#F2F0EA] border-b border-[#171918]/10">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
            <div className="lg:col-span-6">
              <p className="text-xs font-medium text-[#007A6E] mb-2">Join the Crunch Club</p>
              <h2 className="font-display text-3xl sm:text-4xl font-bold tracking-tight text-[#171918] text-balance">
                Get 10% off your first Snackergy box.
              </h2>
              <p className="mt-3 text-sm sm:text-base text-[#4A504D] max-w-[46ch] leading-relaxed">
                Early access to seasonal small-batch drops, transparent nutrition breakdowns, and
                subscriber-only savings. Zero spam—unsubscribe in one click.
              </p>
            </div>

            <div className="lg:col-span-6">
              {subscribed ? (
                <div className="bg-white rounded-2xl border border-[#007A6E]/25 p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                  <div>
                    <p className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#007A6E]">
                      <Check className="w-4 h-4" aria-hidden="true" />
                      Welcome to Snackergy Club
                    </p>
                    <p className="mt-1 text-sm text-[#4A504D]">
                      Use code <span className="font-mono font-semibold text-[#171918]">FIRST10</span>{' '}
                      at checkout for 10% off your entire order.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => onApplyWelcomePromo('FIRST10')}
                    className="px-4 py-2.5 min-h-[42px] rounded-lg bg-[#007A6E] text-white text-xs font-semibold hover:bg-[#00635A] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    Apply to Bag
                  </button>
                </div>
              ) : (
                <form
                  onSubmit={handleSubmit}
                  className="bg-white rounded-2xl border border-[#171918]/10 p-3 flex flex-col sm:flex-row gap-2.5"
                >
                  <label htmlFor="club-email" className="sr-only">
                    Email address
                  </label>
                  <input
                    id="club-email"
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="Enter your email address"
                    className="flex-1 px-4 py-3 text-sm text-[#171918] placeholder:text-[#787F7C] bg-transparent focus:outline-none"
                  />
                  <button
                    type="submit"
                    className="inline-flex items-center justify-center gap-2 px-6 py-3 min-h-[46px] rounded-xl bg-[#007A6E] text-white text-sm font-semibold hover:bg-[#00635A] active:scale-[0.98] transition-all whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    <span>Unlock 10% Off</span>
                    <ArrowRight className="w-4 h-4" aria-hidden="true" />
                  </button>
                </form>
              )}
              <p className="mt-3 text-xs text-[#5C6360]">
                Orders above ₹1,499 also qualify for <span className="font-mono">SNACK20</span> (20% off).
              </p>
            </div>
          </div>
        </div>
      </section>
    </>
  );
}
