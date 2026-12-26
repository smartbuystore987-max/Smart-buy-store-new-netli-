export type ProductStatus = 'published' | 'unpublished';

export interface Product {
  product_id: string;
  title: string;
  description: string;
  image_url: string;
  images?: string[];
  current_price: number;
  original_price: number;
  discount: number;
  category: string;
  rating: number;
  sold_count: number;
  affiliate_url: string;
  featured: boolean;
  status: ProductStatus;
  created_at: string;
}

export interface Category {
  category_id: string;
  name: string;
  slug: string;
  description: string;
  created_at: string;
}

export interface ProductFormInput {
  title: string;
  description: string;
  image_url: string;
  images: string[];
  current_price: number;
  original_price: number;
  discount: number;
  category: string;
  rating: number;
  sold_count: number;
  affiliate_url: string;
  featured: boolean;
  status: ProductStatus;
}

export interface CategoryFormInput {
  name: string;
  description: string;
}

export interface CatalogData {
  products: Product[];
  featuredProducts: Product[];
  categories: Category[];
}

export interface UploadImageResponse {
  success: boolean;
  fileId: string;
  fileName: string;
  imageUrl: string;
  thumbnailUrl: string;
  driveUrl: string;
  error?: string;
}
