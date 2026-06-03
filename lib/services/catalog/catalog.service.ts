import { supabaseClient as supabase } from '@/lib/supabase-client';
import { getProductImages, type ProductImage } from '@/lib/api/getProductImages';

export type CatalogProductImage = ProductImage;

export interface CatalogCategory {
  id: number;
  name: string;
}

export interface CatalogProductCard {
  id: number;
  name: string;
  description: string;
  price: number;
  image_url: string;
}

export interface CatalogProductWithCategory extends CatalogProductCard {
  category: string;
}

export interface CatalogShopProductsResult {
  products: CatalogProductWithCategory[];
  categories: string[];
}

export interface CatalogReviewSummary {
  averageRating: number;
  reviewCount: number;
}

export interface CatalogProductDetailResult<ProductRecord = Record<string, unknown>> {
  product: ProductRecord;
  images: CatalogProductImage[];
  mainImage: CatalogProductImage | null;
  reviewSummary: CatalogReviewSummary;
}

export interface CatalogAdminProduct {
  id: number;
  name: string;
  description: string;
  price: number;
  image_url: string | null;
  category_id: number;
  category?: string;
  stock?: number;
  stock_quantity?: number;
}

export interface CatalogAdminProductsResult {
  products: CatalogAdminProduct[];
  categories: CatalogCategory[];
}

export interface CatalogReviewProfile {
  first_name: string | null;
  last_name: string | null;
  email: string | null;
  is_admin: boolean;
}

export interface CatalogReview {
  id: number;
  rating: number;
  comment: string | null;
  created_at: string;
  updated_at: string;
  user_id: string;
  is_verified_purchase: boolean;
  helpful_count: number;
  not_helpful_count: number;
  profiles: CatalogReviewProfile | null;
}

export interface CatalogReviewListResult {
  reviews: CatalogReview[];
  averageRating: number;
  ratingDistribution: Record<number, number>;
}

export interface CatalogReviewSubmissionStatus {
  hasReviewed: boolean;
  isVerifiedPurchase: boolean;
}

export interface CatalogSubmitReviewInput {
  productId: number;
  userId: string;
  rating: number;
  comment: string;
  isVerifiedPurchase: boolean;
}

type ProductCardRow = {
  id: number;
  name: string;
  description: string;
  price: number;
};

type ProductWithCategoryRow = ProductCardRow & {
  category_id: number | null;
  stock_quantity?: number;
  categories?:
    | {
        id: number;
        name: string | null;
      }
    | Array<{
        id: number;
        name: string | null;
      }>
    | null;
};

type ProductRatingRow = {
  rating: number | null;
};

type ProfileRow = CatalogReviewProfile & {
  id: string;
};

function resolveMainImage(images: CatalogProductImage[]): CatalogProductImage | null {
  return images.find((image) => image.is_main) || images[0] || null;
}

function resolveCategoryName(categories: ProductWithCategoryRow['categories']): string {
  const category = Array.isArray(categories) ? categories[0] : categories;

  return category?.name || 'Uncategorized';
}

async function attachMainImage(product: ProductCardRow): Promise<CatalogProductCard> {
  const images = await getProductImages(product.id);
  const mainImage = resolveMainImage(images);

  return {
    ...product,
    image_url: mainImage?.image_url || '/placeholder.png',
  };
}

async function attachOptionalMainImage(product: ProductCardRow): Promise<ProductCardRow & { image_url: string | null }> {
  const images = await getProductImages(product.id);
  const mainImage = resolveMainImage(images);

  return {
    ...product,
    image_url: mainImage?.image_url || null,
  };
}

function summarizeReviews(reviews: ProductRatingRow[] | null): CatalogReviewSummary {
  if (!reviews || reviews.length === 0) {
    return {
      averageRating: 0,
      reviewCount: 0,
    };
  }

  const totalRating = reviews.reduce((sum, review) => sum + (review.rating || 0), 0);

  return {
    averageRating: totalRating / reviews.length,
    reviewCount: reviews.length,
  };
}

function emptyRatingDistribution(): Record<number, number> {
  return { 5: 0, 4: 0, 3: 0, 2: 0, 1: 0 };
}

