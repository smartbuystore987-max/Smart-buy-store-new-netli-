import { useCallback, useEffect, useMemo, useState } from 'react';
import { AlertCircle, RefreshCw, Search, SlidersHorizontal } from 'lucide-react';
import { AdminPanel } from './components/AdminPanel';
import { Header } from './components/Header';
import { HeroBanner } from './components/HeroBanner';
import { ProductCard } from './components/ProductCard';
import { ProductPage } from './components/ProductPage';
import {
  getSavedBrowserApiUrl,
  isValidAppsScriptUrl,
  resolveApiUrl,
  saveBrowserApiUrl,
} from './config/apiConfig';
import { fetchCatalog } from './services/sheetsApi';
import type { Category, Product } from './types/store';

type SortOption = 'newest' | 'discount' | 'rating' | 'price-asc' | 'price-desc';

function readProductIdFromHash(): string | null {
  if (typeof window === 'undefined') return null;
  const hash = window.location.hash || '';
  const match = hash.match(/^#\/product\/([^/?#]+)/);
  return match?.[1] ? decodeURIComponent(match[1]) : null;
}

export default function App() {
  // Optional browser-saved override URL configured via Admin
  const [sessionApiUrl, setSessionApiUrl] = useState(() => getSavedBrowserApiUrl());
  const activeApiUrl = resolveApiUrl(sessionApiUrl);
  const isApiConfigured = isValidAppsScriptUrl(activeApiUrl);

  // Live Google Sheets data
  const [products, setProducts] = useState<Product[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [loading, setLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');

  // Public browsing filters
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState('all');
  const [sortBy, setSortBy] = useState<SortOption>('newest');

  // Dedicated Product Page routing state synced with URL hash (#/product/:id)
  const [activeProductId, setActiveProductId] = useState<string | null>(() =>
    readProductIdFromHash()
  );

  // Modals
  const [adminOpen, setAdminOpen] = useState(false);
  const [infoModal, setInfoModal] = useState<'about' | 'disclosure' | 'terms' | null>(null);

  // Sync with browser Back / Forward buttons
  useEffect(() => {
    const onHashChange = () => {
      setActiveProductId(readProductIdFromHash());
      window.scrollTo({ top: 0, behavior: 'auto' });
    };
    window.addEventListener('hashchange', onHashChange);
    return () => window.removeEventListener('hashchange', onHashChange);
  }, []);

  const loadStoreCatalog = useCallback(
    async (overrideUrl?: string) => {
      const targetUrl = resolveApiUrl(overrideUrl ?? sessionApiUrl);
      if (!isValidAppsScriptUrl(targetUrl)) {
        setProducts([]);
        setCategories([]);
        setErrorMessage('');
        setLoading(false);
        return;
      }

      setLoading(true);
      setErrorMessage('');
      try {
        const data = await fetchCatalog(targetUrl);
        setProducts(data.products);
        setCategories(data.categories);
      } catch (err) {
        setErrorMessage(
          err instanceof Error
            ? err.message
            : 'Unable to load products from Google Sheets.'
        );
      } finally {
        setLoading(false);
      }
    },
    [sessionApiUrl]
  );

  useEffect(() => {
    loadStoreCatalog();
  }, [loadStoreCatalog]);

  const activeProduct = useMemo(() => {
    if (!activeProductId) return null;
    return products.find((p) => p.product_id === activeProductId) || null;
  }, [activeProductId, products]);

  function openProductPage(product: Product) {
    setActiveProductId(product.product_id);
    window.location.hash = `#/product/${encodeURIComponent(product.product_id)}`;
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  function goBackHome(nextCategory?: string) {
    if (nextCategory) {
      setSelectedCategory(nextCategory);
    }
    setActiveProductId(null);
    if (window.location.hash.startsWith('#/product/')) {
      window.history.pushState(null, '', window.location.pathname + window.location.search);
    }
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  function handleSelectCategoryFromProduct(categoryName: string) {
    setSelectedCategory(categoryName);
    setActiveProductId(null);
    if (window.location.hash.startsWith('#/product/')) {
      window.history.pushState(null, '', window.location.pathname + window.location.search);
    }
    window.setTimeout(() => {
      document.getElementById('latest-deals')?.scrollIntoView({ behavior: 'smooth' });
    }, 40);
  }

  // Combine saved Google Sheets categories with any category names used on published products
  const filterCategories = useMemo(() => {
    const map = new Map<string, string>();
    for (const cat of categories) {
      if (cat.name.trim()) {
        map.set(cat.name.trim().toLowerCase(), cat.name.trim());
      }
    }
    for (const prod of products) {
      if (prod.category.trim()) {
        const key = prod.category.trim().toLowerCase();
        if (!map.has(key)) {
          map.set(key, prod.category.trim());
        }
      }
    }
    return Array.from(map.values()).sort((a, b) => a.localeCompare(b));
  }, [categories, products]);

  const filteredProducts = useMemo(() => {
    const q = searchQuery.toLowerCase().trim();
    const cat = selectedCategory.toLowerCase().trim();

    const matched = products.filter((p) => {
      if (cat !== 'all' && p.category.toLowerCase().trim() !== cat) {
        return false;
      }
      if (!q) return true;
      return (
        p.title.toLowerCase().includes(q) ||
        p.description.toLowerCase().includes(q) ||
        p.category.toLowerCase().includes(q)
      );
    });

    const sorted = [...matched];
    switch (sortBy) {
      case 'discount':
        sorted.sort((a, b) => b.discount - a.discount);
        break;
      case 'rating':
        sorted.sort((a, b) => b.rating - a.rating || b.sold_count - a.sold_count);
        break;
      case 'price-asc':
        sorted.sort((a, b) => a.current_price - b.current_price);
        break;
      case 'price-desc':
        sorted.sort((a, b) => b.current_price - a.current_price);
        break;
      case 'newest':
      default:
        sorted.sort(
          (a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime()
        );
        break;
    }

    return sorted;
  }, [products, searchQuery, selectedCategory, sortBy]);

  function handleApplySessionApiUrl(nextUrl: string) {
    saveBrowserApiUrl(nextUrl);
    setSessionApiUrl(nextUrl);
    loadStoreCatalog(nextUrl);
  }

  return (
    <div className="flex min-h-screen flex-col bg-white text-slate-900">
      <Header onGoHome={() => goBackHome()} />

      <main className="flex-1">
        {activeProductId ? (
          activeProduct ? (
            <ProductPage
              product={activeProduct}
              allProducts={products}
              onBackHome={() => goBackHome()}
              onSelectCategory={handleSelectCategoryFromProduct}
              onOpenProduct={openProductPage}
            />
          ) : loading ? (
            <div className="mx-auto max-w-7xl px-4 py-12 sm:px-6 lg:px-8">
              <div className="grid grid-cols-1 gap-8 lg:grid-cols-12">
                <div className="aspect-square animate-pulse rounded-2xl bg-slate-100 lg:col-span-6" />
                <div className="space-y-4 lg:col-span-6">
                  <div className="h-4 w-28 animate-pulse rounded bg-slate-100" />
                  <div className="h-9 w-3/4 animate-pulse rounded bg-slate-100" />
                  <div className="h-5 w-48 animate-pulse rounded bg-slate-100" />
                  <div className="h-14 w-56 animate-pulse rounded bg-slate-100" />
                  <div className="h-12 w-60 animate-pulse rounded-xl bg-slate-100" />
                </div>
              </div>
            </div>
          ) : (
            <div className="mx-auto max-w-2xl px-4 py-20 text-center">
              <h1 className="font-display text-2xl font-bold text-slate-900">
                Product not found
              </h1>
              <p className="mt-2 text-sm text-slate-500">
                This item may have been removed or is currently unavailable.
              </p>
              <button
                type="button"
                onClick={() => goBackHome()}
                className="mt-6 inline-flex min-h-[42px] items-center justify-center rounded-lg bg-blue-700 px-5 py-2.5 text-sm font-semibold text-white hover:bg-blue-800"
              >
                Back to All Deals
              </button>
            </div>
          )
        ) : (
          <>
            <HeroBanner />

            {/* Latest Products & Searchable Catalog Section */}
            <section id="latest-deals" className="pt-6 pb-12 sm:pt-8 sm:pb-16">
              <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
                <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
                  <h2 className="font-display text-xl font-bold tracking-tight text-slate-900 sm:text-2xl">
                    Latest Products
                  </h2>

                  {/* Search & Sort Controls */}
                  <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center">
                    <div className="relative min-w-[240px] sm:w-72">
                      <Search
                        className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400"
                        aria-hidden="true"
                      />
                      <input
                        type="search"
                        value={searchQuery}
                        onChange={(e) => setSearchQuery(e.target.value)}
                        placeholder="Search deals..."
                        aria-label="Search products"
                        className="min-h-[42px] w-full rounded-lg border border-slate-300 bg-white py-2 pl-10 pr-3.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-700 focus:outline-none"
                      />
                    </div>

                    <div className="relative flex items-center">
                      <SlidersHorizontal
                        className="pointer-events-none absolute left-3 h-4 w-4 text-slate-400"
                        aria-hidden="true"
                      />
                      <select
                        value={sortBy}
                        onChange={(e) => setSortBy(e.target.value as SortOption)}
                        aria-label="Sort products"
                        className="min-h-[42px] w-full rounded-lg border border-slate-300 bg-white py-2 pl-9 pr-8 text-sm font-medium text-slate-700 focus:border-blue-700 focus:outline-none sm:w-auto"
                      >
                        <option value="newest">Latest Arrivals</option>
                        <option value="discount">Biggest Discount</option>
                        <option value="rating">Top Rated</option>
                        <option value="price-asc">Price: Low to High</option>
                        <option value="price-desc">Price: High to Low</option>
                      </select>
                    </div>
                  </div>
                </div>

                {/* Interactive Category Filter Tabs */}
                {filterCategories.length > 0 && (
                  <div
                    className="mt-6 flex items-center gap-1.5 overflow-x-auto pb-1"
                    role="tablist"
                    aria-label="Filter products by category"
                  >
                    <button
                      type="button"
                      role="tab"
                      aria-selected={selectedCategory === 'all'}
                      onClick={() => setSelectedCategory('all')}
                      className={`min-h-[38px] rounded-lg px-3.5 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                        selectedCategory === 'all'
                          ? 'bg-slate-900 text-white'
                          : 'border border-slate-200 bg-white text-slate-600 hover:bg-slate-50 hover:text-slate-900'
                      }`}
                    >
                      All Categories
                    </button>
                    {filterCategories.map((catName) => {
                      const active = selectedCategory.toLowerCase() === catName.toLowerCase();
                      return (
                        <button
                          key={catName}
                          type="button"
                          role="tab"
                          aria-selected={active}
                          onClick={() => setSelectedCategory(catName)}
                          className={`min-h-[38px] rounded-lg px-3.5 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                            active
                              ? 'bg-slate-900 text-white'
                              : 'border border-slate-200 bg-white text-slate-600 hover:bg-slate-50 hover:text-slate-900'
                          }`}
                        >
                          {catName}
                        </button>
                      );
                    })}
                  </div>
                )}

                {/* Catalog States: Unconfigured / Loading / Error / Empty / Grid */}
                <div className="mt-8">
                  {!isApiConfigured ? (
                    <div className="rounded-2xl border border-dashed border-slate-300 bg-slate-50/60 px-6 py-12 text-center">
                      <p className="font-display text-base font-semibold text-slate-900">
                        New curated deals arriving soon
                      </p>
                      <p className="mt-1 text-sm text-slate-500">
                        Check back shortly for today&apos;s featured offers and everyday essentials.
                      </p>
                    </div>
                  ) : loading && products.length === 0 ? (
                    <div
                      className="grid grid-cols-2 gap-3.5 sm:gap-5 lg:grid-cols-4"
                      aria-label="Loading products"
                    >
                      {Array.from({ length: 8 }).map((_, idx) => (
                        <div
                          key={idx}
                          className="overflow-hidden rounded-xl border border-slate-200 bg-white"
                        >
                          <div className="aspect-[4/3] animate-pulse bg-slate-100" />
                          <div className="space-y-3 p-4">
                            <div className="h-3 w-20 animate-pulse rounded bg-slate-100" />
                            <div className="h-4 w-full animate-pulse rounded bg-slate-100" />
                            <div className="h-4 w-2/3 animate-pulse rounded bg-slate-100" />
                            <div className="h-10 w-full animate-pulse rounded-lg bg-slate-100" />
                          </div>
                        </div>
                      ))}
                    </div>
                  ) : errorMessage ? (
                    <div
                      role="alert"
                      className="flex flex-col items-center rounded-2xl border border-red-200 bg-red-50/70 px-6 py-10 text-center"
                    >
                      <AlertCircle className="h-7 w-7 text-red-600" />
                      <h3 className="font-display mt-3 text-base font-bold text-slate-900">
                        Unable to load products right now
                      </h3>
                      <p className="mt-1 max-w-lg text-sm text-red-700">{errorMessage}</p>
                      <div className="mt-5 flex flex-wrap items-center justify-center gap-3">
                        <button
                          type="button"
                          onClick={() => loadStoreCatalog()}
                          className="inline-flex min-h-[40px] items-center gap-2 rounded-lg bg-slate-900 px-4 py-2 text-sm font-semibold text-white hover:bg-slate-800"
                        >
                          <RefreshCw className="h-4 w-4" />
                          <span>Retry</span>
                        </button>
                      </div>
                    </div>
                  ) : filteredProducts.length === 0 ? (
                    <div className="rounded-2xl border border-dashed border-slate-300 bg-slate-50/60 px-6 py-12 text-center">
                      <p className="font-display text-base font-semibold text-slate-900">
                        {products.length === 0
                          ? 'No published products yet'
                          : 'No products match your search'}
                      </p>
                      <p className="mt-1 text-sm text-slate-500">
                        {products.length === 0
                          ? 'New deals will appear here as soon as they are published.'
                          : 'Try adjusting your search keywords or selecting All Categories.'}
                      </p>
                      {(searchQuery || selectedCategory !== 'all') && (
                        <button
                          type="button"
                          onClick={() => {
                            setSearchQuery('');
                            setSelectedCategory('all');
                          }}
                          className="mt-4 inline-flex min-h-[38px] items-center rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-800 hover:bg-slate-50"
                        >
                          Clear Filters
                        </button>
                      )}
                    </div>
                  ) : (
                    <div className="grid grid-cols-2 gap-3.5 sm:gap-5 lg:grid-cols-4">
                      {filteredProducts.map((product) => (
                        <ProductCard
                          key={product.product_id}
                          product={product}
                          onOpenProduct={openProductPage}
                        />
                      ))}
                    </div>
                  )}
                </div>
              </div>
            </section>
          </>
        )}
      </main>

      {/* Structured Storefront Footer — Catalog, Categories, About above; discreet Admin at the very bottom */}
      <footer id="about" className="border-t border-slate-200 bg-slate-50">
        <div className="mx-auto max-w-7xl px-4 pt-12 pb-8 sm:px-6 lg:px-8">
          <div className="grid grid-cols-2 gap-8 md:grid-cols-12">
            {/* Brand & About Column */}
            <div className="col-span-2 md:col-span-5">
              <a
                href="#top"
                onClick={(e) => {
                  e.preventDefault();
                  goBackHome();
                }}
                className="font-display text-base font-bold tracking-tight text-slate-900"
              >
                Smart Buy Store
              </a>
              <p className="mt-3 max-w-sm text-xs leading-relaxed text-slate-600">
                Smart Buy Store curates top-rated everyday deals across electronics, home essentials, and lifestyle gear for US shoppers—linking directly to official merchant checkouts at no extra cost.
              </p>
              <p className="mt-3 max-w-sm text-[11px] leading-relaxed text-slate-500">
                Affiliate Disclosure: As an affiliate partner, Smart Buy Store may earn a commission from qualifying purchases made through our links.
              </p>
            </div>

            {/* Navigation & Catalog Column */}
            <div className="col-span-1 md:col-span-2">
              <p className="font-display text-xs font-bold tracking-wide text-slate-900 uppercase">
                Store
              </p>
              <ul className="mt-3 space-y-2.5 text-xs text-slate-600">
                <li>
                  <a
                    href="#top"
                    onClick={(e) => {
                      e.preventDefault();
                      goBackHome();
                    }}
                    className="hover:text-slate-900 hover:underline underline-offset-4"
                  >
                    Home
                  </a>
                </li>
                <li>
                  <a
                    href="#latest-deals"
                    onClick={(e) => {
                      e.preventDefault();
                      setSortBy('newest');
                      handleSelectCategoryFromProduct('all');
                    }}
                    className="hover:text-slate-900 hover:underline underline-offset-4"
                  >
                    Full Catalog
                  </a>
                </li>
                <li>
                  <a
                    href="#latest-deals"
                    onClick={(e) => {
                      e.preventDefault();
                      setSortBy('discount');
                      handleSelectCategoryFromProduct(selectedCategory);
                    }}
                    className="hover:text-slate-900 hover:underline underline-offset-4"
                  >
                    Biggest Savings
                  </a>
                </li>
                <li>
                  <a
                    href="#latest-deals"
                    onClick={(e) => {
                      e.preventDefault();
                      setSortBy('rating');
                      handleSelectCategoryFromProduct(selectedCategory);
                    }}
                    className="hover:text-slate-900 hover:underline underline-offset-4"
                  >
                    Top Rated
                  </a>
                </li>
              </ul>
            </div>

            {/* Categories Column */}
            <div className="col-span-1 md:col-span-3">
              <p className="font-display text-xs font-bold tracking-wide text-slate-900 uppercase">
                Categories
              </p>
              <ul className="mt-3 space-y-2.5 text-xs text-slate-600">
                <li>
                  <a
                    href="#latest-deals"
                    onClick={(e) => {
                      e.preventDefault();
                      handleSelectCategoryFromProduct('all');
                    }}
                    className="hover:text-slate-900 hover:underline underline-offset-4"
                  >
                    All Categories
                  </a>
                </li>
                {filterCategories.slice(0, 5).map((catName) => (
                  <li key={catName}>
                    <a
                      href="#latest-deals"
                      onClick={(e) => {
                        e.preventDefault();
                        handleSelectCategoryFromProduct(catName);
                      }}
                      className="hover:text-slate-900 hover:underline underline-offset-4"
                    >
                      {catName}
                    </a>
                  </li>
                ))}
              </ul>
            </div>

            {/* About & Policies Column */}
            <div className="col-span-2 md:col-span-2">
              <p className="font-display text-xs font-bold tracking-wide text-slate-900 uppercase">
                Information
              </p>
              <ul className="mt-3 space-y-2.5 text-xs text-slate-600">
                <li>
                  <button
                    type="button"
                    onClick={() => setInfoModal('about')}
                    className="hover:text-slate-900 hover:underline underline-offset-4"
                  >
                    About Us
                  </button>
                </li>
                <li>
                  <button
                    type="button"
                    onClick={() => setInfoModal('disclosure')}
                    className="hover:text-slate-900 hover:underline underline-offset-4"
                  >
                    Affiliate Disclosure
                  </button>
                </li>
                <li>
                  <button
                    type="button"
                    onClick={() => setInfoModal('terms')}
                    className="hover:text-slate-900 hover:underline underline-offset-4"
                  >
                    Pricing &amp; Terms
                  </button>
                </li>
              </ul>
            </div>
          </div>

          {/* Very Bottom Legal Bar — Discreet Admin Button Tucked Last */}
          <div className="mt-10 flex flex-wrap items-center justify-between gap-4 border-t border-slate-200 pt-5 text-[11px] text-slate-400">
            <p>
              &copy; {new Date().getFullYear()} Smart Buy Store. All rights reserved. · Curated for USA Shoppers
            </p>

            <div className="flex items-center gap-4">
              <button
                type="button"
                onClick={() => setAdminOpen(true)}
                className="text-[11px] text-slate-400 transition-colors hover:text-slate-600"
              >
                Admin
              </button>
            </div>
          </div>
        </div>
      </footer>

      {/* Footer Info Modal (About / Disclosure / Terms) */}
      {infoModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-[2px]"
          onClick={() => setInfoModal(null)}
          role="dialog"
          aria-modal="true"
        >
          <div
            className="w-full max-w-lg rounded-2xl border border-slate-200 bg-white p-6 shadow-xl"
            onClick={(e) => e.stopPropagation()}
          >
            <h3 className="font-display text-lg font-bold text-slate-900">
              {infoModal === 'about'
                ? 'About Smart Buy Store'
                : infoModal === 'disclosure'
                  ? 'Affiliate Disclosure'
                  : 'Pricing & Terms'}
            </h3>
            <p className="mt-3 text-sm leading-relaxed text-slate-600">
              {infoModal === 'about'
                ? 'Smart Buy Store is an independent US product discovery storefront. We highlight top-rated electronics, home goods, and everyday essentials with verified deal discounts and direct merchant checkout links.'
                : infoModal === 'disclosure'
                  ? 'In compliance with FTC guidelines, Smart Buy Store participates in affiliate marketing programs. When you click a "Click & Buy" button on a product page and complete a purchase on a partner retailer site, we may earn a small commission at zero extra cost to you.'
                  : 'All prices, discounts, ratings, and availability shown on Smart Buy Store reflect the information published at the time of listing and may change on the destination retailer checkout page.'}
            </p>
            <div className="mt-6 flex justify-end">
              <button
                type="button"
                onClick={() => setInfoModal(null)}
                className="rounded-lg bg-slate-900 px-4 py-2 text-xs font-semibold text-white hover:bg-slate-800"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Password-Protected Admin Panel */}
      <AdminPanel
        isOpen={adminOpen}
        onClose={() => setAdminOpen(false)}
        sessionApiUrl={sessionApiUrl}
        onApplySessionApiUrl={handleApplySessionApiUrl}
        onCatalogMutated={() => loadStoreCatalog()}
      />
    </div>
  );
}
