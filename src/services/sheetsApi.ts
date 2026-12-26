import { isValidAppsScriptUrl, resolveApiUrl, API_CONFIG } from '../config/apiConfig';
import { normalizeProduct, parseImageUrlList } from '../utils/productImages';
import type {
  CatalogData,
  Category,
  CategoryFormInput,
  Product,
  ProductFormInput,
  UploadImageResponse,
} from '../types/store';

interface ApiBaseResponse {
  success: boolean;
  error?: string;
  code?: string;
}

interface CatalogApiResponse extends ApiBaseResponse {
  products?: Product[];
  featuredProducts?: Product[];
  categories?: Category[];
}

interface AdminDataApiResponse extends ApiBaseResponse {
  products?: Product[];
  categories?: Category[];
}

interface ProductMutationResponse extends ApiBaseResponse {
  product?: Product;
  product_id?: string;
}

interface CategoryMutationResponse extends ApiBaseResponse {
  category?: Category;
  category_id?: string;
}

function getValidatedEndpoint(overrideUrl?: string): string {
  const endpoint = resolveApiUrl(overrideUrl);
  if (!endpoint) {
    throw new Error(
      'Google Apps Script Web App URL is not configured yet. Add your deployed /exec URL in src/config/apiConfig.ts or connect it in Setup.'
    );
  }
  if (!isValidAppsScriptUrl(endpoint)) {
    throw new Error(
      'Invalid Google Apps Script URL. It must start with https://script.google.com/macros/s/.../exec.'
    );
  }
  return endpoint;
}

async function fetchWithTimeout(input: string, init?: RequestInit): Promise<Response> {
  const controller = new AbortController();
  const timeoutId = window.setTimeout(() => controller.abort(), API_CONFIG.REQUEST_TIMEOUT_MS);
  try {
    return await fetch(input, {
      ...init,
      redirect: 'follow',
      signal: controller.signal,
    });
  } catch (err) {
    if (err instanceof DOMException && err.name === 'AbortError') {
      throw new Error('Request timed out while contacting Google Sheets backend. Please try again.');
    }
    throw new Error(
      'Unable to connect to the Google Apps Script Web App. Confirm the deployment URL is correct and set to "Anyone" access.'
    );
  } finally {
    window.clearTimeout(timeoutId);
  }
}

async function parseJsonResponse<T extends ApiBaseResponse>(res: Response): Promise<T> {
  const text = await res.text();
  let parsed: T;
  try {
    parsed = JSON.parse(text) as T;
  } catch {
    throw new Error(
      'Received an unexpected non-JSON response from Google Apps Script. Make sure the Web App is deployed with "Who has access: Anyone" and uses the latest Code.gs.'
    );
  }

  if (!res.ok || !parsed.success) {
    throw new Error(parsed.error || `Request failed with status ${res.status}`);
  }
  return parsed;
}

/**
 * Sends a CORS-simple POST request to Google Apps Script doPost(e)
 * using text/plain so browsers do not issue an OPTIONS preflight.
 */
async function postToAppsScript<T extends ApiBaseResponse>(
  payload: Record<string, unknown>,
  overrideUrl?: string
): Promise<T> {
  const endpoint = getValidatedEndpoint(overrideUrl);
  const res = await fetchWithTimeout(endpoint, {
    method: 'POST',
    headers: {
      'Content-Type': 'text/plain;charset=utf-8',
    },
    body: JSON.stringify(payload),
  });
  return parseJsonResponse<T>(res);
}

/* ============================================================================
 * PUBLIC GET REQUESTS (Landing Page)
 * ============================================================================ */

export async function pingBackend(overrideUrl?: string): Promise<boolean> {
  const endpoint = getValidatedEndpoint(overrideUrl);
  const url = `${endpoint}?action=ping&_t=${Date.now()}`;
  const res = await fetchWithTimeout(url, { method: 'GET' });
  const data = await parseJsonResponse<ApiBaseResponse>(res);
  return data.success;
}