export const CatalogService = {
  async getFeaturedProducts(): Promise<CatalogProductCard[]> {
    const { data, error } = await supabase
      .from('products')
      .select('id, name, description, price')
      .order('id', { ascending: true })
      .limit(3);

    if (error || !data) {
      return [];
    }

    return Promise.all((data as ProductCardRow[]).map(attachMainImage));
  },

  async getAllProductsWithCategories(): Promise<CatalogShopProductsResult> {
    const { data, error } = await supabase
      .from('products')
      .select(`
        id,
        name,
        description,
        price,
        category_id,
        categories (
          id,
          name
        )
      `)
      .order('id', { ascending: true });

    if (error) {
      throw error;
    }

    if (!data) {
      return {
        products: [],
        categories: [],
      };
    }

    const products = await Promise.all(
      (data as ProductWithCategoryRow[]).map(async (product) => {
        const productWithImage = await attachMainImage(product);

        return {
          ...productWithImage,
          category: resolveCategoryName(product.categories),
        };
      })
    );

    const uniqueCategories = Array.from(
      new Set(products.map((product) => product.category || 'Uncategorized'))
    );

    return {
      products,
      categories: ['All', ...uniqueCategories],
    };
  },

  async getProductById(productId: number): Promise<CatalogProductDetailResult> {
    const { data: product, error: productError } = await supabase
      .from('products')
      .select('*')
      .eq('id', productId)
      .single();

    if (productError) {
      throw productError;
    }

    const images = await getProductImages(productId);
    const mainImage = resolveMainImage(images);

    const { data: reviewsData, error: reviewsError } = await supabase
      .from('reviews')
      .select('rating')
      .eq('product_id', productId)
      .eq('is_deleted', false);

    return {
      product: product as Record<string, unknown>,
      images,
      mainImage,
      reviewSummary: reviewsError
        ? summarizeReviews(null)
        : summarizeReviews(reviewsData as ProductRatingRow[] | null),
    };
  },

  async getCategories(orderBy: 'id' | 'name' = 'id'): Promise<CatalogCategory[]> {
    const { data, error } = await supabase
      .from('categories')
      .select('id, name')
      .order(orderBy, { ascending: true });

    if (error) {
      throw error;
    }

    return (data || []) as CatalogCategory[];
  },

  async categoryExists(categoryId: number): Promise<boolean> {
    const { data, error } = await supabase
      .from('categories')
      .select('id')
      .eq('id', categoryId)
      .maybeSingle();

    if (error && error.code !== 'PGRST116') {
      throw error;
    }

    return !!data;
  },

  async getAdminProductsAndCategories(): Promise<CatalogAdminProductsResult> {
    const categories = await this.getCategories('name');

    const { data, error } = await supabase
      .from('products')
      .select(`
        id,
        name,
        description,
        price,
        category_id,
        stock_quantity,
        categories (
          id,
          name
        )
      `)
      .order('id', { ascending: true });

    if (error) {
      throw error;
    }

    const products = await Promise.all(
      ((data || []) as ProductWithCategoryRow[]).map(async (product) => {
        const productWithImage = await attachOptionalMainImage(product);

        return {
          ...productWithImage,
          category_id: product.category_id || 0,
          stock_quantity: product.stock_quantity,
          category: resolveCategoryName(product.categories),
        };
      })
    );

    return {
      categories,
      products,
    };
  },

  async deleteProductCascade(productId: number) {
    const { data, error } = await supabase.rpc('delete_product_cascade', {
      p_product_id: productId,
    });

    if (error) {
      throw error;
    }

    return data;
  },

  async getProductForAdminEdit(productId: number | string) {
    const [categories, productResult, images] = await Promise.all([
      this.getCategories('id'),
      supabase
        .from('products')
        .select('*')
        .eq('id', productId)
        .single(),
      getProductImages(Number(productId)),
    ]);

    if (productResult.error) {
      throw productResult.error;
    }

    return {
      categories,
      product: productResult.data as Record<string, unknown>,
      images,
    };
  },

  async getProductImages(productId: number): Promise<CatalogProductImage[]> {
    return getProductImages(productId);
  },

  async deleteProductImage(imageId: number): Promise<void> {
    const { error } = await supabase
      .from('product_images')
      .delete()
      .eq('id', imageId);

    if (error) {
      throw error;
    }
  },

  async updateProduct(
    productId: number | string,
    payload: {
      name: string;
      description: string;
      price: number;
      stock_quantity: number;
      category_id: number;
      updated_at: string;
    }
  ): Promise<void> {
    const { error } = await supabase
      .from('products')
      .update(payload)
      .eq('id', productId);

    if (error) {
      throw error;
    }
  },

  async isUserAdmin(userId: string): Promise<boolean> {
    const { data, error } = await supabase
      .from('profiles')
      .select('is_admin')
      .eq('id', userId)
      .single();

    if (error) {
      throw error;
    }

    return data?.is_admin || false;
  },

  async getReviewSubmissionStatus(
    productId: number,
    userId: string
  ): Promise<CatalogReviewSubmissionStatus> {
    const { data: existingReview, error: reviewError } = await supabase
      .from('reviews')
      .select('id')
      .eq('product_id', productId)
      .eq('user_id', userId)
      .eq('is_deleted', false)
      .maybeSingle();

    if (reviewError) {
      throw reviewError;
    }

    const { data: purchaseData, error: purchaseError } = await supabase
      .from('order_items')
      .select('id, order_id')
      .eq('product_id', productId);

    if (purchaseError) {
      throw purchaseError;
    }

    let isVerifiedPurchase = false;

    if (purchaseData && purchaseData.length > 0) {
      const orderIds = purchaseData.map((item) => item.order_id);

      const { data: userOrders, error: ordersError } = await supabase
        .from('orders')
        .select('id')
        .in('id', orderIds)
        .eq('user_id', userId);

      if (ordersError) {
        throw ordersError;
      }

      isVerifiedPurchase = !!userOrders && userOrders.length > 0;
    }

    return {
      hasReviewed: !!existingReview,
      isVerifiedPurchase,
    };
  },

  async submitReview(input: CatalogSubmitReviewInput): Promise<void> {
    const { error } = await supabase
      .from('reviews')
      .insert([
        {
          product_id: input.productId,
          user_id: input.userId,
          rating: input.rating,
          comment: input.comment.trim() || null,
          is_verified_purchase: input.isVerifiedPurchase,
          is_approved: true,
          is_flagged: false,
          is_deleted: false,
          helpful_count: 0,
          not_helpful_count: 0,
        },
      ]);

    if (error) {
      throw error;
    }
  },

  async getApprovedProductReviews(
    productId: number,
    currentUserId?: string
  ): Promise<CatalogReviewListResult> {
    const { data: reviewsData, error: reviewsError } = await supabase
      .from('reviews')
      .select('id, rating, comment, created_at, updated_at, user_id, is_verified_purchase, helpful_count, not_helpful_count')
      .eq('product_id', productId)
      .eq('is_deleted', false)
      .eq('is_approved', true)
      .order('created_at', { ascending: false });

    if (reviewsError) {
      throw reviewsError;
    }

    const { data: profilesData, error: profilesError } = await supabase
      .from('profiles')
      .select('id, first_name, last_name, email, is_admin');

    if (profilesError) {
      throw profilesError;
    }

    const profiles = (profilesData || []) as ProfileRow[];
    const reviewsWithProfiles = ((reviewsData || []) as Omit<CatalogReview, 'profiles'>[]).map((review) => {
      const profile = profiles.find((item) => item.id === review.user_id);

      return {
        ...review,
        profiles: profile
          ? {
              first_name: profile.first_name,
              last_name: profile.last_name,
              email: profile.email,
              is_admin: profile.is_admin,
            }
          : null,
      };
    });

    const sortedReviews = reviewsWithProfiles.sort((a, b) => {
      if (currentUserId) {
        if (a.user_id === currentUserId && b.user_id !== currentUserId) return -1;
        if (b.user_id === currentUserId && a.user_id !== currentUserId) return 1;
      }

      return new Date(b.created_at).getTime() - new Date(a.created_at).getTime();
    });

    const ratingDistribution = emptyRatingDistribution();
    let averageRating = 0;

    if (reviewsData && reviewsData.length > 0) {
      averageRating = reviewsData.reduce((sum, review) => sum + review.rating, 0) / reviewsData.length;
      reviewsData.forEach((review) => {
        ratingDistribution[review.rating] = (ratingDistribution[review.rating] || 0) + 1;
      });
    }

    return {
      reviews: sortedReviews,
      averageRating,
      ratingDistribution,
    };
  },

  async voteReviewHelpful(review: CatalogReview, isHelpful: boolean): Promise<void> {
    const { error } = await supabase
      .from('reviews')
      .update({
        helpful_count: isHelpful ? review.helpful_count + 1 : review.helpful_count,
        not_helpful_count: !isHelpful ? review.not_helpful_count + 1 : review.not_helpful_count,
      })
      .eq('id', review.id);

    if (error) {
      throw error;
    }
  },

  async updateReview(reviewId: number, rating: number, comment: string): Promise<void> {
    const { error } = await supabase
      .from('reviews')
      .update({
        rating,
        comment: comment.trim() || null,
      })
      .eq('id', reviewId);

    if (error) {
      throw error;
    }
  },

  async softDeleteReview(reviewId: number): Promise<void> {
    const { error } = await supabase
      .from('reviews')
      .update({ is_deleted: true })
      .eq('id', reviewId);

    if (error) {
      throw error;
    }
  },
};
