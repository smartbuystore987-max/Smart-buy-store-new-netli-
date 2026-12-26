import type { Product } from '../types/store';

export const MAX_PRODUCT_IMAGES = 5;

function isSafeHttpUrl(rawUrl: string): boolean {
  const trimmed = String(rawUrl || '').trim();
  if (!trimmed) return false;
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === 'http:' || parsed.protocol === 'https:';
  } catch {
    return false;
  }
}

export function parseImageUrlList(input: unknown): string[] {
  const collected: string[] = [];

  const pushCandidate = (candidate: unknown) => {
    if (typeof candidate !== 'string') return;
    const trimmed = candidate.trim();
    if (!trimmed) return;

    if (trimmed.startsWith('[')) {
      try {
        const parsed = JSON.parse(trimmed);
        if (Array.isArray(parsed)) {
          parsed.forEach(pushCandidate);
          return;
        }
      } catch {
        // Fall through to delimiter parsing
      }
    }

    if (trimmed.includes('\n') || trimmed.includes('|')) {
      trimmed
        .split(/[\n|]+/)
        .map((part) => part.trim())
        .forEach(pushCandidate);
      return;
    }

    if (isSafeHttpUrl(trimmed) && !collected.includes(trimmed)) {
      collected.push(trimmed);
    }
  };

  if (Array.isArray(input)) {
    input.forEach(pushCandidate);
  } else {
    pushCandidate(input);
  }

  return collected.slice(0, MAX_PRODUCT_IMAGES);
}

export function getProductImages(product: Pick<Product, 'image_url' | 'images'>): string[] {
  const fromArray = parseImageUrlList(product.images);
  const fromPrimary = parseImageUrlList(product.image_url);
  const merged: string[] = [];

  for (const url of [...fromPrimary, ...fromArray]) {
    if (!merged.includes(url)) {
      merged.push(url);
    }
    if (merged.length >= MAX_PRODUCT_IMAGES) break;
  }

  // If images array was explicitly ordered by the user/backend, prefer that order
  if (fromArray.length > 0) {
    const ordered: string[] = [];
    for (const url of [...fromArray, ...fromPrimary]) {
      if (!ordered.includes(url)) {
        ordered.push(url);
      }
      if (ordered.length >= MAX_PRODUCT_IMAGES) break;
    }
    return ordered;
  }

  return merged;
}

export function normalizeProduct(raw: Product): Product {
  const images = getProductImages({
    image_url: raw.image_url,
    images: (raw as Product & { image_urls?: string[] }).images ?? (raw as Product & { image_urls?: string[] }).image_urls,
  });

  return {
    ...raw,
    image_url: images[0] || String(raw.image_url || '').trim(),
    images,
  };
}
