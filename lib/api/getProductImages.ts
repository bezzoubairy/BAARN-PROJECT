import { createClient } from '@supabase/supabase-js';

export interface ProductImage {
  id: number;
  product_id: number;
  image_url: string;
  alt_text: string | null;
  is_main: boolean;
  display_order: number | null;
  file_size: number | null;
}

export async function getProductImages(productId: number): Promise<ProductImage[]> {
  const supabase = createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!
  );

  const { data, error } = await supabase
    .from('product_images')
    .select('id, product_id, image_url, alt_text, is_main, display_order, file_size')
    .eq('product_id', productId)
    .order('is_main', { ascending: false });

  if (error) {
    console.error('Error fetching product images:', error);
    return [];
  }

  return data || [];
}

export async function getMainProductImage(productId: number): Promise<ProductImage | null> {
  const supabase = createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!
  );

  const { data, error } = await supabase
    .from('product_images')
    .select('id, product_id, image_url, alt_text, is_main, display_order, file_size')
    .eq('product_id', productId)
    .eq('is_main', true)
    .maybeSingle();

  if (error) {
    console.error('Error fetching main product image:', error);
    return null;
  }

  return data || null;
}
