import { useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  ChevronLeft,
  ChevronRight,
  ExternalLink,
  ShieldCheck,
  Star,
} from 'lucide-react';
import { sanitizeHttpUrl } from '../services/sheetsApi';
import type { Product } from '../types/store';
import { getProductImages } from '../utils/productImages';
import { ProductCard } from './ProductCard';
import { SmartImage } from './SmartImage';

interface ProductPageProps {
  product: Product;
  allProducts: Product[];
  onBackHome: () => void;
  onSelectCategory: (categoryName: string) => void;
  onOpenProduct: (product: Product) => void;
}

const gbpFormatter = new Intl.NumberFormat('en-GB', {
  style: 'currency',
  currency: 'GBP',
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

const countFormatter = new Intl.NumberFormat('en-GB');

export function ProductPage({
  product,
  allProducts,
  onBackHome,
  onSelectCategory,
  onOpenProduct,
}: ProductPageProps) {
  const images = useMemo(() => getProductImages(product), [product]);
  const [activeImageIndex, setActiveImageIndex] = useState(0);

  // Reset gallery index whenever a different product opens
  useEffect(() => {
    setActiveImageIndex(0);
  }, [product.product_id]);

  // Keyboard navigation for multi-image gallery
  useEffect(() => {
    if (images.length <= 1) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'ArrowLeft') {
        setActiveImageIndex((prev) => (prev - 1 + images.length) % images.length);
      } else if (e.key === 'ArrowRight') {
        setActiveImageIndex((prev) => (prev + 1) % images.length);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [images.length]);

  // STRICT: Only products from the EXACT SAME category (never show other categories)
  const recommendedProducts = useMemo(() => {
    const currentCategory = String(product.category || '').trim().toLowerCase();
    if (!currentCategory) return [];
    return allProducts.filter(
      (candidate) =>
        candidate.product_id !== product.product_id &&
        String(candidate.category || '').trim().toLowerCase() === currentCategory
    );
  }, [allProducts, product.category, product.product_id]);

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

  const currentImageSrc = images[activeImageIndex] || product.image_url;

  return (
    <div className="bg-white">
      <div className="mx-auto max-w-7xl px-4 py-6 sm:px-6 sm:py-8 lg:px-8 lg:py-10">
        {/* Top Breadcrumb & Back Navigation */}
        <div className="mb-6 flex flex-wrap items-center gap-3 text-xs text-slate-500 sm:text-sm">
          <button
            type="button"
            onClick={onBackHome}
            className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 font-semibold text-slate-700 transition-colors hover:bg-slate-50 hover:text-slate-900 focus-visible:outline-2 focus-visible:outline-blue-700 whitespace-nowrap"
          >
            <ArrowLeft className="h-4 w-4" aria-hidden="true" />
            <span>Back to Deals</span>
          </button>

          <nav aria-label="Breadcrumb" className="flex min-w-0 items-center gap-2 text-xs text-slate-500">
            <button
              type="button"
              onClick={onBackHome}
              className="hover:text-slate-900 hover:underline underline-offset-4 whitespace-nowrap"
            >
              Home
            </button>
            {product.category && (
              <>
                <span aria-hidden="true" className="text-slate-300">
                  /
                </span>
                <button
                  type="button"
                  onClick={() => onSelectCategory(product.category)}
                  className="hover:text-slate-900 hover:underline underline-offset-4 whitespace-nowrap"
                >
                  {product.category}
                </button>
              </>
            )}
            <span aria-hidden="true" className="text-slate-300">
              /
            </span>
            <span className="truncate font-medium text-slate-700 max-w-[200px] sm:max-w-xs">
              {product.title}
            </span>
          </nav>
        </div>

        {/* Main 2-Column Product Detail View */}
        <div className="grid grid-cols-1 items-start gap-8 lg:grid-cols-12 lg:gap-12">
          {/* Left Column: Multi-Image Gallery (1 to 5 photos) */}
          <div className="lg:col-span-6 lg:sticky lg:top-24">
            <div className="relative aspect-square w-full overflow-hidden rounded-2xl border border-slate-200 bg-slate-50">
              <SmartImage
                src={currentImageSrc}
                alt={`${product.title} — photo ${activeImageIndex + 1} of ${Math.max(1, images.length)}`}
                fallbackTitle={product.title}
                className="h-full w-full object-contain bg-white sm:object-cover"
              />

              {images.length > 1 && (
                <>
                  <button
                    type="button"
                    onClick={() =>
                      setActiveImageIndex((prev) => (prev - 1 + images.length) % images.length)
                    }
                    className="absolute left-3 top-1/2 inline-flex h-10 w-10 -translate-y-1/2 items-center justify-center rounded-full border border-slate-200 bg-white/90 text-slate-800 shadow-sm backdrop-blur-xs transition-colors hover:bg-white focus-visible:outline-2 focus-visible:outline-blue-700"
                    aria-label="Previous product image"
                  >
                    <ChevronLeft className="h-5 w-5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setActiveImageIndex((prev) => (prev + 1) % images.length)}
                    className="absolute right-3 top-1/2 inline-flex h-10 w-10 -translate-y-1/2 items-center justify-center rounded-full border border-slate-200 bg-white/90 text-slate-800 shadow-sm backdrop-blur-xs transition-colors hover:bg-white focus-visible:outline-2 focus-visible:outline-blue-700"
                    aria-label="Next product image"
                  >
                    <ChevronRight className="h-5 w-5" />
                  </button>
                  <div className="absolute bottom-3 right-3 rounded-md bg-slate-900/75 px-2.5 py-1 text-xs font-medium text-white tabular-nums">
                    {activeImageIndex + 1} / {images.length}
                  </div>
                </>
              )}
            </div>

            {/* Thumbnail Strip (shown when 2–5 images exist) */}
            {images.length > 1 && (
              <div
                className="mt-3 grid grid-cols-5 gap-2.5"
                role="tablist"
                aria-label="Product gallery thumbnails"
              >
                {images.map((imgUrl, idx) => {
                  const isActive = idx === activeImageIndex;
                  return (
                    <button
                      key={`${imgUrl}-${idx}`}
                      type="button"
                      role="tab"
                      aria-selected={isActive}
                      onClick={() => setActiveImageIndex(idx)}
                      className={`relative aspect-square overflow-hidden rounded-lg border-2 bg-slate-50 transition-all focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700 ${
                        isActive
                          ? 'border-blue-700 ring-1 ring-blue-700/20'
                          : 'border-slate-200 opacity-75 hover:opacity-100 hover:border-slate-300'
                      }`}
                      aria-label={`View photo ${idx + 1}`}
                    >
                      <SmartImage
                        src={imgUrl}
                        alt={`${product.title} thumbnail ${idx + 1}`}
                        fallbackTitle={`${idx + 1}`}
                        className="h-full w-full object-cover"
                      />
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          {/* Right Column: Contiguous Purchase Module & Description */}
          <div className="lg:col-span-6">
            <div className="flex flex-col">
              {/* Quiet unboxed category kicker */}
              {product.category && (
                <button
                  type="button"
                  onClick={() => onSelectCategory(product.category)}
                  className="mb-2 w-fit text-xs font-semibold tracking-wider text-blue-700 uppercase hover:underline underline-offset-4"
                >
                  {product.category}
                </button>
              )}

              <h1 className="font-display text-2xl font-bold leading-tight tracking-tight text-slate-900 sm:text-3xl lg:text-[2rem] [text-wrap:balance]">
                {product.title}
              </h1>

              {/* Rating & Sold Count */}
              <div className="mt-3 flex flex-wrap items-center gap-x-2.5 gap-y-1 text-sm text-slate-600 tabular-nums">
                <span className="inline-flex items-center gap-1.5 font-semibold text-slate-900">
                  <Star className="h-4 w-4 fill-amber-500 text-amber-500" aria-hidden="true" />
                  {Number(product.rating || 0).toFixed(1)} out of 5
                </span>
                <span aria-hidden="true" className="text-slate-300">
                  ·
                </span>
                <span>{countFormatter.format(product.sold_count || 0)} sold</span>
              </div>

              {/* Price & Discount Block */}
              <div className="mt-6 border-y border-slate-200 py-5 tabular-nums">
                <div className="flex flex-wrap items-baseline gap-3">
                  <span className="font-display text-3xl font-bold text-slate-900 sm:text-4xl">
                    {gbpFormatter.format(product.current_price)}
                  </span>
                  {showOriginalPrice && (
                    <span className="text-lg text-slate-400 line-through">
                      {gbpFormatter.format(product.original_price)}
                    </span>
                  )}
                  {displayDiscount > 0 && (
                    <span className="text-base font-bold text-red-600">
                      -{displayDiscount}% OFF
                    </span>
                  )}
                </div>
                {savings > 0 && (
                  <p className="mt-1.5 text-sm font-medium text-emerald-700">
                    You save {gbpFormatter.format(savings)} off list price
                  </p>
                )}
              </div>

              {/* Primary Direct Affiliate CTA — labeled "Click & Buy" */}
              <div className="mt-6">
                {safeAffiliateUrl ? (
                  <a
                    href={safeAffiliateUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex min-h-[52px] w-full items-center justify-center gap-2 rounded-xl bg-blue-700 px-6 py-3.5 text-base font-semibold text-white transition-colors duration-150 hover:bg-blue-800 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700 sm:w-auto sm:min-w-[260px]"
                  >
                    <span>Click &amp; Buy</span>
                    <ExternalLink className="h-4 w-4 shrink-0" aria-hidden="true" />
                  </a>
                ) : (
                  <span className="inline-flex min-h-[52px] w-full cursor-not-allowed items-center justify-center rounded-xl bg-slate-100 px-6 py-3.5 text-base font-medium text-slate-400 sm:w-auto sm:min-w-[260px]">
                    Link Unavailable
                  </span>
                )}

                <div className="mt-3 flex items-center gap-2 text-xs text-slate-500">
                  <ShieldCheck className="h-4 w-4 shrink-0 text-emerald-600" aria-hidden="true" />
                  <span>Opens the official partner store checkout directly in a new tab.</span>
                </div>
              </div>

              {/* Product Description */}
              <div className="mt-8 border-t border-slate-200 pt-6">
                <h2 className="font-display text-base font-bold text-slate-900">
                  Product Description
                </h2>
                <p className="mt-3 max-w-[68ch] whitespace-pre-line text-sm leading-relaxed text-slate-600 sm:text-[15px]">
                  {product.description ||
                    'Verified USA retail product available via direct partner checkout.'}
                </p>
              </div>
            </div>
          </div>
        </div>

        {/* You May Also Like — Strictly Same Category Only */}
        {recommendedProducts.length > 0 && (
          <section
            aria-labelledby="recommended-heading"
            className="mt-14 border-t border-slate-200 pt-10 sm:mt-16 sm:pt-12"
          >
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <h2
                id="recommended-heading"
                className="font-display text-xl font-bold tracking-tight text-slate-900 sm:text-2xl"
              >
                You May Also Like
              </h2>
              <span className="text-xs font-medium text-slate-500">
                More from {product.category}
              </span>
            </div>

            <div className="mt-6 grid grid-cols-2 gap-3.5 sm:gap-5 lg:grid-cols-4">
              {recommendedProducts.map((item) => (
                <ProductCard
                  key={item.product_id}
                  product={item}
                  onOpenProduct={onOpenProduct}
                />
              ))}
            </div>
          </section>
        )}
      </div>
    </div>
  );
}