export async function fetchCatalog(overrideUrl?: string): Promise<CatalogData> {
  const endpoint = getValidatedEndpoint(overrideUrl);
  const url = `${endpoint}?action=getCatalog&_t=${Date.now()}`;
  const res = await fetchWithTimeout(url, { method: 'GET' });
  const data = await parseJsonResponse<CatalogApiResponse>(res);

  return {
    products: Array.isArray(data.products) ? data.products.map(normalizeProduct) : [],
    featuredProducts: Array.isArray(data.featuredProducts)
      ? data.featuredProducts.map(normalizeProduct)
      : [],
    categories: Array.isArray(data.categories) ? data.categories : [],
  };
}

export async function searchPublishedProducts(
  query: string,
  category?: string,
  overrideUrl?: string
): Promise<Product[]> {
  const endpoint = getValidatedEndpoint(overrideUrl);
  const params = new URLSearchParams({
    action: 'searchProducts',
    q: query,
    category: category || '',
    _t: String(Date.now()),
  });
  const res = await fetchWithTimeout(`${endpoint}?${params.toString()}`, { method: 'GET' });
  const data = await parseJsonResponse<CatalogApiResponse>(res);
  return Array.isArray(data.products) ? data.products.map(normalizeProduct) : [];
}

/* ============================================================================
 * ADMIN POST REQUESTS (Password Authenticated)
 * ============================================================================ */

export async function verifyAdminAuth(password: string, overrideUrl?: string): Promise<boolean> {
  const data = await postToAppsScript<ApiBaseResponse & { authenticated?: boolean }>(
    {
      action: 'verifyAuth',
      password,
    },
    overrideUrl
  );
  return Boolean(data.authenticated);
}

export async function fetchAdminDashboard(
  password: string,
  overrideUrl?: string
): Promise<{ products: Product[]; categories: Category[] }> {
  const data = await postToAppsScript<AdminDataApiResponse>(
    {
      action: 'getAdminData',
      password,
    },
    overrideUrl
  );
  return {
    products: Array.isArray(data.products) ? data.products.map(normalizeProduct) : [],
    categories: Array.isArray(data.categories) ? data.categories : [],
  };
}

function serializeProductPayload(product: ProductFormInput): ProductFormInput & {
  image_urls: string[];
  images_json: string;
} {
  const images = parseImageUrlList(product.images?.length ? product.images : product.image_url);
  return {
    ...product,
    image_url: images[0] || product.image_url.trim(),
    images,
    image_urls: images,
    images_json: JSON.stringify(images),
  };
}

export async function createProduct(
  password: string,
  product: ProductFormInput,
  overrideUrl?: string
): Promise<Product> {
  const data = await postToAppsScript<ProductMutationResponse>(
    {
      action: 'createProduct',
      password,
      product: serializeProductPayload(product),
    },
    overrideUrl
  );
  if (!data.product) {
    throw new Error('Backend did not return the created product.');
  }
  return normalizeProduct(data.product);
}

export async function updateProduct(
  password: string,
  productId: string,
  product: ProductFormInput,
  overrideUrl?: string
): Promise<Product> {
  const data = await postToAppsScript<ProductMutationResponse>(
    {
      action: 'updateProduct',
      password,
      product_id: productId,
      product: serializeProductPayload(product),
    },
    overrideUrl
  );
  if (!data.product) {
    throw new Error('Backend did not return the updated product.');
  }
  return normalizeProduct(data.product);
}

export async function deleteProduct(
  password: string,
  productId: string,
  overrideUrl?: string
): Promise<void> {
  await postToAppsScript<ProductMutationResponse>(
    {
      action: 'deleteProduct',
      password,
      product_id: productId,
    },
    overrideUrl
  );
}

export async function createCategory(
  password: string,
  category: CategoryFormInput,
  overrideUrl?: string
): Promise<Category> {
  const data = await postToAppsScript<CategoryMutationResponse>(
    {
      action: 'createCategory',
      password,
      category,
    },
    overrideUrl
  );
  if (!data.category) {
    throw new Error('Backend did not return the created category.');
  }
  return data.category;
}

