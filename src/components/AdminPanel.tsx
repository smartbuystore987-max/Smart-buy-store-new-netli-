import { useCallback, useEffect, useMemo, useState, type ChangeEvent, type FormEvent } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Check,
  Edit3,
  ExternalLink,
  FolderPlus,
  ImagePlus,
  Loader2,
  Lock,
  LogOut,
  Plus,
  RefreshCw,
  Search,
  Star,
  Trash2,
  X,
} from 'lucide-react';
import { API_CONFIG, isValidAppsScriptUrl, resolveApiUrl } from '../config/apiConfig';
import {
  createCategory,
  createProduct,
  deleteCategory,
  deleteProduct,
  fetchAdminDashboard,
  sanitizeHttpUrl,
  updateCategory,
  updateProduct,
  uploadProductImage,
  verifyAdminAuth,
} from '../services/sheetsApi';
import type { Category, Product, ProductFormInput, ProductStatus } from '../types/store';
import { getProductImages, MAX_PRODUCT_IMAGES } from '../utils/productImages';
import { SmartImage } from './SmartImage';

interface AdminPanelProps {
  isOpen: boolean;
  onClose: () => void;
  sessionApiUrl: string;
  onApplySessionApiUrl: (url: string) => void;
  onCatalogMutated: () => void;
}

type AdminTab = 'products' | 'categories';

const EMPTY_PRODUCT_FORM: ProductFormInput = {
  title: '',
  description: '',
  image_url: '',
  images: [],
  current_price: 0,
  original_price: 0,
  discount: 0,
  category: '',
  rating: 4.8,
  sold_count: 0,
  affiliate_url: '',
  featured: false,
  status: 'published',
};

