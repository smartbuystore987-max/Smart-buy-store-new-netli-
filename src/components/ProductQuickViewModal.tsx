import { useEffect } from 'react';
import { ExternalLink, Star, X } from 'lucide-react';
import { sanitizeHttpUrl } from '../services/sheetsApi';
import type { Product } from '../types/store';
import { SmartImage } from './SmartImage';

interface ProductQuickViewModalProps {
  product: Product | null;
  onClose: () => void;
}

const usdFormatter = new Intl.NumberFormat('en-US', {
  style: 'currency',
  currency: 'USD',
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

const countFormatter = new Intl.NumberFormat('en-US');

export function ProductQuickViewModal({ product, onClose }: ProductQuickViewModalProps) {
  useEffect(() => {
    if (!product) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [product, onClose]);

  if (!product) return null;

  const safeAffiliateUrl = sanitizeHttpUrl(product.affiliate_url);
  const showOriginalPrice =
    product.original_price > product.current_price && product.original_price > 0;
  const savings = showOriginalPrice ? product.original_price - product.current_price : 0;
  const displayDiscount =
    product.discount > 0
      ? product.discount
      : showOriginalPrice
        ? Math.round((savings / product.original_price) * 100)
        : 0;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-[2px]"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-labelledby="quick-view-title"
    >
      <div
        className="relative max-h-[90vh] w-full max-w-3xl overflow-y-auto rounded-2xl border border-slate-200 bg-white shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <button
          type="button"
          onClick={onClose}
          className="absolute right-4 top-4 z-10 inline-flex h-10 w-10 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-600 transition-colors hover:bg-slate-50 hover:text-slate-900 focus-visible:outline-2 focus-visible:outline-blue-700"
          aria-label="Close product details"
        >
          <X className="h-5 w-5" />
        </button>

        <div className="grid grid-cols-1 md:grid-cols-2">
          {/* Left Image Pane */}
          <div className="aspect-[4/3] w-full bg-slate-50 md:aspect-auto md:min-h-[360px]">
            <SmartImage
              src={product.image_url}
              alt={product.title}
              fallbackTitle={product.title}
              className="h-full w-full object-cover"
            />
          </div>

          {/* Right Details & Purchase Module */}
          <div className="flex flex-col p-6 sm:p-8">
            <div className="flex items-center gap-2 text-xs text-slate-500">
              <span className="font-semibold uppercase tracking-wider text-slate-500">
                {product.category || 'General'}
              </span>
              {product.featured && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="font-semibold text-blue-700">Featured Deal</span>
                </>
              )}
            </div>

            <h2
              id="quick-view-title"
              className="font-display mt-2 text-xl font-bold leading-snug text-slate-900 sm:text-2xl"
            >
              {product.title}
            </h2>

            <div className="mt-3 flex items-center gap-2 text-sm text-slate-600 tabular-nums">
              <span className="inline-flex items-center gap-1 font-semibold text-slate-900">
                <Star className="h-4 w-4 fill-amber-500 text-amber-500" aria-hidden="true" />
                {Number(product.rating || 0).toFixed(1)} out of 5
              </span>
              <span aria-hidden="true" className="text-slate-300">
                ·
              </span>
              <span>{countFormatter.format(product.sold_count || 0)} bought recently</span>
            </div>

            <div className="mt-5 border-y border-slate-100 py-4 tabular-nums">
              <div className="flex flex-wrap items-baseline gap-3">
                <span className="font-display text-3xl font-bold text-slate-900">
                  {usdFormatter.format(product.current_price)}
                </span>
                {showOriginalPrice && (
                  <span className="text-base text-slate-400 line-through">
                    {usdFormatter.format(product.original_price)}
                  </span>
                )}
                {displayDiscount > 0 && (
                  <span className="text-sm font-bold text-red-600">
                    Save {displayDiscount}%
                  </span>
                )}
              </div>
              {savings > 0 && (
                <p className="mt-1 text-xs text-slate-500">
                  You save {usdFormatter.format(savings)} off list price
                </p>
              )}
            </div>

            <p className="mt-4 flex-1 text-sm leading-relaxed text-slate-600 whitespace-pre-line">
              {product.description || 'Verified USA retail product available via direct partner checkout.'}
            </p>

            <div className="mt-6">
              {safeAffiliateUrl ? (
                <a
                  href={safeAffiliateUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex min-h-[46px] w-full items-center justify-center gap-2 rounded-lg bg-blue-700 px-5 py-3 text-sm font-semibold text-white transition-colors hover:bg-blue-800 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700"
                >
                  <span>Click &amp; Buy Now</span>
                  <ExternalLink className="h-4 w-4" aria-hidden="true" />
                </a>
              ) : (
                <span className="inline-flex min-h-[46px] w-full items-center justify-center rounded-lg bg-slate-100 px-5 py-3 text-sm font-medium text-slate-400">
                  Affiliate Link Unavailable
                </span>
              )}
              <p className="mt-2.5 text-center text-xs text-slate-400">
                Opens the official partner store in a new tab.
              </p>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