export async function updateCategory(
  password: string,
  categoryId: string,
  category: CategoryFormInput,
  overrideUrl?: string
): Promise<Category> {
  const data = await postToAppsScript<CategoryMutationResponse>(
    {
      action: 'updateCategory',
      password,
      category_id: categoryId,
      category,
    },
    overrideUrl
  );
  if (!data.category) {
    throw new Error('Backend did not return the updated category.');
  }
  return data.category;
}

export async function deleteCategory(
  password: string,
  categoryId: string,
  overrideUrl?: string
): Promise<void> {
  await postToAppsScript<CategoryMutationResponse>(
    {
      action: 'deleteCategory',
      password,
      category_id: categoryId,
    },
    overrideUrl
  );
}

/* ============================================================================
 * IMAGE UPLOAD TO GOOGLE DRIVE (via Apps Script)
 * ============================================================================ */

function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error('Failed to read selected image file.'));
    reader.readAsDataURL(file);
  });
}

async function prepareImageForUpload(
  file: File
): Promise<{ base64Data: string; mimeType: string; fileName: string }> {
  const allowedTypes = ['image/jpeg', 'image/jpg', 'image/png', 'image/webp', 'image/gif'];
  if (!allowedTypes.includes(file.type.toLowerCase())) {
    throw new Error('Please choose a JPEG, PNG, WebP, or GIF image.');
  }

  const dataUrl = await readFileAsDataUrl(file);

  // Preserve animated GIFs as-is (within 8 MB)
  if (file.type === 'image/gif') {
    if (file.size > 8 * 1024 * 1024) {
      throw new Error('GIF image must be smaller than 8 MB.');
    }
    return {
      base64Data: dataUrl,
      mimeType: 'image/gif',
      fileName: file.name,
    };
  }

  // Resize large photos cleanly in-browser up to 1400px so Drive uploads stay fast & reliable
  const img = await new Promise<HTMLImageElement>((resolve, reject) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error('Could not decode selected image.'));
    image.src = dataUrl;
  });

  const maxDim = 1400;
  let targetWidth = img.naturalWidth;
  let targetHeight = img.naturalHeight;

  if (targetWidth > maxDim || targetHeight > maxDim) {
    const ratio = Math.min(maxDim / targetWidth, maxDim / targetHeight);
    targetWidth = Math.round(targetWidth * ratio);
    targetHeight = Math.round(targetHeight * ratio);
  } else if (file.size <= 1.5 * 1024 * 1024) {
    // Already compact — upload original quality
    return {
      base64Data: dataUrl,
      mimeType: file.type || 'image/jpeg',
      fileName: file.name,
    };
  }

  const canvas = document.createElement('canvas');
  canvas.width = targetWidth;
  canvas.height = targetHeight;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    return {
      base64Data: dataUrl,
      mimeType: file.type || 'image/jpeg',
      fileName: file.name,
    };
  }

  ctx.drawImage(img, 0, 0, targetWidth, targetHeight);
  const outputMime = file.type === 'image/png' ? 'image/png' : 'image/jpeg';
  const compressedDataUrl = canvas.toDataURL(outputMime, 0.88);

  return {
    base64Data: compressedDataUrl,
    mimeType: outputMime,
    fileName: file.name,
  };
}

export async function uploadProductImage(
  password: string,
  file: File,
  overrideUrl?: string
): Promise<UploadImageResponse> {
  const prepared = await prepareImageForUpload(file);
  const res = await postToAppsScript<UploadImageResponse>(
    {
      action: 'uploadImage',
      password,
      fileName: prepared.fileName,
      mimeType: prepared.mimeType,
      base64Data: prepared.base64Data,
    },
    overrideUrl
  );
  return res;
}

/* ============================================================================
 * SAFE URL VALIDATION FOR AFFILIATE & IMAGE LINKS
 * ============================================================================ */

export function sanitizeHttpUrl(rawUrl: string): string | null {
  const trimmed = String(rawUrl || '').trim();
  if (!trimmed) return null;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === 'http:' || parsed.protocol === 'https:') {
      return parsed.toString();
    }
    return null;
  } catch {
    return null;
  }
}