const gbpFormatter = new Intl.NumberFormat('en-GB', {
  style: 'currency',
  currency: 'GBP',
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

export function AdminPanel({
  isOpen,
  onClose,
  sessionApiUrl,
  onApplySessionApiUrl,
  onCatalogMutated,
}: AdminPanelProps) {
  const activeApiUrl = resolveApiUrl(sessionApiUrl);
  const hasApiUrl = isValidAppsScriptUrl(activeApiUrl);

  // Auth state held strictly in React memory (never persisted in localStorage)
  const [adminPassword, setAdminPassword] = useState('');
  const [passwordInput, setPasswordInput] = useState('');
  const [apiUrlInput, setApiUrlInput] = useState(activeApiUrl);
  const [isAuthenticated, setIsAuthenticated] = useState(false);
  const [authLoading, setAuthLoading] = useState(false);
  const [authError, setAuthError] = useState('');

  // Admin data state
  const [activeTab, setActiveTab] = useState<AdminTab>('products');
  const [products, setProducts] = useState<Product[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [loadingData, setLoadingData] = useState(false);
  const [bannerMessage, setBannerMessage] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  // Admin filters
  const [adminSearch, setAdminSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | ProductStatus>('all');

  // Product editor modal state
  const [editingProductId, setEditingProductId] = useState<string | null>(null);
  const [showProductForm, setShowProductForm] = useState(false);
  const [productForm, setProductForm] = useState<ProductFormInput>(EMPTY_PRODUCT_FORM);
  const [uploadingImage, setUploadingImage] = useState(false);
  const [uploadProgressText, setUploadProgressText] = useState('');
  const [manualImageUrl, setManualImageUrl] = useState('');
  const [savingProduct, setSavingProduct] = useState(false);
  const [confirmDeleteProductId, setConfirmDeleteProductId] = useState<string | null>(null);
  const [busyProductId, setBusyProductId] = useState<string | null>(null);

  // Category state
  const [newCategoryName, setNewCategoryName] = useState('');
  const [newCategoryDesc, setNewCategoryDesc] = useState('');
  const [savingCategory, setSavingCategory] = useState(false);
  const [editingCategoryId, setEditingCategoryId] = useState<string | null>(null);
  const [editCategoryName, setEditCategoryName] = useState('');
  const [editCategoryDesc, setEditCategoryDesc] = useState('');
  const [confirmDeleteCategoryId, setConfirmDeleteCategoryId] = useState<string | null>(null);
  const [busyCategoryId, setBusyCategoryId] = useState<string | null>(null);

  const loadAdminData = useCallback(
    async (pwd: string) => {
      setLoadingData(true);
      try {
        const data = await fetchAdminDashboard(pwd, activeApiUrl);
        setProducts(data.products);
        setCategories(data.categories);
      } catch (err) {
        setBannerMessage({
          type: 'error',
          text: err instanceof Error ? err.message : 'Failed to load admin data from Google Sheets.',
        });
      } finally {
        setLoadingData(false);
      }
    },
    [activeApiUrl]
  );

  useEffect(() => {
    if (isOpen && isAuthenticated && adminPassword && hasApiUrl) {
      loadAdminData(adminPassword);
    }
  }, [isOpen, isAuthenticated, adminPassword, hasApiUrl, loadAdminData]);

  const filteredProducts = useMemo(() => {
    const q = adminSearch.toLowerCase().trim();
    return products.filter((p) => {
      if (statusFilter !== 'all' && p.status !== statusFilter) return false;
      if (!q) return true;
      return (
        p.title.toLowerCase().includes(q) ||
        p.category.toLowerCase().includes(q) ||
        p.product_id.toLowerCase().includes(q)
      );
    });
  }, [products, adminSearch, statusFilter]);

  const stats = useMemo(() => {
    const published = products.filter((p) => p.status === 'published').length;
    const featured = products.filter((p) => p.featured).length;
    return {
      total: products.length,
      published,
      unpublished: products.length - published,
      featured,
    };
  }, [products]);

  if (!isOpen) return null;

  async function handleLogin(e: FormEvent) {
    e.preventDefault();
    const targetUrl = hasApiUrl ? activeApiUrl : apiUrlInput.trim();
    if (!isValidAppsScriptUrl(targetUrl)) {
      setAuthError('Enter a valid Google Apps Script Web App URL (https://script.google.com/.../exec).');
      return;
    }
    if (!passwordInput.trim()) {
      setAuthError('Enter your admin password.');
      return;
    }

    setAuthLoading(true);
    setAuthError('');
    try {
      const ok = await verifyAdminAuth(passwordInput.trim(), targetUrl);
      if (ok) {
        if (!hasApiUrl) {
          onApplySessionApiUrl(targetUrl);
        }
        setAdminPassword(passwordInput.trim());
        setPasswordInput('');
        setIsAuthenticated(true);
      } else {
        setAuthError('Invalid admin password.');
      }
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Authentication failed.');
    } finally {
      setAuthLoading(false);
    }
  }

  function handleLogout() {
    setIsAuthenticated(false);
    setAdminPassword('');
    setProducts([]);
    setCategories([]);
    setBannerMessage(null);
  }

  function openNewProductModal() {
    setEditingProductId(null);
    setManualImageUrl('');
    setUploadProgressText('');
    setProductForm({
      ...EMPTY_PRODUCT_FORM,
      category: categories[0]?.name || '',
    });
    setShowProductForm(true);
    setBannerMessage(null);
  }

  function openEditProductModal(product: Product) {
    const existingImages = getProductImages(product);
    setEditingProductId(product.product_id);
    setManualImageUrl('');
    setUploadProgressText('');
    setProductForm({
      title: product.title,
      description: product.description,
      image_url: existingImages[0] || product.image_url,
      images: existingImages,
      current_price: product.current_price,
      original_price: product.original_price,
      discount: product.discount,
      category: product.category,
      rating: product.rating,
      sold_count: product.sold_count,
      affiliate_url: product.affiliate_url,
      featured: product.featured,
      status: product.status,
    });
    setShowProductForm(true);
    setBannerMessage(null);
  }

  function updatePriceFields(nextCurrent: number, nextOriginal: number) {
    const safeCurrent = Math.max(0, Number.isFinite(nextCurrent) ? nextCurrent : 0);
    const safeOriginal = Math.max(0, Number.isFinite(nextOriginal) ? nextOriginal : 0);
    let computedDiscount = 0;
    if (safeOriginal > safeCurrent && safeOriginal > 0) {
      computedDiscount = Math.round(((safeOriginal - safeCurrent) / safeOriginal) * 100);
    }
    setProductForm((prev) => ({
      ...prev,
      current_price: safeCurrent,
      original_price: safeOriginal,
      discount: computedDiscount,
    }));
  }

  function setProductImages(nextImages: string[]) {
    const capped = nextImages.slice(0, MAX_PRODUCT_IMAGES);
    setProductForm((prev) => ({
      ...prev,
      images: capped,
      image_url: capped[0] || '',
    }));
  }

  async function handleImageFileChange(e: ChangeEvent<HTMLInputElement>) {
    const fileList = e.target.files;
    if (!fileList || fileList.length === 0) return;

    const currentImages = productForm.images || [];
    const remainingSlots = MAX_PRODUCT_IMAGES - currentImages.length;

    if (remainingSlots <= 0) {
      setBannerMessage({
        type: 'error',
        text: `Maximum ${MAX_PRODUCT_IMAGES} images allowed per product. Remove an image to upload another.`,
      });
      e.target.value = '';
      return;
    }

    const selectedFiles = Array.from(fileList);
    const filesToUpload = selectedFiles.slice(0, remainingSlots);
    const skippedCount = selectedFiles.length - filesToUpload.length;

    setUploadingImage(true);
    setBannerMessage(null);
    const uploadedUrls: string[] = [];

    try {
      for (let i = 0; i < filesToUpload.length; i++) {
        const file = filesToUpload[i];
        setUploadProgressText(
          filesToUpload.length > 1
            ? `Uploading ${i + 1} of ${filesToUpload.length}...`
            : 'Uploading to Google Drive...'
        );
        const uploadRes = await uploadProductImage(adminPassword, file, activeApiUrl);
        if (uploadRes.imageUrl) {
          uploadedUrls.push(uploadRes.imageUrl);
        }
      }

      if (uploadedUrls.length > 0) {
        const merged = [...currentImages];
        for (const url of uploadedUrls) {
          if (!merged.includes(url) && merged.length < MAX_PRODUCT_IMAGES) {
            merged.push(url);
          }
        }
        setProductImages(merged);
        setBannerMessage({
          type: 'success',
          text:
            skippedCount > 0
              ? `Uploaded ${uploadedUrls.length} image(s) to Google Drive. ${skippedCount} extra file(s) skipped (max ${MAX_PRODUCT_IMAGES} photos per product).`
              : `Uploaded ${uploadedUrls.length} image(s) permanently to Google Drive (${merged.length}/${MAX_PRODUCT_IMAGES}).`,
        });
      }
    } catch (err) {
      if (uploadedUrls.length > 0) {
        const merged = [...currentImages, ...uploadedUrls].slice(0, MAX_PRODUCT_IMAGES);
        setProductImages(merged);
      }
      setBannerMessage({
        type: 'error',
        text: err instanceof Error ? err.message : 'Image upload failed.',
      });
    } finally {
      setUploadingImage(false);
      setUploadProgressText('');
      e.target.value = '';
    }
  }

  function handleAddManualImageUrl() {
    const trimmed = manualImageUrl.trim();
    if (!trimmed) return;
    if (!sanitizeHttpUrl(trimmed)) {
      setBannerMessage({
        type: 'error',
        text: 'Please enter a valid image URL starting with https:// or http://.',
      });
      return;
    }
    const currentImages = productForm.images || [];
    if (currentImages.length >= MAX_PRODUCT_IMAGES) {
      setBannerMessage({
        type: 'error',
        text: `Maximum ${MAX_PRODUCT_IMAGES} images allowed per product.`,
      });
      return;
    }
    if (currentImages.includes(trimmed)) {
      setManualImageUrl('');
      return;
    }
    setProductImages([...currentImages, trimmed]);
    setManualImageUrl('');
    setBannerMessage(null);
  }

  function handleRemoveImage(index: number) {
    const next = (productForm.images || []).filter((_, i) => i !== index);
    setProductImages(next);
  }

  function handleMoveImage(fromIndex: number, toIndex: number) {
    const list = [...(productForm.images || [])];
    if (toIndex < 0 || toIndex >= list.length) return;
    const [moved] = list.splice(fromIndex, 1);
    list.splice(toIndex, 0, moved);
    setProductImages(list);
  }

  function handleSetMainImage(index: number) {
    if (index === 0) return;
    handleMoveImage(index, 0);
  }

  async function handleSaveProduct(e: FormEvent) {
    e.preventDefault();
    if (!productForm.title.trim()) {
      setBannerMessage({ type: 'error', text: 'Product title is required.' });
      return;
    }
    const validImages = (productForm.images || []).filter((url) => Boolean(sanitizeHttpUrl(url)));
    const fallbackUrl = sanitizeHttpUrl(productForm.image_url);
    const finalImages = validImages.length > 0 ? validImages : fallbackUrl ? [fallbackUrl] : [];

    if (finalImages.length === 0) {
      setBannerMessage({
        type: 'error',
        text: 'Please upload at least 1 product image (up to 5) or enter a valid https:// image URL.',
      });
      return;
    }
    const payloadToSave: ProductFormInput = {
      ...productForm,
      image_url: finalImages[0],
      images: finalImages.slice(0, MAX_PRODUCT_IMAGES),
    };
    if (!productForm.category.trim()) {
      setBannerMessage({
        type: 'error',
        text: 'Please select or enter a product category.',
      });
      return;
    }
    if (!sanitizeHttpUrl(productForm.affiliate_url)) {
      setBannerMessage({
        type: 'error',
        text: 'Please enter a valid Affiliate URL starting with https:// or http://.',
      });
      return;
    }

    setSavingProduct(true);
    setBannerMessage(null);
    try {
      if (editingProductId) {
        const updated = await updateProduct(adminPassword, editingProductId, payloadToSave, activeApiUrl);
        setProducts((prev) =>
          prev.map((item) => (item.product_id === updated.product_id ? updated : item))
        );
        setBannerMessage({ type: 'success', text: `Updated "${updated.title}" in Google Sheets.` });
      } else {
        const created = await createProduct(adminPassword, payloadToSave, activeApiUrl);
        setProducts((prev) => [created, ...prev]);
        setBannerMessage({ type: 'success', text: `Saved "${created.title}" to Google Sheets.` });
      }
      setShowProductForm(false);
      setEditingProductId(null);
      onCatalogMutated();
    } catch (err) {
      setBannerMessage({
        type: 'error',
        text: err instanceof Error ? err.message : 'Could not save product.',
      });
    } finally {
      setSavingProduct(false);
    }
  }

  async function handleQuickToggle(product: Product, field: 'featured' | 'status') {
    setBusyProductId(product.product_id);
    setBannerMessage(null);
    const existingImages = getProductImages(product);
    const updatedInput: ProductFormInput = {
      title: product.title,
      description: product.description,
      image_url: existingImages[0] || product.image_url,
      images: existingImages,
      current_price: product.current_price,
      original_price: product.original_price,
      discount: product.discount,
      category: product.category,
      rating: product.rating,
      sold_count: product.sold_count,
      affiliate_url: product.affiliate_url,
      featured: field === 'featured' ? !product.featured : product.featured,
      status:
        field === 'status'
          ? product.status === 'published'
            ? 'unpublished'
            : 'published'
          : product.status,
    };

    try {
      const updated = await updateProduct(
        adminPassword,
        product.product_id,
        updatedInput,
        activeApiUrl
      );
      setProducts((prev) =>
        prev.map((item) => (item.product_id === updated.product_id ? updated : item))
      );
      onCatalogMutated();
    } catch (err) {
      setBannerMessage({
        type: 'error',
        text: err instanceof Error ? err.message : 'Failed to update product.',
      });
    } finally {
      setBusyProductId(null);
    }
  }

  async function handleDeleteProduct(productId: string) {
    setBusyProductId(productId);
    setBannerMessage(null);
    try {
      await deleteProduct(adminPassword, productId, activeApiUrl);
      setProducts((prev) => prev.filter((item) => item.product_id !== productId));
      setConfirmDeleteProductId(null);
      setBannerMessage({ type: 'success', text: 'Product permanently deleted from Google Sheets.' });
      onCatalogMutated();
    } catch (err) {
      setBannerMessage({
        type: 'error',
        text: err instanceof Error ? err.message : 'Failed to delete product.',
      });
    } finally {
      setBusyProductId(null);
    }
  }

  async function handleCreateCategory(e: FormEvent) {
    e.preventDefault();
    if (!newCategoryName.trim()) {
      setBannerMessage({ type: 'error', text: 'Category name is required.' });
      return;
    }

    setSavingCategory(true);
    setBannerMessage(null);
    try {
      const created = await createCategory(
        adminPassword,
        { name: newCategoryName.trim(), description: newCategoryDesc.trim() },
        activeApiUrl
      );
      setCategories((prev) => [...prev, created].sort((a, b) => a.name.localeCompare(b.name)));
      setNewCategoryName('');
      setNewCategoryDesc('');
      setBannerMessage({ type: 'success', text: `Category "${created.name}" saved to Google Sheets.` });
      onCatalogMutated();
    } catch (err) {
      setBannerMessage({
        type: 'error',
        text: err instanceof Error ? err.message : 'Could not create category.',
      });
    } finally {
      setSavingCategory(false);
    }
  }

  async function handleSaveCategoryEdit(categoryId: string) {
    if (!editCategoryName.trim()) {
      setBannerMessage({ type: 'error', text: 'Category name cannot be empty.' });
      return;
    }
    setBusyCategoryId(categoryId);
    setBannerMessage(null);
    try {
      const updated = await updateCategory(
        adminPassword,
        categoryId,
        { name: editCategoryName.trim(), description: editCategoryDesc.trim() },
        activeApiUrl
      );
      setCategories((prev) =>
        prev
          .map((cat) => (cat.category_id === updated.category_id ? updated : cat))
          .sort((a, b) => a.name.localeCompare(b.name))
      );
      setEditingCategoryId(null);
      await loadAdminData(adminPassword);
      onCatalogMutated();
      setBannerMessage({ type: 'success', text: `Category "${updated.name}" updated.` });
    } catch (err) {
      setBannerMessage({
        type: 'error',
        text: err instanceof Error ? err.message : 'Failed to update category.',
      });
    } finally {
      setBusyCategoryId(null);
    }
  }

  async function handleDeleteCategory(categoryId: string) {
    setBusyCategoryId(categoryId);
    setBannerMessage(null);
    try {
      await deleteCategory(adminPassword, categoryId, activeApiUrl);
      setCategories((prev) => prev.filter((cat) => cat.category_id !== categoryId));
      setConfirmDeleteCategoryId(null);
      onCatalogMutated();
      setBannerMessage({ type: 'success', text: 'Category deleted from Google Sheets.' });
    } catch (err) {
      setBannerMessage({
        type: 'error',
        text: err instanceof Error ? err.message : 'Failed to delete category.',
      });
    } finally {
      setBusyCategoryId(null);
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/65 p-2 sm:p-4 backdrop-blur-[2px]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="admin-panel-title"
    >
      <div className="flex max-h-[94vh] w-full max-w-6xl flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl">
        {/* Top Bar */}
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-200 px-5 py-4 sm:px-6">
          <div className="flex items-center gap-3">
            <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-slate-900 text-white">
              <Lock className="h-4 w-4" />
            </div>
            <div>
              <h2 id="admin-panel-title" className="font-display text-base font-bold text-slate-900 sm:text-lg">
                Smart Buy Store — Admin Panel
              </h2>
              <p className="text-xs text-slate-500">
                {hasApiUrl ? 'Connected to Google Sheets & Drive' : 'Google Apps Script URL not configured'}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {isAuthenticated && (
              <button
                type="button"
                onClick={handleLogout}
                className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
              >
                <LogOut className="h-3.5 w-3.5" />
                <span>Sign Out</span>
              </button>
            )}

            <button
              type="button"
              onClick={onClose}
              className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-50 hover:text-slate-900"
              aria-label="Close admin panel"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Body */}
        {!isAuthenticated ? (
          <div className="flex flex-1 items-center justify-center p-6 sm:p-12">
            <form
              onSubmit={handleLogin}
              className="w-full max-w-md rounded-xl border border-slate-200 bg-slate-50/70 p-6 sm:p-8"
            >
              <h3 className="font-display text-lg font-bold text-slate-900">Admin Sign In</h3>
              <p className="mt-1 text-sm text-slate-600">
                Enter the <code className="font-mono text-xs">ADMIN_PASSWORD</code> configured in your Google Apps Script properties.
              </p>

              {!hasApiUrl && (
                <div className="mt-4 space-y-1.5">
                  <label htmlFor="admin-api-url" className="block text-xs font-semibold text-slate-700">
                    Google Apps Script Web App URL
                  </label>
                  <input
                    id="admin-api-url"
                    type="url"
                    value={apiUrlInput}
                    onChange={(e) => setApiUrlInput(e.target.value)}
                    placeholder="https://script.google.com/macros/s/.../exec"
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 font-mono text-xs text-slate-900 focus:border-blue-700 focus:outline-none"
                  />
                  <p className="text-[11px] leading-relaxed text-slate-500">
                    For automatic loading across all visitors on Netlify, set{' '}
                    <code className="font-mono">VITE_APPS_SCRIPT_URL</code> in Netlify Environment variables or{' '}
                    <code className="font-mono">src/config/apiConfig.ts</code>.
                  </p>
                </div>
              )}

              <div className="mt-5">
                <label htmlFor="admin-password" className="block text-xs font-semibold text-slate-700">
                  Admin Password
                </label>
                <input
                  id="admin-password"
                  type="password"
                  autoComplete="current-password"
                  value={passwordInput}
                  onChange={(e) => setPasswordInput(e.target.value)}
                  placeholder="Enter admin password"
                  className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 focus:border-blue-700 focus:outline-none"
                />
              </div>

              {authError && (
                <p className="mt-3 text-xs font-medium text-red-600" role="alert">
                  {authError}
                </p>
              )}

              <button
                type="submit"
                disabled={authLoading}
                className="mt-5 inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-lg bg-blue-700 px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-blue-800 disabled:cursor-not-allowed disabled:opacity-60"
              >
                {authLoading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Lock className="h-4 w-4" />}
                <span>{authLoading ? 'Verifying...' : 'Unlock Admin Panel'}</span>
              </button>
            </form>
          </div>
        ) : (
          <div className="flex flex-1 flex-col overflow-hidden">
            {/* Sub-Header Tabs & Metrics */}
            <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-200 bg-slate-50/70 px-5 py-3 sm:px-6">
              <div className="flex items-center gap-1 rounded-lg bg-slate-200/70 p-1">
                <button
                  type="button"
                  onClick={() => setActiveTab('products')}
                  className={`rounded-md px-3.5 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap ${
                    activeTab === 'products'
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Products ({products.length})
                </button>
                <button
                  type="button"
                  onClick={() => setActiveTab('categories')}
                  className={`rounded-md px-3.5 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap ${
                    activeTab === 'categories'
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Categories ({categories.length})
                </button>
              </div>

              <div className="flex items-center gap-4 text-xs text-slate-600 tabular-nums">
                <span>
                  Published: <strong className="text-slate-900">{stats.published}</strong>
                </span>
                <span aria-hidden="true" className="text-slate-300">
                  ·
                </span>
                <span>
                  Drafts: <strong className="text-slate-900">{stats.unpublished}</strong>
                </span>
                <button
                  type="button"
                  onClick={() => loadAdminData(adminPassword)}
                  disabled={loadingData}
                  className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-2.5 py-1.5 font-semibold text-slate-700 hover:bg-slate-50"
                  title="Sync with Google Sheets"
                >
                  <RefreshCw className={`h-3.5 w-3.5 ${loadingData ? 'animate-spin' : ''}`} />
                  <span>Sync</span>
                </button>
              </div>
            </div>

            {/* Global Deployment Notice (Admin-Only when URL is only stored in current browser) */}
            {!API_CONFIG.APPS_SCRIPT_URL && activeApiUrl && (
              <div className="border-b border-amber-200 bg-amber-50 px-6 py-2.5 text-xs text-amber-900">
                <strong>Browser-only connection:</strong> To make all visitors see your products automatically without connecting, set{' '}
                <code className="rounded bg-white px-1 py-0.5 font-mono text-[11px] border border-amber-200">
                  VITE_APPS_SCRIPT_URL
                </code>{' '}
                in Netlify Environment variables (or paste your <code className="font-mono text-[11px]">/exec</code> URL into{' '}
                <code className="font-mono text-[11px]">src/config/apiConfig.ts</code>).
              </div>
            )}

            {/* Notification Banner */}
            {bannerMessage && (
              <div
                className={`flex items-center justify-between border-b px-6 py-2.5 text-xs font-medium ${
                  bannerMessage.type === 'success'
                    ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
                    : 'border-red-200 bg-red-50 text-red-700'
                }`}
              >
                <span>{bannerMessage.text}</span>
                <button
                  type="button"
                  onClick={() => setBannerMessage(null)}
                  className="ml-4 text-current opacity-70 hover:opacity-100"
                  aria-label="Dismiss message"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>
            )}

            {/* Tab Content */}
            <div className="flex-1 overflow-y-auto p-5 sm:p-6">
              {activeTab === 'products' ? (
                <div className="space-y-5">
                  {/* Toolbar */}
                  <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                    <div className="flex flex-1 flex-wrap items-center gap-2.5">
                      <div className="relative min-w-[220px] flex-1 sm:max-w-xs">
                        <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                        <input
                          type="search"
                          value={adminSearch}
                          onChange={(e) => setAdminSearch(e.target.value)}
                          placeholder="Filter products..."
                          className="w-full rounded-lg border border-slate-300 bg-white py-2 pl-9 pr-3 text-sm text-slate-900 focus:border-blue-700 focus:outline-none"
                        />
                      </div>

                      <select
                        value={statusFilter}
                        onChange={(e) => setStatusFilter(e.target.value as 'all' | ProductStatus)}
                        aria-label="Filter by publish status"
                        className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-700 focus:border-blue-700 focus:outline-none"
                      >
                        <option value="all">All Statuses</option>
                        <option value="published">Published Only</option>
                        <option value="unpublished">Unpublished Only</option>
                      </select>
                    </div>

                    <button
                      type="button"
                      onClick={openNewProductModal}
                      className="inline-flex min-h-[42px] items-center justify-center gap-1.5 rounded-lg bg-blue-700 px-4 py-2 text-sm font-semibold text-white transition-colors hover:bg-blue-800 whitespace-nowrap shrink-0"
                    >
                      <Plus className="h-4 w-4" />
                      <span>Add Product</span>
                    </button>
                  </div>

                  {/* Products Table */}
                  {loadingData && products.length === 0 ? (
                    <div className="flex items-center justify-center py-16 text-sm text-slate-500">
                      <Loader2 className="mr-2 h-5 w-5 animate-spin text-blue-700" />
                      Loading products from Google Sheets...
                    </div>
                  ) : filteredProducts.length === 0 ? (
                    <div className="rounded-xl border border-dashed border-slate-300 bg-slate-50/50 px-6 py-12 text-center">
                      <p className="font-display text-sm font-semibold text-slate-900">
                        {products.length === 0 ? 'No products saved in Google Sheets yet' : 'No matching products'}
                      </p>
                      <p className="mt-1 text-xs text-slate-500">
                        {products.length === 0
                          ? 'Click "Add Product" to upload your first product and image.'
                          : 'Try clearing your search or status filter.'}
                      </p>
                    </div>
                  ) : (
                    <div className="overflow-x-auto rounded-xl border border-slate-200">
                      <table className="w-full min-w-[780px] border-collapse text-left text-sm">
                        <thead className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600">
                          <tr>
                            <th className="px-4 py-3">Product</th>
                            <th className="px-4 py-3">Category</th>
                            <th className="px-4 py-3">Pricing</th>
                            <th className="px-4 py-3">Rating / Sold</th>
                            <th className="px-4 py-3">Status</th>
                            <th className="px-4 py-3 text-right">Actions</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-200 bg-white">
                          {filteredProducts.map((product) => {
                            const isBusy = busyProductId === product.product_id;
                            const isConfirmingDelete = confirmDeleteProductId === product.product_id;
                            const safeLink = sanitizeHttpUrl(product.affiliate_url);

                            return (
                              <tr key={product.product_id} className="hover:bg-slate-50/60">
                                <td className="px-4 py-3">
                                  <div className="flex items-center gap-3">
                                    <div className="relative h-12 w-14 shrink-0 overflow-hidden rounded-md border border-slate-200 bg-slate-50">
                                      <SmartImage
                                        src={product.image_url}
                                        alt={product.title}
                                        fallbackTitle={product.title}
                                        className="h-full w-full object-cover"
                                      />
                                      {getProductImages(product).length > 1 && (
                                        <span className="absolute bottom-0.5 right-0.5 rounded bg-slate-900/80 px-1 py-px text-[10px] font-semibold text-white tabular-nums">
                                          {getProductImages(product).length}
                                        </span>
                                      )}
                                    </div>
                                    <div className="min-w-0 max-w-[230px]">
                                      <p className="truncate font-semibold text-slate-900">{product.title}</p>
                                      <div className="mt-0.5 flex items-center gap-2 text-xs text-slate-500">
                                        <span className="font-mono text-[11px]">{product.product_id}</span>
                                        {safeLink && (
                                          <a
                                            href={safeLink}
                                            target="_blank"
                                            rel="noopener noreferrer"
                                            className="inline-flex items-center gap-0.5 text-blue-700 hover:underline"
                                          >
                                            <span>Link</span>
                                            <ExternalLink className="h-3 w-3" />
                                          </a>
                                        )}
                                      </div>
                                    </div>
                                  </div>
                                </td>

                                <td className="px-4 py-3 text-xs font-medium text-slate-700">
                                  {product.category}
                                </td>

                                <td className="px-4 py-3 tabular-nums">
                                  <div className="font-semibold text-slate-900">
                                    {gbpFormatter.format(product.current_price)}
                                  </div>
                                  {product.original_price > product.current_price && (
                                    <div className="text-xs text-slate-400">
                                      <span className="line-through">
                                        {gbpFormatter.format(product.original_price)}
                                      </span>{' '}
                                      <span className="font-semibold text-red-600">
                                        -{product.discount}%
                                      </span>
                                    </div>
                                  )}
                                </td>

                                <td className="px-4 py-3 text-xs text-slate-600 tabular-nums">
                                  <div className="inline-flex items-center gap-1 font-semibold text-slate-900">
                                    <Star className="h-3.5 w-3.5 fill-amber-500 text-amber-500" />
                                    {Number(product.rating).toFixed(1)}
                                  </div>
                                  <div>{product.sold_count.toLocaleString('en-GB')} sold</div>
                                </td>

                                <td className="px-4 py-3">
                                  <button
                                    type="button"
                                    disabled={isBusy}
                                    onClick={() => handleQuickToggle(product, 'status')}
                                    className={`rounded-md border px-2.5 py-1 text-xs font-semibold transition-colors ${
                                      product.status === 'published'
                                        ? 'border-emerald-200 bg-emerald-50 text-emerald-700'
                                        : 'border-slate-200 bg-slate-100 text-slate-600'
                                    }`}
                                  >
                                    {product.status === 'published' ? 'Published' : 'Unpublished'}
                                  </button>
                                </td>

                                <td className="px-4 py-3 text-right">
                                  {isConfirmingDelete ? (
                                    <div className="inline-flex items-center gap-1.5">
                                      <button
                                        type="button"
                                        disabled={isBusy}
                                        onClick={() => handleDeleteProduct(product.product_id)}
                                        className="rounded-md bg-red-600 px-2.5 py-1.5 text-xs font-semibold text-white hover:bg-red-700"
                                      >
                                        {isBusy ? 'Deleting...' : 'Confirm'}
                                      </button>
                                      <button
                                        type="button"
                                        onClick={() => setConfirmDeleteProductId(null)}
                                        className="rounded-md border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-50"
                                      >
                                        Cancel
                                      </button>
                                    </div>
                                  ) : (
                                    <div className="inline-flex items-center gap-1.5">
                                      <button
                                        type="button"
                                        onClick={() => openEditProductModal(product)}
                                        className="inline-flex h-8 w-8 items-center justify-center rounded-md border border-slate-200 text-slate-600 hover:bg-slate-100 hover:text-slate-900"
                                        title="Edit product"
                                        aria-label={`Edit ${product.title}`}
                                      >
                                        <Edit3 className="h-3.5 w-3.5" />
                                      </button>
                                      <button
                                        type="button"
                                        onClick={() => setConfirmDeleteProductId(product.product_id)}
                                        className="inline-flex h-8 w-8 items-center justify-center rounded-md border border-slate-200 text-slate-600 hover:border-red-200 hover:bg-red-50 hover:text-red-600"
                                        title="Delete product"
                                        aria-label={`Delete ${product.title}`}
                                      >
                                        <Trash2 className="h-3.5 w-3.5" />
                                      </button>
                                    </div>
                                  )}
                                </td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>
              ) : (
                /* Categories Management Tab */
                <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
                  {/* Add Category Form */}
                  <form
                    onSubmit={handleCreateCategory}
                    className="h-fit rounded-xl border border-slate-200 bg-slate-50/70 p-5 lg:col-span-4"
                  >
                    <div className="flex items-center gap-2">
                      <FolderPlus className="h-4 w-4 text-blue-700" />
                      <h3 className="font-display text-sm font-bold text-slate-900">Add New Category</h3>
                    </div>

                    <div className="mt-4 space-y-3">
                      <div>
                        <label htmlFor="cat-name" className="block text-xs font-semibold text-slate-700">
                          Category Name
                        </label>
                        <input
                          id="cat-name"
                          type="text"
                          value={newCategoryName}
                          onChange={(e) => setNewCategoryName(e.target.value)}
                          placeholder="e.g., Electronics, Home & Kitchen"
                          className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-700 focus:outline-none"
                        />
                      </div>

                      <div>
                        <label htmlFor="cat-desc" className="block text-xs font-semibold text-slate-700">
                          Description (Optional)
                        </label>
                        <textarea
                          id="cat-desc"
                          rows={3}
                          value={newCategoryDesc}
                          onChange={(e) => setNewCategoryDesc(e.target.value)}
                          placeholder="Short description of this category"
                          className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-700 focus:outline-none"
                        />
                      </div>

                      <button
                        type="submit"
                        disabled={savingCategory}
                        className="inline-flex min-h-[42px] w-full items-center justify-center gap-1.5 rounded-lg bg-blue-700 px-4 py-2 text-sm font-semibold text-white transition-colors hover:bg-blue-800 disabled:opacity-60"
                      >
                        {savingCategory ? (
                          <Loader2 className="h-4 w-4 animate-spin" />
                        ) : (
                          <Plus className="h-4 w-4" />
                        )}
                        <span>{savingCategory ? 'Saving...' : 'Save Category'}</span>
                      </button>
                    </div>
                  </form>

                  {/* Categories List */}
                  <div className="lg:col-span-8">
                    {categories.length === 0 ? (
                      <div className="rounded-xl border border-dashed border-slate-300 bg-slate-50/50 px-6 py-12 text-center">
                        <p className="font-display text-sm font-semibold text-slate-900">
                          No categories saved yet
                        </p>
                        <p className="mt-1 text-xs text-slate-500">
                          Add your first category on the left—it will be saved permanently in your Google Sheets Categories tab.
                        </p>
                      </div>
                    ) : (
                      <div className="divide-y divide-slate-200 rounded-xl border border-slate-200 bg-white">
                        {categories.map((cat) => {
                          const isEditing = editingCategoryId === cat.category_id;
                          const isBusy = busyCategoryId === cat.category_id;
                          const isConfirmingDelete = confirmDeleteCategoryId === cat.category_id;

                          return (
                            <div key={cat.category_id} className="p-4">
                              {isEditing ? (
                                <div className="space-y-2.5">
                                  <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                                    <input
                                      type="text"
                                      value={editCategoryName}
                                      onChange={(e) => setEditCategoryName(e.target.value)}
                                      className="rounded-lg border border-slate-300 px-3 py-2 text-sm font-medium text-slate-900 focus:border-blue-700 focus:outline-none"
                                    />
                                    <input
                                      type="text"
                                      value={editCategoryDesc}
                                      onChange={(e) => setEditCategoryDesc(e.target.value)}
                                      placeholder="Description"
                                      className="rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-700 focus:border-blue-700 focus:outline-none"
                                    />
                                  </div>
                                  <div className="flex items-center gap-2">
                                    <button
                                      type="button"
                                      disabled={isBusy}
                                      onClick={() => handleSaveCategoryEdit(cat.category_id)}
                                      className="inline-flex items-center gap-1 rounded-md bg-blue-700 px-3 py-1.5 text-xs font-semibold text-white hover:bg-blue-800"
                                    >
                                      <Check className="h-3.5 w-3.5" />
                                      <span>{isBusy ? 'Saving...' : 'Save Changes'}</span>
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => setEditingCategoryId(null)}
                                      className="rounded-md border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-50"
                                    >
                                      Cancel
                                    </button>
                                  </div>
                                </div>
                              ) : (
                                <div className="flex flex-wrap items-center justify-between gap-3">
                                  <div>
                                    <p className="font-display text-sm font-semibold text-slate-900">
                                      {cat.name}
                                    </p>
                                    <p className="mt-0.5 text-xs text-slate-500">
                                      {cat.description || 'No description'} ·{' '}
                                      <span className="font-mono text-[11px]">{cat.category_id}</span>
                                    </p>
                                  </div>

                                  {isConfirmingDelete ? (
                                    <div className="flex items-center gap-1.5">
                                      <button
                                        type="button"
                                        disabled={isBusy}
                                        onClick={() => handleDeleteCategory(cat.category_id)}
                                        className="rounded-md bg-red-600 px-2.5 py-1.5 text-xs font-semibold text-white hover:bg-red-700"
                                      >
                                        {isBusy ? 'Deleting...' : 'Confirm Delete'}
                                      </button>
                                      <button
                                        type="button"
                                        onClick={() => setConfirmDeleteCategoryId(null)}
                                        className="rounded-md border border-slate-200 px-2.5 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-50"
                                      >
                                        Cancel
                                      </button>
                                    </div>
                                  ) : (
                                    <div className="flex items-center gap-1.5">
                                      <button
                                        type="button"
                                        onClick={() => {
                                          setEditingCategoryId(cat.category_id);
                                          setEditCategoryName(cat.name);
                                          setEditCategoryDesc(cat.description);
                                        }}
                                        className="inline-flex h-8 w-8 items-center justify-center rounded-md border border-slate-200 text-slate-600 hover:bg-slate-100 hover:text-slate-900"
                                        aria-label={`Edit ${cat.name}`}
                                      >
                                        <Edit3 className="h-3.5 w-3.5" />
                                      </button>
                                      <button
                                        type="button"
                                        onClick={() => setConfirmDeleteCategoryId(cat.category_id)}
                                        className="inline-flex h-8 w-8 items-center justify-center rounded-md border border-slate-200 text-slate-600 hover:border-red-200 hover:bg-red-50 hover:text-red-600"
                                        aria-label={`Delete ${cat.name}`}
                                      >
                                        <Trash2 className="h-3.5 w-3.5" />
                                      </button>
                                    </div>
                                  )}
                                </div>
                              )}
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>
                </div>
              )}
            </div>
          </div>
        )}
      </div>

      {/* Add / Edit Product Nested Modal */}
      {showProductForm && (
        <div
          className="fixed inset-0 z-[60] flex items-center justify-center bg-slate-950/60 p-3 sm:p-4"
          onClick={() => setShowProductForm(false)}
        >
          <form
            onSubmit={handleSaveProduct}
            onClick={(e) => e.stopPropagation()}
            className="flex max-h-[92vh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl"
          >
            <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4">
              <h3 className="font-display text-base font-bold text-slate-900">
                {editingProductId ? 'Edit Product' : 'Add New Product'}
              </h3>
              <button
                type="button"
                onClick={() => setShowProductForm(false)}
                className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-slate-200 text-slate-500 hover:bg-slate-50"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="flex-1 space-y-4 overflow-y-auto p-6">
              {/* Multi-Image Upload from Computer (1 to 5 images) */}
              <div className="rounded-xl border border-slate-200 bg-slate-50 p-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="block text-xs font-semibold text-slate-700">
                    Product Photos ({(productForm.images || []).length} / {MAX_PRODUCT_IMAGES})
                  </span>
                  <span className="text-[11px] text-slate-500">
                    Upload 1 to 5 photos · First photo is the main thumbnail
                  </span>
                </div>

                {/* Uploaded Photos Grid */}
                {(productForm.images || []).length > 0 && (
                  <div className="mt-3 grid grid-cols-2 gap-2.5 sm:grid-cols-5">
                    {(productForm.images || []).map((imgUrl, idx) => (
                      <div
                        key={`${imgUrl}-${idx}`}
                        className={`group relative overflow-hidden rounded-lg border bg-white ${
                          idx === 0 ? 'border-blue-600 ring-1 ring-blue-600/20' : 'border-slate-200'
                        }`}
                      >
                        <div className="relative aspect-square w-full bg-slate-100">
                          <SmartImage
                            src={imgUrl}
                            alt={`Product photo ${idx + 1}`}
                            fallbackTitle={`#${idx + 1}`}
                            className="h-full w-full object-cover"
                          />
                          {idx === 0 && (
                            <span className="absolute left-1 top-1 rounded bg-blue-700 px-1.5 py-0.5 text-[10px] font-semibold text-white">
                              Main
                            </span>
                          )}
                          <button
                            type="button"
                            onClick={() => handleRemoveImage(idx)}
                            className="absolute right-1 top-1 inline-flex h-6 w-6 items-center justify-center rounded-md bg-slate-900/75 text-white hover:bg-red-600"
                            title="Remove photo"
                            aria-label={`Remove photo ${idx + 1}`}
                          >
                            <X className="h-3.5 w-3.5" />
                          </button>
                        </div>

                        <div className="flex items-center justify-between gap-1 border-t border-slate-100 bg-white px-1 py-1">
                          <button
                            type="button"
                            disabled={idx === 0}
                            onClick={() => handleMoveImage(idx, idx - 1)}
                            className="inline-flex h-6 w-6 items-center justify-center rounded text-slate-500 hover:bg-slate-100 disabled:opacity-30"
                            title="Move left"
                            aria-label="Move photo left"
                          >
                            <ArrowLeft className="h-3 w-3" />
                          </button>
                          {idx > 0 ? (
                            <button
                              type="button"
                              onClick={() => handleSetMainImage(idx)}
                              className="truncate text-[10px] font-semibold text-blue-700 hover:underline"
                            >
                              Make main
                            </button>
                          ) : (
                            <span className="text-[10px] font-medium text-slate-400">Cover</span>
                          )}
                          <button
                            type="button"
                            disabled={idx === (productForm.images || []).length - 1}
                            onClick={() => handleMoveImage(idx, idx + 1)}
                            className="inline-flex h-6 w-6 items-center justify-center rounded text-slate-500 hover:bg-slate-100 disabled:opacity-30"
                            title="Move right"
                            aria-label="Move photo right"
                          >
                            <ArrowRight className="h-3 w-3" />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}

                {/* Upload Controls */}
                <div className="mt-3 flex flex-col gap-2.5 sm:flex-row sm:items-center">
                  <label
                    className={`inline-flex min-h-[40px] items-center justify-center gap-2 rounded-lg border px-4 py-2 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                      uploadingImage || (productForm.images || []).length >= MAX_PRODUCT_IMAGES
                        ? 'cursor-not-allowed border-slate-200 bg-slate-100 text-slate-400'
                        : 'cursor-pointer border-slate-300 bg-white text-slate-800 hover:bg-slate-50'
                    }`}
                  >
                    {uploadingImage ? (
                      <Loader2 className="h-4 w-4 animate-spin text-blue-700" />
                    ) : (
                      <ImagePlus className="h-4 w-4 text-blue-700" />
                    )}
                    <span>
                      {uploadingImage
                        ? uploadProgressText || 'Uploading...'
                        : (productForm.images || []).length >= MAX_PRODUCT_IMAGES
                          ? 'Maximum 5 Photos Added'
                          : 'Upload Photos (1-5)'}
                    </span>
                    <input
                      type="file"
                      accept="image/jpeg,image/png,image/webp,image/gif"
                      multiple
                      onChange={handleImageFileChange}
                      disabled={
                        uploadingImage || (productForm.images || []).length >= MAX_PRODUCT_IMAGES
                      }
                      className="sr-only"
                    />
                  </label>

                  {/* Optional Direct URL Input */}
                  {(productForm.images || []).length < MAX_PRODUCT_IMAGES && (
                    <div className="flex flex-1 gap-1.5">
                      <input
                        type="url"
                        value={manualImageUrl}
                        onChange={(e) => setManualImageUrl(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') {
                            e.preventDefault();
                            handleAddManualImageUrl();
                          }
                        }}
                        placeholder="Or paste an https:// image URL and click Add"
                        className="flex-1 rounded-lg border border-slate-300 bg-white px-3 py-1.5 font-mono text-[11px] text-slate-700 focus:border-blue-700 focus:outline-none"
                      />
                      <button
                        type="button"
                        onClick={handleAddManualImageUrl}
                        className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100 whitespace-nowrap"
                      >
                        Add URL
                      </button>
                    </div>
                  )}
                </div>
              </div>

              {/* Title & Description */}
              <div>
                <label htmlFor="prod-title" className="block text-xs font-semibold text-slate-700">
                  Product Title *
                </label>
                <input
                  id="prod-title"
                  type="text"
                  required
                  value={productForm.title}
                  onChange={(e) => setProductForm((prev) => ({ ...prev, title: e.target.value }))}
                  placeholder="e.g., Sony WH-1000XM5 Wireless Noise Canceling Headphones"
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3.5 py-2 text-sm text-slate-900 focus:border-blue-700 focus:outline-none"
                />
              </div>

              <div>
                <label htmlFor="prod-desc" className="block text-xs font-semibold text-slate-700">
                  Description
                </label>
                <textarea
                  id="prod-desc"
                  rows={3}
                  value={productForm.description}
                  onChange={(e) =>
                    setProductForm((prev) => ({ ...prev, description: e.target.value }))
                  }
                  placeholder="Key features, why shoppers love it, and deal highlights..."
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3.5 py-2 text-sm text-slate-900 focus:border-blue-700 focus:outline-none"
                />
              </div>

              {/* Pricing Row */}
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                <div>
                  <label htmlFor="prod-price" className="block text-xs font-semibold text-slate-700">
                    Current Price (£) *
                  </label>
                  <input
                    id="prod-price"
                    type="number"
                    step="0.01"
                    min="0"
                    required
                    value={productForm.current_price}
                    onChange={(e) =>
                      updatePriceFields(parseFloat(e.target.value), productForm.original_price)
                    }
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm tabular-nums text-slate-900 focus:border-blue-700 focus:outline-none"
                  />
                </div>

                <div>
                  <label htmlFor="prod-orig" className="block text-xs font-semibold text-slate-700">
                    Original Price (£)
                  </label>
                  <input
                    id="prod-orig"
                    type="number"
                    step="0.01"
                    min="0"
                    value={productForm.original_price}
                    onChange={(e) =>
                      updatePriceFields(productForm.current_price, parseFloat(e.target.value))
                    }
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm tabular-nums text-slate-900 focus:border-blue-700 focus:outline-none"
                  />
                </div>

                <div>
                  <label htmlFor="prod-disc" className="block text-xs font-semibold text-slate-700">
                    Discount (%)
                  </label>
                  <input
                    id="prod-disc"
                    type="number"
                    min="0"
                    max="99"
                    value={productForm.discount}
                    onChange={(e) =>
                      setProductForm((prev) => ({
                        ...prev,
                        discount: Math.max(0, Math.min(99, parseInt(e.target.value || '0', 10))),
                      }))
                    }
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm tabular-nums text-slate-900 focus:border-blue-700 focus:outline-none"
                  />
                </div>
              </div>

              {/* Category, Rating, Sold Count */}
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                <div>
                  <label htmlFor="prod-cat" className="block text-xs font-semibold text-slate-700">
                    Category *
                  </label>
                  {categories.length > 0 ? (
                    <select
                      id="prod-cat"
                      required
                      value={productForm.category}
                      onChange={(e) =>
                        setProductForm((prev) => ({ ...prev, category: e.target.value }))
                      }
                      className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-700 focus:outline-none"
                    >
                      <option value="">Select category</option>
                      {categories.map((cat) => (
                        <option key={cat.category_id} value={cat.name}>
                          {cat.name}
                        </option>
                      ))}
                    </select>
                  ) : (
                    <input
                      id="prod-cat"
                      type="text"
                      required
                      value={productForm.category}
                      onChange={(e) =>
                        setProductForm((prev) => ({ ...prev, category: e.target.value }))
                      }
                      placeholder="e.g., Electronics"
                      className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-blue-700 focus:outline-none"
                    />
                  )}
                </div>

                <div>
                  <label htmlFor="prod-rating" className="block text-xs font-semibold text-slate-700">
                    Rating (0 - 5)
                  </label>
                  <input
                    id="prod-rating"
                    type="number"
                    step="0.1"
                    min="0"
                    max="5"
                    value={productForm.rating}
                    onChange={(e) =>
                      setProductForm((prev) => ({
                        ...prev,
                        rating: Math.max(0, Math.min(5, parseFloat(e.target.value || '0'))),
                      }))
                    }
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm tabular-nums text-slate-900 focus:border-blue-700 focus:outline-none"
                  />
                </div>

                <div>
                  <label htmlFor="prod-sold" className="block text-xs font-semibold text-slate-700">
                    Sold Count
                  </label>
                  <input
                    id="prod-sold"
                    type="number"
                    min="0"
                    value={productForm.sold_count}
                    onChange={(e) =>
                      setProductForm((prev) => ({
                        ...prev,
                        sold_count: Math.max(0, parseInt(e.target.value || '0', 10)),
                      }))
                    }
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm tabular-nums text-slate-900 focus:border-blue-700 focus:outline-none"
                  />
                </div>
              </div>

              {/* Affiliate URL */}
              <div>
                <label htmlFor="prod-affiliate" className="block text-xs font-semibold text-slate-700">
                  Affiliate URL (Opens when shoppers click &ldquo;Click &amp; Buy&rdquo;) *
                </label>
                <input
                  id="prod-affiliate"
                  type="url"
                  required
                  value={productForm.affiliate_url}
                  onChange={(e) =>
                    setProductForm((prev) => ({ ...prev, affiliate_url: e.target.value }))
                  }
                  placeholder="https://www.amazon.com/dp/...?tag=yourtag-20"
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3.5 py-2 font-mono text-xs text-slate-900 focus:border-blue-700 focus:outline-none"
                />
              </div>

              {/* Publish Status */}
              <div className="flex items-center justify-between gap-3 rounded-xl border border-slate-200 bg-slate-50 p-4">
                <span className="text-sm font-medium text-slate-800">Visibility</span>
                <select
                  value={productForm.status}
                  onChange={(e) =>
                    setProductForm((prev) => ({
                      ...prev,
                      status: e.target.value as ProductStatus,
                    }))
                  }
                  className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-800 focus:border-blue-700 focus:outline-none"
                >
                  <option value="published">Published (Live on Store)</option>
                  <option value="unpublished">Unpublished (Hidden Draft)</option>
                </select>
              </div>
            </div>

            <div className="flex items-center justify-end gap-3 border-t border-slate-200 bg-slate-50 px-6 py-4">
              <button
                type="button"
                onClick={() => setShowProductForm(false)}
                className="min-h-[40px] rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={savingProduct || uploadingImage}
                className="inline-flex min-h-[40px] items-center gap-2 rounded-lg bg-blue-700 px-5 py-2 text-sm font-semibold text-white transition-colors hover:bg-blue-800 disabled:opacity-60"
              >
                {savingProduct && <Loader2 className="h-4 w-4 animate-spin" />}
                <span>
                  {savingProduct
                    ? 'Saving to Google Sheets...'
                    : editingProductId
                      ? 'Save Product Changes'
                      : 'Publish / Save Product'}
                </span>
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
