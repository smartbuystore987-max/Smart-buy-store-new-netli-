import { ExternalLink, Star } from 'lucide-react';
import { sanitizeHttpUrl } from '../services/sheetsApi';
import type { Product } from '../types/store';
import { SmartImage } from './SmartImage';

interface ProductCardProps {
  product: Product;
  onQuickView: (product: Product) => void;
}

const usdFormatter = new Intl.NumberFormat('en-US', {
  style: 'currency',
  currency: 'USD',
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

const countFormatter = new Intl.NumberFormat('en-US');

export function ProductCard({ product, onQuickView }: ProductCardProps) {
  const safeAffiliateUrl = sanitizeHttpUrl(product.affiliate_url);
  const showOriginalPrice =
    product.original_price > product.current_price && product.original_price > 0;
  const displayDiscount =
    product.discount > 0
      ? product.discount
      : showOriginalPrice
        ? Math.round(((product.original_price - product.current_price) / product.original_price) * 100)
        : 0;

  return (
    <article className="group flex h-full flex-col overflow-hidden rounded-xl border border-slate-200 bg-white transition-all duration-200 hover:-translate-y-0.5 hover:shadow-md">
      {/* Product Image */}
      <button
        type="button"
        onClick={() => onQuickView(product)}
        className="relative aspect-[4/3] w-full overflow-hidden border-b border-slate-100 bg-slate-50 text-left focus-visible:outline-2 focus-visible:outline-inset focus-visible:outline-blue-700"
        aria-label={`View details for ${product.title}`}
      >
        <SmartImage
          src={product.image_url}
          alt={product.title}
          fallbackTitle={product.title}
          className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
        />
      </button>

      {/* Card Body */}
      <div className="flex flex-1 flex-col p-3.5 sm:p-4">
        {/* Clean Unboxed Metadata Line */}
        <div className="flex items-center justify-between gap-2 text-xs text-slate-500">
          <span className="truncate font-medium uppercase tracking-wide text-slate-500">
            {product.category || 'General'}
          </span>
          {product.featured && (
            <span className="shrink-0 font-semibold text-blue-700">Featured</span>
          )}
        </div>

        {/* Product Title */}
        <button
          type="button"
          onClick={() => onQuickView(product)}
          className="mt-1.5 text-left focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700"
        >
          <h3 className="font-display line-clamp-2 min-h-[2.5rem] text-sm font-semibold leading-snug text-slate-900 group-hover:text-blue-700 sm:text-[15px]">
            {product.title}
          </h3>
        </button>

        {/* Rating & Sold Count (tabular numerals, unboxed) */}
        <div className="mt-2 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-slate-600 tabular-nums">
          <span className="inline-flex items-center gap-1 font-semibold text-slate-900">
            <Star className="h-3.5 w-3.5 fill-amber-500 text-amber-500" aria-hidden="true" />
            {Number(product.rating || 0).toFixed(1)}
          </span>
          <span aria-hidden="true" className="text-slate-300">
            ·
          </span>
          <span>{countFormatter.format(product.sold_count || 0)} sold</span>
        </div>

        {/* Pricing Row */}
        <div className="mt-auto pt-3">
          <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5 tabular-nums">
            <span className="font-display text-lg font-bold text-slate-900 sm:text-xl">
              {usdFormatter.format(product.current_price)}
            </span>
            {showOriginalPrice && (
              <span className="text-xs text-slate-400 line-through sm:text-sm">
                {usdFormatter.format(product.original_price)}
              </span>
            )}
            {displayDiscount > 0 && (
              <span className="text-xs font-bold text-red-600 sm:text-sm">
                {displayDiscount}% OFF
              </span>
            )}
          </div>

          {/* Direct Affiliate CTA */}
          {safeAffiliateUrl ? (
            <a
              href={safeAffiliateUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="mt-3 inline-flex min-h-[42px] w-full items-center justify-center gap-1.5 rounded-lg bg-blue-700 px-3 py-2.5 text-sm font-semibold text-white transition-colors duration-150 hover:bg-blue-800 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700 whitespace-nowrap"
            >
              <span>Click &amp; Buy</span>
              <ExternalLink className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            </a>
          ) : (
            <span className="mt-3 inline-flex min-h-[42px] w-full cursor-not-allowed items-center justify-center rounded-lg bg-slate-100 px-3 py-2.5 text-sm font-medium text-slate-400">
              Link Unavailable
            </span>
          )}
        </div>
      </div>
    </article>
  );
}
