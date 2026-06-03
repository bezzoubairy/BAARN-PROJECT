import { supabaseClient as supabase } from '../../supabase-client';
import { getProductImages } from '../../api/getProductImages';

export interface CartItem {
  id: number;
  name: string;
  price: number;
  image_url: string;
  quantity: number;
}

interface CartProductRow {
  id: number;
  name: string;
  price: number;
}

interface CartItemRow {
  product_id: number;
  quantity: number;
  products: CartProductRow | CartProductRow[] | null;
}

function normalizeCartProduct(product: CartItemRow['products']): CartProductRow | null {
  if (Array.isArray(product)) {
    return product[0] ?? null;
  }

  return product;
}

export async function getOrCreateCart(userId: string): Promise<string | null> {
  try {
    const { data: existingCart, error: fetchError } = await supabase
      .from('cart')
      .select('id')
      .eq('user_id', userId)
      .maybeSingle();

    if (fetchError) {
      console.error('Error fetching cart:', fetchError);
      return null;
    }

    if (existingCart) {
      return existingCart.id;
    }

    const { data: newCart, error: insertError } = await supabase
      .from('cart')
      .insert([{ user_id: userId }])
      .select('id')
      .single();

    if (insertError) {
      if (insertError.code === '23505') {
        const { data: retryCart, error: retryError } = await supabase
          .from('cart')
          .select('id')
          .eq('user_id', userId)
          .maybeSingle();

        if (!retryError && retryCart) {
          return retryCart.id;
        }
      }

      console.error('Error creating cart:', {
        message: insertError.message,
        code: insertError.code,
        details: insertError.details,
        hint: insertError.hint,
      });
      return null;
    }

    return newCart.id;
  } catch (error) {
    console.error('Unexpected error in getOrCreateCart:', error);
    return null;
  }
}

export async function fetchCartItems(cartId: string): Promise<CartItem[]> {
  try {
    const { data, error } = await supabase
      .from('cart_items')
      .select(`
        product_id,
        quantity,
        products (
          id,
          name,
          price
        )
      `)
      .eq('cart_id', cartId);

    if (error) {
      console.error('Error fetching cart items:', error);
      return [];
    }

    if (!data) return [];

    const rows = data as unknown as CartItemRow[];

    const itemsWithImages = await Promise.all(
      rows.map(async (item) => {
        const product = normalizeCartProduct(item.products);

        if (!product) {
          throw new Error(`Cart item ${item.product_id} is missing product data`);
        }

        const images = await getProductImages(product.id);
        const mainImage = images.find((img) => img.is_main) || images[0];

        return {
          id: product.id,
          name: product.name,
          price: product.price,
          image_url: mainImage?.image_url || '/placeholder.png',
          quantity: item.quantity,
        };
      })
    );

    return itemsWithImages;
  } catch (error) {
    console.error('Unexpected error in fetchCartItems:', error);
    return [];
  }
}

export async function addItemToCart(
  cartId: string,
  productId: number,
  quantity: number
): Promise<void> {
  try {
    const { data: existingItem } = await supabase
      .from('cart_items')
      .select('quantity')
      .eq('cart_id', cartId)
      .eq('product_id', productId)
      .maybeSingle();

    if (existingItem) {
      const { error } = await supabase
        .from('cart_items')
        .update({ quantity: existingItem.quantity + quantity })
        .eq('cart_id', cartId)
        .eq('product_id', productId);

      if (error) {
        console.error('Error updating cart item:', error);
      }
    } else {
      const { error } = await supabase
        .from('cart_items')
        .insert([
          {
            cart_id: cartId,
            product_id: productId,
            quantity: quantity,
          },
        ]);

      if (error) {
        console.error('Error adding cart item:', error);
      }
    }
  } catch (error) {
    console.error('Unexpected error in addItemToCart:', error);
  }
}

export async function removeItemFromCart(
  cartId: string,
  productId: number
): Promise<void> {
  try {
    const { error } = await supabase
      .from('cart_items')
      .delete()
      .eq('cart_id', cartId)
      .eq('product_id', productId);

    if (error) {
      console.error('Error removing cart item:', error);
    }
  } catch (error) {
    console.error('Unexpected error in removeItemFromCart:', error);
  }
}

export async function updateCartItemQuantity(
  cartId: string,
  productId: number,
  quantity: number
): Promise<void> {
  try {
    const { error } = await supabase
      .from('cart_items')
      .update({ quantity })
      .eq('cart_id', cartId)
      .eq('product_id', productId);

    if (error) {
      console.error('Error updating cart item quantity:', error);
    }
  } catch (error) {
    console.error('Unexpected error in updateCartItemQuantity:', error);
  }
}

export async function clearCart(cartId: string): Promise<boolean> {
  try {
    const { error } = await supabase
      .from('cart_items')
      .delete()
      .eq('cart_id', cartId);

    if (error) {
      throw error;
    }

    return true;
  } catch (error) {
    console.error('Error clearing cart:', error);
    return false;
  }
}

export const CartService = {
  getOrCreateCart,
  fetchCartItems,
  addItemToCart,
  removeItemFromCart,
  updateCartItemQuantity,
  clearCart,
};
