import { createClient } from '@supabase/supabase-js';
import sharp from 'sharp';

const supabaseAdmin = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.SUPABASE_SERVICE_ROLE_KEY!
);

const supabaseAuth = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!
);

const ALLOWED_MIME_TYPES = ['image/jpeg', 'image/png', 'image/webp'];
const MAX_FILE_SIZE = 10 * 1024 * 1024;
const MAX_IMAGE_DIMENSION = 4000;

type CatalogServerResult<T> = {
  status: number;
  body: T;
};

export interface CatalogAdminProductDataInput {
  name: string;
  description: string;
  price: number;
  stock_quantity: number;
  category_id: number;
}

export interface CatalogLinkedImageInput {
  url: string;
  isMain: boolean;
}

export interface CatalogCreateAdminProductInput {
  token: string;
  productData: CatalogAdminProductDataInput;
  images: CatalogLinkedImageInput[];
}

export interface CatalogUploadAdminProductImageInput {
  token: string;
  file: File;
  productId: string;
  altText: string;
  isMain: boolean;
}

export interface CatalogUploadStagedProductImageInput {
  token: string;
  file: File;
}

export const CatalogServerService = {
  async uploadStagedProductImage({
    token,
    file,
  }: CatalogUploadStagedProductImageInput): Promise<CatalogServerResult<Record<string, unknown>>> {
    const {
      data: { user },
      error: authError,
    } = await supabaseAuth.auth.getUser(token);

    if (authError || !user) {
      return {
        status: 401,
        body: { error: 'Unauthorized: Invalid token' },
      };
    }

    const { data: profile, error: profileError } = await supabaseAdmin
      .from('profiles')
      .select('is_admin')
      .eq('id', user.id)
      .single();

    if (profileError || !profile?.is_admin) {
      return {
        status: 403,
        body: { error: 'Forbidden: Admin access required' },
      };
    }

    if (!file) {
      return {
        status: 400,
        body: { error: 'No file provided' },
      };
    }

    if (!ALLOWED_MIME_TYPES.includes(file.type)) {
      return {
        status: 400,
        body: { error: `Invalid file type. Allowed: ${ALLOWED_MIME_TYPES.join(', ')}` },
      };
    }

    if (file.size > MAX_FILE_SIZE) {
      return {
        status: 400,
        body: { error: `File too large. Maximum size: ${MAX_FILE_SIZE / 1024 / 1024}MB` },
      };
    }

    const buffer = await file.arrayBuffer();
    const uint8Array = new Uint8Array(buffer);

    let optimizedBuffer: Buffer;
    try {
      const image = sharp(uint8Array);
      const metadata = await image.metadata();

      if (
        !metadata.width ||
        !metadata.height ||
        metadata.width > MAX_IMAGE_DIMENSION ||
        metadata.height > MAX_IMAGE_DIMENSION
      ) {
        return {
          status: 400,
          body: { error: `Image dimensions exceed maximum of ${MAX_IMAGE_DIMENSION}x${MAX_IMAGE_DIMENSION}px` },
        };
      }

      optimizedBuffer = await image
        .resize(2000, 2000, {
          fit: 'inside',
          withoutEnlargement: true,
        })
        .webp({ quality: 80 })
        .toBuffer();
    } catch (error) {
      console.error('Image processing error:', error);
      return {
        status: 400,
        body: { error: 'Failed to process image' },
      };
    }

    const timestamp = Date.now();
    const randomString = Math.random().toString(36).substring(2, 15);
    const fileName = `staged-${timestamp}-${randomString}.webp`;
    const filePath = `products/staged/${fileName}`;

    const { error: uploadError } = await supabaseAdmin.storage
      .from('product-images')
      .upload(filePath, optimizedBuffer, {
        contentType: 'image/webp',
        cacheControl: '31536000',
        upsert: false,
      });

    if (uploadError) {
      console.error('Storage upload error:', uploadError);
      return {
        status: 500,
        body: { error: 'Failed to upload image to storage' },
      };
    }

    const { data: urlData } = supabaseAdmin.storage
      .from('product-images')
      .getPublicUrl(filePath);

    return {
      status: 201,
      body: {
        success: true,
        image: {
          url: urlData.publicUrl,
          fileName,
          fileSize: optimizedBuffer.length,
        },
      },
    };
  },

  async createAdminProductWithImages({
    token,
    productData,
    images,
  }: CatalogCreateAdminProductInput): Promise<CatalogServerResult<Record<string, unknown>>> {
    const {
      data: { user },
      error: authError,
    } = await supabaseAuth.auth.getUser(token);

    if (authError || !user) {
      return {
        status: 401,
        body: { error: 'Unauthorized' },
      };
    }

    const { data: profile } = await supabaseAdmin
      .from('profiles')
      .select('is_admin')
      .eq('id', user.id)
      .single();

    if (!profile?.is_admin) {
      return {
        status: 403,
        body: { error: 'Admin access required' },
      };
    }

    if (!images || !Array.isArray(images) || images.length === 0) {
      return {
        status: 400,
        body: { error: 'At least one image is required' },
      };
    }

    const mainImages = images.filter((img) => img.isMain);
    if (mainImages.length !== 1) {
      return {
        status: 400,
        body: { error: 'Exactly one image must be marked as main' },
      };
    }

    const { data: product, error: productError } = await supabaseAdmin
      .from('products')
      .insert({
        name: productData.name,
        description: productData.description,
        price: productData.price,
        stock_quantity: productData.stock_quantity,
        category_id: productData.category_id,
      })
      .select()
      .single();

    if (productError) {
      return {
        status: 500,
        body: { error: 'Failed to create product', details: productError.message },
      };
    }

    const imageRecords = images.map((img, index) => ({
      product_id: product.id,
      image_url: img.url,
      alt_text: productData.name,
      is_main: img.isMain,
      uploaded_by: user.id,
      sort_order: index,
    }));

    const { error: imageError } = await supabaseAdmin
      .from('product_images')
      .insert(imageRecords);

    if (imageError) {
      console.error('Image linking error:', imageError);
      return {
        status: 500,
        body: { error: 'Product created but failed to link images', details: imageError.message },
      };
    }

    return {
      status: 200,
      body: {
        success: true,
        product,
        imagesCount: images.length,
      },
    };
  },

  async uploadAdminProductImage({
    token,
    file,
    productId,
    altText,
    isMain,
  }: CatalogUploadAdminProductImageInput): Promise<CatalogServerResult<Record<string, unknown>>> {
    const {
      data: { user },
      error: authError,
    } = await supabaseAdmin.auth.getUser(token);

    if (authError || !user) {
      return {
        status: 401,
        body: { error: 'Unauthorized: Invalid token' },
      };
    }

    const { data: profile, error: profileError } = await supabaseAdmin
      .from('profiles')
      .select('is_admin')
      .eq('id', user.id)
      .single();

    if (profileError || !profile?.is_admin) {
      return {
        status: 403,
        body: { error: 'Forbidden: Admin access required' },
      };
    }

    if (!file) {
      return {
        status: 400,
        body: { error: 'No file provided' },
      };
    }

    if (!productId) {
      return {
        status: 400,
        body: { error: 'Product ID is required' },
      };
    }

    if (!ALLOWED_MIME_TYPES.includes(file.type)) {
      return {
        status: 400,
        body: { error: `Invalid file type. Allowed: ${ALLOWED_MIME_TYPES.join(', ')}` },
      };
    }

    if (file.size > MAX_FILE_SIZE) {
      return {
        status: 400,
        body: { error: `File too large. Maximum size: ${MAX_FILE_SIZE / 1024 / 1024}MB` },
      };
    }

    const buffer = await file.arrayBuffer();
    const uint8Array = new Uint8Array(buffer);

    let optimizedBuffer: Buffer;
    try {
      const image = sharp(uint8Array);
      const metadata = await image.metadata();

      if (
        !metadata.width ||
        !metadata.height ||
        metadata.width > MAX_IMAGE_DIMENSION ||
        metadata.height > MAX_IMAGE_DIMENSION
      ) {
        return {
          status: 400,
          body: { error: `Image dimensions exceed maximum of ${MAX_IMAGE_DIMENSION}x${MAX_IMAGE_DIMENSION}px` },
        };
      }

      optimizedBuffer = await image
        .resize(2000, 2000, {
          fit: 'inside',
          withoutEnlargement: true,
        })
        .webp({ quality: 80 })
        .toBuffer();
    } catch (error) {
      console.error('Image processing error:', error);
      return {
        status: 400,
        body: { error: 'Failed to process image' },
      };
    }

    const timestamp = Date.now();
    const randomString = Math.random().toString(36).substring(2, 15);
    const fileName = `product-${productId}-${timestamp}-${randomString}.webp`;
    const filePath = `products/${productId}/${fileName}`;

    const { error: uploadError } = await supabaseAdmin.storage
      .from('product-images')
      .upload(filePath, optimizedBuffer, {
        contentType: 'image/webp',
        cacheControl: '31536000',
        upsert: false,
      });

    if (uploadError) {
      console.error('Storage upload error:', uploadError);
      return {
        status: 500,
        body: { error: 'Failed to upload image to storage' },
      };
    }

    const { data: urlData } = supabaseAdmin.storage
      .from('product-images')
      .getPublicUrl(filePath);

    const { data: imageRecord, error: dbError } = await supabaseAdmin
      .from('product_images')
      .insert({
        product_id: parseInt(productId),
        image_url: urlData.publicUrl,
        alt_text: altText || `Product image for product ${productId}`,
        is_main: isMain,
        display_order: isMain ? 0 : 999,
        file_size: optimizedBuffer.length,
        file_name: fileName,
        uploaded_by: user.id,
        created_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
      })
      .select()
      .single();

    if (dbError) {
      console.error('Database error:', dbError);
      await supabaseAdmin.storage
        .from('product-images')
        .remove([filePath]);

      return {
        status: 500,
        body: { error: 'Failed to save image record to database' },
      };
    }

    return {
      status: 201,
      body: {
        success: true,
        image: {
          id: imageRecord.id,
          url: imageRecord.image_url,
          altText: imageRecord.alt_text,
          isMain: imageRecord.is_main,
          fileSize: imageRecord.file_size,
        },
      },
    };
  },
};
